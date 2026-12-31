# 死亡房间与鬼壳的手

## 房间老化层

在 Motions 仓运行 `python3 -B tools/room_bake/bake.py death`。这条命令只重烘焙 `weather.webp`，使用 `site/room.js`、原直播机位和 `addDesk`。静态老化层 1920 × 1080，按每个网格的深度遮挡。室外雨、屏幕和纸上笔迹仍由直播舞台驱动。常规直播、回放和缩略图沿用原烘焙。

- [Rough Plaster Broken](https://polyhaven.com/a/rough_plaster_broken) 的 1K 漫反射、OpenGL 法线、高度图，用于同一块后墙。按灰泥表面高度差做剥落边缘的暗部，用法线确定受光面。
- [Worn Mossy Plasterwall](https://polyhaven.com/a/worn_mossy_plasterwall) 的 1K 漫反射控制墙根、窗下和窗框边缘的霉斑。四张源图取自 Poly Haven，遵循 [CC0 1.0](https://polyhaven.com/license)，2026-12-31 转为 WebP 留在 `tools/room_bake/decay/`。
- 木桌与窗帘分别取用项目现有的 `wood_table_worn_diff.jpg` 和 `denim_fabric_diff.jpg`。纸页边缘的水线、书口积灰、灯罩烟尘按各物体的 UV 计算。墙面图只用于后墙。所有取样都在烘焙时完成，游戏内不向素材站请求资源。
- 仅在老化层烘焙期间，沿帘脚原有褶皱生成散线。书脊与标签绕书底同一点偏斜，个别书口露出散页。笔记本的两个外角各做四层受潮纸页，中部仍给写字的笔尖留出平面。切回时这些变化与老化层一起消失。

## 独立遗体外观

颈侧两条肌腱、领口凸起的罗纹与接缝按身体绑定位置明暗分开，领下仍保留污渍向下渗出的痕迹。

`body.js` 使用[直播角色](../momo-aloof.vrm)的绑定姿势和实时关节，来源见[角色记录](../pursuer/SOURCES.md)。沿用她本人左眼混浊、右颊缺损、左臂受损的方向。眼白、虹膜和口腔取自原配角色，眼睑与下颌的形变固定在遗体几何中。头骨带动眼口，普通演员的眼动和眨眼不会透进来。手臂在肘腕之间收细，保留三指接触面。杯内干痕统一按杯底坐标定位。切回时恢复原几何、材质、可见状态和液面高度。正常主播的几何和追逐动作均未改动。

[遗体头发](hair.js)复用[追逐发束](../pursuer/hair.js)的分束、稀疏处理和碎发蒙皮。按死亡房间机位收窄刘海与胸前发束，两边错开长度。发夹对侧的刘海和发底共用局部脱发范围，底下露出原角色头皮，保留细发和断茬。油湿反光取决于发片的走向和朝向灯光的角度。使用原有几何和程序材质，无新增外部素材。

左臂和追逐模型共用 [elbow.js](../pursuer/elbow.js) 的缺口、三束组织和伤处材质。追逐版由被动前臂控制，桌前遗体绑定直播骨架的左上臂和前臂，保留压纸姿势。眼睛共用 [iris.js](../pursuer/iris.js) 的虹膜纤维、瞳孔和单侧浑浊处理。死亡房间的两眼固定在头骨下，保留不同的开度和朝向。

第四幕截笔沿用[追逐模型的左手](../pursuer/SOURCES.md)，由 [pen_grip.js](../../motions/pen_grip.js) 驱动指骨。

在 Momo 根目录用 `python3 -B tools/test/death_room_test.py /tmp/momo-shot` 检查实际直播舞台的姿势、恢复和五指握点。
