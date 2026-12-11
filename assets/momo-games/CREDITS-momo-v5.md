# 素材来源

## 音乐

站内所有背景音乐都是为这个站原创的：现在的歌单 8 首和休息曲 2 首（钢琴），两年前的歌单 6 首（木吉他），一年前的歌单 6 首（合成器）。和弦、旋律、曲式都是手写的（`tools/music/songs.py`、`tools/music/songs_era.py`），用下面这些免费音色库渲染（`tools/music/lofi.py`），再做 lo-fi 和老录音处理（`tools/music/export_site.py`）。没有用任何现成的曲子、采样循环或人声。

音色库只提供乐器的声音，曲子本身不受这些许可约束，这里照样注明出处：

| 音色库 | 用在哪 | 许可 | 署名 |
|---|---|---|---|
| Upright Piano KW（FreePats，2022-02-21） | 立式钢琴 | CC0 1.0 | 不需要 |
| Salamander Grand Piano V3（FreePats 的 SF2 版，2020-06-02） | 三角钢琴 | CC BY 3.0 | Alexander Holm，"Salamander Grand Piano" |
| Spanish Classical Guitar（FreePats，2019-06-18） | 尼龙弦吉他 | CC0 1.0 | 不需要 |
| FSS Steel String Guitar（FreePats，2020-05-21） | 钢弦吉他 | GPL，附 FreePats 采样例外条款 | Gary Campion，FreePats 修改 |
| Kalimba（FreePats，2019-07-23） | 卡林巴 | CC0 1.0 | 不需要 |
| GeneralUser GS v2.0.3 | 低音提琴、电贝斯、合成贝斯、鼓组（含刷子和 808）、电钢琴、颤音琴、八音盒、合成器、铺底 | 可自由用于任何音乐创作，私人或商业均可 | S. Christian Collins |

- FreePats：https://freepats.zenvoid.org/
- GeneralUser GS：https://github.com/mrbumpy409/GeneralUser-GS

## 音效和环境声

雨、笔、翻页、杯子、椅子、键盘、雷都是网上找的真实录音，剪过、滤过波、统一过响度，雨和底噪做成了无缝循环。台灯的嗡嗡声、弹幕提示音、礼物提示音、番茄钟铃声，还有手机握持声和电流声，都是用代码合成的（`tools/sound/synth.py`），原创。番茄钟铃声用的是 GeneralUser GS 的八音盒音色（音色库的许可见上面）。

需要署名的（CC BY）：

| 文件 | 原始录音 | 作者 | 许可 |
|---|---|---|---|
| `page_1.mp3` `page_2.mp3` `page_3.mp3` | "Pages being turned"，https://freesound.org/s/444814/ | CUeckermann | CC BY 3.0（https://creativecommons.org/licenses/by/3.0/），已剪辑和滤波 |
| `chair_1.mp3` `chair_2.mp3` | "Sitting on Office Chair.wav"，https://freesound.org/s/595893/ | Anrichcvs | CC BY 4.0（https://creativecommons.org/licenses/by/4.0/），已剪辑和滤波 |
| `drip.mp3` | "Water Drop Single"，https://freesound.org/s/536113/ | EminYILDIRIM | CC BY 4.0，已剪辑和滤波 |
| `pound_glass_1.mp3` `pound_glass_2.mp3`（截图发疯：手掌拍窗） | "Banging against window (Dry)"，https://freesound.org/s/803842/ | OpenNSFW | CC BY 4.0，已剪辑和统一响度 |
| `pound_glass_3..6`、`crack_tick_*`、`crack_spread_*`、`glass_creak_*`、`shatter_pane`、`palm_squeak`（截图发疯） | freesound 261068、376607、379008、422623、174754、155620、396053 | tompallant、Soundkrampf、13FPanska_Cerny_Jan、Aurelon、sgarrison2127、samueljustice00、EricsSoundschmiede | CC0 1.0，已剪辑和统一响度 |

公共领域（CC0，不需要署名，这里照样注明）：

| 文件 | 原始录音 | 作者 |
|---|---|---|
| `rain_distant.mp3` | "Indoors_Day_Rainy_01.wav"，https://freesound.org/s/502692/ | MrFossy |
| `rain_window.mp3` | "Rain, light on window, interior, winter, 2011.wav"，https://freesound.org/s/577297/ | TRP |
| `rain_gutter.mp3` | "Rain gutter zleb 003.wav"，https://freesound.org/s/652260/ | frenkfurth |
| `realroom.mp3` | "rain_18_20_16.wav"（手机录的窗边雨），https://freesound.org/s/205958/ ，叠加合成的握持声和 50 Hz 电流声 | bitkar |
| `room_tone.mp3` | "Roomtone Bedroom Small Quiet"，https://freesound.org/s/427838/ | leonelmail |
| `thunder_1.mp3` | "Distant Thunder Clap_Gentle.wav"，https://freesound.org/s/347562/ | mikala_oidua |
| `thunder_2.mp3` | "Distant Thunder 4"，https://freesound.org/s/581125/ | Fission9 |
| `thunder_3.mp3` | "Distant Thunder"，https://freesound.org/s/361401/ | richwise |
| `pen.mp3` | "사각사각 필기 소리"（自动铅笔写字），https://freesound.org/s/833488/ | Ban_cheong |
| `keys.mp3` | "quiet typing on laptop computer"，https://freesound.org/s/721033/ | lmz36 |
| `erase_1.mp3` `erase_2.mp3` | "Pencil Eraser Erasing"，https://freesound.org/s/383861/ | （已注销的 Freesound 用户） |
| `cup_down_1.mp3` `cup_down_2.mp3` | "Mug On Table: Setting Down and Picking Up"，https://freesound.org/s/839346/ | haus.the.child |
| `chair_3.mp3` | "Office chair creaking"，https://freesound.org/s/767051/ | ThabzMalik |
| `bed_campfire.mp3` | "Wood fire crackling, near flames"，https://freesound.org/s/779877/ | felix.blume |
| `bed_cafe.mp3` | "Restaurant Atmosphere (crowded)"，https://freesound.org/s/422097/ | felix.blume |
| `bed_library.mp3` | "Quiet library ambience"，https://freesound.org/s/620683/ | xkeril |

原创（合成）：`lamp_hum.mp3`、`ping.mp3`、`gift.mp3`、`bell.mp3`。每个文件的剪辑点、处理参数和测得的响度记在 `data/sfx.json` 里。

## 人声

`audio/voice/` 里的两段备用人声（「喂……」「……你还在吗」）和现场合成的昵称，都是本机用 Fun-CosyVoice3-0.5B 合成的。

- 模型：Fun-CosyVoice3-0.5B（FunAudioLLM / 通义实验室），Apache License 2.0，https://github.com/FunAudioLLM/CosyVoice
- 音色：用 MiniMax 的音色设计功能生成的虚拟声音，当作零样本提示音，不是任何真人的录音，也没有克隆任何人。
- 语音服务每次合成几个候选，用 UTMOS22（SpeechMOS，MIT）和 CAM++ 声纹相似度挑一个。挑音色时还用 Whisper large-v3（MIT）核对了读音，这个只在制作时用。网页里都不带。

## 声音 · v5 新增

这一节只记 v5 新加的声音（`audio/sfx/` 里的下面这些文件、`audio/music/homepage/midi.mp3`、`js/audio.js` 里实时合成的脚步）。处理脚本、用到的 TTS 原始片段和检查用的频谱图在 `art/v5/audio/v5_audio_agent/`（主脚本 `render.py`）。

| 文件 | 来源 | 许可 |
|---|---|---|
| `chicken_phone.mp3` | 网上流传的梗音频「鸡在树上尖叫」（myinstants，用户指定的素材），原声，只做了 70 Hz 高通、轻压缩和统一音量 | 网络梗音频，来源站没有标注许可，本站只做非商用引用 |
| `chicken_broken.mp3` `scream_tail.mp3` | 开头 1.3 秒和上一个完全一样；之后像磁带被拖住：变速降调、抖晃（wow/flutter）、磁带饱和、掉磁和底噪，鸡叫一路往下沉，在爆点（5.86 秒）戛然而止。只有鸡叫：那一下的尖叫是 `scream_hit.mp3`（`WW.audio.scream`），不叠第二声。`scream_tail.mp3` 是 `scream_hit` 那声尖叫（freesound 609973，作者 starnezio，https://freesound.org/s/609973/ ）被切掉的后半段，网页里放到你身后（`WW.audio.screamTail`） | 梗音频同上；尖叫 CC0 1.0；处理部分原创 |
| `pat.mp3` `cloth_drop.mp3` `phone_drop.mp3` `flame.mp3` `dialup.mp3` `glitch_burst.mp3` | 全部用代码合成（拍肩、手绢落地、手机掉在桌上、火苗、拨号上网握手、数字撕裂和雪花声），没有用任何录音。拨号声按老式调制解调器的信令写：拨 163、2100 Hz 应答音、V.21 调频、探测音、训练噪声 | 原创 |
| `yq_rustle.mp3` `yq_burn.mp3` `yq_hiss.mp3`（赛博阴气 `js/yinqi.js`：纸钱被捻了一下、很轻的烧纸声、一下硬嘶） | 全部用代码合成，没有用任何录音：带通噪声做的细小折纸脆响和纸面摩擦；低通噪声的火舌呼吸加上越来越密又散掉的噼啪小爆点；2 毫秒起、1 毫秒硬切的高通白噪声。脚本 `art/v5/audio/v5_audio_agent/yinqi_build.py` | 原创 |
| `kids_count.mp3` `whisper_quiz.mp3` `numbers.mp3` | 本机 Fun-CosyVoice3 合成的她的声音（见上一节「人声」）：「一、二、三」升调后叠成几个孩子、推到很远的院子里；「好。」用 LPC 换成气声，做成耳语；「二、六、零、一、三」每个数字只录一次，像磁带拼接那样重复使用，再加短波电台的衰落和杂音。**没有用任何真人录音，也没有任何孩子的录音** | 原创 |
| `audio/music/homepage/midi.mp3` | 本站原创的「下雨的周二」旋律，用 GeneralUser GS（许可见「音乐」一节）的通用 MIDI 音色渲染，故意走音、22 kHz 的廉价声卡音质，72 秒无缝循环 | 原创 |
| 脚步（`WW.audio.steps`） | 网页里实时合成：脚跟和脚掌激起木地板的几个振动模态、袜子摩擦、偶尔的地板吱声，再按位置放进她的房间或你家里（HRTF） | 原创 |
| `key_near.mp3` | 15 下单独的笔记本按键（按下和弹起），取自 freesound 346589「Laptop Keyboard」，作者 bassboybg，https://freesound.org/people/bassboybg/sounds/346589/ ；只做了切段、80 Hz 高通和统一音量 | CC0 1.0 |
| 高潮的心跳和低鸣、回车键落底、身后的呼气、探身时的闷响（`WW.audio.swell` / `sent` / `peek`） | 网页里实时合成。探身时的椅子声用的是本站已有的 `chair_1.mp3`（见上面「音效」） | 原创 |
| 弹幕朗读提示音（`WW.audio.chime`）、音乐的抖晃和削波失真（`music.distort`）、机械声（`WW.audio.mech`，用她自己的 TTS 做调制信号的声码器）、画面错乱时底下的低鸣（`corrupt('stretch')`） | 网页里实时合成 | 原创 |
| 下面这些是真实录音，取代了原来网页里合成的版本（调用方式不变）。来源整理在 `art/v5/audio/sourced/manifest.json`，切段和音量见 `art/v5/audio/v5_audio_agent/sourced_build.py` | | |
| `sting_hit.mp3` `sting_screech.mp3`（刺耳声 `sting`） | freesound 830244「Jumpscare」，作者 IENBA，https://freesound.org/s/830244/ ；freesound 735800「goofy instrument string screech 2」，作者 leochavolla，https://freesound.org/s/735800/ | CC0 1.0 |
| `knock_hit_1`–`knock_hit_10.mp3`（身后的敲门声 `knock`，每一下单独切出来） | freesound 629987「Knocking on Wood Door (1)」Flem0527，https://freesound.org/s/629987/ ；144947 / 144949「Knock_3 / Knock_2」（作者已注销），https://freesound.org/s/144947/ https://freesound.org/s/144949/ ；408590「Two_knocks」miguelab1998，https://freesound.org/s/408590/ | CC0 1.0 |
| `pen_tap_1`–`pen_tap_12.mp3`（她用笔敲桌子 `penTap`，每一下单独切出来） | freesound 596550「Tapping Pencil on Desk - Foley」tothrec2，https://freesound.org/s/596550/ （脚本 `art/v5/audio/v5_audio_agent/pentap_build.py`） | CC0 1.0 |
| `step_real_1`–`step_real_9.mp3`（脚步声 `steps`，单步切出来） | freesound 369837「Footsteps, Wood, Socks, Slow Pace」SpliceSound，https://freesound.org/s/369837/ ；531013「Socks on wood footsteps」Noted451，https://freesound.org/s/531013/ | CC0 1.0 |
| `creak_real_1.mp3` | freesound 270859「Wood Creak 11」，作者 RAGE91，https://freesound.org/s/270859/ | CC BY 3.0（https://creativecommons.org/licenses/by/3.0/） |
| `creak_real_2`–`creak_real_4.mp3` | freesound 590171「Creaking in Room 8」Greg_Surr，https://freesound.org/s/590171/ ；390323「Creaking」Lightnessko，https://freesound.org/s/390323/ | CC0 1.0 |
| `breath_out_1.mp3` `breath_out_2.mp3`（身后慢慢呼出的一口气） | freesound 384992「woman sigh」threadzz，https://freesound.org/s/384992/ ；663651「Woman Exasperated Sigh, Breathe Out」monsterthing，https://freesound.org/s/663651/ | CC0 1.0 |
| `pat.mp3` `cloth_drop.mp3` `phone_drop.mp3` `glitch_burst.mp3`（换成了真实录音，文件名不变） | freesound 513428「Pat cloth」annstory4520，https://freesound.org/s/513428/ ；669674「towel dropped」vestibule-door，https://freesound.org/s/669674/ ；66394「impact」110110010，https://freesound.org/s/66394/ ；332711「Glitch」AmicaSys，https://freesound.org/s/332711/ | CC0 1.0 |
| `glitch_stut_1.mp3` `glitch_stut_2.mp3` `static_drop.mp3`（画面卡顿 `glitch`、撕裂 `corrupt('tear')`） | freesound 834162 JW_Audio「Glitch, One-shot, Stutter」，https://freesound.org/s/834162/ ；881736「Digital Data Corruption Glitch」Qvantor，https://freesound.org/s/881736/ ；881758「Signal Lost」Qvantor，https://freesound.org/s/881758/ | CC0 1.0 |
| `cd_tick.mp3` `whine_thin.mp3` `thump_low.mp3` | 一张跳碟 CD 里的一下（freesound 19403「glitchloop4」Notofficial，https://freesound.org/s/19403/ ）；真显像管电视的行频啸叫，降低十倍（693863「CRT TV Whine」Fission9，https://freesound.org/s/693863/ ）；636880「Impact 1b」MathewHenry，https://freesound.org/s/636880/ | CC0 1.0 |
| `ping_soft_1.mp3` `ping_soft_2.mp3`（刷屏时混进去的提示音） | freesound 760369「Message Receive」Froey_，https://freesound.org/s/760369/ ；258269「Mouth pop」jcallison，https://freesound.org/s/258269/ | CC0 1.0 |
| `wrong_note_1`–`wrong_note_3.mp3`（走调的一个音 `corrupt('shadow')`） | 歌单里那台立式钢琴的采样（UprightPianoKW，见「音乐」一节），单音 | 见「音乐」一节 |
| `phone_buzz.mp3` `door_handle.mp3` `door_creak.mp3` `whisper_bed.mp3` `whisper_many.mp3`（新音效，`sfx(name)`） | freesound 384485 mobaudio，https://freesound.org/s/384485/ ；214003 FenrirFangs，https://freesound.org/s/214003/ ；842232 Sandwichbill，https://freesound.org/s/842232/ ；316797「Ghostly Whispers」dimbark1，https://freesound.org/s/316797/ ；193812「Four_Voices_Whispering」geoneo0，https://freesound.org/s/193812/ | CC0 1.0 |
| `door_rattle.mp3`（有人在外面拧锁着的门） | freesound 218994「DoorLocked」，作者 Yap_Audio_Production，https://freesound.org/s/218994/ | CC BY 4.0（https://creativecommons.org/licenses/by/4.0/） |
| `pound_*.mp3` `monitor_creak_*.mp3` `crack_glass.mp3` `crack_plastic.mp3`（截图暴怒时砸屏幕 `pound`） | freesound 872506「drumming with fists on a glass door with metal frame」IGS_EMBSEN，https://freesound.org/s/872506/ ；245941「Glass bang」sophiehall3535，https://freesound.org/s/245941/ ；406261「hit - glass - window 01」Anthousai，https://freesound.org/s/406261/ ；163363「banging window wooden frame」MikaF，https://freesound.org/s/163363/ ；586142「Plastic Window Creaks」Nox_Sound，https://freesound.org/s/586142/ ；610933「Glass Screen Protector Breaking & Cracking」unfa，https://freesound.org/s/610933/ ；868278「Breaking Plastic」ChristopherJngs，https://freesound.org/s/868278/ 。分层、加一点低频，越砸越失真（`art/v5/audio/v5_audio_agent/pound_build.py`） | CC0 1.0 |
| `scream_hit.mp3`（鸡叫那一下的尖叫 `WW.audio.scream`） | 真人女声尖叫：freesound 609973「woman scream」，作者 starnezio，https://freesound.org/s/609973/ ；开头倒放的惊恐吸气：freesound 112557「Frightened Breathing」，作者 nickrave，https://freesound.org/s/112557/ ；叠上降了 7 个半音的鸡叫（来源见上面的鸡叫一行）。尾巴做成磁带被卷住，0.62 秒硬切（`art/v5/audio/v5_audio_agent/scream_build.py`） | CC0 1.0 |
| `audio/voice/` 下她的所有预录台词（问候、回来、我在、木头人、离开时的那些话、`rage_stop` `rage_die`） | 本机 TTS（Fun-CosyVoice3-0.5B，Apache-2.0）用她的音色提示合成，「温柔、带一点笑意」的说法（用户选的）。`rage_die_mech` `rage_die2_mech` 是同一段 TTS 经过网页里机械声的声码器再剪成卡顿 | 原创 |
| `breath_in_1.mp3` `breath_in_2.mp3` `breath_in_3.mp3` | 她说话前的吸气：真实的贴麦呼吸录音，取自 freesound 513408「Woman Breathing ASMR 02」，作者 vero.marengere，https://freesound.org/people/vero.marengere/sounds/513408/ ；只做了切段、120 Hz 高通、8.5 kHz 低通和统一音量 | CC0 1.0 |
| `croak_1.mp3`–`croak_4.mp3` `croak_sting.mp3` | 原创的「咯咯」喉音动机，不是任何电影里的声音。原料是两段真人喉咙的嘎吱声：freesound 786060「Me Throat Creaking」（作者 Breaksmatter2006，https://freesound.org/people/Breaksmatter2006/sounds/786060/ ）和 462865「fry voice low」（作者 zztt，https://freesound.org/people/zztt/sounds/462865/ ）。把录音里的每一下声门脉冲单独切出来，按重新设计的节奏排列（几下分开的咔、越来越快的咯咯、一下卡住、再慢慢拖），加上嘴慢慢张合的共振峰变化。每一下都是录音里真实的喉音，没有合成 | CC0 1.0 |
| `audio/music/arc/box_*.mp3` | 第三段的八音盒版歌单：本站原创的四首歌（下雨的周二、热可可、台灯、晚安）只留旋律，用 GeneralUser GS 的八音盒音色（许可见「音乐」一节）重新渲染，放慢 12%、降低约 40 音分并越来越走音、去掉四分之一以上的音符、加重磁带抖晃（`art/v5/audio/v5_audio_agent/musicbox_build.py`） | 原创 |
| `audio/games/hanky_loop.mp3` `hanky_slow.mp3` `hanky_stop.mp3` `hanky_turn.mp3` | 丢手绢小游戏的童谣：本站原创的旋律（不是《丢手绢》那首歌，只配了原创的唱词「手绢手绢落在谁，不许回头不许说」），离线渲染成 23 秒的无缝循环。音色：GeneralUser GS 的八音盒和钢片琴（许可见「音乐」一节），加上 Versilian Community Sample Library（VCSL）的钟琴和拍手录音（Versilian Studios，CC0 1.0，https://github.com/sgossner/VCSL ）。每个音单独走一点音，整体加磁带抖晃、饱和和房间混响；慢放版放慢到 0.78 倍、再降约 70 音分并压脏；急停和回头的一记是同一批音色做的（磁带刹停、反向的钟琴、低频砸音）。渲染脚本 `hanky_music.py`（小游戏组） | 原创；GeneralUser GS 见上；VCSL CC0 1.0 |
| `audio/music/arc/drone_low.mp3` `drone_dis.mp3` | 第三、四段底下的低鸣：把本站原创歌单里的几小节做极端的频谱拉伸（paulstretch），降调、叠成小二度和三全音（`drones_build.py`）。没有用振荡器，也没有用别人的录音 | 原创 |

「你松手了」直接用了小游戏组的 `audio/voice/games/letgo.mp3`，没有另做。

### 芝士焗饭的连麦（`audio/voice/cheese/`）

| 文件 | 内容和来源 | 许可 |
|---|---|---|
| `start.mp3` `light.mp3` `loop1.mp3` `loop2.mp3` `back.mp3` `safe.mp3` `home.mp3` `bye.mp3` | 观众「芝士焗饭」连麦的八句话（`safe.mp3` 结尾那口半笑的气，是 CosyVoice 的笑声标记合成出来的，不是另找的录音）。本机 Fun-CosyVoice3-0.5B 合成（同上，Apache 2.0），零样本提示音是一段 CC0 的男声普通话朗读：freesound 452374「chinese_poem.wav」，作者 st888，https://freesound.org/s/452374/ （截 2.00–13.85 秒）。没有用任何真实可辨认的人的声音。每句混进他自己的脚步、呼吸和楼梯间混响，再做成电话音质（300–3400 Hz 带通、压缩、Opus 8 kHz 编解码一次）。脚本 `art/v5/audio/v5_audio_agent/cheese_build.py` | 提示音 CC0 1.0；合成和处理部分原创 |
| （同上，混在里面） | 脚步：freesound 643042「Footsteps_Stairs_echo_background_noise_Take_2」作者 TSP-Talk，https://freesound.org/s/643042/ ；368832「Footsteps_Up_Stairs.wav」作者 georgisound，https://freesound.org/s/368832/ ；524781「Walking up stairs.wav」作者 radiojaja，https://freesound.org/s/524781/ 。呼吸：538870「Heavy breath male.WAV」作者 AdrianoAnjos，https://freesound.org/s/538870/ 。楼梯间混响用的脉冲响应：706562「Stairwell impulse response wood spring」作者 wildestshockt，https://freesound.org/s/706562/ | CC0 1.0 |
| `breath.mp3` `bed.mp3` | 循环：他在楼梯上的呼吸（同上 538870 + 643042）；通话的背景声：楼梯间空气声 freesound 155753「stairwellloop.aiff」作者 klangfabrik，https://freesound.org/s/155753/ ，远处日光灯的嗡声 383657「Fluorescent Light Hum」（作者账号已删除），https://freesound.org/s/383657/ ，楼道的环境声 762775「Apartment Building Entrance Ambience」作者 Artem_Zaitsev，https://freesound.org/s/762775/ ，都过同一个电话处理 | CC0 1.0 |

「声音不对」（v5-rethink §4.2：停笔后写字声还在、你耳机里的雨、整分钟的楼上脚步、房间里多一个人的呼吸、绝对安静）没有新文件，用的是上面已经列出的雨声、脚步、呼吸录音，在 `js/audio.js` 里实时摆放。

## 3D 模型和程序库

- 主播模型（占位）：VRM1_Constraint_Twist_Sample，© 2022 pixiv Inc.，VRM Public License 1.0，https://github.com/vrm-c/vrm-specification 。之后会换成本站自己的角色。
- three.js 0.172（MIT），https://threejs.org 。直播画面和 3D 小游戏（`js/games/vr/`）用的是同一份，放在 `vendor/three/`，许可全文见 `vendor/three/LICENSE`。
- @pixiv/three-vrm 3.6.1（MIT），https://github.com/pixiv/three-vrm

## 字体

- 手写字（便利贴、提问箱、会员区标题、她本子上的字和手部机位里的笔记）：龙藏体 Long Cang（© 2018 The Long Cang Project Authors，https://github.com/googlefonts/longcang ），SIL Open Font License 1.1，全文见 `fonts/LongCang-OFL.txt`。用 fonttools 子集化为 GB2312 一级字（3755 字）加常用标点、数字和字母，共 3980 个字形，存为 `fonts/longcang-gb1.woff2`。不在字库里的生僻字（比如观众名字里的）落到系统楷体。

## 图片

- 3D 木头人里墙角那个人（`img/games/vr/corner_a.png` `corner_b.png`）：图像模型（gpt-image-2.6）生成，白底抠图，第二张是在第一张上改的（头转过来一点），没有用任何真实可辨认的人。房间的贴图是代码画的，软木板、书架和窗外是从深夜房间图里裁的。
- 房间（深夜、傍晚、白天、下播）、摄像头画面、真人眼睛、粉丝画、会员表情：图像模型（gpt-image-2.6）生成后再手工挑选、裁切、合成。每张图的提示词和参数存在 `art/v5/images/` 里同名的 `.json`。
- 粉丝画（`img/fanart/`）：以占位模型的截图做角色参考，按每位投稿人各自的画法和工具分别出图（蜡笔、水彩、手机涂鸦、作业本上的圆珠笔、打印出来的贴纸、水粉），每张抽几版、放进页面里比过再定。阿柚那张去掉了脸上的铅笔底稿线（`art/v5/images/_scripts/fa2_noglasses.py`），芝士焗饭那张做成手机画板导出的样子（`fa3_phonepost.py`），在吗那张是在深夜房间图上重画的（`fa7_chair.py`），新出的几张见 `fanart2.py`。
- 会员表情（`img/emotes/`）：图像模型按"主播自己用鼠标画的"出了几版（`emotes2.py`），选一版切成 8 个（`emotes_cut.py`），再加上手抖的线、大小不一的构图和每个略有不同的颜色（`emotes_amateur.py`）。
- 桌上没有杯子的那几张房间图（`img/room/room_*_plate.jpg`），是在原图上只重画杯子那一角，再合成回去。
- 白天的房间改成了阴天下雨：只重画了窗玻璃里的天（`art/v5/images/_scripts/rainyday.py`）。白天的摄像头画面（`img/real/realcam_day.jpg`）由它生成，再做成廉价摄像头的画质。
- 回放缩略图（`img/thumbs/`）：直接截 3D 模型在当前房间图和窗上雨里的画面（`art/v5/images/_scripts/thumbs2.py`），房间换了调色就重截一遍。`*_day.jpg` 是今天白天那几场生成的回放用的白天版本。
- 界面图标和观众头像：手写 SVG。
- 摄像头"泄露画面"（`img/scene/realcam_*.jpg`，深夜和白天各一套）：空房间那张就是 `img/real/realcam` 的同一帧；有人的几张是图像模型（gpt-image-2.6）在这张图上改出来的，再对齐回原图（ECC 单应），只把人那一块抠回来（亮度比轮廓 + 柔和影子），椅子、台灯、显示器、书和桌子永远用原图的像素，所以几张图能逐像素叠在一起切换。最后统一做成廉价摄像头的画质（压暗、偏冷、桶形畸变、720p 噪点、过锐、JPEG）。脚本：`art/v5/images/_scripts/scene_lib.py`、`scene_fg.py`、`scene_gen.py`、`scene_comp.py`、`scene_final.py`。
- "你身后"那组（`img/scene/behind_you*.jpg`）：图像模型生成一个背对镜头、只被显示器照亮的人（显示器后来垫高，好让屏幕整块露出来），屏幕留成纯浅灰，四个角的位置写在 `img/scene/behind_you.json`，页面在上面贴当前的直播页。有人站在椅子后面那张是在同一张图上改出来再合成回去的，白天版本同理。脚本：`scene_behind.py`、`scene_behind_final.py`。
- 暂时离开卡（`img/scene/brb.jpg`）：图像模型按"主播自己画的待机卡"出图，以粉丝画和会员表情做角色参考；撕裂的那一帧（`brb_glitch*.jpg`）是用代码把卡切成横条，露出下面摄像头画面（`realcam_near`），再加错位、色差和压缩块。
- 主播发的照片（`img/photo/`）：草稿纸（第 17 题）、窗外的雨、树上的鸡，都是图像模型生成，按手机照片或手机视频截图的样子裁切，加手机的降噪、锐化、抖动模糊和压缩。窗玻璃里的倒影是在同一张图上改出来的；草稿纸那张，关着的显示器里的倒影只重画了屏幕那一块，以房间图（`img/room/room_night.jpg`）做参考，再左右翻过来（`art/v5/images/_scripts/scene_desk.py`）。
- 手机版"你身后"（`img/scene/behind_you_phone*.jpg`，屏幕位置在 `behind_you_phone.json`）和小林的连麦画面（`img/scene/xiaolin_cam*.jpg`）：同样是图像模型生成一张、再在同一张图上改出"多一个人"和"回头"，只把改动的那一块合成回去，所以几张能逐像素切换。脚本：`scene_plot3.py`、`scene_phone_final.py`、`scene_xiaolin_final.py`。摄像头画面里椅子上那层很淡的雾是代码画的（`scene_lib.chair_mist`）。
- 缓冲拼贴里"找来的"小图（`img/found/`）：图像模型按"2008 年左右小相机拍的、老网页上找来的照片"生成，缩成 320×240、调灰、加老相机锐化和低质量 JPEG（`art/v5/images/_scripts/scene_found.py`）；`chair.jpg` 是从摄像头画面里裁出来的她的空椅子。
- 怪诗便利贴（`img/photo/poem17.jpg`）：桌上那张空白便利贴是图像模型生成的；上面的字是代码按文字一个字一个字排上去的（龙藏体，加上手写的歪斜、大小和压力变化，按便利贴的透视贴上去），所以文案改了可以直接重出（`scene_poem.py`，文字读 `data/her.json` 的 `poem17`）。
- 这几组（scene、photo、found）都没有用任何第三方图片素材。每张生成图的提示词和参数在 `art/v5/images/scene/gen/` 里同名的 `.json`。
- 「猜你喜欢」里别的主播的自习直播缩略图（`img/recs/study_*.jpg`）：图像模型（gpt-image-2.6）生成的普通桌面机位画面（手、书、台灯、图书馆长桌、下雨的窗），没有人脸、没有真人、没有品牌，画里不带字；每张按各自的摄像头加了一点噪点、偏色和压缩，左上角的小计时器是代码画的（DejaVu Sans Mono，自由许可）（`art/v5/images/_scripts/recs_thumbs.py`，提示词在 `art/v5/images/recs/` 同名 `.json`）。
- 惊吓静帧（`img/scare/<void|smile|tilt|real>.png` 和 `*_tears.png`，`*_sq.png` 是 720×720 的版本，每张都有一份同名的 `.jpg`，内容一样、体积小）：占位 3D 模型离线渲染（开发页 `dev/render.html` 的 `STAGE.renderStill`），眼睛、笑、歪头和黑色眼泪都是舞台自己的 `scareFace` 参数，嘴角再用代码拉宽一点；之后用代码加 RGB 错位、撕裂、拖影、坏块和噪点（`art/v5/images/_scripts/scare.py`）。没有血，也没有自残的画面。
- 跳出画框的抠图（`img/scare/peek_top*.png`、`peek_side*.png`、`hand_edge.png`）：同一个模型的渲染，透明底。只有贴着页面边缘的那一边是直的，贴边的位置写在 `img/scare/cutouts.json`（`scare_cutouts.py`）。
- 坏掉的会员表情（`img/emotes/*_x.png`）：在原表情上用代码挖掉眼睛、画成全黑带一个白点，再往下拖一点（`emotes_x.py`），然后和原表情一样缩小、加手抖的线。
- 坏掉的粉丝画（`img/fanart/*_x.jpg`）：图像模型（gpt-image-2.6）只重画眼睛和一处不对劲的细节，再用羽化遮罩合回原图，遮罩外一个像素都不动（`fanart_x.py`）。fa3 那张模型两次都没改，是手画的。
- 坏掉的头像（`img/ui/av-<key>_x.png`）：在原来的头像上用代码加东西：黑眼睛、变黑的雨和蒸汽、椅背里的一张脸、没有头的在吗；三张照片头像（海、焗饭、麦田）是在原图上用代码画上去的（`avatars_x.py`）。`av-her_x.svg` 是界面那边画的。
- 拼贴图（`img/collage/`，`*_thumb.jpg` 是 320×180 的缩略图）：用代码剪、贴、缩放、压成低质量 JPEG。里面的"照片"（眼睛、嘴、门边的脸、毕业合照、人人都换成她的脸的那张）全部是图像模型生成的，不是任何真人；她自己是 3D 模型的渲染；直播页面是本站的截图；椅子那张是 `img/real/realcam.jpg`（`collage_src.py`、`collage_renders.py`、`collage_shot.py`、`collage.py`）。
- 符号（`img/ui/sigil.svg`、`sigil.png`、`sigil_64.png`）和老网页小图（`img/oldweb/`：施工中、计数器、88×31 按钮、分隔线、闪字）：全部用代码画（`sigil.py`、`oldweb.py`），没有用任何素材，也没有扒老网站的图。按钮和闪字上的字用了文泉驿正黑（GPL，带字体例外）、GNU Unifont（SIL OFL 1.1）、思源黑体（SIL OFL 1.1）和 Verdana / Arial（只是把字画进了图里，没有分发字体文件）。
- 平台吉祥物小自习君（`img/mascot/<normal|watch|collage|back|offline>.png`）：原创，手写 SVG 再转 PNG（`mascot_draw.py`），五个状态轮廓完全对齐。`collage` 状态脸上那块剪下来的眼睛是图像模型生成的照片（`mascot_collage.py`）。`*_ghost.png` 是代码做的鬼影帧（`mascot_ghost.py`）。
- 丢手绢的背景（`img/games/hanky_room.jpg`，竖屏用 `hanky_room_p.jpg`）：图像模型（gpt-image-2.6）生成的夜里空教室，课桌推到墙边、地上一个粉笔画的圈、只有走廊的一点光，没有人、没有字。网页里再压暗、加颗粒和一圈暗角，圈、头像、走圈的小孩剪影、蜡烛和手绢都是代码画的（`js/games/hanky.js`），原创。
- 「自习室 1000 天」纪念图（`img/mascot/anniv.jpg`、`anniv_ghost.jpg`）：图像模型以小自习君为参考生成一排玩偶装（都是原创造型，没有参考任何现成作品的角色），再用代码做成褪色、颗粒、色边的老录像截图；鬼影版是同一张图的同一个布局，末尾那个长发剪影也是生成的（`mascot_anniv_api.py`、`mascot_anniv.py`）。
