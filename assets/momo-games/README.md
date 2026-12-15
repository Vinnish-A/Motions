# Momo 小游戏与直播空间素材

这里放的是 [Momo](https://github.com/Vinnish-A/Momo) 游戏服务器读取的场景图、贴图和模型特效素材。以后新增或重做的小场景、关卡模型、纹理、布料、灯光参考，以及配套的授权文件，也都放在这里。能在浏览器里预览的程序化场景放进 `site/fixtures/`，对应的动作编排放进 `site/plans/`。

| 场景 | 当前几何、机位与状态（Momo 游戏源码） | 画面资料 |
| --- | --- | --- |
| 一二三木头人 | [游戏 3D 源码](https://github.com/Vinnish-A/Momo/blob/main/site/js/games/vr/muto3d.js)、[共用规则](https://github.com/Vinnish-A/Momo/blob/main/site/js/games/muto.js) | [角落图](img/games/vr/)、[房间与窗外裁图](img/room/)、[眼部贴图](img/eye/) |
| 专注力训练 | [3D 走廊与三关布局](https://github.com/Vinnish-A/Momo/blob/main/site/js/games/vr/focus3d.js) | [地板、墙、门、柜、窗的贴图](img/vr/focus/) |
| 丢手绢 | [3D 围坐、蜡烛和纸片角色](https://github.com/Vinnish-A/Momo/blob/main/site/js/games/vr/hanky3d.js)、[2D 版](https://github.com/Vinnish-A/Momo/blob/main/site/js/games/hanky.js) | [横竖版房间底图](img/games/) |
| 找不同、笔仙 | [找不同](https://github.com/Vinnish-A/Momo/blob/main/site/js/games/diff.js)、[笔仙纸面](https://github.com/Vinnish-A/Momo/blob/main/site/js/games/bixian.js) | [找不同底图与热区配置](img/games/) |
| 直播手机投屏短视频与占位图 | `Momo/site/js/phonecast.js` | [投屏封面与占位图](img/phone/)、[3D 规则怪谈短视频](video/phone/)、[生成脚本](../../tools/build_town_rule_3d.py) |
| 直播、回放和同桌 | [舞台与道具](https://github.com/Vinnish-A/Momo/tree/main/site/js/stage) | [房间底图、遮挡和层次标注](img/room/)、[伸手参考](img/vol/) |

木头人、专注力训练和丢手绢里可以走动的空间，都是 Three.js 代码生成的，所以表里列的 JS 文件就是当前几何的可编辑来源。重构时从这些代码里提取房间尺寸、碰撞体、出入口、每一轮的机位、灯光、角色锚点和道具交互，再移植成可以单独预览的 fixture。游戏服务器从本目录的 `img/` 提供场景、脸部和特效文件，现有的 URL 要保持不变。共享的合成素材另见[跳脸和护栏](img/scare/)、[越界手和发束](img/breach/)、[实时房间](img/real/)和[剧情场景](img/scene/)。

迁移过来的素材沿用原来的来源和许可，见 [Momo 素材署名](CREDITS-momo.md)。
