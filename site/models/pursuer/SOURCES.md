# 寞寞 · 原配角色试装

正式追逐、抓获特写、动作预览和试装页共用这个装配。直播间和真门背影单独加载。首轮拼装已退回，旧版头模、贴图和离线捏脸工具退出构建。

## 来源和运行

唯一的人物输入是项目现有的 [momo-aloof.vrm](../momo-aloof.vrm)，SHA-256 为 `ff2a55a0d57f7371f7c722162951379f2358b850ea484a38f845d15881106675`。pixiv Inc.，2022，VRM1_Constraint_Twist_Sample 1.0.1 的精修派生版。沿用文件中 [VRM 1.0 使用条件](https://vrm.dev/licenses/1.0/)，允许修改和再分发。历史供体及授权核对范围见主仓 docs/wraith/binding.md。原文件只读，直播间共用的 rig.js 不变。

在 Motions 根目录运行 `python3 -B tools/build.py`。主仓的 `/preview/pursuer/` 直接读取 Motions 的 site 目录。GLTFLoader 一次载入原配人物。无需烘焙头模或联网获取角色。原版对照复用同一文件的原始几何、贴图和蒙皮，镜像试装姿势。对照不模拟直播间灯光、描边和辅助骨约束。

## 装配

- 米制 T 姿，+X 是人物左手。wardrobe.js 先求原版绑定姿态下的位置，再按骨名映射到追逐骨架。保留完整 Body 头皮、颈部、耳朵和 Face 接缝。head.js 直接使用原有面部、眼白、虹膜、眼线、眉毛、嘴和表情形变，停用贴在虹膜前的固定高光。角膜反光由追逐材质和灯光产生。两眼开度、左眼浑浊、皮肤和衣物的污迹均为试装选择。原型是风格化人物，眼睑和鼻翼不具备写实近景所需的厚度。
- hair.js 保留 Hair、HairBack、发夹和 12 条发链，保留原发根位置、蒙皮与逆绑定矩阵。elbow.js 局部替换左肘两条截面之间的网格。试装沿用先前的肩袖和裸足处理。左肘保留偏内侧的宽片，外侧另有三束残连。右前臂、膝胫和大腿的浅伤由材质表现颜色、凹凸与湿度，不改变四肢轮廓。
- 12 月 29 日按用户反馈保留原配试装。abdomen.js 沿原短袖前襟 18 点外圈替换局部 40 个三角面，用原面片插值 UV、深度和骨骼权重。开口 144 对边缘点共用位置和权重，内侧有凹陷和暗黄、灰绿的外露组织。褶皱随衣身蒙皮，未加独立软体模拟。预览切“腹部”可旋转、换光或看灰模。
- [被动前臂](../../motions/pursuer-arm.js) 在主体姿势确定后求解，每实例单独保存摆速。大臂主动，肘下随动，不抓握。根位置突变清除历史。[诊断姿势](../../motions/pursuer-study.js) 只在预览和测试调用。抬臂只占左上臂，右手放松。急停中断主姿势，发梢和小臂继续摆动，无游戏接触音。实际动作接触由 pursuer-contacts.js 从最终姿势采样。
- 12 月 29 日腿和头发修订。双腿沿原模型的横截面中心收细，大腿中段宽度约减 15%，小腿肚约减 12%，膝盖约减 4%，脚踝和裤腰逐渐过渡到原尺寸。伤痕沿用收细前的皮肤坐标，脚底高度、骨长、嘴部和表情不变。
- 长发只在追逐装配上降低反光和饱和度。保留原配发根、发卡、分缝和 12 条发链，调整胸前及背后发束下段，错开发梢长度。碎发使用相邻发片的蒙皮，脸侧的几缕随头移动。干枯、黏连和积灰属于本版美术处理。

## 处决变脸

[grimace.js](grimace.js) 在右颊切口完成后，按原配 VRM 的绑姿位置建立 `Momo_Grimace` 相对形态及法线差。眼线、眼睑、虹膜、口腔和皮肤使用同一形态开关。只在楼内抓获最后的 0.15 秒及对应特写预览启用。未修改 VRM 文件，也没有新增人物素材。

## 小跑动捕

[Open Motion Project](https://accad.osu.edu/research/motion-lab/mocap-system-and-data)，ACCAD/The Ohio State University，按 [CC BY 3.0 Unported](https://creativecommons.org/licenses/by/3.0/) 授权。使用 [Female 1 BVH](https://accad.osu.edu/sites/accad.osu.edu/files/Female1_bvh.zip) 中的 `Female1_C05_WalkToRun.bvh`。来源标记为女性，未注明表演者年龄。

取第 127 到 152 帧（从 0 起算），以左、右、左三次着地对齐相位，去掉根位移，循环滤波，换算成米和弧度。髋、肩、肘、腕、踝等通道保存在 [wraith-run-data.js](../../motions/wraith-run-data.js)。运行时按游戏实际移动距离采样，缩短步幅和横摆，重新解算足底与手臂。左前臂继续被动下垂。侧身与折返由路径驱动。

在 Motions 根目录使用装有 NumPy 和 SciPy 的 Python 3.10 以上版本重建。命令为 `python3 -B tools/bake_wraith_run.py /path/to/Female1_bvh.zip`。生成脚本校验原包摘要。游戏只加载随包的采样数据。

## 楼梯和扑抓试做

上行参考 [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) 的 83_31，观察到前足接重以后髋继续上升、支撑膝逐渐伸直。上下行使用项目自己的踏面和骨架解算，没有打包 CMU 原始轨道。The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

扑抓采样来自 [Open Motion Project](https://accad.osu.edu/research/motion-lab/mocap-system-and-data)，ACCAD/The Ohio State University，按 [CC BY 3.0 Unported](https://creativecommons.org/licenses/by/3.0/) 授权。使用上节 Female 1 原包。对 BVH 依层级做正向运动学，将水平前向对齐第 22 至 48 帧髋位移，取 Female1_C27_CrouchToRun1 第 29 至 38 帧右手相对右肩的竖向、前向距离。另取 Female1_C21_RunToPickUpBox 第 44 至 62 帧每隔三帧的髋高。均从零计帧，以厘米取整。将腕部上抄和重心前冲分别缩时、调幅，叠加角色自身的肩、肘、手指和目标跟踪。两段原片是蹲姿起跑与跑动拾物，没有现成的抓腕动作。

## 局部脱发与颈腿腐化试装

沿用同一份 VRM、头颈接缝和发链，未增加外部贴图。按发束编号收窄人物左侧的头发，移除盖在太阳穴上的局部深色发底，在原头皮上表现发茬与色斑。保留栗色长发、双侧前束、分缝和发卡。颈部、膝盖和小腿在绑定空间着色，沿用原追逐版的腿部截面。分开检查未移动的面部接缝和有意收窄的发片。该试装没有改动直播间和房间里的原版人物。

整体发量试装沿用 38 束原配头发。按每一排的截面中心收窄，刘海幅度最小，胸前次之，后发最大。原本稀疏的部分再按剩余宽度减轻处理。长发从耳下逐渐变细，贴头的一段保持原宽，发尾留出高低不一的空隙。头皮、分缝、发卡和蒙皮不变。

## 轻步试装

沿用上文 ACCAD C05 的步相与肢体轨迹，源数据未注明演员年龄。参考吉邉尚希[走る女の子](https://www.clipstudio.net/oekaki/archives/151955)的落地、蓄力、换脚和松握示范，在原骨架上调整站姿、双脚间距、屈肘和肩胯倾角。Game Asset Studio 的 [Satomi](https://www.gameassetstudio.com/ja/asset/asset_0009) 与 [Honoka](https://www.gameassetstudio.com/ja/asset/asset_0007) 是候选角色包，本试装未导入其模型或动作。

## 肩肘、急停、转身与暗眼试装

[Poly Molly · High-school student (girl)](https://polymolly.dev/characters/student-jp-f) 的 Basic GLB，按 [Poly Molly Free License 1.2](https://polymolly.dev/license) 在作品中改绑。下载文件 SHA-256 为 `313aaa1cb3373d2f98139360827a8b36da9ec0307f02583e29d3fcc676ba6c39`。在 Motions 根目录用 `python3 -B tools/bake_wraith_arms.py /path/to/student.glb` 生成 walkKeys 和 runKeys，需 NumPy 和 SciPy。源文件留在本地，不作为素材包分发。

源 Walk 与 Run 是作者制作的程序动画。按每周期 16 个等距步相采样，取左右上臂、右前臂、上臂提前量、髋部升降、左踝抬升和肩线转角。右脚沿用相隔半周期的收跟轨迹。髋高和收跟按本模型腿长调幅，小跑保留上文 ACCAD 的基础步相和支撑约束。另对照 [CLIP STUDIO 走る002](https://assets.clip-studio.com/ja-jp/detail?id=1693664) 和吉邉尚希的走る女の子检查收脚和松握，仅作视觉参考。

左大臂跟步，肘下继续被动。急停从当下的快走或小跑进入，以当前脚位收步。转身让肩胸先转，外侧手臂随后收回。两者均不持物，重启沿用实际脚位。近扑、贴耳、失衡撑地和瞬移打断另走原状态。眼球沿用项目原模型，降低角膜镜面反光，眼白与浊眼分别压暗。

## 2026-12-30 · 跳步、背手与伸手要笔

沿用 `8a0281b` 的追逐者和上面的走跑数据。这次只在原骨架上编动作。新参考不打包，不换模型、衣服或左肘约束。左右按角色本人看。

| 参考 | 取样和用法 |
| --- | --- |
| CMU [104_14 HappyStartWalk](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/104/104_14.bvh)、[104_11](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/104/104_11.bvh) | 去掉 T 姿，120 Hz 从第 0 帧起计。104_14 第 320、380、410 帧依次左脚、左脚、右脚着地。取同脚起落与换边约 2∶1 的长短拍。保留 104_11 的先屈肘后到髋顶，降低抬腿幅度。 |
| [XSTAGE 俏皮跳步](https://www.xstage.co/jp/motions/products/24106)、[普通跳步](https://www.xstage.co/en/motions/products/24108)、[轻步](https://www.xstage.co/en/motions/products/27006)、[CMU 82_12](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/082/82_12.bvh) | 俏皮版 3.3–4.2 秒先折后腿再提膝，普通版 4.9–5.5 秒的手摆得低。慢走参考 82_12 的 120–300 帧，胸线直立，摆肘时手让过衣摆。 |
| [Sway Motion 待机](https://booth.pm/ja/items/8280932)、[Quzenix 伸手请求](https://booth.pm/ja/items/7854474)、[XSTAGE 翻掌](https://www.xstage.co/en/motions/products/25263) | 参考公开姿态图的背手、歪头和轻托手势，以及翻掌样片 1.3–2.2 秒的肘与掌的先后顺序。以上商店素材只看公开展示。 |
| CMU [144_25 Reach_Right](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/144/144_25.bvh)、[79_16](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/079/79_16.bvh) | 144_25 第 1280–1380 帧伸手时腰背仍然直立，肩头前送。79_16 第 300–410 帧腕先抬再送，肘从屈到伸再收回。要笔时保留弯肘，手指错开一小拍轻勾。 |

[CMU 与 BVH 转换说明](https://github.com/una-dinosauria/cmu-mocap/blob/master/READMEFIRST.txt#L169-L184)。The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

- `step_hop` 从平地直道快步的前脚落稳时开始。只在追逐开始时玩家面对她连续后退、相距 4.8 到 8.6 米时触发。每拍走 98 厘米，两拍后接回快步。参考上面普通跳步第 5.1 秒、俏皮跳步第 3.5 秒，脚跟先向后挑，膝盖随后往前，手在身体两侧稍稍展开。左肘以下被动。双手空着。急转、停步或扑抓可打断，收步时先让较低的脚着地。落地只认实际脚底，原地跨步和退步也算，站稳后重启不补响。
- `heel_peek` 从平地非追赶的普通静立进入，右脚承重，左脚提跟，右手背到身后，四秒回到起势。注视、要笔、转身、迈步都可接管。无持物和定时音效。
- `stare_head_lift` 的要笔段沿用关卡给的进度。参考直播间 [hold_hands_out_wait_and_catch](../../motions/pen-holder-suite.js) 的浅碗手势。两肩一起送出，右掌捧到下巴前，偏头迎着玩家。左肩放松，只带大臂向前，左肘留在肋侧，低于要笔时的右肘。肘下始终由被动摆臂解算。玩家走开可以打断，无接笔事件。近扑仍由 `blackout_blink_lunge` 执行，抓获只认关卡判定。

## 2026-12-30 · 右颊与抓获

[右下颊](cheek.js)在原配脸的副本上沿 23 条边重建局部表面，复用原始 UV、骨骼权重和表情位移。保留口角与缺损间的皮肤。右颊的腐败沿下颌方向散开。小片骨面位于内翻的皮肤下，随下颌绕耳前支点转动。仅保留口内门齿，颊部无牙列。没有引入外部模型或贴图。[表情](../../motions/wraith-expression.js)用原有形态混合，捧手、踮脚时随动作微笑，抓获直接跟随硬切。

[抓获](../../motions/wraith-grab.js)在楼内判死后接管当前追逐姿势。迎面时右手扣住玩家持笔的手，笔留在玩家手中，1.12 秒变脸。背后时右臂绕过肩头，0.95 秒扭颈，1.36 秒接住后仰的头，2.35 秒变脸。两个方向都由左上臂带动被动前臂。切黑或中断时归还持笔手，清除抓获状态及动作轨。

## 画框下截笔

[pen_grip.js](../../motions/pen_grip.js) 从直播间已加载的原配 VRM 取绑定姿势下的 Body 网格。与楼内共用 [skeleton.js](rig/skeleton.js)、watcher 骨架数据、wardrobe 的关节映射和皮肤材质。仅绘制左前臂至指尖的原有三角面。换握时中指继续承重，其余指节分别收放。释放前景实例时保留原配贴图。
