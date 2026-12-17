"""State-leak check: does an action leave the girl looking different afterwards?

    python3 tools/leak_check.py ID [ID ...] [--tag before] [--out review/leak]

Each ID runs on a fresh preview page under the live-room stream camera
(Momo STAGE_CONFIG.camera: pos 0,1.52,1.55 look 0,1.27,0 fov 30, 16:9):

1. writing idle, 2 s settle, shot A (live) and a frozen character-only shot;
2. the action, played to its end (a catalogued plan runs the way Momo's
   stage.runPlan does: fixture in, plan, desk_stream back, resetPhysics);
3. writing idle again, 2 s for the spring bones, shot B (live) and the frozen
   shot with the *baseline* pose re-imposed, so only state can differ (the
   frozen shots use a wider head-to-knee camera with the desk hidden and no
   desk-edge clipping, so the shirt hem is visible);
4. pixel diff of the frozen character shots, plus a field-by-field diff of
   every material, mesh, spring joint/collider, rig and performer flag,
   renderer and light setting.

Writes <out>/<ID>[-tag].png (A | B | frozen diff) and prints the differences.
Exit status 1 if any ID leaks.
"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
import argparse, base64, io, json, sys

from PIL import Image, ImageChops, ImageDraw
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
host = root.parent / 'site'


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


# Per-action arguments the way Momo's watching.js passes them. `release` is
# the second at which control.release turns true (null: never, the action
# ends by itself).
ARGS = {
    'attention_glance': ({'target': [1.9, 1.2, 1.5]}, 4.0),
    'touch_side_monitor': ({'hold': 1500}, None),
    'hand_below_frame': ({'hold': 25000}, 4.0),
    'empty_chair_yaw': ({'deg': 15, 'ms': 3000}, None),
    'act5_chin_reach_wait': ({}, 4.0),
    'left_palm_wait': ({}, 3.0),
    'visitor_stair_turn': ({}, 4.0),
    **{f'qbox_invite_t{i}': ({}, 4.0) for i in range(1, 6)},
}
# What the host does after an action that ends in a held state (JS, `p` is the
# preview). empty_chair_yaw ends with her away; Momo brings her back.
AFTER = {
    # (the preview page has no 2D chair overlay, so no releaseEmptyChair: do what it does in Momo)
    'empty_chair_yaw': "if (p.rig.releaseEmptyChair) p.rig.releaseEmptyChair(); else { p.rig._emptyChairYaw = 0; p.perf.env.resetChairAndDesk?.(); }"
                       " p.rig.vrm.scene.visible = true; p.rig.pen.visible = true; p.perf.recover();",
    # the rooster-call chain (T21) ends with the phone in hand or on the desk; act1_phone_putdown closes it
    **{k: "return p.perf.play('act1_phone_putdown', {now: true, force: true});"
       for k in ('act1_phone_pickup', 'act1_phone_laugh', 'act1_phone_drop_stare')},
    # the 1030 days stay aged after a full play; the rig keeps clearAge for the host to undo it
    'act5_age_1030': "p.rig.clearAge?.();",
    # the thrown cup stays on the floor; the next tap_fingers_desk_2tier puts it back the same way
    'act3_tap_throw_cup': "p.rig.tapFallenCup = null; p.rig.cocoa.visible = true; if (p.rig.tapCocoaSpill) p.rig.tapCocoaSpill.visible = false;",
    # the old pen rolls off frame and the page takes it over; the player handing it back ends the chain
    'tease_tip_pen_holder': "return p.perf.play('reconnect_cold_snatch_insert', {now: true, force: true});",
}

JS = r"""
async () => {
 const lab = motionLab, p = lab._preview, THREE = await import('three');
 lab.setIdleAlive(false);
 const cat = await import('./plans/requested-actions-catalog.js');
 const S = {pos:[0,1.52,1.55], look:[0,1.27,0], fov:30};
 const cam = reviewCamera, R = reviewRenderer;
 R.setSize(960, 540, false);
 const fix = () => { cam.position.set(...S.pos); cam.up.set(0,1,0); cam.lookAt(...S.look); cam.fov=S.fov; cam.aspect=16/9; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
 const render0 = R.render;
 R.render = function(scene, camera){ if (camera===cam) fix(); return render0.call(this, scene, camera); };
 const step = async n => { for (let i=0;i<n;i++){ p.update(1/60); if (i%30===29) await Promise.resolve(); } };
 const shot = () => { fix(); p.render(); return R.domElement.toDataURL().split(',')[1]; };

 // ---- state snapshot
 const ser = v => {
   if (v == null || typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') return typeof v === 'number' ? +v.toFixed(5) : v;
   if (v.isColor) return '#' + v.getHexString();
   if (v.isVector2 || v.isVector3 || v.isVector4 || v.isQuaternion) return v.toArray().map(x => +x.toFixed(4));
   if (v.isMatrix3 || v.isMatrix4) return v.elements.map(x => +x.toFixed(4)).join(',');
   if (v.isTexture) return 'tex:' + v.uuid.slice(0,8) + ':' + (v.image ? (v.image.width||0) + 'x' + (v.image.height||0) : 'noimg') + ':' + v.colorSpace;
   if (Array.isArray(v)) return 'arr' + v.length;
   return undefined;
 };
 const SKIP = new Set(['uuid','id','version','uniformsNeedUpdate','needsUpdate']);
 function matProps(m) {
   const o = {type: m.type, uuid: m.uuid.slice(0,8)};
   for (const k of Object.keys(m)) { if (SKIP.has(k) || k.startsWith('_')) continue; const s = ser(m[k]); if (s !== undefined) o[k] = s; }
   if (m.uniforms) for (const k of Object.keys(m.uniforms)) { const s = ser(m.uniforms[k].value); if (s !== undefined) o['u.' + k] = s; }
   if (m.defines) o.defines = JSON.stringify(m.defines);
   o.clippingPlanes = (m.clippingPlanes || []).length;
   o.onBeforeCompile = String(m.onBeforeCompile).length;
   return o;
 }
 function snap() {
   const r = p.rig, out = {material:{}, mesh:{}, node:{}, spring:{}, collider:{}, rig:{}, perf:{}, renderer:{}, light:{}, scene:{}};
   let i = 0;
   r.vrm.scene.traverse(o => {
     const key = (o.name || o.type) + '#' + (i++);
     if (o.isMesh) {
       const ms = [].concat(o.material);
       out.mesh[key] = {visible: o.visible, renderOrder: o.renderOrder, frustumCulled: o.frustumCulled, layers: o.layers.mask,
         geometry: o.geometry.uuid.slice(0,8), attrs: Object.keys(o.geometry.attributes).join(','), index: o.geometry.index?.count ?? 0,
         materials: ms.map(m => m.uuid.slice(0,8)).join(','), castShadow: o.castShadow, receiveShadow: o.receiveShadow};
       ms.forEach((m, j) => { out.material[key + '/' + j + ':' + m.name] = matProps(m); });
     }
     const sc = o.scale;
     if (Math.abs(sc.x-1)+Math.abs(sc.y-1)+Math.abs(sc.z-1) > 1e-4 || !o.visible) out.node[key] = {scale: ser(sc), visible: o.visible};
   });
   const sb = r.vrm.springBoneManager;
   let n = 0;
   for (const j of sb?.joints || []) {
     const s = j.settings;
     out.spring[j.bone.name + '#' + (n++)] = {stiffness: ser(s.stiffness), dragForce: ser(s.dragForce), gravityPower: ser(s.gravityPower),
       gravityDir: ser(r._hairAll?.find(h => h.s === s)?.dirSet || s.gravityDir), hitRadius: ser(s.hitRadius),
       groups: j.colliderGroups.length, colliders: j.colliderGroups.reduce((a, g) => a + g.colliders.length, 0)};
   }
   out.spring['#count'] = {joints: n};
   const cs = new Set(); for (const j of sb?.joints || []) for (const g of j.colliderGroups) for (const c of g.colliders) cs.add(c);
   let k = 0;
   for (const c of cs) out.collider[(c.parent?.name || '?') + '#' + (k++)] = {radius: ser(c.shape.radius), offset: ser(c.shape.offset), tail: ser(c.shape.tail), inside: ser(c.shape.inside)};
   for (const key of Object.keys(r)) { const s = ser(r[key]); if (s !== undefined && !Array.isArray(r[key])) out.rig[key] = s; }
   const perf = p.perf;
   for (const key of Object.keys(perf)) { const s = ser(perf[key]); if (s !== undefined && !Array.isArray(perf[key])) out.perf[key] = s; }
   for (const key of ['toneMapping','toneMappingExposure','outputColorSpace','localClippingEnabled','sortObjects','autoClear'])
     out.renderer[key] = ser(R[key]);
   out.renderer.clippingPlanes = R.clippingPlanes.length;
   out.renderer.shadowMap = R.shadowMap.enabled;
   out.renderer.pixelRatio = R.getPixelRatio();
   const scene = r.vrm.scene.parent;
   let q = 0;
   scene.traverse(o => { if (o.isLight) out.light[(o.name || o.type) + '#' + (q++)] = {visible: o.visible, intensity: ser(o.intensity), color: ser(o.color), pos: ser(o.position)}; });
   out.scene = {background: ser(scene.background), environment: ser(scene.environment), fog: !!scene.fog, overrideMaterial: !!scene.overrideMaterial,
     vrmPos: ser(r.vrm.scene.position), vrmQuat: ser(r.vrm.scene.quaternion), vrmScale: ser(r.vrm.scene.scale), vrmVisible: r.vrm.scene.visible};
   return out;
 }

 // ---- frozen character-only shot: pose re-imposed, springs settle 2 s, nothing but her and the lights
 // every node of her except the spring chains: humanoid (normalized and raw), twist, extra bones
 function capturePose() {
   const r = p.rig, sb = r.vrm.springBoneManager, springy = new Set([...(sb?.joints || [])].map(j => j.bone));
   const nodes = [];
   r.vrm.scene.traverse(o => { if (!springy.has(o) && !o.isMesh) nodes.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]); });
   const morphs = r.morphPrims.map(m => [...m.morphTargetInfluences]);
   return {nodes, morphs};
 }
 function frozen(pose) {
   const r = p.rig, sb = r.vrm.springBoneManager;
   const apply = () => {
     for (const [o, pos, q, sc] of pose.nodes) { o.position.copy(pos); o.quaternion.copy(q); o.scale.copy(sc); }
     r.vrm.scene.updateMatrixWorld(true);
     r.morphPrims.forEach((m, i) => m.morphTargetInfluences.splice(0, pose.morphs[i].length, ...pose.morphs[i]));
   };
   r._applyHairBack();
   for (const h of r._hairAll || []) if (h.dirSet) h.s.gravityDir.copy(h.dirSet);
   for (let i = 0; i < 120; i++) { apply(); sb?.update(1/60); }
   apply();
   // where every spring chain came to rest: hem stiff/bulging or hair stiff shows up as a moved tail
   const nodes = {}; let n = 0;
   for (const j of sb?.joints || []) nodes[j.bone.name + '#' + (n++)] = (j._currentTail || j.bone.getWorldPosition(new THREE.Vector3())).toArray();
   const scene = r.vrm.scene.parent, hidden = [];
   for (const o of scene.children) if (o !== r.vrm.scene && !o.isLight && o.visible) { o.visible = false; hidden.push(o); }
   const bg = scene.background; scene.background = new THREE.Color(0x101418);
   // no desk-edge clipping here: the hem and the legs under the desk must be seen
   const clip = R.localClippingEnabled; R.localClippingEnabled = false;
   // a wider fixed camera than the stream one: head to knees, so the shirt hem is in the picture
   const body = cam.clone(); body.position.set(0, 1.12, 2.35); body.lookAt(0, 1.0, 0); body.fov = 34; body.aspect = 16/9; body.updateProjectionMatrix(); body.updateMatrixWorld();
   render0.call(R, scene, body);
   const img = R.domElement.toDataURL().split(',')[1];
   r.vrm.scene.visible = false; render0.call(R, scene, body);
   const empty = R.domElement.toDataURL().split(',')[1];
   r.vrm.scene.visible = true; R.localClippingEnabled = clip;
   for (const o of hidden) o.visible = true; scene.background = bg;
   return {img, empty, nodes};
 }

 window.leak = async (id, args, releaseAt, inject, hostAfter) => {
   const events = [];
   // writing idle, springs settled
   p.perf.idle?.(true);
   await step(150);
   const A = shot(), pose = capturePose(), before = snap(), FA = frozen(pose);
   // the action
   const spec = cat.getRequestedActionSpec(id);
   let done = null, frames = 0;
   if (spec) {
     const plan = cat.buildRequestedActionPlan(spec, {variant: 'normal', skipLearn: true});
     if (spec.leaveChair === false && plan.fixture === 'study_room') plan.fixture = 'desk_stream';
     if (plan.fixture && plan.fixture !== p.world.fixtureId) { p.world.loadFixture(plan.fixture); p.rig.resetPhysics?.(); }
     const h = p.executor.startPlan(plan, {seed: 7, smoothEntry: true});
     if (!h.validation.valid) throw Error(id + ' ' + h.validation.errors[0]);
     h.result.then(r => { done = r.status; });
     while (done == null && frames < 60 * 120) { await step(30); frames += 30; }
     await Promise.resolve();
     if (p.world.fixtureId !== 'desk_stream') { p.world.loadFixture('desk_stream'); p.rig.resetPhysics?.(); }
     p.perf.basePoseHook = null; p.perf.idle?.(true);
   } else {
     const control = {release: false};
     const opts = Object.assign({now: true, force: true, control}, args || {});
     for (const k of ['onTouch','onSlide','onOffframe']) opts[k] = () => events.push(k + '@' + (frames/60).toFixed(2));
     if (args && args.target) { const t = new THREE.Vector3(...args.target); opts.target = () => t; }
     p.perf.on?.('motionCue', a => events.push('cue:' + (a?.detail ?? a?.phase ?? '') + '@' + (frames/60).toFixed(2)));
     const pr = p.perf.play(id, opts);
     if (!pr) throw Error('no clip ' + id);
     Promise.resolve(pr).then(r => { done = r?.done; });
     while (done == null && frames < 60 * 90) {
       if (releaseAt != null && frames >= releaseAt * 60) control.release = true;
       await step(6); frames += 6;
     }
   }
   if (hostAfter) {
     const r = new Function('p', hostAfter)(p);
     if (r && r.then) { let ok = false; r.then(() => { ok = true; }); for (let f = 0; !ok && f < 60 * 30; f += 6) await step(6); }
   }
   // back to plain writing the way Momo resumes after an action, so the idle picker's next interlude
   // (sip, shake_hand, pen down...) is not mistaken for something the action left behind
   p.perf.play('write', {now: true, force: true, ms: 60000});
   if (inject === 'hem') {
     // positive control: the old windmill symptom, a stiff and bulging shirt hem
     const cs = new Set();
     for (const j of p.rig.vrm.springBoneManager.joints) if (/Tops/i.test(j.bone.name)) {
       j.settings.stiffness *= 4;
       for (const g of j.colliderGroups) for (const c of g.colliders) cs.add(c);
     }
     for (const c of cs) if (c.shape.radius != null) c.shape.radius *= 1.5;
   }
   // writing idle again, 2 s for the springs
   await step(120);
   const B = shot(), after = snap(), FB = frozen(pose);
   return {done, seconds: frames / 60, events, A, B, FA, FB, before, after,
     penInHand: p.perf.penInHand, penHeld: p.perf.P?.penHeld, body: p.perf.layers.body?.name ?? null,
     writing: !!p.perf.writeActive, chair: (() => { const c = p.world.getObject?.('chair_01'); return c ? ser(c.group.rotation.y) : null; })()};
 };
}
"""

# Fields that change with time on their own (clocks, rng, blink, breathing).
VOLATILE = {
    'rig': {'time', '_hairT', '_hairKey', 'frozen', 'mouthVoice', '_prevT', 'hairBackK', 'penFlex', 'penTipTarget', '_snapEpoch', 'penOn',
            '_wetMC', '_nAmp'},  # _wetMC: wet-hair texture cache built on first use; _nAmp eases back to 1 on its own
    'perf': {'t', 'time', 'clock', 'elapsed', 'ambT', 'nextAmb', 'idleT', 'lastAmb', 'writeT', 'beat', 'penFix', 'penFixT',
             'mouthShape', 'mouthW', 'writeActive', 'writePause', 'softUntil',
             'smileScriptedUntil'},  # a perf.time deadline (scripted smile); past it, it does nothing
}


FONT = next((f for f in ('/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', '/mnt/c/Windows/Fonts/msyh.ttc') if Path(f).is_file()), None)


def font(size=15):
    from PIL import ImageFont
    return ImageFont.truetype(FONT, size) if FONT else None


def chains(fa, fb):
    """Largest settled displacement (mm) of spring bones, by garment group."""
    from math import dist
    out = {}
    for key, p in fa['nodes'].items():
        q = fb['nodes'].get(key)
        if q is None:
            continue
        name = key.split('#')[0]
        group = 'hair' if 'Hair' in name else 'hem' if ('Tops' in name or 'Bottoms' in name or 'Skirt' in name) else 'other'
        out[group] = max(out.get(group, 0), dist(p, q) * 1000)
    return out


def decode(b):
    return Image.open(io.BytesIO(base64.b64decode(b))).convert('RGB')

# Flags the runtime reads with a default (`rig.hairAirK ?? 1`, Momo's setTapTier resets to 1): unset equals the default.
DEFAULTS = {'rig': {'hairAirK': 1}, 'perf': {'tapTier': 1}}


def diff_state(a, b):
    out = []
    for group in a:
        ka, kb = a[group], b[group]
        for key in sorted(set(ka) | set(kb)):
            if key in VOLATILE.get(group, ()):
                continue
            va, vb = ka.get(key), kb.get(key)
            if key in DEFAULTS.get(group, {}):
                d = DEFAULTS[group][key]
                va, vb = d if va is None else va, d if vb is None else vb
            if isinstance(va, dict) and isinstance(vb, dict):
                for f in sorted(set(va) | set(vb)):
                    if group == 'light' and f == 'pos' and not va.get('intensity') and not vb.get('intensity'):
                        continue  # a switched-off light may be left anywhere
                    if va.get(f) != vb.get(f):
                        out.append(f'{group}.{key}.{f}: {va.get(f)!r} -> {vb.get(f)!r}')
            elif va != vb and not (va is None and not vb):  # a flag first set to False/0 is not a leak
                out.append(f'{group}.{key}: {va!r} -> {vb!r}')
    return out


def pixel_diff(fa, fb):
    a, b, empty = decode(fa['img']), decode(fb['img']), decode(fa['empty'])
    mask = ImageChops.difference(a, empty).convert('L').point(lambda v: 255 if v > 6 else 0)
    box = mask.getbbox()
    d = ImageChops.difference(a, b).convert('L')
    hist = d.histogram(mask)
    total = sum(hist) or 1
    changed = sum(hist[12:])
    mean = sum(i * c for i, c in enumerate(hist)) / total
    return box, mean, changed / total, d


def report(name, data, out, tag):
    leaks = diff_state(data['before'], data['after'])
    box, mean, frac, d = pixel_diff(data['FA'], data['FB'])
    A, B = decode(data['A']), decode(data['B'])
    fa, fb = decode(data['FA']['img']), decode(data['FB']['img'])
    heat = d.point(lambda v: min(255, v * 8)).convert('RGB')
    if box:
        pad = 12
        box = (max(0, box[0] - pad), max(0, box[1] - pad), min(960, box[2] + pad), min(540, box[3] + pad))
        fa, fb, heat = fa.crop(box), fb.crop(box), heat.crop(box)
    w = 480
    row1 = [A.resize((w, 270)), B.resize((w, 270))]
    s = w / max(1, fa.width) * 0.66
    row2 = [x.resize((int(x.width * s), int(x.height * s))) for x in (fa, fb, heat)]
    H = 270 + max(x.height for x in row2) + 60
    sheet = Image.new('RGB', (max(2 * w, sum(x.width for x in row2)), H), '#111722')
    g = ImageDraw.Draw(sheet)
    sheet.paste(row1[0], (0, 0)); sheet.paste(row1[1], (w, 0))
    x = 0
    for im in row2:
        sheet.paste(im, (x, 300)); x += im.width
    mv = chains(data['FA'], data['FB'])
    mvs = '  '.join(f'{k} {v:.1f}mm' for k, v in sorted(mv.items()))
    g.text((8, 276), f'{name}  A: 动作前写字待机  |  B: 动作后回写字待机 2 秒', fill='white', font=font())
    g.text((8, H - 26), f'冻结同一姿势：前 | 后 | 差×8   平均差 {mean:.2f}  变化像素 {frac*100:.2f}%   弹簧骨最大位移 {mvs}   状态差 {len(leaks)} 项', fill='white', font=font())
    out.mkdir(parents=True, exist_ok=True)
    path = out / (f'{name}-{tag}.png' if tag else f'{name}.png')
    sheet.save(path)
    print(f'== {name}: done={data["done"]} {data["seconds"]:.1f}s  pixel mean {mean:.2f}, changed {frac*100:.2f}%  springs {mvs}  '
          f'pen={data["penInHand"]}/{data["penHeld"]} writing={data["writing"]} body={data["body"]} chair={data["chair"]}')
    if data['events']:
        print('   events', ' '.join(data['events']))
    for line in leaks[:80]:
        print('   ', line)
    if len(leaks) > 80:
        print(f'    ... {len(leaks) - 80} more')
    print('   ->', path, flush=True)
    return bool(leaks) or frac > 0.003 or max(mv.values(), default=0) > 3


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('ids', nargs='+')
    ap.add_argument('--tag', default='')
    ap.add_argument('--out', default=str(root / 'review' / 'leak'))
    ap.add_argument('--inject', choices=['hem'], help='positive control: stiffen and widen the shirt hem after the action')
    a = ap.parse_args()
    bad = []
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=root / 'site')) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        for name in a.ids:
            page = browser.new_page(viewport={'width': 900, 'height': 700})
            page.on('pageerror', lambda e: print('pageerror', e, flush=True))
            page.route('**/scene.js*', lambda r: r.fulfill(content_type='text/javascript', body=(root / 'site/scene.js').read_text().replace(
                'const controller = {', 'window.reviewCamera=camera;window.reviewRenderer=renderer;const controller = {')))
            page.goto(f'http://127.0.0.1:{server.server_port}/?paused=1&model=momo')
            page.wait_for_function('!!window.motionLab', timeout=120000)
            page.evaluate(JS)
            args, release = ARGS.get(name, (None, None))
            data = page.evaluate('a=>leak(...a)', [name, args, release, a.inject, AFTER.get(name)])
            if report(name, data, Path(a.out), a.tag):
                bad.append(name)
            page.close()
        browser.close()
    if bad:
        print('LEAK:', ' '.join(bad))
        sys.exit(1)
    print('no leak')


if __name__ == '__main__':
    main()
