// 同桌共握。笔尖用写字时同一条手指反解链，只有她摊开手的那几秒由纸上的笔自己走。
import {Vector3 as V3, Quaternion} from 'three';
import {ease} from '../stage/rig.js';
import {handPen} from '../stage/actions.js';
import {tablemateFold} from './act5_tablemate_settle.js';

export default {
  name: 'bixian_hold_pen', zh: '同桌：递出笔杆、共握、摊手，再夺回笔', group: 'game',
  layer: 'body', hands: 'both', pen: 'any', alwaysInterruptible: true,
  dur: (_rng, opts) => opts.control ? 1e5 : 6,
  init(c) {
    const {rig, perf} = c;
    const rest = rig.penRest;
    c.inst.params.grip = {
      pos: rest.pos.clone(), q: rest.q.clone(), cup: rig.cup2.position.clone(), cupVisible: rig.cup2.visible,
      tip: new V3(), axis: new Quaternion(), loose: false, changed: -1,
      held: perf.penInHand, left: rig.nb('leftHand').getWorldPosition(new V3()),
    };
  },
  run(c) {
    const {P, rig, perf, t, cfg} = c, g = c.inst.params.grip, control = c.opts.control;
    const ready = c.w(.62, 1.65, ease.sine);
    const point = control ? control.step(t) : new V3(0, cfg.notebook.top, .36);
    tablemateFold(c);
    const slide = c.w(.37, 1.16, ease.sine);
    const cup = rig.cup2;
    if (cup.visible) {
      cup.position.copy(g.cup);
      cup.position.z += (.75 - g.cup.z) * slide;
      if(slide===1)cup.visible=false;
    }
    if (g.loose !== !!control?.open) {
      g.loose = !g.loose; g.changed = t;
      if (g.loose) g.axis.copy(rig.pen.quaternion);
    }
    const k = ease.sine((t - g.changed) / (g.loose ? .86 : .38));
    const spread = g.loose ? k : 1 - k;
    const tension = spread>0 ? 0 : control?.strain || 0;
    const look = control?.look || g.loose ? 1 : .05;
    P.lean.set(.26 + ready * (.12 + .34 * (point.z - .35)) - .16 * spread - .115 * tension,
      .24 * point.x, -.32 * point.x);
    P.head.set(look===1 ? -.035 : -.105, 0, -.065 * spread);
    P.gaze.copy(point).lerp(c.look('camera'), look);
    P.headFollow = look === 1 ? .74 : .23; P.hl.gazeHead = .14; P.hl.body = .12; P.hl.head = .11;
    // 她往回拽时肩膀先收，另一手压着桌沿。
    P.shR.set(.12*tension, -.13*tension);
    P.shL.set(-.04*tension, .06*tension);
    P.noise = .12; P.expr.relaxed = .06; P.blink = !g.loose;
    const L = P.L, R = P.R;
    const reach=c.w(0,.39), tuck=c.w(.72,1.54);
    L.pos.copy(g.left).lerp(new V3(g.cup.x+.045,1.062,g.cup.z-.105+.29*slide),reach);
    L.pos.lerp(new V3(.178,1.054,.271),tuck);
    L.pos.y += .03*Math.sin(reach*Math.PI)+.026*Math.sin(tuck*Math.PI)-.009*tension;
    L.pos.lerp(new V3(.225, 1.235, .19), spread);
    L.d1.set(-.38*(1-tuck), -.045 + spread * .97, .97 - .6 * spread).normalize();
    L.d2.set(-.96+.65*tuck, -.22-.75*tuck+.95*spread, .94 * spread).normalize();
    L.grip = spread > .35 || tension > .3 ? 'flat' : 'relaxed';
    if (g.loose || spread > .01) {
      const upright = new Quaternion().setFromAxisAngle(new V3(1,0,0), .23);
      rig.penRest.q.copy(g.axis).slerp(upright, g.loose ? k : 1);
      rig.penRest.pos.copy(rig.penTipLocal).applyQuaternion(rig.penRest.q).negate().add(point);
      R.pos.copy(point).add(new V3(-.045, .055, -.03)).lerp(new V3(-.22, 1.225, .20), spread);
      R.d1.set(.26, .89, .36).normalize(); R.d2.set(.22, -.1, .97).normalize();
      R.grip = 'flat'; R.hl = .055;
    } else {
      g.tip.copy(g.pos).lerp(point, ready);
      g.tip.y += .034 * Math.sin(Math.PI * ready);
      handPen(R, g.tip);
      R.d1.set(.04, -.95, -.29).normalize();
      R.pole.set(-.82-.15*tension, -.52, -.21-.33*tension);
      R.hl = .032; P.penHeld = 1; perf.penInHand = true;
      if (ready === 1 && rig._penW > .98 && control) control.contact();
    }
  },
  end(c) {
    const g = c.inst.params.grip;
    if (!g) return;
    const {rig, perf} = c;
    rig.penRest.pos.copy(g.pos); rig.penRest.q.copy(g.q);
    rig.cup2.position.copy(g.cup); rig.cup2.visible=g.cupVisible && !c.opts.control;
    perf.penInHand = g.held;
    c.opts.control?.ended();
  },
};
