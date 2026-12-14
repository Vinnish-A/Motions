# Motions

在此仓库为 Momo v5 的角色、直播空间和小游戏编写及预览动作。环境配置、模组接口和回接步骤见 [README.md](README.md)。

- 新动作放在 `site/motions/`，在同目录的 `index.js` 注册唯一 ID。
- `site/stage/` 是上游运行时快照。编写普通动作时，将改动留在模组文件中，便于回接 Momo。
- 本仓库是 [Momo](https://github.com/Vinnish-A/Momo) 游戏素材的唯一来源。所有新增或修改的模型、建模工程、面部形态、动作、贴图和场景素材都在这里维护。角色资产放在 `site/models/`，小游戏场景及贴图放在 `assets/momo-games/`，测试场景放在 `site/fixtures/`，跨通道计划放在 `site/plans/`。
- 重构旧动作先看 [Momo 游戏里的现行代码](https://github.com/Vinnish-A/Momo/tree/main/v5/site/js/stage) 和 [动作差距](docs/momo-motion-gaps.md)。制作黑脸、脸部故障及高潮动作时参考 [演出编排](docs/momo-scare-orchestration.md)。
- 使用 `python tools/build.py` 生成 `dist/`。浏览器验证可用 `python tools/smoke.py`，它需要 Playwright 和 Chromium。查单个姿态可通过预览的 `motionLab` API 分步推进。
- 提交模组时注明从何种基础动作进入、占用哪些手或道具、哪些事件有时序要求，以及打断时如何处理。
