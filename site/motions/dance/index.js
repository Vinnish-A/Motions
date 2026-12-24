// 314 的舞，一支一个文件。编号和 docs/dances-314-inventory.md 对着。
import m71 from './m71.js';
import m73 from './m73.js';
import m74 from './m74.js';
import m75 from './m75.js';
import m76 from './m76.js';
import m77 from './m77.js';
import m78 from './m78.js';
import m79 from './m79.js';
import m80 from './m80.js';
import m81 from './m81.js';
import m82 from './m82.js';
import m83 from './m83.js';
import m84 from './m84.js';
import m85 from './m85.js';
import m86 from './m86.js';
import m87 from './m87.js';
import m88 from './m88.js';
import m89 from './m89.js';
import m90 from './m90.js';
import m91 from './m91.js';
import m92 from './m92.js';
import m93 from './m93.js';
import m94 from './m94.js';
import m95 from './m95.js';
import m96 from './m96.js';
import m97 from './m97.js';
import m98 from './m98.js';
import m99 from './m99.js';
import m100 from './m100.js';
import m101 from './m101.js';
import m102 from './m102.js';
import m103 from './m103.js';
import m104 from './m104.js';
import m105 from './m105.js';
import m106 from './m106.js';
import m107 from './m107.js';
import m108 from './m108.js';

export const DANCES = Object.fromEntries([
  m71, m73, m74, m75, m76, m77, m78, m79, m80, m81,
  m82, m83, m84, m85, m86, m87, m88, m89, m90, m91,
  m92, m93, m94, m95, m96, m97, m98, m99, m100, m101,
  m102, m103, m104, m105, m106, m107, m108,
].map((d) => [d.code, d]));
// 换舞要提前几拍开始接，好让下一支的第一下正好砸在它的第一拍上
export const LEAD_IN = 0.8;

// music 由宿主给：beat 整首歌第几拍（小数，可以比 from 早，提前接）、bar 几拍一小节、from 这支舞从第几拍跳起；
// 后面要换歌就给 end，到这一拍停在收尾的姿势上，不再起下一遍
export function driveCarousel(dancer, item, { beat, bar, from, end = Infinity }, dt) {
  const key = `${item.code}@${from}`;
  // 半路换过来的，舞的小节对准离得最近的歌的小节：刚过小节头就从舞的这一拍接进去，快到了就等它
  const first = Number.isInteger(from) ? from : Math.round(from / bar) * bar;
  if (dancer.playing !== key) {
    const floor = dancer.playing ? dancer.carry() : 0, lead = first - beat;
    dancer.playing = key; dancer.since = beat;
    dancer.span = floor > 0.1 ? LEAD_IN * (1 + floor) : lead > 0.35 ? Math.min(LEAD_IN, lead) : LEAD_IN;   // 从地板上起来要多花点工夫
  }
  return dancer.show(DANCES[item.code].sample(beat - first, end - first), dt, (beat - dancer.since) / dancer.span);
}
