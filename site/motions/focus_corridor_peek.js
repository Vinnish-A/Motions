const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { const t = clamp(x); return t * t * (3 - 2 * t); };

export default {
  name: 'focus_corridor_peek',
  zh: '专注力测试3D：从走廊墙角侧倾探出半张脸死盯跟踪玩家，随后平顺缩回',
  group: 'game',
  layer: 'body',
  hands: 'both',
  pen: 'free',
  posture: 'standing',
  dur: () => 3.2,
  run(c) {
    const { P, rig, cfg, t, dur } = c;
    const hipBaseY = rig.hipRest?.y ?? 0.9081;
    const sy = (cfg.desk.top + 0.04) - hipBaseY;
    c.env?.setChairOffset?.(0, 0, -0.28, 0);
    const legs = c.saved('legs', () => ['left', 'right'].map(s => {
      const u = rig.nb(s + 'UpperLeg'), l = rig.nb(s + 'LowerLeg');
      return { u, l, a: u.quaternion.clone(), b: l.quaternion.clone() };
    }));
    for (const { u, l } of legs) { u.rotation.x = 0.03; l.rotation.x = 0.05; }

    const k = smooth((t - 0.15) / 0.65) * (1 - smooth((t - (dur - 0.65)) / 0.55));
    const track = Math.sin(t * 2.1) * 0.32 * k;
    P.hip.set(-0.26 + 0.12 * k, sy, -0.14);
    P.lean.z = 0.36 * k;
    P.lean.x = 0.10 * k;
    P.head.z = 0.18 * k;
    P.head.y = track;
    P.eyesWide = k > 0.2;
    P.blink = false;
    P.lid = 0;
    P.gaze.set(track * 1.4, 1.44, 2.2);
    P.headFollow = 0.88;
    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const h = P[side];
      h.eff = 'wrist'; h.a1 = 'f'; h.a2 = 'p';
      h.pos.set(-0.26 + 0.12 * k + s * 0.22, 0.92, -0.08);
      h.d1.set(0, -0.82, 0.56).normalize();
      h.d2.set(-s * 0.88, -0.22, -0.42).normalize();
      h.pole.set(s * 0.45, -0.75, -0.48);
      h.grip = 'relaxed';
    }
    c.perf.writePause = true;
    c.perf.writeActive = false;
  },
  end(c) {
    c.P.eyesWide = false;
    for (const { u, l, a, b } of c.inst.params.legs || []) { u.quaternion.copy(a); l.quaternion.copy(b); }
  },
};
