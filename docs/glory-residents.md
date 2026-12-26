# Ω 的四位常驻和持笔新人

在 Momo 的本地测试服务打开 `/motions/glory-residents.html`。面部、玄关、落座、束缚都能转向。“演一次”连续演住户挨掌和被捆。走动、奔跑和递笔展示持笔新人。在住处看四个住户用 `/motions/glory-room.html?id=cheese&view=threshold`，换成相应的角色 ID 即可。

## 素材

五个活人模型及[许可](../site/models/glory/LICENSE.md)放在 `site/models/glory/`。来源为 [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox/tree/0943055db6ec570bcef9f2c8b41c9e5467c808f9)，MIT。三楼原有的四个模型保留原状。IF 版从这些文件读取蒙皮、骨骼和衣服法线，重建活人皮肤、眼睛、衣料、头发和面部法线。穿戴件随头骨运动。

芝士、27、夜航根据正面参考照手工定比例。以原骨架约 64 毫米的眼距为基准，在眼球中点的局部坐标里调整鼻底、口裂、下巴、颊宽、眼睑和唇形。侧脸和被遮挡处是美术估计。小满按在校大学生设计，未使用真人参考。参考照片只供本地观察，未放入仓库，也未嵌入模型。重建脚本只保存比例参数，皮肤颜色和阴影在原 MIT 材质上调整，重建无需照片。

| ID | 身份 | 原模型 | 造型 |
| --- | --- | --- | --- |
| cheese | 芝士焗饭 | Male_Adult_06 | 红上衣，中分发，耳机，细框眼镜，脸颊往下收，嘴唇略饱满 |
| 27 | 27 | Male_Adult_20 | 连帽衫，卷发，深色圆框眼镜，短圆脸，下颌较宽 |
| xiaoman | 小满 | Female_Adult_09 | 长开衫，浅色圆领内搭，细圆框眼镜 |
| night | 夜航 | Male_Adult_08 | 浅蓝衬衫，深色眼镜，颧骨宽，眼裂窄，下巴收尖 |
| runner | 持笔新人 | Male_Adult_02 | 浅色毛衣，右手握住发光的旧笔 |

重建只需上述五人的 `Assets/Avatars/Adults/<模型名>/Textures/` 和新人的 `Export/Male_Adult_02.fbx`。每人使用 body_color、head_color、head_normal，有头发片的再加 opacity_color。新人还要 body_normal。用 Pillow 12.1.1、NumPy 2.4.4 和 FBX2glTF 0.9.7 验证过。转换 FBX 时原有材质槽可能报告缺失贴图，脚本随后会用指定的 TGA 重建全部贴图，缺失文件会报错。

```sh
python3 -B tools/build_glory_residents.py "$ROCKETBOX" --fbx2gltf "$FBX2GLTF" --out "$WORK/rebuilt"
for actor in cheese 27 xiaoman night runner
do
    cmp "site/models/glory/$actor.glb" "$WORK/rebuilt/$actor.glb" || exit 1
done
```

## 接入

- `await createGloryResident(id)` 返回 `root`、`setPose`、`play`、`sample`、`dispose`。脚下原点，正面朝 +Z，单位米。单人姿势有 `door`、`seat`、`bound`、`boundSeat`。`neutral` 为闭嘴、平视的造型预览姿势。住处封装的 `room.setResident('bound')` 负责把人放到椅子并切成 `boundSeat`。
- 从玄关站姿演 `await actor.play('slap', onEvent)`。动作 ID 为 `glory_resident_slap`，0.185 秒收到一次 `phase: 'impact'`，此帧播放声音。接着演 `await actor.play('bind', onEvent)`，ID 为 `glory_resident_bind`。两臂收拢后束带才沿衣袖出现。两段都在最后一帧完成。切换姿势或销毁对象会以 AbortError 中断未完的调用。逐帧检查用 `actor.sample(action, seconds)`。
- `await createGloryRunner()` 返回 `root`、`pen`、`update(time, speed, offering)`、`dispose`。时间单位秒，速度米每秒，递笔进度从 0 到 1。动作 ID 为 `glory_pen_runner`。宿主负责位置、朝向、是否交笔和交笔后的笔归属。
- 寞寞开场用 `glory_guard_pen`。桌前坐姿进场，左手护笔，右手保留原来的书写状态。0.86 秒发 shield，1.57 秒发 miss，2.70 秒发 wry_smile。全程不动笔筒和旧笔。
- 归位前用 `glory_final_slap`。桌前坐姿进场，不占手。0.28 秒收到 impact 后由宿主配重音与闪光。两个动作通过 `WW.action` 调用，事件均为 motionCue。取消会清除动作表情，不触发剩下的标记。

## 验收

在 Motions 根目录运行。截图另存到临时目录。造型验收依次看正面、65°、90°、背面。重点检查眼镜与鼻梁、耳侧头发、后颈接缝和小满的圆领。

`glory_residents.py` 用眼距消除整个人物的缩放，再从已蒙皮的头部采样鼻底、口裂和颏部。每处与定稿网格的差值应小于 3 毫米。这个误差衡量模型是否被意外改回基础脸型，不衡量参考照的还原精度。

`glory_residents.py` 验证桌面和窄屏、贴图、脚底、姿势切换、命中事件、取消后复位、带旋转的父节点和新人握笔距离。另测新人左食指在五个信箱锁位置和十个数字键上的误差，要求小于 10 毫米，其他四指离开键面至少 15 毫米。`glory_clips.py` 检查 15、30、60 FPS 下的动作事件、抓空距离、腕侧偏、旧笔状态和中断。

```sh
export MOMO_STATE="$(mktemp -d)"
python3 -B tools/build.py
python3 -B tools/smoke.py
python3 -B tools/glory_residents.py --out "$MOMO_STATE/cast"
python3 -B tools/glory_clips.py
python3 -B tools/glory_rooms.py --out "$MOMO_STATE/rooms" --rooms cheese 27 xiaoman night --views threshold desk
```
