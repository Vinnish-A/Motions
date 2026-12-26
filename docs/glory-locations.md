# Ω 的住处、楼道与常驻造型

本页对应主仓 [glory.md](../../glory.md) 中的门外追索和第 0 天。人物的来源、骨架与动作事件见[四位常驻和持笔新人](glory-residents.md)。所有场景使用本地 Three.js。画面、输入、声音和推进时机归 Momo，下面的模块只交付物体、视点和姿势。

## 开场从椅背看主卧

`site/fixtures/glory-opening/room.js` 的 `createOpeningRoom({scene,renderer,stage})` 用同一个 `buildRoom(stage.cfg.desk)` 和 `addDesk` 搭建直播间。反向镜头会看到原先摄影机背后的墙、床、书柜和主显示器。开场实例单独给桌沿和椅背倒角，将台灯移到另一边，让侧面的脸和笔筒可以同时入镜。共享的房间文件和直播间烘焙图保持原样。

- 首帧前等 `bedroom.ready`，让接触阴影贴图加载完。主屏中心在 (−0.18, 1.319, 0.638)，朝 −Z，显示区 576 × 324 毫米。
- `bedroom.setScreen(texture)` 借用一张 1024 × 576 的 sRGB 画布纹理，保留默认上下方向。`bedroom.paintFeed(ctx)` 从直播机位取当前场景的一帧，绘入画布左上角 (16, 66) 起的 664 × 374 像素区域。渲染这一路时隐藏主屏和鬼手，结束后恢复显示与视口。宿主再标记纹理已更新，绘制第一人称画面。
- 释放房间用 `bedroom.dispose()`。画布纹理和演员由宿主另行释放。此处只测房间和实时取景。完整开场时序、手和旧笔接触由总装测试覆盖。

## 看一眼每处现场

在本地测试服务打开下列相对地址。独立检查脚本会自己开临时回环端口，不需要启动常用服务。

| 地址 | 应当看见的东西 |
| --- | --- |
| `/motions/glory-room.html?id=cheese&view=room` | 家里的电视柜和沙发，喝空的罐子，旧餐盒，窗边的游戏电脑。今晚那份外卖还没有拿 |
| `/motions/glory-room.html?id=xiaoman&view=desk` | 台灯、翻开的本子、手机、挤满桌面和地面的复习资料 |
| `/motions/glory-room.html?id=27&view=room` | 两张床、两台电脑，另一个座位空着。27 桌前挂着自己收集的直播截帧 |
| `/motions/glory-room.html?id=night&view=room` | 值夜班用的背心、对讲机、桌扇、铁柜和收好的被子 |
| `/motions/glory-room.html?id=night&view=chain&open=.11&chain=0` | 从门缝能看清仍挂在门框上的门链 |
| `/motions/glory-room.html?id=newcomer&view=hall&impact=1` | 新人门外。门只受震动，没有可进入的房间 |
| `/motions/glory-hall.html?floor=3&x=0&door=14&target=door&open=.8` | 朝向 314，门内有灯，门扇向里开 |
| `/motions/glory-hall.html?floor=1&x=-1.81&target=mail&open=1` | 一楼信报箱，打开的小门后面能看见钥匙 |
| `/motions/glory-hall.html?floor=4&x=2&target=cross` | 水房后侧横道，左手挂毛巾，右手一排水龙头，走到尽头左转可回走廊 |

房间预览可加 `&actor=off` 单独看布景。没有三维人物时也要先把环境材质载入。没有任何预览参数会写入游戏会话。

## 住处接口

`site/fixtures/glory-room.js` 导出 `createGloryRoom`。米制，Y 向上，房门中心投到地面是原点，面向房间为 −Z。灯光按 `ACESFilmicToneMapping` 和开启实时阴影验收。

```js
const room = await createGloryRoom('night', { resident: true, aspect: width / height });
room.setDoor({ open: .11, chain: 0 });
room.setView('chain');
renderer.render(room.scene, room.camera);
```

- `room.setDoor({open,chain,impact})` 三个量都取 0 至 1。开门量控制铰链，摘链量为 1 时夜航的门才可完全打开。冲击只改变当前帧，宿主按真实拍门操作给下一帧的值。
- `room.setView(name)` 可取 `hall`、`threshold`、`room`、`desk`。只有夜航多一个 `chain`。新人只允许 `hall`，即便传入 `resident:true` 也不会请求角色模型。
- `room.resize(width / height)` 在尺寸变化时按当前相机位置重新构图，横竖屏切换不重置门和人物。
- `room.setResident('door')` 用站姿。宿主通过自己的动作调度等待 `room.hit(onEvent)` 和 `room.bind(onEvent)`，收到命中事件再配声。随后 `room.setResident('bound')` 切到坐姿。普通坐姿用 `seat`，人不在时用 `away`。
- 关页后的电脑保留本人的桌面。重新登录的画面由宿主交给 `room.showFeed(canvasOrImage)`，输入为已绘制的画布或已解码图像。模块复用纹理，释放时保留外部输入。也可以用 `room.setScreen(texture)` 借用外部纹理，纹理由调用者释放。
- `room.dispose()` 停止尚未完成的角色演出，释放场景、角色和纹理。宿主仍要取消自己的监听和渲染循环。

## 一层楼的坐标

`site/fixtures/glory-hall.js` 导出 `createGloryHall`。执行 `const hall = await createGloryHall()` 后，使用 `hall.scene` 配合调用方相机。这里只处理 IF 线的 18 门布局，不改主线楼体。

| 调用 | 约定 |
| --- | --- |
| `setFloor(i)` | 1 至 6。当前地面 Y=0，东西端 X=±18，楼梯半层高差 1.449 米。门 01 至 09 位于 Z=−1.5，10 至 18 在 Z=+1.5。每侧 X 从 −16 到 +16，间隔 4 米 |
| `setLights({x,blackout,door})` | 当前步行位置、熄灯状态和另一处有动静的门号。无其他声源时 door 为 0 |
| `setDoor(number,open)` | 当前楼层的局部门号与开门量。门牌随门一起动 |
| `setMailbox(open)`、`mailGrip()` | 位置在一楼 X=−2 的信报箱。后者返回小门锁芯外沿的世界坐标，供持笔者左手跟随 |
| `setKeypad(index)` | 一楼 X=−6，Y=1.32 的密码盘。0 至 9 点亮对应键，−1 熄灭 |
| `dispose()` | 释放几何体、材质、贴图和灯光。外部加入的角色先单独移出 |

楼梯口之外的普通房间只做开门视野能看到的深度。每层的水房可以穿行。两个入口在 X=2 和 6，宽 1.4 米，从 Z=1.5 走到 Z=3.15 即可转弯。水池前沿在 Z=5.1，中间 15 号房的隔墙阻断两个入口之间的视线。碰撞和布景共用 `site/fixtures/glory/washroom.mjs` 的 `WASHROOM` 和 `washroomRects()`，返回净边界，宿主再扣肩宽。换层、命中、判定钥匙与门牌真值均交给宿主。

## 资源与重建

- 墙面、地板、金属与桌面复用 `assets/momo-games/img/games/pbr` 和 `takeout` 中已有的素材，来源见 [PBR 记录](../assets/momo-games/img/games/pbr/CREDITS.md)。宿主提供 `/img/games/pbr/`、`/img/games/takeout/` 及 `/img/thumbs/` 静态路由。27 墙上的图只引用主仓已有的 d1000、d1019、d1024、d1029。
- 住处由 `site/fixtures/glory/` 的 `flat.js`、`homes.js`、`furniture.js` 和 `dressing.js` 生成。楼梯、灯和门见 `corridor.js`，瓷砖、水槽和管道见 `sluice.js`。公共建模与批处理见 `build.js`。静态面的第二套 UV 由 `occlusion.js` 排布。灯、人物、门和屏幕保持独立。
- 房间静态环境遮蔽保存在 `site/models/glory/ao/`。脚本直接读取浏览器里的同一份布景，用 Embree 从每个采样点向半球发射 128 条射线，计算边角、椅脚、书堆接触处和家具下方的遮蔽。变更静态几何后重烘对应住处。灯色、角色外观、门角度改变不需要重烘。脚本需要主仓和 Motions 同级布局、Playwright Chromium、NumPy、Pillow。重烘另需 embreex 4.4.0.post1。
- `hair.js` 从中立姿势头网格取样，按眼球中点建立毫米坐标，先贴合颅形，再沿造型曲线加不同截面的发束和碎发。`wardrobe.js` 负责眼镜的鼻托、铰链、镜腿、镜片和芝士耳机，绑定到头骨。原始参考照只用于人工观察。侧面、头顶和后脑没有照片的部分按造型推断，网格不含照片。

## 在 Motions 目录复查

```sh
export MOMO_STATE="$(mktemp -d)"
python3 -B tools/bake_glory_rooms.py --check
python3 -B tools/bake_glory_rooms.py --check --rooms opening
python3 -B tools/glory_bedroom.py --out "$MOMO_STATE/bedroom"
python3 -B tools/glory_rooms.py --out "$MOMO_STATE/rooms"
python3 -B tools/glory_rooms.py --width 390 --height 844 --out "$MOMO_STATE/phone"
python3 -B tools/glory_hall.py --out "$MOMO_STATE/hall"
python3 -B tools/glory_heads.py --out "$MOMO_STATE/heads"
```

只改了芝士家的静态几何，可运行 `python3 -B tools/bake_glory_rooms.py --rooms cheese`，再重新校验。默认检查全部四人。单独重烘开场主卧用 `python3 -B tools/bake_glory_rooms.py --rooms opening`。几何或图块布局发生变化时，校验会指出应重烘的文件。

检查画面亮度和范围的同时，人工看窗帘与桌沿是否相交、门链是否能从门缝看清、人物脚底和椅子是否落地、画面到底有没有进到电脑里。楼道测试覆盖六层 108 个门位及打开方向、信报箱锁轨迹、熄灯前后和各层物件切换。每层在离地 10、86、157 厘米处用射线实测水房两处入口和后侧横道畅通，以及中间隔墙确实挡住视线。另从入口、横道和出口拍图。造型测试覆盖四人正面、45°、侧面、后脑、站立、命中后和落座，检查眼镜对双眼的定位、头发与眼镜相对头骨的漂移。
