// A short interruption to writing that keeps the pen in the right hand.
export default {
  name: 'write_listen_briefly',
  zh: '停笔听一下，确认后继续写',
  group: 'attention',
  layer: 'body',
  hands: 'R',
  pen: 'need',
  dur: () => 3.2,
  run(c) {
    const weight = c.env4(0.55, 1.05, 1.95, 2.65);
    c.perf.writeActive = true;
    c.perf.writePause = c.t >= 0.55 && c.t < 2.35;
    c.P.gaze.lerp(c.look('window'), weight * 0.72);
    c.P.headFollow = 0.72 + 0.16 * weight;
    c.P.head.z -= 0.06 * weight;
    c.P.expr.surprised = 0.12 * weight;
    c.emit(0.55, 'motionCue', { phase: 'listen' });
    c.emit(2.35, 'motionCue', { phase: 'resume' });
  },
};
