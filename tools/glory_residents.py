"""Inspect four living residents, independent action timing and the pen runner in Chromium.

Build the Motions site first. All requests are served by a temporary loopback
server. Optional --out saves rendered previews for visual review.
"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def validate(page, origin, out):
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.on('response', lambda res: errors.append(res.url) if res.status >= 400 else None)
    page.goto(origin + '/glory-residents.html')
    page.wait_for_function('window.residentPreview !== undefined', timeout=60000)
    assert not errors, errors

    def screenshot(name):
        if out:
            page.screenshot(path=out / (name + '.png'))

    def rotate(angle):
        page.locator('input').evaluate(
            "(el, degrees)=>{el.value=degrees;el.dispatchEvent(new Event('input'))}", angle)

    # In the neutral pose measure the live mesh relative to the eye joints.
    # The UV locations survive index changes, and eye spacing cancels rig scale.
    page.locator('[data-view="face"]').click()
    dimensions = page.evaluate("""async () => {
      const T = await import('three');
      return residentPreview.actors.map(({root, panel}) => {
        root.updateMatrixWorld(true);
        const id=panel.dataset.id;
        const eye=side=>root.getObjectByName('Bip01_'+side+'Eye').getWorldPosition(new T.Vector3());
        const left=eye('L'), right=eye('R');
        const mid=left.clone().lerp(right,.5);
        const scale=(id==='xiaoman'?60:64)/left.distanceTo(right);
        let head;
        root.traverseVisible(o=>{if(o.isSkinnedMesh && o.material.name==='head')head=o});
        const uv=head.geometry.attributes.uv;
        const sample=y=>{
          let nearest=-1, error=Infinity;
          for(let i=0;i<uv.count;i++){
            const distance=Math.hypot(300*uv.getX(i)-150,320*uv.getY(i)-y);
            if(distance<error){error=distance;nearest=i}
          }
          if(error>1)throw Error('Missing facial landmark '+id+' '+y);
          const pt=head.getVertexPosition(nearest,new T.Vector3()).applyMatrix4(head.matrixWorld);
          return Math.round((mid.y-pt.y)*scale*10)/10;
        };
        return [id,[117,129,{xiaoman:155,night:176}[id]??162].map(sample)];
      });
    }""")
    print('Nose, lip and chin offsets (mm)', dimensions)
    expected = {'cheese': (39, 65, 110), '27': (45, 65, 106),
                'xiaoman': (42, 60, 98), 'night': (36, 60, 106)}
    for name, profile in dimensions:
        assert all(abs(a-b)<3 for a,b in zip(profile,expected[name])), (name, profile)
    if out:
        for angle, name in [(65, 'three-quarter'), (90, 'profile'), (180, 'back')]:
            rotate(angle)
            screenshot(name)
        rotate(0)
        assert page.evaluate("residentPreview.actors.every(a=>a.root.rotation.y===0)")

    for view in ['face', 'door', 'seat', 'boundSeat']:
        page.locator(f'[data-view="{view}"]').click()
        screenshot(view)
        measurements = page.evaluate("""async pose => {
          const T = await import('three');
          const {actors} = residentPreview;
          return actors.map(({root})=>{
            const box = new T.Box3();
            const v = new T.Vector3();
            let skin, covered=0;
            root.updateMatrixWorld(true);
            root.traverseVisible(o=>{
              if(o.isSkinnedMesh) {
                if(o.material.name==='head') skin=o.material;
                for(let i=0;i<o.geometry.attributes.position.count;i++)
                  box.expandByPoint(o.getVertexPosition(i,v).applyMatrix4(o.matrixWorld));
              }
            });
            root.getObjectByName('glory-binding').traverseVisible(o=>{
              if(o.isMesh && o.geometry.drawRange.count>0) covered++;
            });
            return {name:root.name, ground:box.min.y, top:box.max.y, covered,
              texture:skin.map.image.width, normal:skin.normalMap.image.width};
          });
        }""", view)
        assert len(measurements) == 4
        for actor in measurements:
            assert actor['texture'] >= 1024 and actor['normal'] >= 1024, actor
            assert abs(actor['ground']) < .015, actor
            low, high = (1.60, 1.82) if view in ('door', 'face') else (1.32, 1.55)
            assert low < actor['top'] < high, (view, actor)
            assert actor['covered'] == (3 if view == 'boundSeat' else 0), (view, actor)
        print(view, [(a['name'], round(a['ground'], 3), round(a['top'], 3)) for a in measurements])

    page.locator('[data-view="door"]').click()
    result = page.evaluate("""async () => {
      const T = await import('three');
      const {actors} = residentPreview;
      return Promise.all(actors.map(async a=>{
        const head=a.root.getObjectByName('Bip01_Head');
        const before=head.getWorldQuaternion(new T.Quaternion());
        a.sample('slap',.29);
        const delta=before.angleTo(head.getWorldQuaternion(new T.Quaternion()));
        const slap=[], bind=[];
        await a.play('slap',e=>slap.push(e.phase));
        await a.play('bind',e=>bind.push(e.phase));
        const band=a.root.getObjectByName('glory-binding');
        if(!band.visible) throw Error('Band did not appear');
        const canceled=a.play('bind', e=>{if(e.phase==='frame')a.setPose('seat')});
        const end=await canceled.then(()=>'resolved',e=>e.name);
        if(band.visible) throw Error('Canceled bind leaked into seated pose');
        // Reparent after posing and check the local shape is invariant under room Y rotation.
        const wrist=()=>a.root.worldToLocal(a.root.getObjectByName('Bip01_L_Hand').getWorldPosition(new T.Vector3()));
        a.setPose('boundSeat');
        const ref=wrist();
        const room=new T.Group();
        a.scene.add(room);room.add(a.root);
        room.position.set(-.25,0,-3.15);room.rotation.y=-1.8;
        a.setPose('boundSeat');
        const drift=wrist().distanceTo(ref);
        room.remove(a.root);a.scene.add(a.root);room.removeFromParent();
        a.setPose('door');
        return {delta,slap,bind,end,drift};
      }));
    }""")
    for r in result:
        assert .8 < r['delta'] < 1.45, r
        assert r['slap'].count('impact') == 1 and 'impact' not in r['bind'], r
        for clip in ['slap', 'bind']:
            assert r[clip][0] == 'start' and r[clip][-1] == 'done', r
        assert r['end'] == 'AbortError' and r['drift'] < .0001, r
    print('Impact, completion, interruption, rotation OK')
    rotate(85)
    screenshot('side')
    rotate(0)
    page.set_viewport_size({'width': 390, 'height': 844})
    page.wait_for_function("document.querySelector('canvas').width < 391")
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('[data-view="face"]').click()
    if out:
        page.screenshot(full_page=True,path=out/'phone.png')
    page.set_viewport_size({'width': 1200, 'height': 810})
    page.wait_for_function("document.querySelector('canvas').width > 1090")
    runner = page.evaluate("""async () => {
      const T = await import('three');
      const {root,update,pen}=residentPreview.runner;
      const at=n=>root.getObjectByName('Bip01_'+n).getWorldPosition(new T.Vector3());
      const N=150, v=new T.Vector3();
      let separation=0,stride=0,penShift=0;
      let prev=pen.position.clone();
      for(let i=0; i<=N; i++) {
        const speed=i<60?1.25:i<120?3.6:0;
        root.rotation.y=i*.03;
        update(i/60,speed,0);
        separation=Math.max(separation,pen.getWorldPosition(v).distanceTo(at('R_Hand')));
        stride=Math.max(stride,at('R_Foot').distanceTo(at('L_Foot')));
        if(i!==120) penShift=Math.max(penShift,prev.distanceTo(pen.position));
        prev.copy(pen.position);
      }
      const idle=pen.position.z;
      root.rotation.y=0;
      update(3,0,1);
      const extension=pen.position.z-idle;
      if(!pen.children.some(o=>o.isPointLight)) throw Error('Pen light missing');
      // Sample five lock positions along the hinge and every numbered key.
      // The last 15 mm extend from the distal finger joint to the fingertip.
      const tip=j=>{
        const end=at('L_Finger'+j+'2');
        return end.clone().addScaledVector(end.clone().sub(at('L_Finger'+j+'1')).normalize(),.015);
      };
      root.rotation.y=Math.PI;
      let error=0, clearance=Infinity;
      for(let i=0;i<15;i++){
        let target;
        if(i<5){
          root.position.set(-1.51,0,-.79);
          target=new T.Vector3(.295,-.061,.038).applyAxisAngle(new T.Vector3(0,1,0),-1.267*i/4)
            .add(new T.Vector3(-1.988,1.276,-1.352));
        }else{
          root.position.set(-5.8,0,-.81);
          const slot=i===14?10:i-5;
          target=new T.Vector3(-6+(slot%3-1)*.188/3,1.32-.033+(1.5-Math.floor(slot/3))*.259/4,-1.345);
        }
        update(5+i/30,0,0,{target,weight:1});
        error=Math.max(error,tip(1).distanceTo(target));
        if(i>=5)for(const j of [0,2,3,4])clearance=Math.min(clearance,tip(j).z-target.z);
      }
      root.rotation.y=0;
      root.position.set(0,0,0);
      return {separation,stride,extension,penShift,error,clearance};
    }""")
    for mode in ['sequence', 'walk', 'run', 'offer']:
        page.locator(f'[data-view="{mode}"]').click()
        if mode == 'sequence':
            page.wait_for_function("residentPreview.actors.every(a=>a.root.getObjectByName('glory-binding').visible)")
        screenshot(mode)
    print('Runner', runner)
    assert runner['separation'] < .17 and runner['stride'] > .45 and runner['extension'] > .32, runner
    assert runner['penShift'] < .16, runner
    assert runner['error'] < .01 and runner['clearance'] > .015, runner
    page.evaluate('''()=>{
      const {actors,runner,renderer}=residentPreview;
      for(const actor of actors) actor.dispose();
      runner.dispose();
      renderer.dispose();
    }''')
    assert not errors, errors


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--out', type=Path)
    ap.add_argument('--site', type=Path, default=ROOT / 'dist')
    args = ap.parse_args()
    if args.out:
        args.out.mkdir(exist_ok=True, parents=True)
    assert (args.site / 'glory-residents.html').is_file(), 'Run python3 -B tools/build.py first'
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Local, directory=args.site)) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
                page = browser.new_page(viewport={'width': 1200, 'height': 810})
                validate(page, f'http://127.0.0.1:{server.server_port}', args.out)
                browser.close()
        finally:
            server.shutdown()
            thread.join()


if __name__ == '__main__':
    main()
