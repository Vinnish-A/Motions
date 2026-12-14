# Momo 小游戏与直播空间素材

这里是 [Momo](https://github.com/Vinnish-A/Momo) 游戏服务器读取的场景图、贴图与模型特效素材。未来新增或重制的小场景、关卡模型、纹理、布料、灯光参考及配套授权也放在这里。能在浏览器中预览的程序化场景放入 `site/fixtures/`，相应的动作编排放入 `site/plans/`。

| 场景 | 当前几何、机位与状态（Momo 游戏源码） | 画面资料 |
| --- | --- | --- |
| 一二三木头人 | [游戏 3D 源码](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/games/vr/muto3d.js)、[共用规则](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/games/muto.js) | [角落图](img/games/vr/)、[房间与窗外裁图](img/room/)、[眼部贴图](img/eye/) |
| 专注力训练 | [3D 走廊与三关布局](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/games/vr/focus3d.js) | [地板、墙、门、柜、窗的贴图](img/vr/focus/) |
| 丢手绢 | [3D 围坐、蜡烛和纸片角色](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/games/vr/hanky3d.js)、[2D 版](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/games/hanky.js) | [横竖版房间底图](img/games/) |
| 找不同、笔仙 | [找不同](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/games/diff.js)、[笔仙纸面](https://github.com/Vinnish-A/Momo/blob/main/v5/site/js/games/bixian.js) | [找不同底图与热区配置](img/games/) |
| 直播手机投屏短视频与占位图 | `Momo/v5/site/js/phonecast.js` | [投屏封面与占位图](img/phone/)、[3D 规则怪谈短视频](video/phone/)、[生成脚本](../../tools/build_town_rule_3d.py) |
| 直播、回放和同桌 | [舞台与道具](https://github.com/Vinnish-A/Momo/tree/main/v5/site/js/stage) | [房间底图、遮挡和层次标注](img/room/)、[伸手参考](img/vol/) |

木头人、专注力和丢手绢的可走空间由 Three.js 代码生成，表内 JS 就是当前几何的可编辑来源。重构时从中提取房间尺寸、碰撞体、出入口、各轮机位、灯光、角色锚点和道具交互，再移植到可独立预览的 fixture。游戏服务器从本目录的 `img/` 提供场景、脸部和特效文件，保留现有 URL。共享合成素材另见 [跳脸和护栏](img/scare/)、[越界手和发束](img/breach/)、[实时房间](img/real/)与[剧情场景](img/scene/)。

迁移素材沿用原始来源与许可，见 [Momo v5 素材署名](CREDITS-momo-v5.md)。

