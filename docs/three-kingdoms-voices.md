# 《三国风云》12 武将独立声线档案与全量原创台词清单

> **文本维护唯一入口**：[threeKingdomsVoices.js](file:///C:/Users/xzp68/.gemini/antigravity/scratch/bomb-cat/public/js/games/threeKingdomsVoices.js)  
> **音频播放与分轨混音引擎**：[threeKingdomsAudio.js](file:///C:/Users/xzp68/.gemini/antigravity/scratch/bomb-cat/public/js/games/threeKingdomsAudio.js)  
> **服务端事件绑定入口**：[threeKingdomsClient.js](file:///C:/Users/xzp68/.gemini/antigravity/scratch/bomb-cat/public/js/games/threeKingdomsClient.js)  
> **本地音频存放路径**：`public/audio/voices/<武将ID>/<动作键>.mp3`（共 12 武将 × 7 动作 = 84 条）  
> **原创声明**：全部台词文案借鉴《三国演义》历史典故与人物气质原创撰写，零照抄《三国杀》原版台词，零使用任何商业原版音频；运行时完全禁止 `window.speechSynthesis` 与在线 API。

---

## 一、盘点：台词触发点与文本维护位置

### 1. 升级前现状盘点
- **旧文本维护位置**：内联在 `public/js/games/threeKingdomsAudio.js` 顶部的 `GENERAL_VOICES` 对象中，仅包含 `skill`（2 条）与 `death`（1 条）。
- **旧触发点**：仅在 `public/js/games/threeKingdomsClient.js` 的 `processEvents()` 中响应 `ev.type === 'skill'` 与 `ev.type === 'death'`，**出杀、出闪、回桃、胜利均未配台词**；且通过浏览器 `window.speechSynthesis` 朗读导致所有武将共享同一个系统机械音。
- **旧选句同步缺陷**：技能台词采用客户端本地自增索引，迟到重连客户端可能与在场玩家错位。

### 2. 升级后台词触发矩阵（全由服务端权威事件同步驱动）

| 动作键 | 中文名 | 权威触发条件（服务端状态/事件） | 优先级 | 同步策略 |
| :--- | :--- | :--- | :---: | :--- |
| `slash` | 出杀 | `ev.type === 'play'` 或 `'respond'` 且 `ev.cardType === 'slash'` | 1 | 按 `ev.playerId` 对应 `generalId` 全员同步触发；同批触发专属技能时自动让位于 `skill` 防截断 |
| `dodge` | 出闪 | `ev.type === 'respond'` 且 `ev.cardType === 'dodge'` | 1 | 同上；如赵云触发「回锋」时自动让位于 `skill` |
| `peach` | 回桃 | `ev.type === 'play'` 或 `'respond'` 且 `ev.cardType === 'peach'` | 2 | 同上；如刘备救人触发「春台」时自动让位于 `skill` |
| `skill_1` / `skill_2` | 武将技能 | `ev.type === 'skill'` | 3 | 按 `ev.seq % 2` 确定性选条，确保全房所有客户端听到完全同一句台词 |
| `victory` | 凯旋胜利 | `state.phase === 'GAME_OVER'` 首次结算 | 4 | 按服务端权威阵营与座位序确定性选定代表胜者武将（主公/忠臣胜优先存活主公，其余取首位存活胜者），全房同步播放 |
| `death` | 阵亡遗言 | `ev.type === 'death'` | 5 | 最高优先级，立即打断普通出牌语音，压低 BGM 后播放 |

### 3. 播放管线硬性规范
- **零机械音 / 零在线 API**：运行时彻底移除 `window.speechSynthesis` 与 `SpeechSynthesisUtterance`，仅加载本地 `public/audio/voices/<generalId>/<actionKey>.mp3`。
- **缺文件静默降级**：文件 404 或解码失败时记入缺失缓存，静默跳过发声、不抛异常、不刷红错、不回退机械音，台词书法气泡照常展示。
- **三轨分流与优先压低（Ducking）**：独立 `bgmGain` / `sfxGain` / `voiceBusGain` 三轨及各自静音开关与滑杆；台词播放瞬间自动按音频实际时长将 BGM 压低至约 24%、音效压低至约 62%，台词结束平滑回升。
- **移动端手势解锁**：首次 `pointerdown` / `touchstart` / `keydown` 才解锁 `AudioContext`；解锁前所有语音触发均静默跳过不排队，避免解锁瞬间爆音叠放。

---

## 二、12 名武将独立声线档案

| 武将 ID | 武将 | 势力 | 技能 | 性别 | 年龄感 | 音色特征 | 语速 | 情绪基调 |
| :--- | :--- | :---: | :---: | :---: | :--- | :--- | :--- | :--- |
| `liubei` | 刘备 | 蜀 | 春台 | 男 | 中年（40–45岁） | 温厚宽润男中音，带君主儒雅感 | 偏缓稳重（0.94×） | 仁德宽厚、礼贤下士、沉着持重 |
| `guanyu` | 关羽 | 蜀 | 赤旌 | 男 | 壮年（42–48岁） | 浑厚低沉男中低音，胸腔共鸣铿锵 | 沉稳有力（0.90×） | 忠义凛然、傲骨威严、不怒自威 |
| `zhangfei` | 张飞 | 蜀 | 破阵鼓 | 男 | 壮年（36–40岁） | 粗犷洪亮沙哑粗嗓，大嗓门爆发力强 | 偏快豪放（1.08×） | 雷霆暴喝、莽撞豪爽、嗜酒好战 |
| `zhugeliang` | 诸葛亮 | 蜀 | 借星 | 男 | 中青年（35–42岁） | 清朗儒雅书生男音，咬字清越如玉 | 舒缓从容（0.88×） | 羽扇纶巾、运筹帷幄、淡泊深远 |
| `zhaoyun` | 赵云 | 蜀 | 回锋 | 男 | 青年（25–28岁） | 清亮昂扬少年将军音，干净利落有穿透力 | 明快矫健（1.04×） | 英气勃发、忠勇无双、凌厉果敢 |
| `caocao` | 曹操 | 魏 | 屯粮 | 男 | 中老年（48–55岁） | 低沉沙厚枭雄男低音，极具压迫感 | 沉着顿挫（0.91×） | 阴沉霸气、深不可测、雄才大略 |
| `simayi` | 司马懿 | 魏 | 伏笔 | 男 | 中老年（50–58岁） | 阴柔低哑老成音，尾音微沉藏城府 | 偏慢克制（0.85×） | 深沉老辣、隐忍蛰伏、冷眼观局 |
| `xiahoudun` | 夏侯惇 | 魏 | 裂甲 | 男 | 壮年（38–44岁） | 冷硬粗砾铁血男音，短促狠厉 | 果决刚硬（1.00×） | 铁血悍勇、暴烈刚直、睚眦必报 |
| `sunquan` | 孙权 | 吴 | 整备 | 男 | 青壮年（30–35岁） | 端方醇厚王者男音，沉稳有力 | 不疾不徐（0.95×） | 少年老成、坐断东南、从容御下 |
| `zhouyu` | 周瑜 | 吴 | 乘潮 | 男 | 青年（28–32岁） | 清雅华丽公子男音，带风流意气与锋芒 | 轻快舒展（0.98×） | 风雅自信、雄姿英发、谈笑破敌 |
| `lvbu` | 吕布 | 群 | 临锋 | 男 | 壮年（32–36岁） | 洪亮霸烈战神男音，狂放高亢极具睥睨感 | 强劲顿挫（1.02×） | 天下无双、狂傲睥睨、战意滔天 |
| `diaochan` | 貂蝉 | 群 | 流袖 | 女 | 青年（20–24岁） | 温婉空灵古典女声，柔中藏锋带幽婉韵味 | 轻柔婉转（0.93×） | 楚楚动人、从容机敏、暗藏连环 |

---

## 三、全量 84 条原创台词与文件路径清单

### 1. 刘备（`liubei` · 春台）
- `public/audio/voices/liubei/slash.mp3` — 双股剑出，非为好杀，只为靖难！
- `public/audio/voices/liubei/dodge.mp3` — 君子避其锋芒，暂退一步。
- `public/audio/voices/liubei/peach.mp3` — 春风化雨，且护袍泽周全。
- `public/audio/voices/liubei/skill_1.mp3` — 春台暖意，留得青山在，岂惧寒霜！
- `public/audio/voices/liubei/skill_2.mp3` — 但有一丝生机，备断不负同袍！
- `public/audio/voices/liubei/death.mp3` — 汉室未兴，竟折于白帝风雪……
- `public/audio/voices/liubei/victory.mp3` — 四海归心，终见汉家日月重明！

### 2. 关羽（`guanyu` · 赤旌）
- `public/audio/voices/guanyu/slash.mp3` — 青龙偃月所向，鼠辈安敢挡道！
- `public/audio/voices/guanyu/dodge.mp3` — 雕虫小技，焉能近关某身！
- `public/audio/voices/guanyu/peach.mp3` — 刮骨尚且谈笑，些许伤痕何足道哉！
- `public/audio/voices/guanyu/skill_1.mp3` — 赤旌猎猎，刀过之处，片甲不留！
- `public/audio/voices/guanyu/skill_2.mp3` — 单刀赴会，纵千军在前亦无所惧！
- `public/audio/voices/guanyu/death.mp3` — 麦城风寒……关某丹心，天地可鉴！
- `public/audio/voices/guanyu/victory.mp3` — 偃月归鞘，今日威名再震华夏！

### 3. 张飞（`zhangfei` · 破阵鼓）
- `public/audio/voices/zhangfei/slash.mp3` — 燕人张翼德在此，吃俺一矛！
- `public/audio/voices/zhangfei/dodge.mp3` — 哈哈！这软绵绵一击，也想伤俺？
- `public/audio/voices/zhangfei/peach.mp3` — 痛快！养足力气再杀他个三百回合！
- `public/audio/voices/zhangfei/skill_1.mp3` — 擂响破阵鼓，躲得了第一矛，躲不过第二矛！
- `public/audio/voices/zhangfei/skill_2.mp3` — 长坂一声喝，管叫尔等肝胆俱裂！
- `public/audio/voices/zhangfei/death.mp3` — 可惜……这坛烈酒，俺还没喝痛快……
- `public/audio/voices/zhangfei/victory.mp3` — 哈哈哈哈！杀得痛快，快给俺满上大碗酒！

### 4. 诸葛亮（`zhugeliang` · 借星）
- `public/audio/voices/zhugeliang/slash.mp3` — 阵势既成，请君试此一击。
- `public/audio/voices/zhugeliang/dodge.mp3` — 轻摇羽扇，此锋已落空处。
- `public/audio/voices/zhugeliang/peach.mp3` — 星火未熄，尚需留身报国。
- `public/audio/voices/zhugeliang/skill_1.mp3` — 七星灯明，顺天借势，此卦当转！
- `public/audio/voices/zhugeliang/skill_2.mp3` — 东风可借，星象亦可移，危局自解。
- `public/audio/voices/zhugeliang/death.mp3` — 秋风五丈原……鞠躬尽瘁，终难逆天……
- `public/audio/voices/zhugeliang/victory.mp3` — 卧龙出山，一切早在隆中算定。

### 5. 赵云（`zhaoyun` · 回锋）
- `public/audio/voices/zhaoyun/slash.mp3` — 常山赵子龙，银枪破敌！
- `public/audio/voices/zhaoyun/dodge.mp3` — 枪花一转，来招尽数卸去！
- `public/audio/voices/zhaoyun/peach.mp3` — 龙胆未衰，再入重围何妨！
- `public/audio/voices/zhaoyun/skill_1.mp3` — 回锋借势，攻守一瞬逆转！
- `public/audio/voices/zhaoyun/skill_2.mp3` — 七进七出，岂容尔等伤我分毫！
- `public/audio/voices/zhaoyun/death.mp3` — 银甲虽染尘血，此生未负托孤之恩……
- `public/audio/voices/zhaoyun/victory.mp3` — 长枪指处，敌阵尽破，幸不辱命！

### 6. 曹操（`caocao` · 屯粮）
- `public/audio/voices/caocao/slash.mp3` — 挡孤前路者，格杀勿论！
- `public/audio/voices/caocao/dodge.mp3` — 哼，这点算计，休想近孤之身。
- `public/audio/voices/caocao/peach.mp3` — 孤命由天，岂会折于此处！
- `public/audio/voices/caocao/skill_1.mp3` — 伤孤一分，便为魏武多积十分军资！
- `public/audio/voices/caocao/skill_2.mp3` — 乱世争锋，忍此微痛，方吞天下！
- `public/audio/voices/caocao/death.mp3` — 铜雀台冷……山河未一，孤实不甘……
- `public/audio/voices/caocao/victory.mp3` — 沧海横流，终究是孤笑到最后！

### 7. 司马懿（`simayi` · 伏笔）
- `public/audio/voices/simayi/slash.mp3` — 蛰伏已久，该落这一子了。
- `public/audio/voices/simayi/dodge.mp3` — 鹰视狼顾，岂会毫无防备？
- `public/audio/voices/simayi/peach.mp3` — 熬得过寒冬，方能等来春晓。
- `public/audio/voices/simayi/skill_1.mp3` — 破我明计？恰恰踩中我暗藏的伏笔。
- `public/audio/voices/simayi/skill_2.mp3` — 你以为化险为夷，实则已入我局中。
- `public/audio/voices/simayi/death.mp3` — 算尽天下人心，终难算透大限……
- `public/audio/voices/simayi/victory.mp3` — 能忍人之不能忍，这盘棋，自然归我。

### 8. 夏侯惇（`xiahoudun` · 裂甲）
- `public/audio/voices/xiahoudun/slash.mp3` — 铁矛穿胸，看你往哪逃！
- `public/audio/voices/xiahoudun/dodge.mp3` — 哼，刀锋太慢！
- `public/audio/voices/xiahoudun/peach.mp3` — 区区箭创，拔了便是！
- `public/audio/voices/xiahoudun/skill_1.mp3` — 敢伤我者，必裂其甲、断其刃！
- `public/audio/voices/xiahoudun/skill_2.mp3` — 这笔血债，今日当场便要讨回！
- `public/audio/voices/xiahoudun/death.mp3` — 独目犹视沙场……曹公大业，托付诸君……
- `public/audio/voices/xiahoudun/victory.mp3` — 敌首已破，曹魏铁骑无人可挡！

### 9. 孙权（`sunquan` · 整备）
- `public/audio/voices/sunquan/slash.mp3` — 江东兵锋所指，敢不臣服！
- `public/audio/voices/sunquan/dodge.mp3` — 有长江天险在，何惧北风！
- `public/audio/voices/sunquan/peach.mp3` — 休养生息，江东基业万世可期。
- `public/audio/voices/sunquan/skill_1.mp3` — 甲胄既齐，江东水师威势自盛！
- `public/audio/voices/sunquan/skill_2.mp3` — 整军备武，稳守东南半壁江山！
- `public/audio/voices/sunquan/death.mp3` — 江东父老……切勿轻弃祖业……
- `public/audio/voices/sunquan/victory.mp3` — 坐断东南战未休，今日江东定鼎！

### 10. 周瑜（`zhouyu` · 乘潮）
- `public/audio/voices/zhouyu/slash.mp3` — 剑随弦动，锋芒已至！
- `public/audio/voices/zhouyu/dodge.mp3` — 曲有误尚可知，此招岂能瞒我？
- `public/audio/voices/zhouyu/peach.mp3` — 清风拂襟，精神已复。
- `public/audio/voices/zhouyu/skill_1.mp3` — 借风乘潮，令赤壁敌舟尽化灰烬！
- `public/audio/voices/zhouyu/skill_2.mp3` — 琴音未落，火势与怒涛已卷大江！
- `public/audio/voices/zhouyu/death.mp3` — 大江东去……惜瑜壮志未酬……
- `public/audio/voices/zhouyu/victory.mp3` — 羽扇谈笑间，樯橹皆已灰飞烟灭！

### 11. 吕布（`lvbu` · 临锋）
- `public/audio/voices/lvbu/slash.mp3` — 方天画戟在此，谁敢接我一击！
- `public/audio/voices/lvbu/dodge.mp3` — 赤兔一跃，蝼蚁怎及我半步！
- `public/audio/voices/lvbu/peach.mp3` — 区区皮外伤，还不够给本将热身！
- `public/audio/voices/lvbu/skill_1.mp3` — 越是强敌当前，越合我意，一戟碎之！
- `public/audio/voices/lvbu/skill_2.mp3` — 天下群雄并起，无非戟下尘埃！
- `public/audio/voices/lvbu/death.mp3` — 白门楼寒……世间从此再无飞将……
- `public/audio/voices/lvbu/victory.mp3` — 哈哈！普天之下，果然无人是本将对手！

### 12. 貂蝉（`diaochan` · 流袖）
- `public/audio/voices/diaochan/slash.mp3` — 月下轻挥，莫小觑女子锋芒。
- `public/audio/voices/diaochan/dodge.mp3` — 罗袖轻拂，君可看清奴家身姿？
- `public/audio/voices/diaochan/peach.mp3` — 花露润心，且惜良辰美景。
- `public/audio/voices/diaochan/skill_1.mp3` — 袖舞流光，暗藏几重连环谋算。
- `public/audio/voices/diaochan/skill_2.mp3` — 拜月轻步，满盘局势已在掌中。
- `public/audio/voices/diaochan/death.mp3` — 红颜如梦，终随落花归尘……
- `public/audio/voices/diaochan/victory.mp3` — 一笑倾城，天下豪杰终归袖底。

---

## 四、音频预生成方案与后续升级选型

### 本次已落地生成方案（免费开源 · 零账号注册 · 本地静态资源）
- **生成管线**：使用免费开源 `edge-tts`（5 组原生中文神经网络声优：`YunyangNeural`、`YunjianNeural`、`YunxiNeural`、`YunJheNeural`、`XiaoxiaoNeural`）结合 `ffmpeg` 离线声道建模（按武将年龄/体型定制语速、基频、声道共振峰缩放 `0.86–1.04`、人物专属频段 EQ、动态压缩与 `-16 LUFS` 响度统一），离线预生成全部 **84 条** 24 kHz 单声道 48 kbps 干声 `.mp3` 文件（总计约 **1.79 MB**），运行时由浏览器 Web Audio 大厅混响器实时叠加战场氛围。
- **优势**：零付费、零注册、零运行时外网依赖；12 名武将音色、年龄感、语速与频段特征清晰分层，彻底告别 `speechSynthesis` 单一机械音。

### 后续如需影视级情感演绎的 TTS 选型参考（可选升级）
播放管线与 `public/audio/voices/<武将ID>/<动作>.mp3` 目录结构完全解耦，日后只需直接替换对应 `.mp3` 文件即可无痛升级：

| 方案 | 特点与表现力 | 成本与门槛 | 适用场景 |
| :--- | :--- | :--- | :--- |
| **当前方案：Edge-TTS + FFmpeg 声道塑形**（已落地） | 吐字标准无机械味、12 将音色可区分、体积小 | 免费、免注册、已生成 84 条 | 开箱即用，当前最优零成本方案 |
| **CosyVoice 2 / Fish-Speech / GPT-SoVITS（本地开源）** | 支持参考音频克隆与嘶吼/冷笑/悲叹等戏剧化情绪 | 免费开源，但需本机 GPU（6–12 GB 显存）或云端算力 | 追求接近古装影视配音的极端情绪爆发 |
| **Gemini 3.8 Flash TTS（`--voice-prompt`）/ MiniMax / 火山豆包语音** | 自然语言精准控制年龄/腔调/戏感，支持吼叫与气声 | 需用户自行配置 API Key / 按量计费 | 预算允许时一键批量重录全套 84 条 |

