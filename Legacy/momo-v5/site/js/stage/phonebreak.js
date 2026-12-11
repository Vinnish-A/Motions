// 玩一会手机: the ordinary streamer's phone break (owner: 「等下刷到个好笑的 就直接说 玩一会手机」).
// About once per 10-15 min of watching (visible time only), S1-S2, sometimes S3, never S4+; never in the first 3 min,
// never in a beat / game / stare / peak / calm window; in S1 only after the director's own phone beat (chicken),
// and never within 6 min of it. She types 玩一会手机 (text only), puts the pen down, picks the phone up, scrolls 30-60 s
// (thumb flicks, the held-phone glow lights her face from below), half the time something is funny: 刷到个好笑的,
// a stifled laugh, maybe one more short line; then the phone goes down and the pen comes back up.
// At most one regular says something to the room. Everything stops while the tab is hidden; if a beat, stare or game
// starts anyway, she puts the phone down early. From S2, about 4 in 10 breaks are the 转发 variant instead (js/yinqi.js fuChain).
// Director hooks used when present: D.sideBeatOk() (may a side beat start?) and D.sideBeatOn (set while this runs).

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const DIRECTOR_PHONE = /^(chicken|phonecast)/;
const FUNNY_MORE = ['笑死', '这个猫好蠢', '哈哈哈哈', '这谁拍的啊', '狗好呆'];
const ROOM = [['芝士焗饭', '主播摸鱼w'], ['小满', '我也在刷'], ['夜航', '休息会儿也好'], ['芝士焗饭', '刷到啥了']];

export function startPhoneBreak(S, o = {}) {
  const W = window.WW || (window.WW = {});
  const st0 = { seen: 0, last: performance.now(), next: o.first ?? rand(180, 300), dirPhoneAt: -1e9, running: false, log: [] };
  const D = () => W.director, C = () => W.chat;
  // visible watching time, in seconds (frozen while the tab is hidden)
  const tickSeen = () => { const t = performance.now(); if (!document.hidden) st0.seen += Math.min(5, (t - st0.last) / 1000); st0.last = t; return st0.seen; };
  setInterval(tickSeen, 500);
  W.bus?.on?.('story:beat', (e) => { if (e && DIRECTOR_PHONE.test(e.key || '')) st0.dirPhoneAt = st0.seen; });
  // visible-time sleep: does not run on while the tab is hidden
  const wait = (sec, abortIf) => new Promise((res) => {
    const end = tickSeen() + sec;
    const iv = setInterval(() => { if (abortIf?.()) { clearInterval(iv); res(false); } else if (tickSeen() >= end) { clearInterval(iv); res(true); } }, 250);
  });
  const stageNo = () => +(D()?.stage?.() || D()?.st?.stage || 1);
  const busy = (hook = true) => {
    const d = D(); if (!d) return 'nodirector';
    if (document.hidden) return 'hidden';
    if (W.safeMode && stageNo() >= 3) return 'safe';
    if (hook && d.sideBeatOk && !d.sideBeatOk()) return 'director';
    if (d.beatOn) return 'beat';
    if (d.calm || d.peakOn || d.peakQuiet?.() || d.rungOn?.()) return 'quiet';
    if (d.herStaring || d.herAway || d.returnedOn || d.hold) return 'stare';
    if (d.gameOn || W.games?.running || W.climax?.running) return 'game';
    return '';
  };
  const stageBusy = () => { const p = S._perf; return !!(p?.special || S._rig?.frozen || p?.ph || S.peekState?.on); };
  const why = () => {
    const n = stageNo(), d = D();
    if (d?.st?.ended) return 'ended';
    if (st0.seen < 180) return 'early';
    if (n >= 4) return 'stage';
    if (n === 1 && !d?.st?.said?.chicken) return 'chicken-first';
    if (st0.seen - st0.dirPhoneAt < 360) return 'near-director-phone';
    return busy() || (stageBusy() ? 'stage-busy' : '');
  };
  async function run(force = false) {
    if (st0.running) return { done: false, why: 'running' };
    if (!force) { const w = why(); if (w) return { done: false, why: w }; }
    const d = D(), c = C(), P = S.phone; if (!P?.pickUp) return { done: false, why: 'nophone' };
    st0.running = true; if (d) d.sideBeatOn = 'phonebreak';
    const t0 = st0.seen, rec = { at: Math.round(t0), stage: stageNo(), funny: false, said: null };
    // something bigger started anyway (a beat, a stare, a game...): phone down early. (Hidden just pauses: see wait.)
    const abort = () => { if (S._perf?.special) return true; if (force) return false; const b = busy(false); return !!b && b !== 'hidden'; };
    W.bus?.emit?.('stage:phonebreak', { phase: 'start' });
    try {
      await c?.herType?.('玩一会手机', { raw: true });
      if (!(await wait(rand(0.6, 1.2), abort))) return { done: false, why: 'abort' };
      if (S._perf?.penInHand) { await S.play('pen_put', { now: true }); }
      const up = await P.pickUp({ ms: rand(1700, 2100) });
      if (!up?.done) return { done: false, why: 'pick' };
      const scroll = P.scroll({ ms: 1e7, auto: true });
      // one regular, to the room (never @ the player, so a shunned player still sees it)
      if (Math.random() < 0.55) {
        const [u, txt] = pick(ROOM);
        if (!c?.silent?.has?.(u)) setTimeout(() => { if (st0.running) { const r = c?.viewerSays?.(u, txt, { shunOk: true }); rec.said = r === null ? 'blocked' : u + ':' + txt; } }, rand(4000, 9000));
      }
      const len = o.len ?? rand(30, 60);
      // 转发保平安（js/yinqi.js，S2 起四成）：停在一条上，不笑，「转一下」，弹幕里是她转的转发符，常驻跟着转
      const fu = !o.funny && stageNo() >= 2 && !!W.yinqi?.fuChain && (o.fu ?? Math.random() < 0.4);
      const funny = !fu && (o.funny ?? Math.random() < 0.5);
      rec.funny = funny; rec.fu = fu;
      if (fu) {
        if (!(await wait(len * rand(0.35, 0.55), abort))) return { done: false, why: 'abort' };
        P.stop?.(); await P.watch?.({ ms: 2600 });
        W.bus?.emit?.('stage:phonebreak', { phase: 'fu' });
        if (!(await wait(rand(1.2, 2), abort))) return { done: false, why: 'abort' };
        await c?.herType?.('转一下', { raw: true });
        await W.yinqi.fuChain();
        P.scroll({ ms: 1e7, auto: true });
        if (!(await wait(Math.max(6, len - (st0.seen - t0)), abort))) return { done: false, why: 'abort' };
      } else if (funny) {
        if (!(await wait(len * rand(0.35, 0.55), abort))) return { done: false, why: 'abort' };
        P.stop?.(); await P.watch?.({ ms: 2200 });                       // stops on it
        S.expression?.('amused', 0.45, 300, { hold: 2600, scripted: true }); S._perf?.phoneLaugh?.(1900);
        W.bus?.emit?.('stage:phonebreak', { phase: 'laugh' });
        if (!(await wait(1.6, abort))) return { done: false, why: 'abort' };
        await c?.herType?.('刷到个好笑的', { raw: true });
        if (Math.random() < 0.55) { if (!(await wait(rand(1.5, 3), abort))) return { done: false, why: 'abort' }; await c?.herType?.(pick(FUNNY_MORE), { raw: true }); }
        S.expression?.('soft_smile', 0.3, 600, { hold: 3000, scripted: true });
        P.scroll({ ms: 1e7, auto: true });
        if (!(await wait(Math.max(6, len - (st0.seen - t0)), abort))) return { done: false, why: 'abort' };
      } else if (!(await wait(len, abort))) return { done: false, why: 'abort' };
      void scroll;
      return { done: true };
    } finally {
      // finish any typing first and bring the phone back up to her eyes for a beat, so it goes down from her hand,
      // not from the low typing grip
      for (let i = 0; i < 24 && (S._perf?.typingOn || S._perf?.layers?.body?.name === 'type_loop'); i++) await new Promise((r) => setTimeout(r, 250));
      if (S.phone?.state === 'hold:still' || S.phone?.state === 'hold:watch') { P.scroll?.({ ms: 1e7, auto: true }); }
      await new Promise((r) => setTimeout(r, 1200));
      try { if (S.phone?.state && /^(hold|pick)/.test(S.phone.state)) await S.phone.putDown({ ms: rand(1300, 1700) }); } catch (e) { /* ignore */ }
      try { if (!S._perf?.penInHand && !S._perf?.special) await S.play('pen_take', { now: true }); } catch (e) { /* ignore */ }
      if (d && d.sideBeatOn === 'phonebreak') d.sideBeatOn = null;
      st0.running = false; rec.len = Math.round(st0.seen - t0); st0.log.push(rec);
      st0.next = st0.seen + rand(600, 900);
      W.bus?.emit?.('stage:phonebreak', { phase: 'end' });
    }
  }
  // scheduler: due -> check every 5 s until it may start; in S3 only sometimes (else try again in 5 min)
  setInterval(() => {
    if (st0.running || tickSeen() < st0.next) return;
    const w = why(); if (w) return;
    if (stageNo() === 3 && Math.random() > 0.35) { st0.next = st0.seen + 300; return; }
    run().catch((e) => console.warn('phonebreak', e));
  }, 5000);
  const api = { run: (ro = {}) => { Object.assign(o, ro); return run(!!ro.force); }, why, get state() { return { ...st0, log: st0.log.slice() }; } };
  W.phoneBreak = api;
  return api;
}
