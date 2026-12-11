# Motions

在此仓库为 Wu v5 角色编写和预览动作。环境配置、模组接口和回接步骤见 [README.md](README.md)。

- 新动作放在 `site/motions/`，在同目录的 `index.js` 注册唯一 ID。
- `site/stage/` 是上游运行时快照。编写普通动作时，将改动留在模组文件中，便于回接 Wu。
- 使用 `python tools/build.py` 生成 `dist/`。浏览器验证可用 `python tools/smoke.py`，它需要 Playwright 和 Chromium。查单个姿态可通过预览的 `motionLab` API 分步推进。
- 提交模组时注明从何种基础动作进入、占用哪些手或道具、哪些事件有时序要求，以及打断时如何处理。
