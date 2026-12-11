# Momo v5 旧动作与场景

这份快照取自 Momo 工作树，基线为 `8f670ec`，包含当时尚未提交的动作与小游戏改动。它供后续重构对照。当前游戏继续用原来的程序化动作跑新 VRM，待 Motions 模组逐项验收后再切换。

| 内容 | 归档位置 |
| --- | --- |
| 旧占位模型、预览、授权和工作贴图 | [模型](momo-v5/site/models/)、[工作贴图与预览](momo-v5/art/model/) |
| 动作清单、关键帧、表情和调度器 | [actions.js](momo-v5/site/js/stage/actions.js) |
| 骨架、眼神、面部、手部 IK 与道具接触 | [rig.js](momo-v5/site/js/stage/rig.js) |
| 直播舞台、窗雨、纸笔、笔筒、手机、越界动作 | [stage 目录](momo-v5/site/js/stage/) |
| 高潮、静音伸手、房间异常 | [climax.js](momo-v5/site/js/climax.js)、[volume.js](momo-v5/site/js/volume.js)、[atmos.js](momo-v5/site/js/atmos.js) |
| 木头人、专注力、丢手绢的 3D 几何、机位、角色姿势和灯光 | [games/vr](momo-v5/site/js/games/vr/) |
| 小游戏的 2D 版本、找不同、笔仙及共用规则 | [games](momo-v5/site/js/games/) |

程序化场景保留原 JS 和原有相对路径。场景图与材质见 [素材接入说明](../assets/momo-games/README.md)。该快照依赖 Momo 的网页加载、音效和游戏壳，在工作台中重构时按 [动作差距](../docs/momo-motion-gaps.md) 提取所需部分。
