# 寞寞 Momo：角色改模素材（第三方原始参考资产）

本目录用于建模与动作测试的**离线供体素材**，不替换 `site/models/placeholder.vrm`，也不修改当前动作、骨骼或渲染逻辑。

## 已归档：三款真实 VRM 模型

| 供体 | 原始文件大小 | 优先利用方向 |
|---|---:|---|
| [Perfect Sync 女性模型（hinzka）](https://github.com/hinzka/52blendshapes-for-VRoid-face/tree/756f5abab7d2295ad5b5dbc2cd86972c388c48d2) | 23,297,820 B | 52 个面部形态及辅助形态；眼睑、眉毛、嘴角与微表情移植参考 |
| [Sendagaya Shino](https://github.com/madjin/vrm-samples/blob/e16eb187100149a315ad92c3c9968f1d5baa6c7d/vroid/beta/Sendagaya_Shino.vrm) | 15,074,328 B | 发束、发尾、头发骨骼与材质参考 |
| [HairSample_Female](https://github.com/madjin/vrm-samples/blob/e16eb187100149a315ad92c3c9968f1d5baa6c7d/vroid/beta/HairSample_Female.vrm) | 17,518,216 B | 头发结构、物理参数与贴图参考 |

原始 VRM 下载字节完整保存在 `parts/` 下（29 个原始二进制分片）。因整文件上传失败，采用分片保存；这些文件并非 LFS 指针或下载占位符。用标准库 Python 3 离线重组，无需登录或再次下载。

在 Motions 仓库根目录执行：

```bash
python tools/assemble_momo_assets.py
python tools/assemble_momo_assets.py --verify-only
```

重组结果在 `assets/momo/assembled/`；可直接用 Blender 的相应 VRM 导入器打开。只需某个供体时：

```bash
python tools/assemble_momo_assets.py --model perfect-sync-female
```

脚本逐片检查大小和 Git blob SHA-1，再校验合并后完整文件的上游 Git blob SHA-1、文件长度及 GLB 2.0 头。生成文件已被本目录的 .gitignore 排除，避免重复提交。

## 来源与授权

- **hinzka / 52blendshapes-for-VRoid-face**：详见[固定版本 README 中的使用条款](https://github.com/hinzka/52blendshapes-for-VRoid-face/blob/756f5abab7d2295ad5b5dbc2cd86972c388c48d2/README.md)。作者允许个人、商业使用、修改、形态复制及再分发；第三方权利和所用软件/服务条款仍适用。该授权不是 CC0，不应改称 CC0。使用原始模型元数据，不自动改写授权。
- **pixiv / VRoid Project**：两款 beta 官方样例经 madjin 的固定 Git 版本取得。[Sendagaya Shino 官方授权](https://vroid.pixiv.help/hc/en-us/articles/360013482714-Sendagaya-Shino)及[官方样例授权清单](https://vroid.pixiv.help/hc/en-us/articles/4402614652569)说明对应样例为 CC0；[镜像说明](https://github.com/madjin/vrm-samples/blob/e16eb187100149a315ad92c3c9968f1d5baa6c7d/README.md)。本目录未将其他 AvatarSample 或整站素材视为 CC0。
- 精确来源路径、固定提交、原始大小、Git blob 哈希和分片列表见 `manifest.json`。各供体版权及授权保持独立，不因进入 Motions 而被统一重授权。正式发布时仍应审查被移植的具体部件及恐怖表现条款。

## 待获取：BOOTH 免费资源

以下页面可公开查看，但实际下载入口跳转登录，本次未取得任何原始文件。不要把下列链接或状态误认为已下载。

| 素材 | 下载页面 | 计划用途与授权边界 |
|---|---|---|
| Ao Casual Fashion | https://booth.pm/en/items/5658696 | 免费 VRM 和衣服、裤子、鞋袜 custom items；完整可编辑 .vroid 付费且原文件再分发受限。作者允许部件移植和改造后再分发，需阅读完整条款。 |
| Pris | https://booth.pm/en/items/1257996 | 眼睛、头发 PNG / PSD，页面标注 CC0。 |
| Stacey | https://booth.pm/en/items/3932403 | CC0Material.zip，衣物阴影与褶皱素材；展示人物不在授权范围。 |
| beta Hair | https://booth.pm/en/items/8172214 | beta_Hair.zip，CC0 分层头发贴图和预设。 |

登录 BOOTH 后正常下载免费素材；无需购买付费源模型。拿到文件后先核查随附许可、具体资源及实际再分发范围，再归档到相应子目录。未授权的原始付费工程文件只在本地工作目录使用。

## 改模目标与后续

保留寞寞 156cm、暖棕长发、奶白短袖、炭灰短裤及生活化大学生气质。优先精细化眼型、栗棕到琥珀色虹膜、独立高光、上下眼睑、左右眼球、瞳孔和眨眼，确保正常/凝视/异常可逐步切换；其次细化发束、布料和手部。

供体尚未在 VRoid Studio、Blender 或 Motions 浏览器预览中测试兼容性。尤其不要直接将 Perfect Sync 的 blendshape 按顶点索引复制到拓扑不同的模型；先确认拓扑、骨骼、权重、材质及 VRM 版本，必要时重建或重映射形态。
