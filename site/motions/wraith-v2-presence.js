// 白衣女鬼在走廊、门边与玩家肩后。和追逐共用同一套腿、手、头的反解。
// 方向取她自己的坐标，左手在 +x，正前方为 +z。
import { Vector3 } from 'three';

const v = (x, y, z) => new Vector3(x, y, z);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
function rise(x, start, end) {
  const u = clamp((x - start) / (end - start), 0, 1);
  return u * u * (3 - 2 * u);
}

function planted(p) {
  p.foot('L', .094, .1, .078, 0, .06);
  p.foot('R', -.105, .1, -.115, 0, -.32);
}

// 肘在袖管外侧，指尖顺着前臂垂下。重心偏到一边，也要给腰和裙摆留地方。
function hanging(p, side, forward, tension) {
  const { b } = p, s = side === 'L' ? 1 : -1;
  const sh = b.at('upperArm' + side);
  const x = Math.max(.072, .215 + s * p.hips.position.x - s * sh.x);
  const at = sh.clone().add(v(s * x, -Math.sqrt(.429 ** 2 - x ** 2 - forward ** 2), forward));
  const pole = v(s * .64, 0, -1);
  b.limb('upperArm' + side, 'lowerArm' + side, 'hand' + side, at, pole);
  const along = b.at('hand' + side).sub(b.at('lowerArm' + side)).normalize();
  b.hand(side, along.lerp(v(0, -1, .065), .45), v(-s, 0, .35));
  b.fingers(side, .19 + .54 * tension, .075 + .075 * tension);
}

// 她先拿下巴抵住锁骨。人盯得久了，头颈分三次抬起，最后那一下脸突然摆正。
// 走廊里玩家挪开视线时，残留的 gaze 带着脖子一起落回去。
function watch(p) {
  const { b, S } = p, g = S.gaze;
  const up = .29 * rise(g, .03, .28) + .35 * rise(g, .34, .63) + .36 * rise(g, .74, .82);
  const snap = rise(g, .72, .81), settle = rise(g, .81, .95);
  // 右肩先停住，她侧耳听一瞬才露出左眼。胯、胸、手指最后各自归位。
  const drift=Math.sin(.91*p.now+.43)*.69+Math.sin(1.67*p.now)*.31;
  const listen=rise(g,.23,.49)*(1-rise(g,.71,.86));
  const release=rise(g,.80,.99);
  const flick=rise(g,.70,.74)*(1-rise(g,.74,.85));
  p.hip(-.019+.008*drift, .874-.011*up, -.03+.016*up);
  b.turn('hips', .056, -.073+.06*up, -.051+.019*drift);
  b.turn('spine', .123-.05*up, .103-.19*listen, .121+.047*listen);
  b.turn('chest', .098-.047*up, -.125+.166*release, -.012+.041*drift-.057*flick);
  b.turn('shoulderL', 0, -.129-.084*listen, .047-.137*listen);
  b.turn('shoulderR', 0, .09+.046*drift, .019+.083*release);
  planted(p);
  p.look(.77-.612*up-.11*(snap-settle)+.016*drift,
    -.32-.17*listen+.46*snap-.21*settle, .43+.57*up);
  hanging(p,'L',.005+.041*up+.015*drift,.12+.67*rise(g,.44,.79));
  hanging(p,'R',.10-.126*release-.013*drift,.61-.52*release);
  S.want.whisper=.14+.36*rise(g,.22,.74);
  S.want.jaw=.046+.13*rise(g,.55,.77)+.22*(snap-settle)+.074*release;
}

export function still(p) { watch(p); }
export function lift(p) { watch(p); }

// 指节先扣住墙，手沿着边缘刮下来一点。头从掌根上方探出，胸口留在墙后。
export function peek(p) {
  const { b, S, m, t } = p, s = m.peek.side;
  const reach = rise(t, 0, .31), hook = rise(t, .24, .46);
  const show = rise(t, 1.30, 2.55), catchEye = rise(t, 2.45, 2.56);
  const g = S.gaze * show;
  const near = s > 0 ? 'L' : 'R', far = s > 0 ? 'R' : 'L';
  const { hand, along: edge, out } = m.peek;
  // 筒子楼把抓点定在墙里面七厘米。手腕在洞口这边，指尖才要越过这条边。
  const anchor = v(hand.x, hand.y, hand.z);
  if (edge) anchor[edge] -= out * .14;
  const grip = b.local(anchor);
  // 从门旁斜看时，墙沿离肩膀更远。两脚不挪，屈膝，把重心送过去。
  const advance = clamp(grip.z - .50, 0, .19) * .8;
  const lean = clamp(grip.z - .36, 0, .17);
  p.hip(s * (.012 + .043 * show), .882 - .27 * advance, -.016 + advance);
  p.torso(.084 + 2 * lean, -s * .05, -s * (.359 * show + .035 * g));
  b.turn('shoulder' + near, 0, -s * .16, s * .042);
  planted(p);
  p.look(.33 - .20 * show - .125 * catchEye, -s * (.25 + .39 * show + .105 * g));
  grip.y -= .033 * rise(t, .38, 1.17);
  grip.z -= .033;
  // 先绕过门框再屈指，手腕跟着小臂转，不能隔墙折过去。
  const wrist = b.at('upperArm' + near).add(v(s * .098, -.31, .1)).lerp(grip, reach);
  wrist.x += s * .037 * (rise(t, .06, .23) - hook);
  b.limb('upperArm' + near, 'lowerArm' + near, 'hand' + near, wrist, v(s * .53, -1, -.3));
  const along = b.at('hand' + near).sub(b.at('lowerArm' + near)).normalize();
  const grasp = v(-s * .47, .13, 1);
  b.hand(near, along.lerp(grasp, .37 * hook), v(-s, -.18, -.17));
  b.fingers(near, .16 + .72 * hook + .19 * catchEye, .108);
  // 中指先挂住墙，食指隔一拍才扣下去。她看见人时，拇指也贴紧了。
  const index = rise(t, .47, .66);
  b.turn('index1' + near, 0, -s * .08, -s * (.1 + .39 * index + .11 * catchEye));
  b.turn('index2' + near, 0, 0, -s * (.23 + .65 * index));
  b.turn('index3' + near, 0, 0, -s * (.13 + .53 * index));
  b.turn('thumb1' + near, .06, s * (.09 + .38 * hook), -s * (.37 + .19 * catchEye));
  b.turn('thumb2' + near, 0, s * (.09 + .32 * hook), s * .13);
  hanging(p, far, -.018, .48);
  S.eye = s * rise(t, 2.07, 2.52);
  S.want.whisper = .09 + .44 * catchEye;
  S.want.jaw = .04 + .27 * rise(t, 2.09, 2.67);
}

// 真门前只有一秒。她先凑向耳边，碎念中间咬住半拍，手悬在玩家肩上。
export function whisper(p) {
  const { b, S, t, eye } = p;
  const lean = rise(t, .025, .275), reach = rise(t, .12, .54);
  const beat = t % 1;
  const breath = rise(beat, 0, .065) * (1 - rise(beat, .86, 1));
  const burst = breath * (1 - rise(beat, .33, .39) + rise(beat, .47, .51));
  const tremor = Math.sin(19 * 2 * Math.PI * t) * burst;
  const bite = rise(beat, .445, .49) - rise(beat, .495, .58);
  const angle = clamp(Math.atan2(eye.x, eye.z), -1, 1);
  p.hip(-.015, .89 + .006 * lean, -.018 + .045 * lean);
  p.torso(.153 + .245 * lean, angle * .5, .065);
  b.turn('chest', .083 + .13 * lean, angle * .28, .016 * tremor);
  b.turn('shoulderR', 0, .12, -.04);
  p.foot('L', .085, .1, .095, 0, .07);
  p.foot('R', -.105, .1 + .044 * lean, -.108, .31 * lean, -.23);
  p.look(.155 - .055 * lean + .024 * tremor, -.21 - .155 * lean + .043 * tremor + .11 * bite, .81);
  hanging(p, 'L', .045, .56);
  const sh = b.at('upperArmR');
  const wrist = sh.clone().add(v(-.117, -.38, .095));
  const shoulder = v(Math.min(eye.x - .10, sh.x - .038), eye.y - .245, Math.max(eye.z - .105, sh.z + .115));
  wrist.lerp(shoulder, reach);
  b.limb('upperArmR', 'lowerArmR', 'handR', wrist, v(-.71, -.82, -.48));
  const along = b.at('handR').sub(b.at('lowerArmR')).normalize();
  b.hand('R', along.lerp(v(0, -1, .04), .23 * reach), v(1 - reach, -reach, .11));
  b.fingers('R', .28 + reach * (.24 + .23 * bite), .125);
  S.want.whisper = .22 + .22 * lean + .33 * burst + .22 * tremor;
  S.want.jaw = .12 + .13 * burst - .11 * tremor + .16 * bite;
}
