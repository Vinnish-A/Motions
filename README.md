# Motions

用于编写和检查 Wu 角色动作模组的独立工作台。仓库带有与 Wu v5 相同的占位 VRM、动作运行器、骨骼 IK、手指和道具逻辑，以及可直接播放的示例模组。浏览器会用本地文件渲染 Wu 的三维房间原型和 16:9 直播播放器。

## 拉取、构建、启动

需要 Git、Python 3.10+ 和支持 WebGL 2 / import maps 的现代浏览器。运行依赖随仓库提供。首次克隆后可以离线构建和预览。

```bash
git clone https://github.com/Vinnish-A/Motions.git
cd Motions
python tools/build.py
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

打开 [本地预览](http://127.0.0.1:8000/)。选择动作并播放，可切换直播镜头和斜上方检查视角、慢放、暂停、逐帧前进。事件栏显示实际触发的动作和道具事件。用 [暂停在起始帧的示例](http://127.0.0.1:8000/?clip=write_listen_briefly&paused=1) 可以直接进入逐帧检查。

构建将 `site/` 复制到静态产物目录 `dist/`，重新构建会替换旧产物。开发时可以把启动命令的 `--directory dist` 换成 `--directory site`，改文件后刷新浏览器即可。远程执行环境可以通过端口转发访问。Windows 上可将命令中的 `python` 换成 `py -3`。

| 路径 | 用途 |
| --- | --- |
| `site/motions/` | 动作模组，`index.js` 注册模组，`listen-briefly.js` 是示例 |
| `site/stage/` | Wu v5 的 `Performer`、VRM rig 和笔迹实现 |
| `site/scene.js`、`site/room.js` | 预览相机、三维房间、角色和道具坐标 |
| `site/player.js` | 直播框内的播放、静音和音量滑块，以及滑块的屏幕坐标 |
| `site/models/` | VRM 1.0 占位模型及许可 |
| `tools/` | 静态构建和无头浏览器测试 |

## 编写动作模组

1. 复制 [示例模组](site/motions/listen-briefly.js)，在 `site/motions/` 下创建文件，使用独立的小写下划线动作 ID。
2. 在 [注册表](site/motions/index.js) 中导入并加入 `modules`。刷新预览，在「动作模组」中选择它。
3. 从自然速度检查整体节奏，再用慢放和单帧看手的位置、视线、笔和道具接触。需要进入 Wu 时一并交付动作文件、ID、预期触发和结束条件。

### 动作接口

| 字段 | 用法 |
| --- | --- |
| `name`, `zh`, `group`, `hands` | ID、中文说明、分组、占用的手。手用 `L`、`R`、`both` 或 `none` |
| `layer` | `body` 驱动身体或手部，`head` 可叠在身体动作上。头部预览会同时运行写字 |
| `pen` | `need` 要求手中有笔，`free` 要求放下笔，`any` 接受当前状态。运行器会为身体动作执行所需交接 |
| `dur(rng, opts)` | 返回正数秒数。运行器可能对实际时长作小幅变化 |
| `run(c)` | 每帧从基础姿势上修改 `c.P`。用 `c.t`、`c.dur` 或归一进度 `c.u` 控制起势、保持、回落 |
| `end(c)` | 可选。结束和打断时都会调用，适合清理模组创建的状态 |

- 世界单位为米、Y 向上、+Z 朝直播镜头。姿势旋转用弧度，`c.P.L` 和 `c.P.R` 以角色左右手为准。读目标点时用 `c.look('camera' / 'window' / 'monitor')`、`c.nbPt(x, z, h)` 或 `c.head(x, y, z)`。
- 直接改 `c.P` 的身体、头部、手部或表情目标，让 rig 做平滑与 IK。已有片段可参考 [actions.js](site/stage/actions.js)，例如 `nod`、`wave_small` 和 `sip`。
- `c.env4(t0, t1, t2, t3)` 提供进入、保持、退出包络。`c.r(key, min, max)` 为当前动作实例记住随机值，`c.saved(key, fn)` 可记住初始姿势或目标。用 `c.emit(t, event, detail)` 或 `c.at(t, fn)` 在某一时刻触发一次。
- 写字片段使用 `write` 开头的 ID，运行器会在每次笔迹生成后用真实笔尖位置更新右手目标。用 `writeActive` 请求继续写，用 `writePause` 在片段内暂时停笔。示例里的 `motionCue` 是演示事件。
- 回接 Wu 时，将模组导入 `v5/site/js/stage/actions.js`，把元数据加入 `T`，并用 `def(name, { pen, dur, run, end })` 注册。按项目所需设置冷却、打断和可调用方，再用 `stage.play(name)` 验证。需要待机调度、对话候选或环境事件触发时，在 Wu 接入相应调用点。

预览采用 Wu 的坐标和动作运行器，场景采用简化灯光与几何。涉及故事调度、画面合成、具体房间遮挡或音效的模组需要在 Wu 场景中做最终联调。

## 探身拉音量（半成品）

在「动作模组」中选择 `volume_reach`，或在运行本地预览后[打开逐帧预览](http://127.0.0.1:8000/?clip=volume_reach&paused=1)。

动作从默认学习坐姿进入。运行器先放下右手的笔，再起身用左手撑桌，右手捏住滑块拉至满格，松手后坐回去。模组时钟在放笔结束后开始，约在第 2.18 秒捏住滑块，第 2.43 秒开始拖动，第 3.42 秒松手。事件栏依次显示 `grip`、`drag`、`release`。右手根据直播播放器的滑块坐标定位。正常结束时滑块停在 100%，中途打断会恢复动作前的音量值。音量控件操作的是预览数值。斜上方视角可以查看三维房间及手部路径，播放器控件在直播镜头显示。

默认坐姿已应用 Wu 的桌沿深度遮挡、衣服裁切和手掌接触高度修正。预览按实体桌面的后沿校准，正面和斜上方视角均适用。

## 无头验证

静态构建没有 Python 第三方依赖。下列依赖仅供希望自动化预览的执行环境使用。

```bash
python -m pip install playwright==1.58.0
python -m playwright install chromium
python tools/build.py
python tools/smoke.py
```

精简 Linux 镜像缺 Chromium 系统库时，可在具备系统安装权限的环境中运行 `python -m playwright install --with-deps chromium`。测试会临时启动本地 HTTP 服务，用 Chromium 软件渲染真实 VRM，检查示例、点头、喝水、翻页和窄屏布局。

浏览器也提供固定 60 Hz 的调试入口。打开首页，从控制台执行以下代码可读取中间姿态，或者在浏览器自动化中用同样的接口截图。

```js
const finished = motionLab.play('write_listen_briefly')
motionLab.step(72)
console.log(motionLab.state())
motionLab.step(160)
console.log(await finished)
```

`play()` 从暂停状态启动并返回完成 Promise。先调用 `step(n)` 再等待完成。`state()` 可读模拟时间、两层动作 ID、头部四元数、右手世界坐标和事件。需要重复同一初始条件时刷新页面，预览会从固定随机种子重新初始化。

## 来源

- `site/stage/` 的三个运行时文件取自 Wu 的 `7a2d0d0aab787115a4d8d9b8bd04884d9afb725c`，位于原仓库 `v5/site/js/stage/`。本仓库随后同步了手掌与桌面的接触修正，以及音量动作使用的捏握目标。
- 房间几何来自 Wu 的 `v5/dev/blockout.html`，侧桌按 Wu 直播背景的布局补齐。播放器图标来自 Wu 的 `v5/site/img/ui/icons.svg`。
- three.js r172 与 @pixiv/three-vrm 3.6.1 随仓库提供，分别保留 [three.js 许可](site/vendor/three/LICENSE) 和 [three-vrm 许可](site/vendor/three-vrm/LICENSE)。
- 占位模型为 pixiv 的 VRM1_Constraint_Twist_Sample，依 VRM Public License 1.0 再分发。详见 [模型许可](site/models/LICENSE-placeholder.md)。
