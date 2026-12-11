// 一二三木头人。唯一入口是她房间里的第一人称 3D 玩法。
(function (root) {
  'use strict';
  const G = root.WW.games;
  G._def('muto', async (g) => {
    const game = await import(G.asset('js/games/vr/muto3d.js')).catch((error) => {
      console.warn('[muto] 3D load', error);
      return null;
    });
    g.check();
    const result = game && await game.play(g);
    if (result) return result;
    g.check();
    g.opts.popup = false;
    g.open({ title: '一二三木头人' });
    await g.endCard('无法启动 3D 木头人', '请使用支持 WebGL 2 的浏览器');
    return { result: 'quit', reason: '3d-unavailable', detail: g.detail };
  });
})(window);
