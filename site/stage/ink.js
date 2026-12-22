// ink.js: what she writes stays on the page. A transparent canvas lying on her writing page; the real pen tip
// draws into it while it touches the paper. A page turn carries the ink away on the flap and leaves a blank page.
import * as THREE from 'three';
import { makeRng } from './rig.js';

export class Ink {
  constructor(scene, writer, rig, seed = 1) {
    this.W = writer; this.rig = rig; this.nb = writer.nb; this.rng = makeRng(seed);
    this.s0 = -0.01; this.s1 = writer.lineLen + 0.04; this.t0 = -0.006; this.t1 = writer.maxLines * writer.pitch + 0.014;
    const cw = 1024, ch = Math.round(cw * (this.t1 - this.t0) / (this.s1 - this.s0));
    this.cv = document.createElement('canvas'); this.cv.width = cw; this.cv.height = ch;
    this.c = this.cv.getContext('2d'); this.c.lineCap = 'round'; this.c.lineJoin = 'round';
    this.k = cw / (this.s1 - this.s0); // px per metre
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.flipY = false; this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    const g = new THREE.BufferGeometry();
    const P = (s, t) => writer.toWorld({ s, t, h: 0.0003 });
    const a = P(this.s0, this.t0), b = P(this.s1, this.t0), c = P(this.s1, this.t1), d = P(this.s0, this.t1);
    g.setAttribute('position', new THREE.Float32BufferAttribute([a, b, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 2, 1, 0, 3, 2]); g.computeVertexNormals();
    // graphite: multiply-like dark grey, slightly lit by the scene so it sits in the lamp light
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0xffffff });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.renderOrder = 1; scene.add(this.mesh);
    this.last = null; this.dirty = false; this.tone = 0.82;
  }
  toPage(p) {
    const nb = this.nb, c = Math.cos(nb.rotY), s = Math.sin(nb.rotY), dx = p.x - nb.x, dz = p.z - nb.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    return { s: -0.026 - lx, t: -0.03 - lz };
  }
  px(q) { return [(q.s - this.s0) * this.k, (q.t - this.t0) * this.k]; }
  stroke(a, b, w = 1) {
    const c = this.c, [x0, y0] = this.px(a), [x1, y1] = this.px(b);
    c.strokeStyle = `rgba(38,36,44,${this.tone})`; c.lineWidth = Math.max(1.2, 0.00036 * this.k * w);
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); this.dirty = true;
  }
  // per frame: draw where the visible tip is while it is on the paper
  update(on) {
    const rig = this.rig;
    const tip = on && rig._penW >= 0.999 ? rig.penTipWorld() : null; // not while she is still picking it up
    if (tip && Math.abs(tip.y - this.nb.top) < 0.0015 && tip.y < this.nb.top + 0.0009) { // stricter than the sound contact: only real paper contact leaves graphite
      const q = this.toPage(tip);
      if (this.last && Math.hypot(q.s - this.last.s, q.t - this.last.t) < 0.012) this.stroke(this.last, q);
      this.last = q;
    } else this.last = null;
    if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; }
  }
  clear() { this.c.clearRect(0, 0, this.cv.width, this.cv.height); this.last = null; this.dirty = true; this.tex.needsUpdate = true; }
  // fill the page up to where the writer is now, as if she had been writing for a while
  prefill(toLine = this.W.line, toCol = this.W.col) {
    const W = this.W, R = makeRng((this.rng() * 1e9) >>> 0);
    const tmp = Object.create(Object.getPrototypeOf(W));
    Object.assign(tmp, { nb: W.nb, rng: R, pitch: W.pitch, lineLen: W.lineLen, maxLines: W.maxLines, line: 0, col: R.range(0, 0.006), queue: [], seg: null, pageFull: false, mode: 'write', speed: 1, charsSinceWord: 0, wordLen: R.int(2, 6) });
    tmp.cur = { s: tmp.col, t: 0.004, h: 0.01 };
    let prev = { ...tmp.cur }, guard = 0;
    while ((tmp.line < toLine || (tmp.line === toLine && tmp.col < toCol)) && !tmp.pageFull && guard++ < 4000) {
      tmp._genChar();
      for (const sg of tmp.queue) { if (sg.kind === 'stroke') this.stroke(prev, sg.to, R.range(0.85, 1.1)); prev = sg.to; }
      tmp.queue.length = 0;
    }
    this.tex.needsUpdate = true;
  }
  // a full older page (for page_back)
  fillPage() { this.clear(); this.prefill(this.W.maxLines - 1, this.W.lineLen); }
  // copy the ink onto the turning flap (her right page lies at flap u 0..1 = free edge..spine)
  stampOnto(ctx, cw, ch, pw, ph) {
    const nbOffX = 0.026, nbOffZ = 0.03; // page coords -> notebook local: lx = -0.026 - s, lz = -0.03 - t
    // flap canvas: x = (lx + pw) / pw * cw ; y = (lz + ph/2) / ph * ch  (flipY texture: canvas top = her side)
    const sx = cw / pw, sy = ch / ph;
    ctx.save();
    // s -> lx = -nbOffX - s -> x = (pw - nbOffX - s) * sx ; t -> lz = -nbOffZ - t -> y = (ph / 2 - nbOffZ - t) * sy
    ctx.setTransform(-sx / this.k, 0, 0, -sy / this.k, (pw - nbOffX - this.s0) * sx, (ph / 2 - nbOffZ - this.t0) * sy);
    ctx.drawImage(this.cv, 0, 0);
    ctx.restore();
  }
}
