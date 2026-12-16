# Momo 动作外包交接单

> 全部动作的总清单（现状、优先级、衔接）见[动作清单（外包总表）](motion-list.md)。

> 新动作按[动作外包规范](outsourcing.md)交给网页端的 Gemini 编写，由我们渲染、验收、接回游戏。

## 本轮优先复核

第三幕[敲桌救芝士与 Ω 入口](../../docs/storyline/act-3-scare-and-tapping.md)的 16 段均从 `tap_fingers_desk_2tier` 接入。下表点击 ID 看条带图。动作和投掷事件已接入，首轮视觉复核后改了扶杯、散笔、椅子和手势。新版尚未获玩家验收。

| ID 与截图 | 第三幕点播要求 | 现状与待办 |
|---|---|---|
| [act3_tap_gesture](../review/act3_tap_gesture.png) | 双手抬到胸前，手势只做一半 → 停顿抬眼，右手取把、左手扶杯，小口喝完放回，盯镜头 | 已重拍，待复验接触与收势 |
| [act3_tap_book](../review/act3_tap_book.png) | 右指触书封 → 停顿抬眼，右手取把、左手扶杯，小口喝完放回，盯镜头 | 已重拍，待复验接触与收势 |
| [act3_tap_phone](../review/act3_tap_phone.png) | 左指触手机屏幕 → 停顿抬眼，右手取把、左手扶杯，小口喝完放回，盯镜头 | 已重拍，待复验接触与收势 |
| [act3_tap_headphones](../review/act3_tap_headphones.png) | 左指触耳罩 → 停顿抬眼，右手取把、左手扶杯，小口喝完放回，盯镜头 | 已重拍，待复验接触与收势 |
| [act3_tap_holder](../review/act3_tap_holder.png) | 左指触笔筒壁 → 停顿抬眼，右手取把、左手扶杯，小口喝完放回，盯镜头 | 已重拍，待复验接触与收势 |
| [act3_tap_hair](../review/act3_tap_hair.png) | 左手拢到鬓发 → 停顿抬眼，右手取把、左手扶杯，小口喝完放回，盯镜头 | 未过。指尖与鬓发目标仍有间距，需按发束校准 |
| [act3_tap_stand](../review/act3_tap_stand.png) | 退椅、双手撑桌、离座几厘米再坐回 → 停顿抬眼，右手取把、左手扶杯，小口喝完放回，盯镜头 | 三维椅已动。直播背景未提供椅子位移接口，需主仓配合 |
| [act3_tap_lean](../review/act3_tap_lean.png) | 前倾一半，再坐直 → 停顿抬眼，右手取把、左手扶杯，小口喝完放回，盯镜头 | 已重拍，待复验接触与收势 |
| [act3_tap_face](../review/act3_tap_face.png) | 微抬下巴，脸和敲指同时停 → 停顿抬眼，右手取把、左手扶杯，小口喝完放回，盯镜头 | 已重拍，待复验接触与收势 |
| [act3_tap_voice](../review/act3_tap_voice.png) | 无声张口合唇 → 停顿抬眼，右手取把、左手扶杯，小口喝完放回，盯镜头 | 动作无声。主仓 director.js 另有 breath_in，需确认静音 |
| [act3_tap_unknown](../review/act3_tap_unknown.png) | 直接停敲冷视 → 停顿抬眼，右手取把、左手扶杯，小口喝完放回，盯镜头 | 已重拍，待复验接触与收势 |
| [act3_tap_sip](../review/act3_tap_sip.png) | 直接小口喝完，放回杯垫后盯镜头 | 问句由剧情层显示，核对放杯时机 |
| [act3_tap_throw_holder](../review/act3_tap_throw_holder.png) | 掷筒撞屏，笔撒桌面，旧笔滚到桌沿停住 → 停顿抬眼，右手取把、左手扶杯，小口喝完放回，盯镜头 | 检查旧笔停点及其余笔与手指间距 |
| [act3_tap_throw_book](../review/act3_tap_throw_book.png) | 掷书撞屏，反弹落桌 → 停顿抬眼，右手取把、左手扶杯，小口喝完放回，盯镜头 | 已重拍，待复验接触与收势 |
| [act3_tap_throw_cup](../review/act3_tap_throw_cup.png) | 掷杯撞屏落桌，手停半空，盯镜头 | 杯已横倒，液面收起，未模拟洒水 |
| [act3_double_throw_pen](../review/act3_double_throw_pen.png) | 抽出旧笔，向前抛穿屏幕，由页面接管落到底端 | 已发 pen_cross_screen，需在网页看底端接笔 |

## 模组、接入和验收

按主仓 docs/tonight.md 第 8 条，试玩、调试和验收统一由 Monet 加载断点。BACKEND-3 上线后，页面用 `?at=节点名`，试玩工具用 `--at 节点名`，修哪个节点就跳到哪个节点验证，禁止从头重玩。

1. 在 `site/motions/` 写独立模块，参考 [tap-rescue.js](../site/motions/tap-rescue.js)。声明唯一 name、zh、group、layer、hands、pen、dur。init 记进场状态，run 按 c.t 驱动 c.P，end 释放占用并处理中断。写清起始姿势、手和道具、事件时点、打断规则。笔筒复用 [PenHolderProp](../site/fixtures/pen-holder-prop.js)。
2. 在 [index.js](../site/motions/index.js) 导入并加入 modules。跨通道动作放 site/plans，直播间别名看 live-room-suite.js。主仓从 /motions/ 加载。主仓 site/js/director.js 选 ID，积分请求走 WW.action.request，普通演出用 `await WW.action.perform({id})`。WW.bus 发 action:start 和 action:end，按 id 匹配，只有 done 为真才能推进。被打断返回 done 为假。分类归 Mogents，剧情条件归 Monet。
3. 敲桌停止用 tap_knock_stop。投掷松手发 throw_release，普通物件撞屏发 screen_impact 和一次 thump_low，旧笔只发 pen_cross_screen 穿屏。喝水在同一片段内完成。杯在手中请求取消时先落杯，其他中断由 end 收回未完成的道具状态。
4. 在 Motions 根目录运行 `python3 tools/review.py act3_tap_stand act3_tap_throw_holder act3_double_throw_pen`。追逐和 314 用 `python3 tools/review_vr.py butoh_limp_drag`。每条独立重置、预热、固定机位，按时序截 8–12 帧到 review/ID.png。看图人和视觉子代理分别记录 ID、秒数、问题。检查准备、承重、接触、视线、节奏、收势和中断。起身先退椅，再压近沿，前移蹬起，站稳才松手。穿模、锁肘、道具自行移动均退回。网页合成、撞击声和屏底落笔在真实页面复验。
5. 模型在 site/models，预览场景在 site/fixtures 和 site/room.js，小游戏素材在 assets/momo-games。项目不商用。现有素材，包括梗音频、梗视频、投屏、主仓 site/img 和 site/audio，均保持原文件和引用。需要动时先列清单交 Claude，由用户决定。新增音效可用网上公开素材。

## HORROR-4 交接

以下四项视觉初审未通过。momo3 已调整动作，链接仍为**调整前的条带图**。新版尚未复验，请从对应的 Monet 节点复拍。

| ID 与调整前截图 | 出处 | 演出要求 | 现状与复验重点 |
|---|---|---|---|
| [act3_wet_merge](../review/act3_wet_merge.png) | 第三幕 · 芝士出事 | 真身湿发滴水，进门后俯身与分身重合 | 看走路时手臂与步态是否协调、水滴方向是否自然、分身是否始终静止 |
| [act4_underdesk_return](../review/act4_underdesk_return.png) | 第四幕 §3 · 她悄悄回来 | 四指扣住桌沿，露半张脸翻眼，再归座 | 看目光变化、指腹扣桌和落座时的桌椅接触 |
| [act5_age_1030](../review/act5_age_1030.png) | 第五幕 3.1 | 灯逐盏熄灭，最后只剩黄笔 | 现用台灯和屏幕表现明暗变化。复核湿衣、枯叶和暗处黄笔的轮廓 |
| [act5_floor3_doors](../review/act5_floor3_doors.png) | 第五幕 3.2 | 死者站在门口转头 | 目前为剪影占位。在真实走廊复核转头是否可见、人物是否能辨认 |

[act4_empty_turn](../review/act4_empty_turn.png) 和 [act5_glass_hold](../review/act5_glass_hold.png) 已通过条带图验收。

## 上轮待复验索引

以下引用四批旧图的退回或存疑记录。MOTION-6 已重拍，旧问题用于定位复验重点，不能直接当成新版结论。跨幕待机、点播按入口标注。完整步骤见[动作清单](momo-action-inventory.md)。

| ID 与新图 | 出处 | 要求 | 旧图状态及复看重点 |
|---|---|---|---|
| [M08](../review/M08.png) | 第一幕起 积分点播 | 擦玻璃舞 | 退回 · 手臂横过脸，压进脸和头发；另一侧手臂锁直 |
| [M102](../review/M102.png) | 第一幕起 积分点播 | 堡垒之夜亮胜利皇冠 Crowning Achievement | 退回 · 没有鞠躬托冠；叉腰出现在戴冠之前；收尾是指天 |
| [M16](../review/M16.png) | 第一幕起 积分点播 | 龟派气功 / 蓄力发波 | 退回 · 双手停在胸前、单膝抬起，像在打拳 |
| [M17](../review/M17.png) | 第一幕起 积分点播 | 奥特曼斯派修姆十字光线 | 退回 · 手贴着下巴，像在托腮 |
| [M21](../review/M21.png) | 第一幕起 积分点播 | 抱拳拱手礼 | 退回 · 合十贴着下巴，没有抱拳 |
| [M23](../review/M23.png) | 第一幕起 积分点播 | 深蹲 / 原地标准蹲起 | 退回 · 膝只弯了二十度左右 |
| [M25](../review/M25.png) | 第一幕起 积分点播 | 广播体操 | 退回 · 手捂额头和眼睛，像头疼 |
| [M28](../review/M28.png) | 第一幕起 积分点播 | 撑桌沿俯卧撑尝试 | 退回 · 背对镜头，两腿交叉，没撑桌 |
| [M29](../review/M29.png) | 第一幕起 积分点播 | 比心 | 退回 · 双手停在眼前，像揉眼；没笑 |
| [M35](../review/M35.png) | 第一幕起 积分点播 | 托腮歪头杀 | 退回 · 手按太阳穴，肘没落桌 |
| [M36](../review/M36.png) | 第一幕起 积分点播 | 双手合拢致谢鞠躬 | 退回 · 只合掌，没有弯腰 |
| [M39](../review/M39.png) | 第一幕起 积分点播 | 擦额汗拍胸口顺气 | 退回 · 手从脸正中经过，像捂嘴 |
| [M41](../review/M41.png) | 第一幕起 积分点播 | 胸前错层抱臂 | 退回 · 下面那只手平伸出身体外，手指张直 |
| [M43](../review/M43.png) | 第一幕起 积分点播 | 捂耳朵摇头不听 | 退回 · 双手捂的是眼睛，不是耳朵 |
| [M44](../review/M44.png) | 第一幕起 积分点播 | 疯狂点头与拨浪鼓摇头 | 退回 · 手张成爪；看不到点头摇头 |
| [M45](../review/M45.png) | 第一幕起 积分点播 | 做鬼脸歪嘴翻白眼 | 退回 · 手立在脸旁；没有歪嘴，没有翻白眼 |
| [M46](../review/M46.png) | 第一幕起 积分点播 | 凑近叩击屏幕玻璃 | 退回 · 拳头举在脸旁，像在打气 |
| [M47](../review/M47.png) | 第一幕起 积分点播 | 趴桌摆烂侧脸偷瞄 | 退回 · 没趴下，也没侧脸偷看 |
| [M51](../review/M51.png) | 第一幕起 积分点播 | 图灵验真：凑近镜头贴脸打量 | 退回 · 端坐着，没有凑近 |
| [M53](../review/M53.png) | 第一幕起 积分点播 | 图灵验真：摸鼻子摸耳朵+连眨三次眼 | 退回 · 摸的是太阳穴；手臂和台灯罩重叠 |
| [M56](../review/M56.png) | 第一幕起 积分点播 | 环境交互：起身关窗与扶窗看雨 | 退回 · 背对镜头，看不到握窗把；最后窗户是开着的 |
| [M58](../review/M58.png) | 第一幕起 积分点播 | 环境交互：伸手开关书桌台灯 | 退回 · 手臂锁直指着灯座；另一只手也伸着食指；灯没变化 |
| [M60](../review/M60.png) | 第一幕起 积分点播 | 环境交互：整理笔筒与抹平书页 | 退回 · 抓的是台灯座，不是笔筒；笔筒被拖走了 |
| [M62](../review/M62.png) | 第一幕起 积分点播 | 越界兜底：双手礼貌摆手婉拒 | 退回 · 手是爪形，不是平掌 |
| [M66](../review/M66.png) | 第一幕起 积分点播 | 奶龙高频Pose：「我是奶龙！我才是奶龙！」挺肚叉腰得意竖拇指 | 退回 · 没叉腰；竖拇指贴在嘴边，像咬手指 |
| [M68](../review/M68.png) | 第一幕起 积分点播 | 奶龙高频Pose：委屈巴巴缩肩鼓腮对手指 | 退回 · 两根食指没对上；手臂突然甩开 |
| [M71](../review/M71.png) | 第一幕起 积分点播 | 街舞托马斯大回旋 | 退回 · 人横悬在桌面高度；腿扫到桌子 |
| [M72](../review/M72.png) | 第一幕起 积分点播 | 街舞大风车接单手撑地 Nike Freeze | 退回 · 人被画面边缘切掉一部分 |
| [M78](../review/M78.png) | 第一幕起 积分点播 | 芭蕾天鹅臂踮脚转圈与四小天鹅舞步 | 退回 · 手压在头顶；双臂成 T 字 |
| [act1_return_knock_holder_spill](../review/act1_return_knock_holder_spill.png) | 第一幕 起哄与旧笔 | 大笑后拉椅坐回桌前，膝盖不小心磕震书桌震倒笔筒，黄圆珠笔滚落屏幕下缘 | 退回 · 碰倒笔筒没有反应；手压在笔上三秒；看不到磕膝 |
| [adjust_collar_focus_settle](../review/adjust_collar_focus_settle.png) | 跨幕 日常回应 | 左手轻捏领口微调坐姿，深吸一口气收敛心神重新投入演算 | 退回 · 手没碰到领口 |
| [bangs_push](../review/bangs_push.png) | 跨幕 惊跳、疲劳与偶发动作 | 用手指把刘海往旁边拨开 | 退回 · 手掌压着额头，像头疼 |
| [blackout_blink_lunge](../review/blackout_blink_lunge.png) | 第五幕 筒子楼追逐 | 借暗处逼近 | 退回 · 掌心朝上，像在递东西；之后整个人僵住 |
| [chin_rest](../review/chin_rest.png) | 跨幕 书写、杯子与坐姿待机 | 手托着下巴发呆 | 退回 · 小臂横过胸口，没托住下巴 |
| [chin_rest_read](../review/chin_rest_read.png) | 跨幕 书写、杯子与坐姿待机 | 托着腮看本子，右手转着笔 | 退回 · 左手搭在右肩上，像抱住自己 |
| [clap_silent](../review/clap_silent.png) | 跨幕 视线、键盘与聊天手势 | 没声音地拍拍手 | 退回 · 十指交扣，没有拍 |
| [cup2_sip](../review/cup2_sip.png) | 跨幕 书写、杯子与坐姿待机 | 喝第二杯 | 退回 · 画面里没有杯子，一直在写字 |
| [curtain_glance_double_take](../review/curtain_glance_double_take.png) | 跨幕 异变与同桌 | 余光瞥向身后窗帘猛回头二次确认 | 退回 · 回头的方向错了（窗帘在左边）；没有第二次确认 |
| [danmaku_glance_shy_nod](../review/danmaku_glance_shy_nod.png) | 跨幕 日常回应 | 视线先行扫到副屏夸奖弹幕，微挑眉停顿半拍后矜持地连点两下头弯眼浅笑回应 | 退回 · 脸被头发挡住；没有转回本子 |
| [danmaku_read_reply](../review/danmaku_read_reply.png) | 跨幕 直播间互动、笔和异常 | 读到副屏弹幕连续互动（视线先行扫副屏→停笔微表情点头→键盘回敲打字→无缝回页续写） | 退回 · 在本子上敲，手里还握着笔 |
| [M03](../review/M03.png) | 第一幕起 积分点播 | 铁山靠 / 唱跳运球 | 存疑 · 看不出铁山靠的肩撞。 |
| [M04](../review/M04.png) | 第一幕起 积分点播 | 摇花手 | 存疑 · 2.98s 手掌几乎贴到脸。 |
| [M101](../review/M101.png) | 第一幕起 积分点播 | 堡垒之夜骑小马接哥萨克蹲踢 Ride the Pony & Squat Kick | 存疑 · 蹲踢的深度不够。 |
| [M22](../review/M22.png) | 第一幕起 积分点播 | 空气投篮 / 后仰跳投 | 存疑 · 看不出起跳；投完篮手停在眼前。 |
| [M32](../review/M32.png) | 第一幕起 积分点播 | 点赞 / 666 / OK 手势 | 存疑 · 竖的是食指还是拇指，看不清。 |
| [M33](../review/M33.png) | 第一幕起 积分点播 | 鼓掌拍手 | 存疑 · 像搓手，不像鼓掌。 |
| [M55](../review/M55.png) | 第一幕起 积分点播 | 图灵验真：端起热可可杯向镜头展示 | 存疑 · 托杯底的那只手悬空。 |
| [M57](../review/M57.png) | 第一幕起 积分点播 | 环境交互：起身拨开检查后墙窗帘 | 存疑 · 人站在书桌和墙之间的缝里，可能穿过了桌子。 |
| [M61](../review/M61.png) | 第一幕起 积分点播 | 环境交互：起身去门口倾听查看动静 | 存疑 · 像肚子疼，不像在侧耳听。 |
| [M64](../review/M64.png) | 第一幕起 积分点播 | 越界兜底：停笔悬空死冷盯镜头拒演 | 存疑 · 笔尖贴着纸，没有悬笔。 |
| [after_tidy_unreturned_blackout_stare](../review/after_tidy_unreturned_blackout_stare.png) | 跨幕 直播间互动、笔和异常 | 屈肘宽平摊掌微撒娇望着玩家没等到递回的笔，期盼笑意轻轻淡去，黑幕后黄笔回到手里，她攥着笔看你，再亲手放回笔筒 | 存疑 · 清单写"笔自己出现在笔筒里"，图里却是她亲手把笔放回去。清单前后不一致，需要先定。 |
| [asymmetric_eye_lag_stare](../review/asymmetric_eye_lag_stare.png) | 跨幕 异变与同桌 | 双瞳异步追踪横向扫视锁死镜头 | 存疑 · 两只眼睛是一起眨的。 |
| [butoh_limp_drag](../review/butoh_limp_drag.png) | 第五幕 筒子楼追逐 | 失衡拖行 | 存疑 · 像正常的慢走，不吓人。 |
| [dead_stillness](../review/dead_stillness.png) | 第五幕 筒子楼追逐 | 停下找人 | 退回 · 十格完全一样；机位很远；手是一根僵直的白色尖片 |
| [doodle_small](../review/doodle_small.png) | 跨幕 书写、杯子与坐姿待机 | 在本子边上随手画个小花 | 退回 · 看着和平常写字一样 |
| [empty_chair_peek](../review/empty_chair_peek.png) | 第四幕 空椅及跨幕离席 | 确认玩家在看什么 | 退回 · 一直闭着眼笑 |
| [erase](../review/erase.png) | 跨幕 书写、杯子与坐姿待机 | 写错了，把刚写的几个字涂掉 | 退回 · 笔几乎不动 |
| [erase_blow_sweep_crumbs](../review/erase_blow_sweep_crumbs.png) | 跨幕 日常回应 | 用笔尾橡皮擦掉算错的一行，微微俯身嘟唇轻吹橡皮屑，再用左手掌心优雅地把纸面拂干净 | 退回 · 没有倒笔，也没有吹；锁肘 |
| [erase_pen_end](../review/erase_pen_end.png) | 跨幕 惊跳、疲劳与偶发动作 | 把笔倒过来，用笔尾的橡皮擦掉写错的字 | 退回 · 看不出笔倒过来；头发横飞 |
| [eyes_up_think](../review/eyes_up_think.png) | 跨幕 视线、键盘与聊天手势 | 抬眼往上想了想，嘴抿着 | 退回 · 笔没有悬起来；没有低头落笔；两只眼睛不对称 |
| [facepalm_soft](../review/facepalm_soft.png) | 跨幕 视线、键盘与聊天手势 | 手指扶着额头，小小叹口气 | 退回 · 动作绑错了，变成看手机 |
| [fist_pump_small](../review/fist_pump_small.png) | 跨幕 视线、键盘与聊天手势 | 在胸前小小地握一下拳，给你加油 | 退回 · 同上 |
| [fn_best_mates](../review/fn_best_mates.png) | 第五幕 314 安全屋轮播 | M97 堡垒之夜 · 好哥们彩虹摆 Best Mates | 退回 · 没有抬肘屈腕弹动；手贴着脸 |
| [fn_floss](../review/fn_floss.png) | 第五幕 314 安全屋轮播 | M92 堡垒之夜 · 牙线舞 Floss | 退回 · 认不出是牙线舞 |
| [fn_fresh_carlton](../review/fn_fresh_carlton.png) | 第五幕 314 安全屋轮播 | M98 堡垒之夜 · 卡尔顿摇摆 Fresh | 退回 · 手臂扫到脸，可能穿模 |
| [fn_get_griddy](../review/fn_get_griddy.png) | 第五幕 314 安全屋轮播 | M95 堡垒之夜 · 眼镜步 Get Griddy | 退回 · 手顶着下巴 |
| [fn_infinite_dab](../review/fn_infinite_dab.png) | 第五幕 314 安全屋轮播 | M105 堡垒之夜 · 无限连环 Dab | 退回 · 双臂抱头遮住脸 |
| [fn_make_it_rain](../review/fn_make_it_rain.png) | 第五幕 314 安全屋轮播 | M106 堡垒之夜 · 撒钞票 Make It Rain | 退回 · 手臂扫过脸 |
| [fn_slow_clap_salute](../review/fn_slow_clap_salute.png) | 第五幕 314 安全屋轮播 | M107 堡垒之夜 · 慢鼓掌接敬礼 | 退回 · 敬礼的手在身体侧面；前臂压着脖子 |
| [fn_take_the_l](../review/fn_take_the_l.png) | 第五幕 314 安全屋轮播 | M94 堡垒之夜 · 嘲讽 L 舞 Take the L | 退回 · 手横在嘴前 |
| [fn_waterworks_jubilation](../review/fn_waterworks_jubilation.png) | 第五幕 314 安全屋轮播 | M108 堡垒之夜 · 假哭秒变狂喜欢呼 | 退回 · 双手抱在脑后 |
| [fourth_wall_lean_close_whisper](../review/fourth_wall_lean_close_whisper.png) | 第五幕 同桌 | 俯身撑桌打破第四面墙贴近镜头无声低语 | 退回 · 几乎没有前倾；嘴不动；锁肘；没有退回 |
| [glance_camera](../review/glance_camera.png) | 跨幕 视线、键盘与聊天手势 | 抬眼看一下镜头，又低下头 | 退回 · 缺收势 |
| [glance_monitor](../review/glance_monitor.png) | 跨幕 视线、键盘与聊天手势 | 瞟一眼副屏上的弹幕 | 退回 · 像在打瞌睡 |
| [grand_medley](../review/grand_medley.png) | 第五幕 314 安全屋轮播 | M90 新宝岛 · 王牌大串烧比心 | 退回 · 一束头发竖直朝上；比心像僵尸 |
| [hair_fiddle](../review/hair_fiddle.png) | 跨幕 书写、杯子与坐姿待机 | 手指绕着一缕头发玩 | 退回 · 手碰不到头发；和台灯重叠 |
| [hair_tuck](../review/hair_tuck.png) | 跨幕 书写、杯子与坐姿待机 | 把头发别到耳朵后面 | 退回 · 手指僵硬，压过了眼角 |
| [hands_together](../review/hands_together.png) | 跨幕 视线、键盘与聊天手势 | 双手合十说谢谢 | 退回 · 十指交叉，不是合十 |
| [hold_mug](../review/hold_mug.png) | 跨幕 书写、杯子与坐姿待机 | 两只手捧着杯子暖手 | 退回 · 头发穿过杯子；没有看杯子 |
| [horror_gonjiam_climax](../review/horror_gonjiam_climax.png) | 跨幕 直播间互动、笔和异常 | 《昆池岩》×《咒怨》五段式连续高潮演出（笑眼漂移→跟踪撕裂/黑脸逼近→全黑→手电满瞳鬼语扑脸→主播第一人称） | 退回 · 椅子空着，笔却自己立着 |
| [horror_wraith_stalk](../review/horror_wraith_stalk.png) | 跨幕 直播间互动、笔和异常 | 白衣女鬼四拍非对称抽帧迫近 | 退回 · 静止 6 秒，没有逼近；手臂可能互穿；收尾没恢复成正常的脸 |
| [ib_blackout_crawl_demand_pen](../review/ib_blackout_crawl_demand_pen.png) | 第一幕讨笔及后续越框 | 台灯断电昏暗自习室里自然撑桌起身死盯镜头，短闪逼近单手伸出窗口讨笔，超时全网页熄灭半身探出窗口俯视要笔 | 退回 · 掌心朝下 |
| [ib_crawl_lunge_snatch_blackout](../review/ib_crawl_lunge_snatch_blackout.png) | 第一幕讨笔及后续越框 | 黑屏索笔超时俯身猛扑抓走旧笔 | 退回 · 没有攥笔，看不到笔 |
| [ib_spot_escape_brace_frame_exit](../review/ib_spot_escape_brace_frame_exit.png) | 第一幕讨笔及后续越框 | 瞥见救命弹幕骤然硬切黑屏，恢复常态表情贴近右边框垂肘自然扶框，随后松手迈两步走出直播间右边缘 | 退回 · 没有扶边框，像平移 |
| [jolt](../review/jolt.png) | 跨幕 惊跳、疲劳与偶发动作 | 被雷声吓了一跳 | 退回 · 不像被吓到 |
| [lamp_flicker_frozen_listening](../review/lamp_flicker_frozen_listening.png) | 跨幕 异变与同桌 | 台灯闪烁屏息侧耳倾听后眼珠滑向镜头锁死 | 退回 · 笔筒一开始就倒着；手和笔筒重叠；最后的笑太轻松 |
| [lean_back_ceiling](../review/lean_back_ceiling.png) | 跨幕 惊跳、疲劳与偶发动作 | 往椅背上一仰，手垂到腿上，盯着天花板发呆 | 退回 · 锁肘撑着桌子 |
| [lean_monitor](../review/lean_monitor.png) | 跨幕 视线、键盘与聊天手势 | 凑近副屏眯着眼看 | 退回 · 只转了头 |
| [look_window](../review/look_window.png) | 跨幕 视线、键盘与聊天手势 | 扭头看看窗外的雨 | 退回 · 没有回到纸上 |
| [look_window_long](../review/look_window_long.png) | 跨幕 视线、键盘与聊天手势 | 托着脸盯着窗外的雨看了好一会儿 | 退回 · 手悬在太阳穴旁边 7 秒 |
| [mengnan_c_debut](../review/mengnan_c_debut.png) | 第五幕 314 安全屋轮播 | M87 新宝岛 · 猛男C位甩肚 | 退回 · 没有遮脸，没有挺腹 |
| [gonjiam_whisper_spasm](../review/gonjiam_whisper_spasm.png) | 第五幕 筒子楼追逐 | 真门前靠耳碎念 | 存疑 · 动作辨识度 |
| [leave_frame](../review/leave_frame.png) | 第四幕 空椅及跨幕离席 | 退出直播范围 | 存疑 · 动作辨识度 |
| [fn_boogie_down](../review/fn_boogie_down.png) | 第五幕 314 安全屋轮播 | M100 堡垒之夜 · 复古迪斯科 Boogie Down | 存疑 · 动作辨识度 |
| [nailoong_belly_laugh](../review/nailoong_belly_laugh.png) | 第一幕 起哄与旧笔 | 看到搞笑表情包忍不住捧腹憋笑，肩膀一抖一抖 | 退回 · 手捂的是眼睛和鼻梁，看着像捂脸哭；没有前折，没有抖肩；1.72s 手指贴进脸里 |
| [nb_cross](../review/nb_cross.png) | 跨幕 书写、杯子与坐姿待机 | 划叉 | 退回 · 笔尖几乎不动 |
| [nod](../review/nod.png) | 跨幕 视线、键盘与聊天手势 | 点点头 | 退回 · 头一直往下压，没有抬起来，也没看镜头 |
| [nod_double](../review/nod_double.png) | 跨幕 视线、键盘与聊天手势 | 连着点两下头 | 退回 · 同上，数不出两下 |
| [page_back_q](../review/page_back_q.png) | 跨幕 书写、杯子与坐姿待机 | 快翻回 | 退回 · 纸页没被碰到就自己掀起来 |
| [page_smooth](../review/page_smooth.png) | 跨幕 惊跳、疲劳与偶发动作 | 左手把本子的纸压平，抹了两下 | 退回 · 只是食指点纸，掌根没落下，也没推平 |
| [page_turn](../review/page_turn.png) | 跨幕 书写、杯子与坐姿待机 | 翻到下一页 | 退回 · 两手手指穿插，笔杆穿过左手 |
| [page_turn_q](../review/page_turn_q.png) | 跨幕 书写、杯子与坐姿待机 | 快翻页 | 退回 · 同样穿模，翻完以后右手还交叉压着 |
| [patronizing_retrieve_pen](../review/patronizing_retrieve_pen.png) | 第一幕 起哄与旧笔 | 慢条斯理捏回黄圆珠笔，隔空宠溺轻拍镜头再插回笔筒 | 退回 · 倒着的笔筒没人碰就瞬间立起来 |
| [pen_hover_phantom_trace](../review/pen_hover_phantom_trace.png) | 跨幕 异变与同桌 | 笔尖悬空4毫米无声空转画圈假笑死盯镜头 | 退回 · 看不出笔尖悬空画圈，没有假笑 |
| [pen_lip_tap](../review/pen_lip_tap.png) | 跨幕 惊跳、疲劳与偶发动作 | 笔歪着，笔帽在下嘴唇边上碰一两下，眼睛还在看本子 | 退回 · 笔尾没碰到嘴唇 |
| [pen_spin_fumble_cute_save](../review/pen_spin_fumble_cute_save.png) | 跨幕 日常回应 | 思考时右手转笔失手打滑弹出半寸，微惊之下赶紧双手合捧在习题册上方接住救场，松了口气握回笔 | 退回 · 看不到转笔、滑脱、弹起；双臂锁肘；没有微惊的表情 |
| [pen_twirl](../review/pen_twirl.png) | 跨幕 惊跳、疲劳与偶发动作 | 手腕一抖一抖地晃着笔，发了会儿呆 | 退回 · 一直是握笔姿势，没有绕指 |
| [perk_cold_look](../review/perk_cold_look.png) | 第一幕起 积分点播 | 拖长凝视 | 退回 · 渲染成了看手机 |
| [perk_look](../review/perk_look.png) | 第一幕起 积分点播 | /300 对视 | 退回 · 渲染成了看手机 |
| [perk_look_past](../review/perk_look_past.png) | 第一幕起 积分点播 | 越过你看后方，别名 look_past | 退回 · 渲染成了看手机 |
| [perk_turn](../review/perk_turn.png) | 第一幕起 积分点播 | /250 看身后 | 退回 · 渲染成了看手机 |
| [point_monitor](../review/point_monitor.png) | 跨幕 视线、键盘与聊天手势 | 指一指副屏，意思是看到了 | 退回 · 渲染成了看手机 |
| [shh_finger](../review/shh_finger.png) | 跨幕 视线、键盘与聊天手势 | 食指放在嘴边，嘘一下 | 退回 · 渲染成了看手机 |
| [phone_touch_peek_mute](../review/phone_touch_peek_mute.png) | 跨幕 日常回应 | 视线先瞟向桌角亮起的手机，伸左手食指轻触屏幕瞥了一眼消息，再点一下静音切回学习 | 退回 · 前臂穿过笔筒；手机屏幕不亮 |
| [pout](../review/pout.png) | 跨幕 视线、键盘与聊天手势 | 小小地鼓一下嘴，把头扭开又转回来 | 退回 · 一直低头，没有看人、鼓腮、扭头 |
| [press_enter](../review/press_enter.png) | 跨幕 视线、键盘与聊天手势 | 按一下回车 | 退回 · 手没去碰键盘 |
| [qbox_boundary_lean_bite](../review/qbox_boundary_lean_bite.png) | 跨幕 剧情分支与越框 | 笔尖猛地顿住，俯身压向桌面冷冷盯着镜头拒答 | 退回 · 左臂锁肘直撑；没有前压；表情不冷 |
| [qbox_casual_brush_off](../review/qbox_casual_brush_off.png) | 跨幕 剧情分支与越框 | 眼睛不离开草稿纸，左手随手拂一下页角敷衍带过 | 退回 · 两臂伸直，看不出掸页角 |
| [read_monitor](../review/read_monitor.png) | 跨幕 视线、键盘与聊天手势 | 转过头认真看副屏上的弹幕 | 退回 · 没有收势，视线没回到桌面 |
| [reconnect_cold_snatch_insert](../review/reconnect_cold_snatch_insert.png) | 第一幕 起哄与旧笔 | 一把抓回递上来的黄圆珠笔，扶起笔筒插进去，冷冷看着你 | 退回 · 笔自己立着或悬在半空；右臂锁肘 |
| [return_to_seat](../review/return_to_seat.png) | 第四幕 空椅及跨幕离席 | 从镜外回座 | 退回 · 直接从桌子中间穿过去 |
| [rooster_jolt_locked_iris](../review/rooster_jolt_locked_iris.png) | 第三幕 惊吓与异变 | 鸡鸣肩手惊颤而双瞳死锁镜头 | 退回 · 只眯了一下眼，没有惊跳；之后的对视不吓人 |
| [rub_hands](../review/rub_hands.png) | 跨幕 书写、杯子与坐姿待机 | 两只手搓一搓，有点冷 | 退回 · 十指交扣，像在祈祷 |
| [rub_temple](../review/rub_temple.png) | 跨幕 惊跳、疲劳与偶发动作 | 两根手指按着太阳穴揉一揉，闭着眼 | 退回 · 手悬在头外侧，离太阳穴差一个头宽 |
| [settle_in](../review/settle_in.png) | 跨幕 书写、杯子与坐姿待机 | 坐直一点，耸耸肩，准备接着学 | 退回 · 几乎没动 |
| [shake_hand](../review/shake_hand.png) | 跨幕 惊跳、疲劳与偶发动作 | 写得手酸，把右手抬起来甩一甩 | 退回 · 笔还在手里，甩腕幅度小 |
| [shake_head](../review/shake_head.png) | 跨幕 视线、键盘与聊天手势 | 轻轻摇摇头 | 退回 · 头一直低着，看不出摇头 |
| [shoulder_roll](../review/shoulder_roll.png) | 跨幕 书写、杯子与坐姿待机 | 转转肩膀 | 退回 · 肩几乎没动 |
| [shrug](../review/shrug.png) | 跨幕 视线、键盘与聊天手势 | 耸耸肩 | 退回 · 只翻了左掌，右手还在写字 |
| [sigh_drop](../review/sigh_drop.png) | 跨幕 惊跳、疲劳与偶发动作 | 吸一口气，肩膀一塌，叹出来 | 退回 · 看不出塌肩 |
| [sip_cocoa_cup_both_hands](../review/sip_cocoa_cup_both_hands.png) | 跨幕 日常回应 | 放下笔端起热可可，双手温软捧住杯壁轻轻吹散白气，闭眼小口啜饮暖手后再稳稳放回杯垫 | 退回 · 杯子侧倒约 90°，杯口朝外 |
| [sip_never](../review/sip_never.png) | 跨幕 书写、杯子与坐姿待机 | 端杯子喝水，杯子却一直没碰到嘴，她照样咽了一口 | 退回 · 杯子贴到了嘴上，和 sip_read 一样 |
| [sip_read](../review/sip_read.png) | 跨幕 书写、杯子与坐姿待机 | 端起杯子喝一口，眼睛还在本子上 | 退回 · 杯子贴到了嘴上，和 sip_read 一样 |
| [small_laugh](../review/small_laugh.png) | 跨幕 视线、键盘与聊天手势 | 没出声地笑了一下，肩膀抖了抖 | 退回 · 脸被头发遮住，看不到笑 |
| [smirk_freeze_iris_lock](../review/smirk_freeze_iris_lock.png) | 跨幕 剧情分支与越框 | 嘴角笑意三帧归零，低头抬眼死死锁住镜头 | 退回 · 没有"低头抬眼"，定住的是普通的脸 |
| [social_shake_laser_rain](../review/social_shake_laser_rain.png) | 第五幕 314 安全屋轮播 | M82 社会摇 · 激光雨高频卡点 | 退回 · 手臂姿势一直不变，前臂贴脸，可能穿模 |
| [neck_roll_full](../review/neck_roll_full.png) | 跨幕 惊跳、疲劳与偶发动作 | 闭着眼，慢慢把脖子转一整圈 | 存疑 · 看不到仰头那半圈；眼睛半睁。 |
| [neck_snap_hand_keeps_writing](../review/neck_snap_hand_keeps_writing.png) | 跨幕 异变与同桌 | 右手一秒没停地继续写题，脖子却猛地歪过三十二度停住 | 存疑 · 头只歪了 15–20°，不到 32°；表情偏可爱。 |
| [notebook_page_turn_smooth](../review/notebook_page_turn_smooth.png) | 跨幕 日常回应 | 右手提笔悬停让位，左手捏起右页书角优雅翻过一页并沿中缝轻轻抹平 | 存疑 · 0.30–1.22s 左臂伸直去够页角；之后是点纸，不是沿中缝抹平。 |
| [page_back](../review/page_back.png) | 跨幕 书写、杯子与坐姿待机 | 往回翻一页，看看前面写的 | 存疑 · 0.83s 左页的字闪没了一帧；翻完以后左手交叉压着。 |
| [read_finger](../review/read_finger.png) | 跨幕 书写、杯子与坐姿待机 | 左手指着一行一行往下念，嘴里小声默背 | 存疑 · 手指一直指在空白的右页上。 |
| [sit_back](../review/sit_back.png) | 跨幕 书写、杯子与坐姿待机 | 往椅背上一靠，歇口气 | 存疑 · 看不出靠上椅背。 |
| [sleepy_sway](../review/sleepy_sway.png) | 跨幕 惊跳、疲劳与偶发动作 | 困得脑袋一点一点的 | 存疑 · 幅度小，"惊醒扶正"不明显。 |
| [stance_alien_curiosity_tilt](../review/stance_alien_curiosity_tilt.png) | 第三幕 惊吓与异变 | 非人好奇匀速偏头22度零眨眼审视 | 存疑 · 表情偏萌。 |
| [stance_contract_stillness](../review/stance_contract_stillness.png) | 第三幕 惊吓与异变 | 契约死寂定格零呼吸穿透凝视 | 存疑 · 普通的中性脸，不吓人。 |
| [stand_up](../review/stand_up.png) | 第四幕 空椅及跨幕离席 | 给自己腾地方 | 退回 · 双臂笔直前伸、悬在纸面上方，手没压在近侧桌沿；5.03s 膝盖已经伸直，躯干还水平趴着 |
| [startle_knock_holder_scramble](../review/startle_knock_holder_scramble.png) | 第一幕 起哄与旧笔 | 惊颤碰晃笔筒双掌按桌拦笔缩肩 | 退回 · 没有受惊回缩，像是主动去碰倒的；锁肘 |
| [stifle_yawn_pat_cheeks](../review/stifle_yawn_pat_cheeks.png) | 跨幕 日常回应 | 困意袭来左手掩口憋住一个小哈欠，眼角微眯后双手张开轻轻拍了拍两边脸颊给自己提神 | 退回 · 双手悬在头两侧，像投降 |
| [street_dab_groove](../review/street_dab_groove.png) | 第五幕 314 安全屋轮播 | M76 街舞律动接经典 Dab 定格 | 退回 · 读不出 Dab；从弓步一下回到直立 |
| [street_thomas_groove](../review/street_thomas_groove.png) | 第五幕 314 安全屋轮播 | M71 街舞摇滚下潜回旋步 | 退回 · 人悬空坐着，没有手撑地 |
| [street_windmill_freeze](../review/street_windmill_freeze.png) | 第五幕 314 安全屋轮播 | M72 街舞旋身接斜踢比耶定格 | 退回 · 0.36 秒内从直立变成倒立；和清单写的不一样 |
| [stretch](../review/stretch.png) | 跨幕 起坐、点播和接笔 | /150 放松久坐的肩背 | 退回 · 收势时手腕下垂，像提线木偶 |
| [stretch_far](../review/stretch_far.png) | 跨幕 惊跳、疲劳与偶发动作 | 伸懒腰，胳膊伸得太高了，脖子往后仰得太过，停在那儿 | 退回 · 同上 |
| [stretch_forward](../review/stretch_forward.png) | 跨幕 惊跳、疲劳与偶发动作 | 十指交叉，胳膊往前推出去伸一伸 | 退回 · 两腕交叉成 X，没有十指交叉往前推 |
| [stretch_side](../review/stretch_side.png) | 跨幕 惊跳、疲劳与偶发动作 | 两手举过头顶，往一边侧着拉一拉腰 | 退回 · 躯干没有侧屈，只有头在歪 |
| [tablemate_closeup_push_cup2](../review/tablemate_closeup_push_cup2.png) | 第五幕 同桌 | 近景同桌推杯：左手轻扶桌面第二只热可可杯壁，缓缓向画面左前同桌席位推出12厘米邀你共饮 | 退回 · 头发盖住脸约 2 秒；手可能从笔筒后面穿过；杯子没被推出去 |
| [tap_fingers_desk_2tier](../review/tap_fingers_desk_2tier.png) | 跨幕 异变与同桌 | 左手指尖在桌面上有节奏地敲击，越来越急 | 退回 · 左手被笔筒挡住 |
| [tap_timer](../review/tap_timer.png) | 跨幕 书写、杯子与坐姿待机 | 伸手按一下番茄钟 | 退回 · 握着笔的拳头和计时器重叠 |
| [taunt_lonely_chuckle](../review/taunt_lonely_chuckle.png) | 跨幕 剧情分支与越框 | 托腮半眯着眼冷笑，手指懒洋洋敲着笔杆：没人理你呀 | 退回 · 不是托腮；右臂锁肘；没有敲笔杆 |
| [tease_tip_pen_holder](../review/tease_tip_pen_holder.png) | 第一幕 起哄与旧笔 | 直直盯着镜头，慢慢伸出一根手指把笔筒推倒 | 退回 · 整只手把笔筒拽倒；之后五指僵硬张开 |
| [think_pen_chin](../review/think_pen_chin.png) | 跨幕 书写、杯子与坐姿待机 | 停下笔，另一只手的指节顶着下巴，手肘撑在桌上，笔松松地歪在指间，眼睛还在看题 | 退回 · 像在抱肩，下巴没被托住 |
| [thumbs_up](../review/thumbs_up.png) | 跨幕 视线、键盘与聊天手势 | 低低地比个大拇指 | 退回 · 动作绑错了，变成了看手机 |
| [thunder_startle_react](../review/thunder_startle_react.png) | 跨幕 直播间互动、笔和异常 | 雨夜惊雷/异响定向惊跳与抚胸缓气（声源定向转头→呼吸余震→确认窗帘→无缝回页续写） | 退回 · 没有耸肩；手悬在胸前，没贴上去 |
| [tick_todo](../review/tick_todo.png) | 跨幕 书写、杯子与坐姿待机 | 伸手在右下角的便利贴上打个勾 | 退回 · 两手重叠；打勾打在了本子上，不在便签上 |
| [tilt_head](../review/tilt_head.png) | 跨幕 视线、键盘与聊天手势 | 歪着头想了一下 | 退回 · 一直低头写字 |
| [tuck_hidden](../review/tuck_hidden.png) | 跨幕 惊跳、疲劳与偶发动作 | 把头发别到背对镜头那边的耳后，手在脑后停了太久 | 退回 · 手捂住眼睛和鼻子，像在捏鼻子 |
| [twisted_pen_tap_return](../review/twisted_pen_tap_return.png) | 第三幕 惊吓与异变 | 用笔敲桌敷衍 | 退回 · 笔没握在手里；回去的路线绕了个大弧 |
| [twisted_perfunctory_demo](../review/twisted_perfunctory_demo.png) | 第三幕 惊吓与异变 | 半幅僵腕假笑零眨眼敷衍营业 | 退回 · 双手大幅举起，像投降 |
| [type_hesitate](../review/type_hesitate.png) | 跨幕 视线、键盘与聊天手势 | 打了几个字停住，删掉一点又接着打 | 退回 · 手压在本子上打字，键盘不在手下 |
| [type_long](../review/type_long.png) | 跨幕 视线、键盘与聊天手势 | 在键盘上打一段长一点的回复 | 退回 · 手压在本子上打字，键盘不在手下 |
| [type_notes](../review/type_notes.png) | 跨幕 视线、键盘与聊天手势 | 在电脑上打字整理笔记 | 退回 · 手压在本子上打字，键盘不在手下 |
| [type_short](../review/type_short.png) | 跨幕 视线、键盘与聊天手势 | 在键盘上打一句短的回复 | 退回 · 手压在本子上打字，键盘不在手下 |
| [type_loop](../review/type_loop.png) | 跨幕 视线、键盘与聊天手势 | 持续输入 | 退回 · 一开始手里就拿着手机 |
| [uncaught_pen_fade_to_blackout](../review/uncaught_pen_fade_to_blackout.png) | 第一幕 起哄与旧笔 | 没人帮她捡笔，脸上的笑一点点淡到零，收回手 | 退回 · 锁肘；没有笑意渐收；不在黑场里就复位了 |
| [upright_holder_pick_one_by_one](../review/upright_holder_pick_one_by_one.png) | 第一幕 起哄与旧笔 | 接住旧圆珠笔扶正笔筒，再把散在桌上的四支笔一支一支捡回笔筒 | 退回 · 道具状态跳变；笔筒瞬移回原位 |
| [vod_dm_intercept_erase](../review/vod_dm_intercept_erase.png) | 跨幕 剧情分支与越框 | 笔尖骤停猛然转头锁死镜头，左手指尖横抹桌沿抹除私信 | 退回 · 左臂锁肘，没有横抹 |
| [volume_reach](../review/volume_reach.png) | 跨幕 直播间互动、笔和异常 | 退椅撑桌起身探出，左手撑桌，右手捏住滑块拉高音量，再坐回去 | 退回 · 头出了画面；没有推椅撑桌；滑块在画面外 |
| [welcome_pause_tuck_wave](../review/welcome_pause_tuck_wave.png) | 跨幕 日常回应 | 停下笔抬眼看见新进直播间的同桌，左手轻拢耳畔碎发后收肘对着镜头浅笑挥手打招呼 | 退回 · 场景里留着倒下的笔筒；挥手是两根指头 |
| [window_linger](../review/window_linger.png) | 跨幕 惊跳、疲劳与偶发动作 | 看完窗外头转回来了，眼睛却还留在窗户那边 | 退回 · 两只眼睛看向相反的方向 |
| [write_card](../review/write_card.png) | 跨幕 书写、杯子与坐姿待机 | 一笔一笔写得很认真，写完吹一吹墨 | 退回 · 没有卡片，没有吹墨 |
| [yawn_cover](../review/yawn_cover.png) | 跨幕 书写、杯子与坐姿待机 | 捂着嘴打了个哈欠 | 退回 · 手捂的是眼睛 |
| [yawn_stifle](../review/yawn_stifle.png) | 跨幕 惊跳、疲劳与偶发动作 | 憋住一个哈欠，嘴抿着，眼睛有点湿 | 退回 · 手没抬起来 |
| [zombie_thriller_dance](../review/zombie_thriller_dance.png) | 第五幕 314 安全屋轮播 | M84 Thriller · 迈克尔僵尸舞 | 退回 · 像 Dab，不像 Thriller |
| [stance_shell_rejection_glitch](../review/stance_shell_rejection_glitch.png) | 第三幕 惊吓与异变 | 躯壳排异三帧骨骼抽动瞬间归零 | 存疑 · 动作辨识度 |
| [tap_pen](../review/tap_pen.png) | 跨幕 书写、杯子与坐姿待机 | 拿笔在本子上轻轻点几下 | 存疑 · 动作辨识度 |
| [tuck_hair_pearl_pin](../review/tuck_hair_pearl_pin.png) | 跨幕 日常回应 | 停笔微侧头，右手食中指避开右鬓珍珠发卡轻柔地将垂落的鬓发拢到右耳后 | 存疑 · 动作辨识度 |
| [write_burst](../review/write_burst.png) | 跨幕 惊跳、疲劳与偶发动作 | 一阵一阵地猛写，停一下，又接着写 | 存疑 · 动作辨识度 |
| [write_fast](../review/write_fast.png) | 跨幕 书写、杯子与坐姿待机 | 埋头写得飞快，像是突然有了思路 | 存疑 · 动作辨识度 |
| [write_think](../review/write_think.png) | 跨幕 书写、杯子与坐姿待机 | 写几笔停一下，笔尖点点本子再接着写 | 存疑 · 动作辨识度 |
