# Motions

这个仓库为 Momo 编写和预览动作，范围包括角色、直播空间和小游戏。环境配置、模组接口和接回 Momo 的步骤见 [README.md](README.md)。

- 和 Momo 一起开发时，先看主仓的 `docs/development.md`。各仓的分工是：角色的身体、编舞、动作时序和道具接触由 Motions 实现；剧情条件归 Monet，自然语言匹配归 Mogents，镜头、声音和页面调度归 Momo。
- 直播间的 35 个剧情片段、它们的别名和 Ib 定格钩子，都由 `site/motions/live-room-suite.js` 接入。笔筒只用 `site/fixtures/pen-holder-prop.js` 里的 `PenHolderProp`。
- 新动作写在 `site/motions/`，并在同目录的 `index.js` 里注册一个不重复的 ID。
- `site/stage/` 是共享运行时，Momo 直接加载它。普通动作写在各自的模组里；如果要改共享骨架或执行器，就要同时在预览页和直播间里验证。
- 本仓库是 [Momo](https://github.com/Vinnish-A/Momo) 游戏素材的唯一来源，所有新增或修改的模型、建模工程、面部形态、动作、贴图和场景素材都在这里维护。角色资产放在 `site/models/`，小游戏的场景和贴图放在 `assets/momo-games/`，测试场景放在 `site/fixtures/`，跨通道的计划放在 `site/plans/`。
- 重构旧动作之前，先看 [Momo 游戏里的现行代码](https://github.com/Vinnish-A/Momo/tree/main/site/js/stage)和[动作差距](docs/momo-motion-gaps.md)。做黑脸、脸部故障和高潮动作时，参考[演出编排](docs/momo-scare-orchestration.md)。
- 用 `python tools/build.py` 生成 `dist/`。浏览器验证可以运行 `python tools/smoke.py`，它需要 Playwright 和 Chromium。要检查单个姿态，可以用预览页的 `motionLab` API 一步一步推进。
- 提交模组时写清楚四件事：它从哪个基础动作进入，占用哪只手或哪件道具，哪些事件对时序有要求，以及被打断时怎么处理。
- 新动作外包给网页端的 Gemini，规范见 [docs/outsourcing.md](docs/outsourcing.md)：一次只交一个动作，只改 `site/motions/` 里的单个文件和 `index.js`，不碰 Momo 主仓和共享运行时；每个动作都要在 Motions 里独立渲染并验收后才收。
