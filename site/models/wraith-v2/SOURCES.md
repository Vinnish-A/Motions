# 筒子楼白衣女鬼

重用游戏里约 1.62 米高的追逐骨架、指骨和手脚末端。原骨架的头骨原点离地 1.386 米。裂口版把腰背加长约 5 厘米，收窄头骨和发根，腰线也略向上提。湿发、肤色、眼球、牙齿和白衣由本目录的模块生成。衣服用连续的样条截面围住两膝，两边袖管各自跟随肩、肘、腕。保留脚步和手掌接触的反解。贴图均在本地加载。

## 面部

- 裂口用 imagegen 为本项目生成的原创面部纹理 `face.png`。用 `face.js` 构造颅面、眼眶、口腔、上下颌和牙齿。下颌从耳下往颏尖收，张嘴时前端向下、向后移，下排牙齿和靠近嘴边的发丝跟着动。眼球随头部相对玩家的方向转动，注视时右眼稍晚一些跟上。
- 颌缘从下唇往耳下分开，颌底折进颈内。两侧的眼睑、笑纹、颧骨、唇角和颏尖分别塑形。面颊、额角与颌底的青紫色尸斑按静止时的皮肤坐标生成，跟着表情动。颌底单独着色。
- `watcher-data.js` 存放晾衣处白脸替身的骨架、网格和材质。裂口版沿用骨架和手脚，头、发和衣裙在本目录生成。保留的 `momo-wraith.vrm` 只在预览里供对照。

## 布料与污迹

- `cotton.jpg`、`roughness.jpg` 取自 ambientCG 的 [Fabric001](https://ambientcg.com/a/Fabric001) 1K JPG，分别为颜色和粗糙度。
- `seepage.jpg` 取自 ambientCG 的 [Leaking005](https://ambientcg.com/a/Leaking005) 2K JPG 透明度通道，供衣领、指尖和裙边的污迹使用。以上均按 [ambientCG 的 CC0 许可](https://docs.ambientcg.com/license/) 使用。
- `linen-normal.jpg` 取自 Poly Haven 的 [Rough Linen](https://polyhaven.com/a/rough_linen) 1K OpenGL 法线贴图，colormass 摄影，Rico Cilliers 处理，采用 [CC0 许可](https://polyhaven.com/license)。

## 动作

`wraith-v2-presence.js` 管静立、抬头、探头和耳语。探头时靠墙的手抓门边，另一只手垂下。耳语时右手探向肩后。追逐模组 `wraith-v2-hunt.js` 沿用拖步节拍，爬楼按坡度连续移动，扑杀先伸左手再压右手。动作切换由 `driveWraith` 从当前骨骼姿势过渡，打断不改变游戏里的追逐和判死时机。

## 第二轮造型和步态

玩家首先看到的是亮着的那只眼。头还低着，眼睛已经抬起来了。等她终于看清玩家，一侧的嘴角和脸颊先动，另一侧才稍稍提起。要是这一瞬间正好熄灯，亮起来时她离玩家更近了，仍在走，手还没伸出来。

### 服装和轮廓

- [兰阳博物馆《长衫》](https://collections.culture.tw/yilan_collectionsweb/Collection?GID=MHM6M6MQME) 的白棉长衫以同布直扣沿衣襟扣合。[故宫博物院《月白色泰西纱常服袍》](https://www.dpm.org.cn/collection/embroider/232014.html) 可见大襟右衽、左右开裾和袖口里料。两件实物只作结构参考。游戏里收窄衣领，一枚扣子松开，右边裂开的外衫下露出较暗的里衣。
- [《把空间穿上身的服装“演出”》](https://par.npac-ntch.org/cn/article/doc/DLF47F9MLH) 谈到服饰随演员动作改变。这里用肩、肘、腕和下肢的姿态驱动里衣，把前襟和袖面沿里层的经纬附上去。抬手时两边袖缘分开，转身时湿的后摆晚一步跟上。下摆保持分量，全身罩纱的做法会遮掉手和脚的动静。
- [《A Multi-Scale Model for Simulating Liquid-Fabric Interactions》](https://www.cs.columbia.edu/cg/wetcloth/figs/wetcloth_reduced.pdf) 提供湿布下坠的视觉参考。游戏按关节位置和步相近似布料运动，未计算渗水或整件衣服的自碰撞。

### 眼睛和表情

- [面部不对称感知综述](https://pubmed.ncbi.nlm.nih.gov/28200081/) 区分眼睑、嘴角等位置对偏差的敏感程度。[表情错时实验](https://pmc.ncbi.nlm.nih.gov/articles/PMC10714471/) 比较同步与不同步的面部动作对诡异感的影响。两项研究都不能替本游戏确定最吓人的幅度。裂口版缩窄颧面和下颌，降低鼻梁，给眉眼、唇角、颊肉和张开的下巴分别做了偏移。
- [《High-Quality Capture of Eyes》](https://studios.disneyresearch.com/2014/11/19/high-quality-capture-of-eyes/) 展示了角膜、巩膜、虹膜的不同结构。裂口版让两边眼睑露出的面积不同，球心各自瞄准玩家。贴脸时缩小固定亮点，留出随灯移动的反光。

### 走廊

- [黄宇琳谈《活捉三郎》中的鬼步](https://par.npac-ntch.org/cn/article/doc/EBIH4OXANC) 和[湘剧的鬼步示范](https://hn.rednet.cn/content/646840/67/14025064.html) 都强调下肢快、上身稳。鲁迅[《女吊》](https://zh.wikisource.org/zh-hans/女吊) 写到垂头、披发、耸肩和凝神听的先后。游戏只借动作次序，沿用寞寞的身份和现有剧情。
- `wraith-v2-walk.js` 增加三种步态。远处脚尖掠地，转角时侧身挤过来，逼近时屈身加速。新步态从当前身体姿势接入，双手都不占道具。支撑脚踩住后按世界坐标保持落点，离地时才收回。落地信号驱动追逐中的脚步声，瞬移和换步不补响。遭遇楼梯、探头、贴耳或扑杀会交还动作控制权。
