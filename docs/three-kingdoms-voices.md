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
- `public/audio/voices/zhangfei/slash.mp3` — 燕人张翼德在此——吃俺一矛！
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
- `public/audio/voices/zhugeliang/skill_1.mp3` — 七星灯明……顺天借势，此卦，当转。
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
- `public/audio/voices/caocao/slash.mp3` — 哼……挡孤前路者，格杀勿论！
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
- `public/audio/voices/diaochan/dodge.mp3` — 呵呵，罗袖轻拂……君可看清，奴家身姿？
- `public/audio/voices/diaochan/peach.mp3` — 花露润心，且惜良辰美景。
- `public/audio/voices/diaochan/skill_1.mp3` — 袖舞流光，暗藏几重连环谋算。
- `public/audio/voices/diaochan/skill_2.mp3` — 拜月轻步，满盘局势已在掌中。
- `public/audio/voices/diaochan/death.mp3` — 红颜如梦，终随落花归尘……
- `public/audio/voices/diaochan/victory.mp3` — 一笑倾城，天下豪杰终归袖底。

---

## 四、首期 4 条先锋试听表演设计案（盲听达标后再扩展 12 将）

> **原则**：严禁匀速念字、严禁普通机械 TTS（已移除此前试产的 Edge-TTS 批量音频）与浏览器 `speechSynthesis`，严禁截取/复制《三国杀》或三国影视原版音频。仅借鉴古典历史剧与舞台配音的腔调、气口、重音与节奏起伏，先做以下 4 条先锋试听；盲听能清晰分清角色且听不出机器朗读后，再扩展至全部 12 名武将。

### 1. 张飞 · 出杀（`public/audio/voices/zhangfei/slash.mp3`）
- **台词**：`燕人张翼德在此——吃俺一矛！`
- **目标声线**：36–40 岁粗犷猛将｜浑厚沙哑大嗓门、强胸腔共鸣、带野性与豪气。
- **表演节拍与气息设计**：
  - `[深吸气挺胸]` → 前半句「**▲燕人张翼德**」压低嗓门咬字发力、稳中带怒，「**在此**」猛然拔高吼出；
  - `[停顿 0.35s + 粗重短气口]`；
  - 后半句陡然加速爆发咆哮「**▲吃俺——▲一矛！**」，尾字短促炸裂、不可拖平。
- **情感合成导演词（参考）**：`粗犷豪迈的猛将嗓音，沙哑洪亮，先沉声自报家门，短暂蓄气后雷霆暴喝冲锋，极具战意与爆发力，绝不匀速播报。`

### 2. 诸葛亮 · 借星（`public/audio/voices/zhugeliang/skill_1.mp3`）
- **台词**：`七星灯明……顺天借势，此卦，当转。`
- **目标声线**：35–42 岁儒雅名相｜清朗温润男中音、字正腔圆、气定神闲。
- **表演节拍与气息设计**：
  - 起音轻缓带细微气息声，从容念出「七星灯明」；
  - `[停顿 0.45s（轻摇羽扇的留白）]`；
  - 「顺天借势」语速舒展微扬，带胸有成竹的笃定感；
  - 「此卦」轻落顿住 `[停顿 0.25s]`；
  - 尾二字「**▲当转**」略放慢、声线下沉收定，举重若轻、余韵悠长。
- **情感合成导演词（参考）**：`温润清雅的古装中年谋士男声，从容不迫、气定神闲，停顿自然有呼吸感，尾字沉稳笃定。`

### 3. 曹操 · 出杀（`public/audio/voices/caocao/slash.mp3`）
- **台词**：`哼……挡孤前路者，格杀勿论！`
- **目标声线**：48–55 岁乱世枭雄｜低沉微沙厚重男低音、城府深沉、不怒自威。
- **表演节拍与气息设计**：
  - `[鼻腔轻冷哼「哼」带冷笑气口]` → `[停顿 0.40s（冷眼俯视压迫感）]`；
  - 「挡**▲孤**前**▲路**者」压低音量慢吐、字字带锋；
  - `[停顿 0.25s]`；
  - 骤然转冷转狠、语速加快斩钉截铁吐出「**▲格杀、▲勿论！**」，尾音斩断、杀气凌冽。
- **情感合成导演词（参考）**：`低沉微沙的帝王枭雄嗓音，先冷哼轻蔑、慢语蓄压，停顿后骤然狠厉下令，先抑后扬、极具威慑力。`

### 4. 貂蝉 · 出闪（`public/audio/voices/diaochan/dodge.mp3`）
- **台词**：`呵呵，罗袖轻拂……君可看清，奴家身姿？`
- **目标声线**：20–24 岁古典佳人｜清润柔婉女声、带细腻气声与灵动韵味（避免甜腻播音腔）。
- **表演节拍与气息设计**：
  - `[轻柔掩口笑声气口「呵呵」]` 自然带出，不可生硬念成两个字；
  - 「罗袖轻拂」语速舒缓柔和、微带气声流动；
  - `[停顿 0.35s（轻盈转身留白）]`；
  - 「君可看清」语调轻巧微扬，藏着从容与一丝戏谑；
  - `[轻停 0.20s]` → 「**▲奴家身姿？**」尾音轻挑上扬收尾，柔中带锋、摇曳生姿。
- **情感合成导演词（参考）**：`清丽温婉的古装青年女声，轻笑自然带气息感，语调婉转灵动、从容含蓄，尾音轻扬带一丝机敏笑意。`

---

## 五、当前环境盘点与高质量配音生成选型方案（待确认）

### 1. 本机实测条件（诚实汇报，不硬凑质量）
- **已排除**：浏览器 `window.speechSynthesis`（已彻底删除）与普通 `edge-tts`（实测播音人机感重、无真实情感/气口演绎，已彻底撤回此前生成的 84 条 `.mp3`，当前 `public/audio/voices/manifest.json` 置空，游戏内缺文件静默降级、0 报错、0 404 刷屏，书法台词气泡照常显示）。
- **硬件与密钥现状**：本机无 NVIDIA 独立显卡（无 `nvidia-smi`），且仅安装 Python 3.15（无法在本地流畅运行 CosyVoice 2 / IndexTTS-2 / Fish-Speech GPU 推理）；同时未配置任何商业情感语音 API Key（`GEMINI_API_KEY`、`MINIMAX_API_KEY`、`ELEVENLABS_API_KEY`、`FISH_API_KEY`、`DASHSCOPE_API_KEY` 等均未设置，严格遵守不擅自注册付费服务的约束）。

### 2. 四套高表现力方案供拍板（先做上述 4 条先锋试听）

| 方案 | 表现力与中文古装适配度 | 落地方式 | 成本 / 前置条件 |
| :--- | :--- | :--- | :--- |
| **方案 A：MiniMax 海螺语音（Speech-02-HD）或 火山豆包大模型情感语音（推荐首选）** | **中文古装戏感第一梯队**：对张飞暴喝、曹操冷哼、诸葛亮从容、貂蝉轻笑的中文腔调与断句最自然，几乎听不出机器感 | 你可在海螺/豆包官网用上文 4 组导演词直接试出 4 条，或提供 API Key 由我写脚本按表演分段微调生成这 4 条 | 官网新户常带免费试用额度；按量计费极低（4 条约几分钱） |
| **方案 B：Gemini 3.8 Flash TTS（本机已装插件文档，我可直接脚本跑）** | **支持独立声线设计 + 导演风格 + 真实气口标签**：`--voice-prompt` 捏角色声线 + `--style` 控制演技 + `<breath>`/`<chuckle>`/`<short pause>` 真实呼吸停顿 | 你提供/配置 `GEMINI_API_KEY` 后，我立刻先生成张飞/诸葛亮/曹操/貂蝉 4 条并发你盲听验收 | 需你自行配置 `GEMINI_API_KEY`（我绝不代注册） |
| **方案 C：Fish Audio（OpenAudio S1）/ ElevenLabs v3** | **角色戏感与气口极强**：Fish Audio S1 中文二次元/古装游戏角色气口、笑声、咆哮极其逼真；ElevenLabs v3 支持情绪标签 | 你提供 API Key 或网页导出 4 条样片发我，我做统一母带与接入 | 需自有账号或 Key（网页有少量免费额度） |
| **方案 D：真人录制（朋友合录 / 配音平台约稿）+ 我做母带精修** | **100% 真实人类演技、零 AI 味、零版权争议** | 按第四节表演设计录 4 条干声（手机安静房间即可）发我路径，我用 `ffmpeg` 降噪、修气口、统一 `-16 LUFS` 响度与战场混响接入 | 朋友自录零成本；外部配音约稿按句计费 |

> **接入零成本**：播放管线与 `public/audio/voices/manifest.json` 已完全就绪。无论拍板哪套方案，拿到这 4 条达标 `.mp3` 放入 `public/audio/voices/` 并在 `manifest.json` 登记，游戏立刻生效且不改一行播放代码。

