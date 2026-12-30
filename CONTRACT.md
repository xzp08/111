# 前后端通信接口契约（CONTRACT.md）

> **维护权**：本文件为 Antigravity（前端）与 Codex（服务端）之间的**唯一接口依据**，仅由 **Codex** 修改，Antigravity 只读。任何接口新增或字段变更须**先更新本文件，再写代码**。
>
> **基线版本**：2026-12-19，基于 `f314cb3`，新增宴会抢铃 `banquet_bell`（覆盖平台公共层 + 拆弹猫 `bomb_cat` + 圆桌骑士 `avalon` + 怪咖运动会 `freak_games`）

---

## 1. HTTP 接口（6 个 GET 端点）

| 方法与路径 | 说明 | 响应数据结构 |
| :--- | :--- | :--- |
| `GET /health` | 健康检查 | `{ ok: true, status: "ok", uptimeSec: number, rooms: number, games: string[] }` |
| `GET /api/health` | 健康检查别名 | 同 `GET /health` |
| `GET /api/games` | 获取平台游戏目录与共享表情/短语 | `{ games: PublicGameMeta[], emotes: string[], phrases: string[] }` |
| `GET /api/three-kingdoms` | 三国风云公开图鉴 | `{roles,distributions,generals,cards}`，字段见 §5.9 |
| `GET /api/cards` | 获取拆弹猫卡牌元数据（兼容端点） | `{ cards: Record<string, CardDef>, requestableTypes: string[], phrases: string[] }` |
| `GET /api/qr?code=<6位房间码>` | 生成房间邀请链接的 SVG 二维码 | `Content-Type: image/svg+xml`；响应头含 `X-Invite-Url` |

`PublicGameMeta` 字段：`{ id, name, subtitle, badge, icon, themeClass, minPlayers, maxPlayers, comingSoon, supportsBots, supportsDebug, settingsSchema, rulesHtml }`。

---

## 2. Socket.IO 通用约定

- **传输方式**：同源 Socket.IO（生产环境不依赖跨域配置）。
- **C2S 回调（Ack）统一格式**：
  - 成功：`{ ok: true, ...result }`
  - 失败：`{ ok: false, error: string }`
- **57 个业务事件**，其中客户端 → 服务端 25 个（含 3 个只返回拒绝的聊天请求名），服务端 → 客户端 32 个。内置连接事件、Ack 和 game_action 子动作另计。
- `io.on('connection', socket)` 是服务端建连回调，客户端 `connect` 无参数。断开时两端本地触发 `disconnect(reason, details?)`，项目忽略参数，服务端标记离线。三者均由 Socket.IO 管理，无业务 Ack。
- 被踢客户端监听 `kicked`，应退出并清理房间会话。其他人只在 `room_state` 收到通用日志。`game_over` 后的终局状态也在 `room_state` 中。
- `?` 表示字段可省略，`null` 表示显式空值。ID、昵称、房间码、会话 token 均为字符串。时间戳和时长均为毫秒。无参数请求传 `{}`，Ack 额外字段为空时成功只返回 `{ ok: true }`。

---

## 3. Client → Server（C2S）事件清单（共 25 个）

### 3.1 平台共享事件（14 个）

| # | 事件名 | 请求 Payload | Ack 响应附加字段 | 说明 |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `create_room` | `{ nickname: string, gameType?: "bomb_cat" \| "avalon" \| "freak_games" \| "banquet_bell" \| "sixth_barrel" \| "midnight_testimony" \| "all_in_tavern" \| "three_kingdoms" }` | `{ roomCode, gameType, playerId, token, nickname }` | 创建房间（默认 `bomb_cat`） |
| 2 | `join_room` | `{ roomCode: string, nickname: string, token?: string }` | `{ roomCode, gameType, playerId, token, nickname, reconnected: boolean }` | 加入房间或重连。圆桌骑士、怪咖运动会、第六桶、午夜证词和全押酒馆对局进行中，换连接恢复已入座玩家时必须带该座位原 token，否则仅收到失败回执。三国风云的在局和结算座位均有此保护。新昵称观战和其他游戏不变 |
| 3 | `add_bot` | `{}` | `{ botId, nickname }` | 房主在等待室添加 AI 电脑玩家 |
| 4 | `remove_bot` | `{ targetPlayerId: string }` | `{}` | 房主在等待室移除 AI 电脑玩家 |
| 5 | `update_settings` | 按下表直接提交设置补丁 | `{ settings }` | 房主在等待室修改房间设置 |
| 6 | `leave_room` | `{}` | `{}` | 离开房间，对局中保留离线座位。房主离开时顺位交给下一位真人，跳过电脑，优先在线在局玩家。主动离开立即移交。单纯网络断开时保留原房主的重连窗口（默认 60 秒），超时仍离线再移交。全体离线后首位回座真人接任，后续重连不抢回权限 |
| 7 | `start_game` | `{}` | `{}` | 房主开局（校验 `minPlayers..maxPlayers`） |
| 8 | `rematch` | `{}` | `{}` | 结束后一键再来一局 |
| 9 | `return_to_lobby` | `{}` | `{}` | 结束后返回等待室 |
| 10 | `kick_player` | `{ targetPlayerId: string }` | `{}` | 仅当前房主可移出本房其他真人（含在线和离线），不可踢自己。等待室仍可移除电脑 |
| 11 | `send_emote` | `{ emoji: string }` | `{}` | 发送表情或快捷短语（800ms 节流） |
| 12 | `send_chat` | 任意 | 拒绝 | 平台不开放自由聊天，不转发消息 |
| 13 | `chat_message` | 任意 | 拒绝 | 同上 |
| 14 | `chat` | 任意 | 拒绝 | 同上 |

昵称去除两端空格后长度为 1–14。房间码为 6 位字母或数字，统一转大写。

- 踢人成功私发 `kicked` 并立即解绑连接，原 token 失效。大厅、结算和旁观者直接释放座位。游戏中在局座位原 ID 保留，电脑接管至本局结束，不改变身份、手牌、余额、锁定选择或截止时间。临时电脑在回大厅或下一局前移除。日志仅写「某玩家已被房主移出」。
- 拒绝被移出者的原连接、原 token、同名和同一浏览器会话以该房间码重新加入。使用同源 Socket.IO 握手产生的 HttpOnly 会话 Cookie，不按 IP 封禁。原有其他座位凭自身有效 token 仍可重连。限制仅存于房间实例，回大厅不清除，解散或新建房间不继承。

#### `update_settings` 与 `room_state.settings`

下表列出各游戏的设置。补丁只传需要修改的键，成功 Ack 的 `settings` 返回完整对象。`settingsSchema` 为 `{ key, label, options: { value, label }[] }[]`，选项值沿用各设置类型。

| 游戏 | 可提交的字段和值 | 返回的设置 |
| --- | --- | --- |
| `bomb_cat` | `turnTimeoutMs` 为 30000 或 60000，`nopeWindowMs` 为 3000 或 5000，`expansionEnabled` 和 `fastMode` 为布尔值 | 同左四个键 |
| `avalon` | 界面列出 `pace` 的 `standard` 和 `fast`，当前模块未实现平台调用的 `updateSettings`，提交会收到失败 Ack | 状态含 `pace, proposeTimeoutMs, voteTimeoutMs, questTimeoutMs, assassinateTimeoutMs` |
| `freak_games` | `abilitiesEnabled` 和 `fastAnim` 为布尔值，`promptTimeoutMs` 为 15000 或 30000，`animSpeed` 为 1 或 2，`botDifficulty` 为 `easy`、`normal`（默认）或 `hard` | 同左五个键，`animSpeed` 未列入选项表 |
| `sixth_barrel` | `mode` 取 `single`（默认单局）或 `series`（66 分连赛），`botDifficulty` 取 `easy`、`normal`（默认）或 `hard` | `{ mode, botDifficulty }` |
| `banquet_bell` | `botDifficulty` 为 `easy`、`normal`（默认）或 `hard`，仅房主在等待室可改 | `{ botDifficulty }` |
| `midnight_testimony` | 房主在等待室配置验尸官、讨论秒数、禁言提示，字段见 5.7 | `{ coronerId, discussionSeconds, muteMode }` |
| `three_kingdoms` | 无额外设置 | `{}` |
| `all_in_tavern` | `botStyle` 为 mixed（默认混合）、cautious（保守）、wild（疯狗）、analyst（算计） | `{ botStyle }` |

### 3.2 统一游戏动作路由（1 个）

| # | 事件名 | 请求 Payload | Ack 响应附加字段 | 说明 |
| :-: | :--- | :--- | :--- | :--- |
| 12 | `game_action` | `{ action: string, ...params }` | 见下方各动作 | 按房间当前游戏模块路由至 `game.handleAction` |

**F. 午夜证词** 的六个动作见 5.7。**G. 全押酒馆** 的六个动作、权限和返回值见 5.8。**H. 三国风云** 的八个动作及窗口约束见 5.9。

#### 游戏动作参数

参数与 `action` 同级，例如 `{ action: "vote_team", approve: true }`。各游戏以本节及 §5.7 / §5.8 / §5.9 的动作清单为准。除特别注明外，成功 Ack 只有 `ok`。

**A. 拆弹猫（`bomb_cat`，8 个）**
- `play_cards`：`{ cardIds: string[], targetPlayerId?: string, requestedCardType?: string }`
- `play_nope`：`{ cardId?: string | null }`
- `give_favor_card`：`{ cardId: string }`
- `draw_card`：`{}`，经统一路由时成功 Ack 另含 `{ drawn: Card | null, exploded: boolean, needsDefuse: boolean }`
- `defuse_bomb`：`{ position: "top" | "second" | "bottom" | "random" }`
- `respond_shield`：`{ use: boolean }`
- `resolve_clover`：`{ keepCardId?: string | null, putBackPosition?: "top" | "bottom" }`，有两张安全牌时须指定保留的牌，默认放回顶部
- `debug_action`（仅房主）直接发送 `{ action: string }`。命令为 `next_bomb`、`clear_my_defuse`、`set_turns_2`、`give_target_shield` 或 `give_<牌型>`（除 `bomb` 外的卡牌定义键）。统一路由会取走 `action`，无法再把同名命令字段传给拆弹猫。

**B. 圆桌骑士（`avalon`，4 个）**
- `propose_team`：`{ teamIds: string[] }`（队长提名本轮出征队员）
- `vote_team`：`{ approve: boolean }`（全员公投赞成/反对）
- `vote_quest`：`{ success: boolean }`（出征队员任务投票；好人强制仅可 `true`）
- `assassinate`：`{ targetPlayerId: string }`（刺杀阶段刺客指认梅林）

**C. 怪咖运动会（`freak_games`，8 个）**
- `submit_bid` 使用 `{ auctionId: string, racerId: string, amount: number }`。仅本次应出价的座位能在 `AUCTION` 截止前提交一次，目标必须在当前展示区内，金额须为 1 至 `maxBid` 的整数。过期、重复、越权、超限请求只返回失败回执，超限提示包含上限与保底金额。成功仅回 `{ ok: true }`。原 `draft_pick` 和快速跳过选秀的调试指令已移除。
- `submit_lineup`：`{ racerIds: string[] }`（秘密提交本场出战选手；2–6 人局均为每人 1 名）
- `roll_dice`：`{}`（当前行动选手掷骰）
- `respond_prompt`：`{ choice: string }`（响应能力交互弹窗 `ABILITY_PROMPT`）
- `next_race`：`{}`（房主在 `RACE_RESULT` 阶段进入下一场或终局结算）
- `set_fast_anim`（仅房主）：`{ enabled: boolean }`（切换跳过跑动动画的快速模式，保留能力播报），成功 Ack 另含 `fastAnim: boolean`
- `set_anim_speed`（仅房主）：`{ speed: 1 | 2 }`（切换电脑演出倍速），成功 Ack 另含 `animSpeed: 1 | 2`
- `debug_action`（仅房主）使用 `{ cmd: string, ...参数 }`。各命令参数如下。

| cmd | 额外参数 |
| --- | --- |
| `force_roll` | `{ value: number }`，整数 1–6，成功 Ack 另含 `value` |
| `set_runner_ability` | `{ runnerId, abilityId }` |
| `set_runner_pos` | `{ runnerId, pos: number }` |
| `set_last_gold` | `{ abilityId?: string }`，省略时清空 |
| `set_sat_out` | `{ runnerId, value: boolean }` |
| `set_track` | `{ trackType: "calm" \| "wild" }` |
| `set_current_runner` | `{ runnerId }` |
| `spread_demo`、`finish_demo` | 无 |

**D. 宴会抢铃（`banquet_bell`，3 个）**

- `flipCard` 参数与第 3.4 节同名事件一致，直发和统一路由共用判定与锁。
- `slapBell` 参数与第 3.4 节同名事件一致，同样共用判定与锁。
- `end_game` 只经 `game_action` 发送 `{ action: "end_game" }`，仅本局房主可提前结算，成功返回 `{ ok: true }`。房主出局仍保留此权限。

**E. 第六桶（`sixth_barrel`，3 个）**

复用 `game_action`，无新增 Socket 事件。成功仅回 `{ ok: true }`。从最新状态取本轮 `turnId`，过期、越权、重复或超时请求均拒绝。

| action | 额外字段 | 权限与效果 |
| --- | --- | --- |
| `submit_card` | `{ turnId: string, card: number }` | 仅在座玩家于 SELECT 提交自己的 1 张手牌，提交即锁定 |
| `choose_row` | `{ turnId: string, rowIndex: number }` | 仅 CHOOSE_ROW 的 currentPlayerId 可选 0–3 整数 |
| `debug_deal` | `{ hands: number[][], rows: number[][] }` | 仅服务端启用调试时的等待室房主。按座次每人指定 0–10 张牌，缺额随机补足。四排各 1–5 张严格升序，所有牌合法且不重复，剩余牌须够补足手牌 |

调试仅限非生产进程显式设置 `SIXTH_BARREL_DEBUG=1`，或非生产测试服务器传 `sixthBarrelDebug: true`。配置只用在下一次开局的首副牌，座位或房主变化即作废。只公开是否配置，日志、目录、settings 和 Ack 均不含预设内容。

### 3.3 拆弹猫兼容直连别名（8 个）

这 8 个事件按当前房间游戏分派，直接提交下表对象。成功 Ack 仅含 `ok: true`，包括直发的 `draw_card`。拆弹猫客户端目前使用这些直连事件。

| # | 事件名 | 请求 Payload |
| :-: | :--- | :--- |
| 13 | `play_cards` | `{ cardIds: string[], targetPlayerId?: string, requestedCardType?: string }` |
| 14 | `play_nope` | `{ cardId?: string \| null }` |
| 15 | `give_favor_card` | `{ cardId: string }` |
| 16 | `draw_card` | `{}` |
| 17 | `defuse_bomb` | `{ position: "top" \| "second" \| "bottom" \| "random" }` |
| 18 | `debug_action` | 拆弹猫用 `{ action: string }`，怪咖运动会也接受直发，按上表取 `action` 或 `cmd` 和相应参数 |
| 19 | `respond_shield` | `{ use: boolean }` |
| 20 | `resolve_clover` | `{ keepCardId?: string \| null, putBackPosition?: "top" \| "bottom" }` |

### 3.4 宴会抢铃直连事件（2 个）

`GET /api/games` 目录项使用 `id: "banquet_bell"`、`name: "宴会抢铃"`、`themeClass: "theme-banquet-bell"`、`minPlayers: 2`、`maxPlayers: 6`、`supportsBots: true`、`supportsDebug: false`、`comingSoon: false`。`settingsSchema` 只含 `botDifficulty`（见 3.1）。

| # | 事件名 | 客户端 → 服务端 | 成功 Ack |
| --- | --- | --- | --- |
| 21 | `flipCard` | `{}`，仅当前玩家翻自己暗牌堆顶，可附 `flipId?: string \| null` 校验上一张翻牌编号 | `{ ok: true, flipId: string }`，返回新编号 |
| 22 | `slapBell` | `{ flipId: string }`，回传最近一次翻牌编号，在局存活玩家均可拍 | `{ ok: true, correct: boolean }`，拍错也属于已受理 |

- 翻牌编号为本房间内的「局号:翻牌序号」，从 `1:1` 起。编号取自 `cardFlipped` 或 `room_state.banquetBell`。断线重连、换局和延迟包都按此编号校验。
- 服务端用单调时钟在同步处理入口取时，同一时间按服务端接收顺序处理，忽略客户端的时间、结果与牌面。每次翻牌仅第一次有效请求锁定并判定，拍错也锁定。重复、已锁定或过期拍铃返回 `{ ok: false, error: "慢了一步" }`，不再广播或扣牌。未翻牌、缺少编号、越权等按通用错误 Ack 处理。
- 距本次翻牌不足 100ms 为抢拍，恰好 100ms 进入正常判定。只统计各家弃牌最上面一张，任一种果实合计恰为 5 即拍对。仅服务端计算，不推送总数、拍铃提示或电脑反应计划。

---

## 4. Server → Client（S2C）事件清单（共 32 个）

### 4.1 平台共享事件（4 个）

| # | 事件名 | 投递范围 | Payload 数据结构 |
| :-: | :--- | :--- | :--- |
| 1 | `room_state` | 私发（按玩家隔离视角） | 见第 5 节《`room_state` 权威视角数据结构》 |
| 2 | `player_emote` | 房间广播 | `{ playerId, nickname, avatar, emoji, isPhrase: boolean, ts: number }` |
| 3 | `game_over` | 房间广播 | 个人胜：`{ winnerId, winnerName, winnerAvatar }`；阵营/总冠军胜：`{ winnerId, winnerTeam, reason }` |
| 4 | `kicked` | 仅向被移出的连接私发 | `{ message: "你已被房主移出房间" }`，不含角色、手牌或操作记录 |

### 4.2 拆弹猫事件（`bomb_cat`，17 个）

| # | 事件名 | 投递范围 | Payload 数据结构 |
| :-: | :--- | :--- | :--- |
| 4 | `card_played` | 房间广播 | `{ actorId, actorName, actorAvatar, actionType, mainCardType, card: CardDef \| null, cardCount, actionLabel, isCopycat, copiedActionName, targetId, targetName }` |
| 5 | `nope_played` | 房间广播 | `{ playerId, nopeCount, cancelled: boolean }` |
| 6 | `action_cancelled` | 房间广播 | `{ actorId, actorName, actionType, mainCardType, nopeCount }` |
| 7 | `shield_blocked` | 房间广播 | `{ blockerId, blockerName, attackerId, attackerName, actionLabel }` |
| 8 | `player_attacked` | 房间广播 | `{ attackerId, attackerName, victimId, victimName, turnsRemaining }` |
| 9 | `card_transferred` | 房间广播 | `{ fromPlayerId, toPlayerId, kind: "favor" \| "cat_pair" \| "cat_triple" \| "swap" }` |
| 10 | `coin_flipped` | 房间广播 | `{ actorId, actorName, result: "heads" \| "tails" }` |
| 11 | `bomb_drawn` | 房间广播 | `{ playerId, playerName, hasDefuse: boolean }` |
| 12 | `bomb_defused` | 房间广播 | `{ playerId, playerName }` |
| 13 | `player_exploded` | 房间广播 | `{ playerId, playerName, avatar }` |
| 14 | `future_peek` | 私发 | `{ cards: Card[] }`（牌堆顶最多 3 张，仅出牌者可见） |
| 15 | `private_peek_card` | 私发 | `{ targetId, targetName, card: Card }`（透视结果，仅出牌者可见） |
| 16 | `card_drawn` | 私发 | `{ card: Card }`（抽到的安全牌） |
| 17 | `target_alert` | 私发 | `{ type: "shield" \| "favor" \| "stolen" \| "swap" \| "peek" \| "pass_bomb" \| "seal", title, desc, expiresAt?: number, durationMs: number }` |
| 18 | `toast_info` | 私发（亦被 `freak_games` 复用） | 拆弹猫 `{ text: string }`，怪咖运动会 `{ message: string }` |
| 19 | `toast_warn` | 私发 | `{ text: string }` |
| 31 | `card_effect` | 房间广播 | `{ effect: "clover" \| "seal" \| "pass_bomb", stage: "applied" \| "resolved", playerId, actorId?, ts, ...details }`。playerId 为效果归属，actorId 为发动者（applied 时）。详见 5.2 |

### 4.3 圆桌骑士事件（`avalon`，4 个）

| # | 事件名 | 投递范围 | Payload 数据结构 |
| :-: | :--- | :--- | :--- |
| 20 | `avalon_phase_change` | 房间广播 | `{ phase: "TEAM_PROPOSE" \| "TEAM_VOTE" \| "QUEST_VOTE" \| "ASSASSINATE", questNumber?, captainId?, captainName?, teamNames?: string[], teamIds?: string[] }` |
| 21 | `avalon_vote_result` | 房间广播 | `{ questNumber: number, approved: boolean, approveIds: string[], rejectIds: string[], approveNames: string[], rejectNames: string[], teamNames: string[], rejectStreak: number }` |
| 22 | `avalon_quest_result` | 房间广播 | `{ questNumber: number, result: "success" \| "fail", successCount: number, failCount: number, teamNames: string[], failsRequired: number, goodScore: number, evilScore: number }` |
| 23 | `avalon_assassinate_result` | 房间广播 | `{ assassinId, assassinName, targetId, targetName, targetRoleId, targetRoleName, hitMerlin: boolean }` |

阶段切换按 `phase` 携带字段。`TEAM_PROPOSE` 带 `questNumber, captainId, captainName`，`TEAM_VOTE` 带 `questNumber, teamNames`，`QUEST_VOTE` 带 `questNumber, teamIds`，`ASSASSINATE` 带 `assassinId`（可为 `null`）。

### 4.4 怪咖运动会事件（`freak_games`，3 个）

| # | 事件名 | 投递范围 | Payload 数据结构 |
| :-: | :--- | :--- | :--- |
| 24 | `fg_event` | 房间广播 | `{ seq: number, ts: number, kind: "auction_reveal" \| "race_start" \| "dice" \| "move" \| "ability" \| "tile" \| "trip" \| "finish", anim?: "move" \| "star" \| "trip" \| "teleport" \| "swap", racerId?, abilityId?, runnerId?, targetRunnerId?, fromPos?, toPos?, steps?, value?, tilePos?, scoreDelta?, rank?, raceNumber?, trackType?, title?, desc?, tone?: "info" \| "good" \| "warn" \| "danger" \| "gold" }` |
| 25 | `fg_dice` | 房间广播 | `{ runnerId, runnerName, ownerName, value: number, rawValue: number, rerolled: boolean, ts: number }` |
| 26 | `fg_race_end` | 房间广播 | `{ raceNumber, totalRaces, trackType, trackName, goldPoints, silverPoints, gold: FinishAward \| null, silver: FinishAward \| null, bonusNotes: string[], oracleReveals: OracleReveal[], isFinalRace: boolean }` |

每个 `fg_event` 都含 `seq, ts, kind`。其余字段按下表组合，其中「文案」表示 `title, desc, tone`，「选手」表示 `racerId, runnerId`。

| kind | 其他字段 |
| --- | --- |
| `auction_reveal` | `result`，见 5.4 的 `AuctionResult`。本次全员出价在一条事件中按座次揭晓 |
| `race_start` | 文案、`raceNumber, trackType` |
| `dice` | 选手、文案、`value` |
| `move` | 选手、`anim: "move", fromPos, toPos, steps` |
| `ability` | 选手、文案、`abilityId`，视效果附带 `anim, targetRunnerId, fromPos, toPos, tilePos, scoreDelta` 中的相应字段 |
| `tile` | 选手、文案、`anim`。星格带 `tilePos, scoreDelta`，绊倒带 `targetRunnerId`，传送带 `fromPos, toPos` |
| `trip` | 选手、文案 |
| `finish` | 选手、文案、`rank` |

- `FinishAward` 为 `{ runnerId, racerId, racerName, ownerId, ownerName, ownerAvatar }`。
- `OracleReveal` 为 `{ oracleLabel, predictedLabel, hit: boolean }`。

### 4.5 宴会抢铃事件（4 个）

下表均为服务端向房间广播。事件时间 `ts` 为服务端 Unix 毫秒时间，给客户端展示用。每次操作以随后收到的 `room_state` 为准。

| # | 事件名 | Payload | 说明 |
| --- | --- | --- | --- |
| 27 | `cardFlipped` | `{ flipId: string, playerId: string, card: FruitCard, deckCount: number, discardCount: number, source: "manual" \| "timeout" \| "offline" \| "bot", ts: number }` | 翻牌编号、翻牌人、新牌面、翻牌后其暗牌与弃牌张数（收牌前）、来源、翻牌时间 |
| 28 | `bellResult` | `{ flipId: string, playerId: string, correct: boolean, reason: "five" \| "early" \| "miss", winnerId: string \| null, collectedCount: number, penalties: Penalty[], matchedFruits: string[], matchedPlayerIds: string[], ts: number }` | 编号、拍铃人、对错、判定原因（凑五、抢拍、未凑五）、赢家、收走张数、罚牌明细、收铃时间。拍错无赢家，收走 0 张 |
| 29 | `playerEliminated` | `{ playerId: string, flipId: string, ts: number }` | 两堆均空时广播出局玩家、触发的翻牌编号及时间，每人每局至多一次 |
| 30 | `gameOver` | `{ reason: "all_cards" \| "last_player" \| "host", winnerId: string \| null, rankings: Rank[], ts: number }` | 集齐、仅剩一人或房主结束。并列第一时单一赢家为 null。另沿用平台 `game_over` 的 `winnerTeam: "champion"` 格式 |

- `FruitCard` 为 `{ id: string, fruit: "fire" | "ice" | "star" | "moon", count: 1 | 2 | 3 | 4 | 5 }`，分别为单局内唯一的牌 ID、果实种类（火焰果、冰晶果、星星果、月亮果）和个数。
- 仅在拍对结算后，`matchedFruits` 列出全部凑五果实键，`matchedPlayerIds` 列出为这些果实贡献顶牌的玩家 ID。拍错或抢拍两项均为空数组。
- `Penalty` 为 `{ fromPlayerId: string, toPlayerId: string, count: 1 }`。只记录实际发出的牌，隐藏牌面。
- `Rank` 为 `{ rank: number, playerId: string, nickname: string, deckCount: number, discardCount: number, totalCount: number }`。按暗牌与本人面前弃牌合计降序，同分同名次、按座位顺序展示，观战者不参排。

---

## 5. `room_state` 权威视角数据结构

### 5.1 平台基础字段（所有游戏共有）

以下用 TypeScript 记法说明共有字段。每次推送将本局游戏的第 5.2 至 5.9 节对应的字段合并到顶层。玩家仅收到自己的视角。

```ts
type Seat = {
  id: string, nickname: string, avatar: string, seatIndex: number,
  alive: boolean, spectator: boolean, isBot: boolean, isHost: boolean
}
type RoomBase = {
  code: string, gameType: 'bomb_cat' | 'avalon' | 'freak_games' | 'banquet_bell' | 'sixth_barrel' | 'midnight_testimony' | 'all_in_tavern' | 'three_kingdoms',
  gameName: string, gameIcon: string, themeClass: string,
  status: 'lobby' | 'playing' | 'finished', phase: string, roundNumber: number,
  hostId: string, winnerId: string | null,
  winnerTeam: 'good' | 'evil' | 'champion' | 'investigators' | 'killers' | 'court' | 'rebels' | 'spy' | null,
  minPlayers: number, maxPlayers: number, supportsBots: boolean, supportsDebug: boolean,
  settings: Record<string, string | number | boolean>,  // 键见 3.1
  settingsSchema: { key: string, label: string,
    options: { value: string | number | boolean, label: string }[] }[],
  me: Seat | null, players: (Seat & { connected: boolean, handCount: number })[],
  logs: { id: number, time: string, text: string, tone: string }[]
}
```

### 5.2 拆弹猫附加字段（`gameType === "bomb_cat"`）
- 顶层混入：`deckCount`, `bombsRemaining`, `discardCount`, `topDiscard`, `currentPlayerId`, `nextPlayerId`, `turnsRemaining`, `myHand`（仅本人）, `turnTimer`, `pendingAction`, `pendingFavor`, `pendingShield`, `pendingClover`（仅本人）, `lastPlayedFunctional`, `copycatUsedThisTurn`, `myShieldCount`, `playerStatuses`（`{ [playerId]: { sealed, extraPendingTurns } }`）, `pendingDefuse`。
- 阶段值：`LOBBY`, `PLAYER_TURN`, `NOPE_WINDOW`, `SHIELD_WINDOW`, `WAITING_FAVOR`, `CLOVER_PENDING`, `DEFUSE_PENDING`, `GAME_OVER`。

卡牌与倒计时对象的字段如下。计时器、待处理动作、弃牌顶、当前与下位玩家 ID 和上次功能牌在无对应数据时为 `null`。

| 对象 | 字段 |
| --- | --- |
| `Card`（含手牌、弃牌、抽牌与窥牌） | `{ id, type, name, emoji, category, desc }` |
| `CardDef`（卡牌定义） | `{ type, name, emoji, category, desc, playableSingle, needsTarget, accent, expansion? }` |
| `turnTimer` | `{ playerId, playerName, expiresAt, durationMs, serverNow }` |
| `pendingAction` | `{ id, actionType, actionLabel, actorId, actorName, targetId, targetName, requestedCardType, requestedCardName, nopeCount, isCancelled, nopeHistory, durationMs, expiresAt, serverNow }`。目标与指定牌可为空，`nopeHistory` 为 `{ playerId, playerName, avatar, nopeNumber }[]` |
| `pendingFavor` | `{ requesterId, requesterName, targetId, targetName, token, expiresAt, serverNow }`。这里的 token 标识本次索要 |
| `pendingShield` | `{ id, actorId, actorName, targetId, targetName, actionType, actionLabel, durationMs, expiresAt, serverNow }` |
| `pendingClover` | `{ id, safeCards: Card[], expiresAt, durationMs, serverNow }`，其他玩家看到 `null` |
| `pendingDefuse` | `{ playerId, playerName, deckCount, expiresAt, durationMs, serverNow }` |
| `lastPlayedFunctional` | `{ actionType, name, needsTarget, requireCards }` |

#### 座位效果和演出

- `playerStatuses[playerId]` 新增 `clover: null | { id, stage: "defuse" | "choose", expiresAt, durationMs, serverNow }`、`sealTurns: 0 | 1`。时钟为当前拆弹或选牌步骤的毫秒时间。牌面与可选牌 ID 仍只在本人的 `pendingClover` 中。幸运草立即看牌堆顶至多两张，炸弹先逐张处理，两张安全牌留一张，只有一张安全牌可留可放回，限时 30 秒，超时留首张、其余放顶，不消耗正常抽牌行动。
- `card_effect` 以服务端毫秒 `ts` 标记。幸运草 applied 带 `drawnCount`，resolved 带 `outcome: "chosen" | "timeout" | "empty" | "no_safe" | "exploded"`、`keptCount`、`returnedCount`、`position: "top" | "bottom" | null`。不广播牌面、内部牌序或未处理炸弹数。
- 封印 applied 和 resolved 带 `turns: 1 | 0`，下一次行动结束解除。甩锅 applied 和 resolved 带 `turns`，分别为累计待加行动和到该座位回合时实际转入的行动数。座位图标直接读 `sealed, sealTurns, extraPendingTurns` 和当前 `turnsRemaining`。护盾沿用 `pendingShield` 与 `shield_blocked`，硬币沿用 `coin_flipped`。被否决或被护盾挡下不发 applied，重连仅恢复当前快照。

### 5.3 圆桌骑士附加字段（`gameType === "avalon"`）
- 顶层含 `serverNow` 与 `avalon` 对象：`questIndex`, `questNumber`, `quests`, `currentQuest`, `goodScore`, `evilScore`, `captainId`, `captainName`, `consecutiveRejects`, `proposedTeamIds`, `selectedCount`, `hasSelected`, `lastVoteResult`, `lastQuestResult`, `isAssassin`, `assassinationResult`, `winReason`, `phaseTimer`, `speakingOrder`, `roleDistributionSummary`, `myRole`（仅本人）, `knownPlayers`（仅本人按视野规则隔离）, `revealedRoles`（终局前恒为 `null`）。
- 阶段值：`LOBBY`, `TEAM_PROPOSE`, `TEAM_VOTE`, `QUEST_VOTE`, `ASSASSINATE`, `GAME_OVER`。

| avalon 内的字段 | 数据结构 |
| --- | --- |
| `quests[]`、`currentQuest` | `{ questNumber, requiredSize, failsRequired, status, teamIds, teamNames, successCount, failCount }`，未结算时两项票数为 `null`，当前任务可为空 |
| `proposedTeamIds` | 队长已经公开提名的出征名单，与投票进度无关 |
| `selectedCount` | 非负整数。组队公投统计已投的在座玩家数，任务投票统计已提交的出征队员数。刺杀仅刺客一人选择，提交前为 0，提交后直接揭晓。其他阶段为 0 |
| `hasSelected` | 布尔值。仅表示当前接收者本人是否已提交本阶段的有效选择。未提交、观战、无资格或已离开该阶段均为 `false` |
| `isAssassin` | 布尔值，仅表示接收者本人是否为刺客 |
| `lastVoteResult, lastQuestResult, assassinationResult` | 分别同 `avalon_vote_result, avalon_quest_result, avalon_assassinate_result`，无结果时为 `null` |
| `phaseTimer` | `{ phase, durationMs, expiresAt }` 或 `null` |
| `speakingOrder` | `{ id, nickname, avatar, order }[]` |
| `roleDistributionSummary` | `{ id, name, camp, icon }[]` |
| `myRole, revealedRoles` | 角色为 `{ id, name, camp, icon, shortDesc }`。前者为单个角色或 `null`，后者为玩家 ID 到角色的映射或 `null` |
| `knownPlayers` | `{ playerId, nickname, avatar, tag, tone }[]` |

**秘密选择与揭晓（2026-12-20）**

- `TEAM_VOTE`、`QUEST_VOTE`、`ASSASSINATE` 的本阶段选择进度只下发 `selectedCount` 和 `hasSelected`。玩家、观战者和重连者遵循同一规则。房间状态、实时事件、日志和回执不附带逐人提交标记、选择内容、顺序或时间，阶段统一截止时间和通用服务器时钟照常发送。客户端不再根据座位显示他人已投或待投。
- 组队和任务分别等全体在座玩家和全体出征成员提交，刺杀等唯一刺客提交。未齐时等倒计时结束，沿用默认赞成、任务成功和随机刺杀的超时规则。阶段开始不广播刺客身份，超时不点名。无效选择不结束计时。
- 满足结算条件后，每阶段向全房一次性广播第 4.3 节对应的结果事件。组队结果按座位归组公布赞成和反对者，任务结果始终匿名，只公开汇总，刺杀在终局公开刺客与目标。后续状态保留已揭晓的历史结果供重连恢复，不重复触发揭晓事件。

### 5.4 怪咖运动会附加字段（`gameType === "freak_games"`）

密封竞拍使用 `freakGames.auction`，本人已竞得选手取同层 `myRoster`，其 `pickedBatch` 为竞得轮次。倒计时使用 `phaseTimer.expiresAt` 和顶层 `serverNow`。

| auction 字段 | 说明 |
| --- | --- |
| `auctionId, round, totalRounds, attempt` | 本次出价唯一字符串标识、轮次 1–4、总轮数 4、轮内第几次出价（1 为首拍，2 起为补选） |
| `revealed` | `Racer[]`，本次候选人。首拍随机展示在座人数加 2，补选仅余下未被拍走者 |
| `submittedCount, eligibleCount` | 已出价人数和本次应出价人数。补选不含本轮已获选手者 |
| `myBudget, reserve, maxBid` | 本人余额（观战为 null）、后续每轮保留 1 金币的合计、本人出价上限（无资格或揭晓时为 0） |
| `canBid, myBid` | 本人是否可出价、仅本人已锁定的 `{ racerId, amount }` 或 null |
| `result` | 仅 AUCTION_REVEAL 为本次 `AuctionResult`，其余为 null |

- 每人 100 金币，每轮只能赢一次。首拍及每次补选重新计时，沿用房间操作限时，默认 30 秒。未交者超时随机选当前目标、出价 1。出价期间不扣款、不变更阵容，不记录个人提交日志，不下发逐人进度、目标、金额或时间。观战、重连同样隔离。竞拍期间禁用调试跳过，保留离线座位。
- `AuctionResult = { auctionId, round, attempt, bids: { playerId, racerId, amount, won, tied }[], remainingCount }`。按座次一次揭晓，tied 仅标记同一目标并列最高者。每个目标最高者胜，并列均匀抽一人，赢家支付自己的出价。remainingCount 为仍待补选人数。`fg_event` 和快照按 auctionId 去重。默认展示 2200ms，随后自动补选或进入下一轮，过期标识不可复用。
- 每轮剩余选手随机回池，已竞得选手不再出现。4 轮后每人 4 名，结余作废，不参与分数或排名。两人局同样每人每场 1 名。电脑只根据当前公开候选和本人预算估值。

秘密派人（`LINEUP`）的公开进度只有 `submittedCount / totalLineupCount`。服务端不写逐次提交日志，状态及事件不含他人的提交标记、名单、顺序、时间或出战选择。客户端过滤旧版的点名提交日志，按总数在日志区和派人面板显示当前进度。收齐或超时补齐后，沿用原有阵容揭晓日志、`fg_event` 的 `race_start` 和参赛选手信息。

- 顶层含 `serverNow` 与 `freakGames` 对象：`raceIndex`, `raceNumber`, `totalRaces`, `raceMode`（`'classic' | 'relay' | 'elimination'`）, `relayHandoffPos`（接力赛为 `15`，其余 `null`）, `track`（`{ type, name, length, stars, trips, arrows }`）, `weather`（`{ id, name, short, desc, color } | null`）, `magicFogHasTarget`（魔法迷雾生效时返回 `boolean`，其余 `null`）, `flowers`（园丁迷香花 `{ id, pos, ownerName }[]`）, `cupidLink`（丘比特连心 `{ aId, bId, aName, bName } | null`）, `medals`, `allMedalPoints`, `allTrackTypes`, `picksPerRace`（经典/淘汰 1，接力 2）, `lastGoldRacerName`, `auction`, `myRoster`（仅本人，含 `eliminated`）, `myItems`（仅本人手头道具，最多 2 张）, `itemPhase`（秘密道具阶段公开汇总进度与本人选择）, `itemsCatalog`, `weathersCatalog`, `eliminationPick`（淘汰大奖赛末位玩家欢送选择）, `spectatorBet`（观众与已完赛玩家秘密虚拟币竞猜，仅公开总提交人数与本人选择，开赛同时揭晓且绝不影响比赛分数与排名）, `rosterCounts`, `submittedCount`, `totalLineupCount`, `myLineup`（仅本人）, `runners`（新增 `leg, relayPartnerName, tripTurns, bananaHalfNext, springItemBoost, luckyDiceItem, abilitySilenced, cheerBoostActive, itemCount`）, `currentRunnerId`, `finishOrder`, `myOraclePredictions`（仅本人，结算前保密）, `activePrompt`（非本人时 `options` 为空数组）, `phaseTimer`, `lastDice`, `lastRaceSummary`（含 `weather, raceMode, spectatorResults, eliminatedFarewell`）, `raceHistory`, `standings`（含 `spectatorBadges`）, `forcedRollsCount`, `racersCatalog`（42 名原创怪咖选手）。
- 阶段值：`LOBBY`, `AUCTION`, `AUCTION_REVEAL`, `LINEUP`, `PRE_RACE`, `ITEM_PHASE`, `RACE_TURN`, `ABILITY_PROMPT`, `ELIMINATION_PICK`, `RACE_RESULT`, `GAME_OVER`。
- 新增房间设置（等待室房主可开关）：`raceMode`（`'classic'` 默认 / `'relay'` / `'elimination'`）、`weatherEnabled`（默认 `true`）、`itemsEnabled`（默认 `true`）、`spectatorBetEnabled`（默认 `true`）。
- 新增动作（`game_action`）：`submit_item_action`（`{ use, itemUid?, targetRunnerId? }`，`ITEM_PHASE` 秘密同时提交，按座位顺序结算，可被被动护身符自动抵挡）、`eliminate_racer`（`{ racerId }`，`ELIMINATION_PICK` 末位玩家选择 1 名在役选手光荣谢幕）、`submit_spectator_bet`（`{ targetPlayerId, amount }`，观战者与已完赛玩家用纪念虚拟币秘密竞猜冠军，猜中得双倍纪念币 +1 徽章，不影响比赛排名）。

| freakGames 内的字段 | 数据结构 |
| --- | --- |
| `track` | `type` 为 `calm` 或 `wild`，`stars, trips` 为格号数组，`arrows` 为 `{ from, to }[]` |
| `medals, allMedalPoints, allTrackTypes` | 单场 `{ gold, silver }`、各场奖分对象数组、赛道类型数组 |
| `racersCatalog` | `Racer[]`，每个定义含 `{ id, name, category, rarity, timing, color, desc }` |
| `auction` | 本轮竞拍对象，见下表。竞拍以外为 `null` |
| `myRoster, rosterCounts` | 本人选手数组，每项含 Racer 全部字段及 `racerId, used, satOutLastRace, pickedBatch`。人数统计按玩家 ID 映射到 `{ total, unused }` |
| `submittedCount` | 本场已提交的在座玩家数，按不同玩家计数。重复提交不累加，揭晓后清零 |
| `totalLineupCount` | 本场应提交的在座玩家总数，不含观战者。每人每场派 1 名未出战选手 |
| `myLineup` | 仅向提交者本人返回其选手 ID 数组。未提交、观战或已揭晓时为 `null` |
| `finishOrder` | 已完赛的 runner ID 数组 |
| `myOraclePredictions` | 本人 runner ID 到预测冠军 runner ID 的映射 |
| `activePrompt` | `{ id, playerId, isMine, playerName, runnerId, abilityId, kind, title, desc, options, expiresAt, durationMs }` 或 `null`。选项为 `{ value, label, desc, racerId? }[]`，应答用 `value` |
| `phaseTimer` | `{ token, phase, expiresAt, durationMs }` 或 `null` |
| `lastDice, lastRaceSummary, raceHistory` | 前两项分别同 `fg_dice`、`fg_race_end`，可为 `null`。历史为 `fg_race_end` 对象数组 |
| `standings` | `{ id, nickname, avatar, isBot, seatIndex, score, gold, silver }[]` |

### 5.5 宴会抢铃附加字段（`gameType === "banquet_bell"`）

阶段为 `LOBBY`、`PLAYING`、`GAME_OVER`。顶层 `currentPlayerId: string | null` 指下一位翻牌者，无人可翻时为 null。顶层 `banquetBell` 为以下对象。

| 字段 | 类型与含义 |
| --- | --- |
| `flipId` | `string \| null`，最近翻牌编号，开局前和首翻前为空 |
| `piles` | `{ playerId: string, deckCount: number, discardCount: number, topCard: FruitCard \| null }[]`，依座位列出暗牌数、面前弃牌数及公开顶牌。平台 `players[].handCount` 等于暗牌数，`players[].alive` 标识存活，`players[].spectator` 标识观战 |
| `lastBellResult` | 最近一次已结算的 `bellResult` 完整对象，尚无结算时为 `null`。只用于复盘，按 `flipId` 区分历史翻牌 |
| `result` | 结算前为 `null`，终局同 `gameOver`。重连时恢复当前视角，不重发过往动作 |

- 2–6 人。每种果实的 1 至 5 个分别有 5、3、3、2、1 张，共 56 张。洗匀后按座轮发，余牌从首座起分配。首座先翻，依次跳过暗牌为空者。玩家自行翻牌，15 秒未翻自动翻牌，无倒计时字段。离线也按该时限代翻，绝不代拍。保留在局座位与两堆牌，重连继续。
- 拍对收取所有弃牌，洗匀后追加到赢家暗牌堆底，由赢家开始。拍错从拍铃者暗牌顶按座次向其余存活者各发一张至牌堆底，不够即止。暗牌为空但有弃牌仍可拍铃，弃牌保留到被收走。两堆都空才出局。
- 所有人暗牌耗尽时，若本次仍可拍对则等拍铃。否则各自洗回自己的弃牌，从原轮序继续，防止无牌可翻。只有一人持牌或一人持有全部 56 张时立即结算。
- 电脑每次轮到后 800–1500ms 均匀随机翻牌。每次翻牌后独立决定反应，凑五时尝试拍铃，未凑五时按难度误拍。简单 900–1400ms、8%，普通 600–900ms、4%，困难 350–600ms、1%。新翻牌和已受理的拍铃均使旧反应失效。

### 5.6 第六桶（`gameType === "sixth_barrel"`）

目录名「第六桶」，主题 `theme-sixth-barrel`，2–10 人，支持电脑。调试能力以目录及房间 `supportsDebug` 为准。复用平台座位、房主转移、表情、日志和结束弹窗。顶层 `currentPlayerId` 仅在等待选排时为该玩家 ID，其余为 null。`serverNow` 为服务器毫秒时间。顶层 `sixthBarrel` 对象如下。

| 字段 | 类型和含义 |
| --- | --- |
| `debugReady` | boolean，是否有生效的下一局预设 |
| `dealNumber`, `turn` | 连赛第几副牌和本副第几轮，均从 1 起，等待室为 0 |
| `turnId` | string 或 null，平台局号、牌局、轮次组成的唯一标识，等待室为 null |
| `deadlineAt` | number 或 null，当前阶段统一结束时间，等待室、终局为 null |
| `rows`, `rowPoints` | number[][] 和 number[]，四排从左到右的牌号和每排总罚分，等待室为空数组 |
| `myHand`, `myCard` | number[] 和 number 或 null，本人升序手牌、本人本轮已锁定的牌。观战或未入座为 [] 和 null。统一揭晓时才扣手牌、清空 myCard |
| `submittedCount` | number，仅 SELECT 返回已交人数，其他阶段为 0。分母取非观战座位数 |
| `revealed` | Array<{ playerId, card }>，统一揭晓后按牌号升序排列 |
| `placements` | Array<{ playerId, card, rowIndex, kind, taken, points }>，本轮已处理前缀。kind 为 append、sixth、choice 或 timeout，taken 是被吃掉的旧牌号数组，points 是本次新增罚分。选排者当前的牌为 revealed[placements.length] |
| `standings` | Array<{ playerId, name, rank, dealPoints, totalPoints }>，实时本副罚分与累计罚分（含本副），总罚分升序，同分同名次，座次仅用于稳定排序 |
| `winnerIds` | string[]，终局最低分者全部 ID，其余阶段为空。独胜时顶层 winnerId 为其 ID，并列时为 null |

- `LOBBY → SELECT → REVEAL → RESOLVE`。每副从 1–104 无放回洗牌，每人 10 张，桌面四张各开一排。SELECT 30 秒，截止时对每名未交者（含离线）从其剩余手牌均匀随机选一张。公开进度只有人数，除本人选择外无逐座变化、点名日志、私牌、提交时序或提示音事件。观战和重连同样隔离。牌序和余牌永不发送。
- 全员提交或超时同时揭晓，展示 900ms 后按升序逐张处理，间隔 550ms，每张都按最新排尾重新判断。严格小于出牌且最大的排尾接牌。成为第六张时吃掉原排，出牌作为新排首。比所有尾牌小时进入 `CHOOSE_ROW`，暂停后续处理，限时 15 秒，超时取罚分最少的排，同分取最小下标。新一轮清空 revealed 和 placements。
- 罚分按优先级取第一项，55 为 7，11 的倍数为 5，10 的倍数为 3，5 的倍数为 2，其余为 1。第 10 轮处理完才结算。连赛无人累计达到 66 时进入 `DEAL_END`，3 秒后重新发牌，只清本副分。单局或连赛达线进入 `GAME_OVER`，复用 `game_over` 的 `winnerTeam: "champion"`，reason 为 single 或 series，全部赢家取终局状态。
- 电脑只读自己的手牌与公开信息。简单随机出牌，普通优先不吃排并避开接近满排的区间，困难按未见牌的插牌概率选择期望罚分最低的牌。三档自选排都取最低罚分。
- 前端用状态变化驱动现有 `PlatformSFX`。发牌用 deal，揭晓用 playCard，吃排用 drawCard，表情和终局由平台播放。重连直接渲染快照，不重放已完成动作。

### 5.7 午夜证词（midnight_testimony）

4–10 人，电脑计入人数。复用平台房间、重连、再来一局及 game_over。房主在等待室通过 update_settings 设置 coronerId（下一局指定的在座 ID 或 null）、discussionSeconds（30–300 整秒，默认 90）和 muteMode（外部语音禁言提示，默认 false）。

| 在座 | 验尸官 coroner | 凶手 killer | 目击者 witness | 第二目击者 second_witness | 共犯 accomplice | 调查员 investigator |
| --- | --- | --- | --- | --- | --- | --- |
| 4 | 1 | 1 | 0 | 0 | 0 | 2 |
| 5 | 1 | 1 | 1 | 1 | 0 | 1 |
| 6 | 1 | 1 | 1 | 1 | 1 | 1 |
| 7 | 1 | 1 | 1 | 1 | 1 | 2 |
| 8 | 1 | 1 | 1 | 1 | 1 | 3 |
| 9 | 1 | 1 | 1 | 1 | 1 | 4 |
| 10 | 1 | 1 | 1 | 1 | 1 | 5 |

先确定唯一验尸官，房主指定优先，首局随机优先真人，再来一局顺位轮换。剩余玩家随机分配，真人优先顺序为凶手、目击者、共犯、第二目击者。缺失、重叠、人数不符均拒绝开局。

**客户端动作** 均使用 game_action，携带 action 和当前 turnId 字符串。越权、超时、跨座拼牌、重复使用徽章、旧阶段操作均返回 {ok:false,error}，成功只回 {ok:true}。

| action | 参数 | 生效条件 |
| --- | --- | --- |
| choose_truth | weaponId, clueId | TRUTH 凶手从自己面前选，60 秒超时随机 |
| mark_board | boardId, optionIndex, replacementId? | HINT 按顺序放置，选项下标为整数 0–5。REVISE 的 boardId 是要移入历史的旧板 ID，optionIndex 指向本人 self.nextBoard 的新选项，建议同时传 replacementId 校验新板 ID。抽新板与落印一起生效，不能换死因或当轮刚换入的板。换满自动进入讨论 |
| point_card | cardId | HINT / REVISE / DISCUSS 仅验尸官可用，可对桌面任意凶器或线索卡落勘验指向标记（每轮最多 2 枚，同轮不可重复指向同一卡），全桌同步公开并记入日志 |
| mark_card | cardId, mark | 局内除验尸官外在座玩家可用，对桌面任意凶器或线索卡设置私人标记（"suspect" 怀疑 / "clear" 排除 / "pending" 待定 / null 清除），严格仅写入本人 self.privateMarks，绝不下发他人或写入日志 |
| accuse | suspectId, weaponId, clueId | DISCUSS 或 FINAL_ACCUSE，除验尸官外每人在整局用一次，目标须为其他非验尸官在局座位，两个 ID 必须属于目标。指控只公布对错，不公布指控者、三项内容或分项结果 |
| pass_accusation | 无 | 仅 FINAL_ACCUSE，有剩余徽章者可放弃。到时未使用者自动放弃 |
| guess_witness | targetId | 仅 WITNESS，凶手限 30 秒指认一名其他非验尸官在局玩家。仅命中目击者（witness）可翻盘。指中第二目击者（second_witness）、其他身份或超时均由调查方获胜 |
| discuss | phraseIndex | 仅 DISCUSS 非验尸官在座者发预设话术，整数下标，复用 player_emote。平台 send_emote 同样校验。禁止自由文字聊天 |

**时序** LOBBY → TRUTH（已发牌）→ HINT 90 秒 → DISCUSS 1 → REVISE 60 秒换 2 块 → DISCUSS 2 → REVISE 60 秒换 1 块 → DISCUSS 3 → FINAL_ACCUSE 60 秒 → GAME_OVER。验尸官在局仅能 mark_board，旧 finish_revision 不再跳过换板。提示或换板到时，按真相补齐未完成的指示物。连续离线满 60 秒也自动补，重连只取消离线托管，不重置阶段时限。被踢后系统按同一策略接手。

任一合法指控三项全对，4 人局直接破案，5 人起先进入 WITNESS，指认结束才揭晓身份和答案。调查员、目击者、第二目击者的徽章全部用完或放弃仍未破案，立即判凶手方胜，不等待凶手或共犯，不进入 WITNESS。电脑调查员只在第 3 轮、最终阶段或仅余电脑可指控时出手。电脑推理只依据对应座位的视角。

**静态图鉴与证物档案** `GET /api/midnight` 返回 `{scenes,boards,weapons,clues}`：6 间午夜场景插画元数据、12 块场景板、60 张凶器详细档案（`detail:{appearance,wound,method,traces}`）及 60 张线索详细档案（`detail:{sceneState,proves,cannotProve}`），均为公开推理素材，不含局内答案。

**room_state.midnight** 等待室为 null，局内与结算为以下对象。顶层 serverNow 为毫秒。

- turnId 每阶段唯一，deadlineAt 为绝对毫秒，终局 null。round 为讨论序号 1–3，换板时指即将开始的轮次。coronerId 是公开的验尸官座位。
- table 为 [{playerId,weapons:[{id,name}],clues:[{id,name}]}]，不含验尸官及旁观者。两个牌池各 60 张，每个在局非验尸官座位各 4 张不重复，公共牌面不带标注。
- boards 为 6 块 [{id,name,options:string[6],optionIndex:number|null}]，死因 cause 固定在首位，另从 11 块无放回抽 5 块。boardHistory 按换出顺序记录旧板的上述全部字段、原指示物和 {slotIndex,replacedInRound,replacementId}。changedBoardIds 是本次已换入的板 ID，revisionLimit 为本次上限，其他阶段分别为 [] 和 0。未抽牌序不下发。
- pointers 为验尸官每轮公开指向记录 [{seq,round,cardId,cardKind,cardName,ownerId}]，maxPointersPerRound 为每轮上限（2）。
- submittedCount 和 requiredCount 仅表示总进度。TRUTH / WITNESS 等待 1 人，HINT / REVISE 按已放指示物计，DISCUSS / FINAL_ACCUSE 按所有非验尸官座位的已用或已放弃徽章计。accusations 为 [{correct:boolean}]，不含放弃记录。phrases 为预设话术数组。日志不含选择人、时间、答案或分项命中。
- self 旁观者为 null，否则含本人 role、canAccuse、accused、passed；本人存在私人标记时另含 privateMarks（`{[cardId]:"suspect"|"clear"|"pending"}`，仅发本人，不进公共状态或日志）。仅验尸官、凶手、共犯、目击者另有 killerId，且仅前三种在选定后另有 truth:{weaponId,clueId}。REVISE 仅验尸官另收 nextBoard（待放置的新板，optionIndex 为 null）。调查员没有他人身份字段。
- 第二目击者身份卡使用 self.roleText。5 人局选真相后只有 self.clueCategory（真实线索关联的场景板类别名称，取自开局板，不含具体牌、牌位、标记选项或任何秘密身份 ID）。6–10 人局只有 self.accompliceId（共犯座位）。两种视角均无 killerId 和 truth。
- reveal 仅 GAME_OVER 为 {roles:玩家ID到身份的映射,killerId,truth:{weaponId,clueId},witnessGuess:玩家ID或null,reason}，此前为 null。winnerTeam 为 investigators 或 killers。game_over 的 winnerId 为 null，reason 为 solved、witness_found（仅目击者）、witness_missed（含第二目击者、其他猜错和超时，超时的 witnessGuess 为 null）、exhausted 或 time_up。

### 5.8 全押酒馆（all_in_tavern）

2–8 人，复用 create_room、join_room（断线后原昵称与 token 恢复座位）、add_bot、update_settings、start_game、rematch、return_to_lobby、send_emote。入口与桌面常驻展示「虚拟筹码，仅供娱乐」。游戏没有真实货币、充值、转账、兑换或跨局余额。开局每座 100 筹码、0 债务，2 张不同的随机老千牌整局不补。等候室由房主设置电脑性格。

**C2S** 统一使用 `game_action`，每次带当前 `turnId` 字符串和 `action`。成功只回 {ok:true}，失败 {ok:false,error}。过期、非法、重复提交不生效，无调试或客户端指定牌堆接口。

| action | 附加字段 | 条件 |
| --- | --- | --- |
| bet | amount 为安全整数、"all" 或 "spectate" | BET 每人一次。整数支持预设和自定义，必须在 minimum 到本人当前筹码之间（含两端），数字字符串、非整数、低于下限或超过余额直接拒绝并给出原因。正余额低于下限只可 "all" 押完，0 可 "spectate" 拒借。超时沿用本轮最低额（普通 10、决胜 20），不够则押完，0 视为拒借 |
| decide | choice 为 "stop" 或 "continue" | DECIDE 每位尚在场者一次，逾时收手 |
| borrow | 无 | BET 提交前且筹码不足 10，每次得 50、债务加 60。以后满足条件可再借。本轮余额、欠款变化先仅本人可见 |
| repay | amount 正整数 | BREAK 轮间可多次偿还，不超过现有筹码和债务，每筹码抵一债务 |
| use_trick | cardId 为本人老千牌 ID，逼宫另传 targetId | DECIDE 尚在场者使用。自己提交选择后仍可用至同时揭晓，目标是否合法只看上一份公开状态。每张牌仅能用一次 |
| ghost_bet | targetId 为在场玩家 ID | 从破产转观战者可在 DECIDE 期间私下猜一次本轮最高收益者。平手均算中。普通中途观众无此权限 |

**S2C** 复用 `room_state`。顶层 serverNow 为服务器毫秒，phase 为阶段，roundNumber 为本房第几局。tavern 等候室为 null，在局对象如下。

- notice 固定「虚拟筹码，仅供娱乐」，round 取 1–8，totalRounds 固定 8，turnId 每次阶段变化更新，deadlineAt 为截止毫秒（终局 null）。minimum 为最低下注，betOptions 是快捷面额，另可提交自定义整数或梭哈。仅本人 self.chips 表示真实上限。无自动借款或改数，统一揭晓前仅本人 self.pending 带所选金额，其他人只见进度。被接管的座位保留原有私牌、已锁定下注、秘密决策和借贷，电脑不重复提交。
- payouts 为 [{points,multiplier,roundMultiplier,comebackMultiplier}]，16 表示 ≤16。multiplier 是基础倍率，roundMultiplier 是本轮普通座位的最终倍率，comebackMultiplier 是本轮符合绝地翻盘资格者的最终倍率。全桌下发同一份表，本人 ID 在 comebackIds 内则显示 comebackMultiplier，其他人及观众显示 roundMultiplier。表格和收手按钮直接读对应字段，无需再加倍。实际入账以 results[].payout 为准。
- event 为 {id,name,description}，取 double 双倍之夜、insurance 保险之夜、red 红运当头、credit 借贷狂欢、calm 冷静之夜、comeback 绝地翻盘。comebackIds 为本轮开始筹码最低的所有在局座位 ID，仅绝地翻盘时非空。
- cards 为本轮已翻 [{value:1..10,color:"red"|"black"}]，total 为总点数。每轮新洗 40 张，1–10 各两红两黑。牌堆、种子及未翻牌永不下发。swapCount 为本轮匿名换牌累计次数，换牌日志只写「有人换了牌」。pressures 为本轮已生效的 [{targetId,amount}]，只说明被追加的座位与筹码。
- seats 为 [{playerId,chips,debt,net,bet,allIn,status,stopAt,bonus,badges,borrowed}]。chips 为当前可用余额，net 为筹码减债务，bet 为已揭晓总注，allIn 为是否押光，status 为 waiting / active / stopped / bust / ghost，stopAt 为真正收手点数或 null，bonus 为本轮红牌奖励，badges 为累计纪念徽章数，borrowed 为揭晓后本轮是否借款。收手收益轮末统一入账。ghost 仍保留座位、排名与重连资格，勿与平台 spectator 混同。
- submittedCount 和 requiredCount 为当前秘密阶段的提交人数与所需人数，其他阶段均为 0。reveals 为本轮已揭晓的决策数组 [{total,choices:[{playerId,choice}]}]。不提供本次逐座提交状态、提交顺序、时间戳或具名日志。平台 handCount 始终 0。
- self 中途观战为 null。本人对象含 chips、debt、borrowed、pending（BET 为已选金额数字或 "all"/"spectate"，DECIDE 为 "stop"/"continue"，未提交或已揭晓为 null）、tricks（剩余 [{id,type,name}]）、peek（下一张点数或 null）、insured、following、ghostTargetId（未猜为 null）。上述私密状态只发本人。偷看、保险、跟风、借贷、幽灵注仅推本人 room_state。换牌后所有旧偷看失效。
- results 在 BREAK / GAME_OVER 为 [{playerId,bet,stopAt,paidAt,payout,bonus,profit,interest,ghostHit}]，其余为空数组。paidAt 为实际赔付点数或 null，payout 含本金，profit = payout + bonus − bet，interest 为本轮加息。ghostHit 布尔。standings 终局为 [{playerId,chips,debt,net,rank,badges,label}]，其他阶段为空数组。负资产 label 为「欠酒馆一屁股债」，其余为空串。winnerIds 为全部第 1 名 ID，终局复用 game_over，winnerTeam 为 champion、reason 为 net_assets、winnerId 仅唯一胜者非空。

**流程与结算**

1. BET 30 秒，命运事件已公开。全交或到时统一扣款，进入 BET_REVEAL 同时展示。DRAW 每次公开一张，起手连续两张。其后每次点数不足 21 时进入 DECIDE 15 秒，CHOICE_REVEAL 同时公开并锁定收手点数。若仍有继续者再翻一张。达到 21 自动收手，大于 21 只爆掉仍在继续者。每轮结算后 BREAK 12 秒可还款，第 8 轮直接 GAME_OVER。无人下注的轮次自动推进，不跳过计息。
2. 从 ≤16、17、18、19、20 到 21 点依次返还 0.6、1.3、1.6、2、3、5 倍，含本金。≤16 点在所有事件下都只返 0.6 倍。双倍之夜仅将 17–21 点的盈利翻倍，含本金倍率为 1 + (基础倍率 − 1) × 2，对应 1.6、2.2、3、5、9 倍。绝地翻盘仅在 17–21 点为开局筹码最少者加 1 倍，并列最低者均享受，对应 2.3、2.6、3、4、6 倍。先算完整倍率再乘下注额，最后仅向下取整一次。爆掉仍按第 3 条处理。第 8 轮固定双倍之夜。红运当头每次翻红给翻牌前仍在场者即时加 5，含起手与爆牌。每轮末有债务加 5，借贷狂欢当轮借款者免该次加息，债务本金规则不变。
3. peek 偷看只见点数，swap 换牌与剩余其他实体牌随机交换，可能同点。insurance 保险和保险之夜各使爆掉损失减半，两者叠加返还下注的 3/4，返还向下取整。follow 跟风按所有自然收手者中本轮原始收益最高者的点数（含自己），用自己下注和倍率结算，自己爆掉也有效。只计算一次，避免相互复制，收益相同时取较高点数，无人收手则维持原结果。pressure 逼宫指定另一名在场者追加 min(10,可用余额)，无可加筹码时拒绝且不耗牌。
4. 破产拒借者本局持续观战，可每轮下幽灵注猜最终 profit 最高的参赌座位，猜中只得徽章。终局按 net 降序，同分共享名次，后续名次顺延（1、1、3）。重开全部重置。

### 5.9 三国风云（three_kingdoms）

5–8 席。沿用 create_room、join_room、add_bot、remove_bot、kick_player、start_game、game_action、send_emote、leave_room、rematch、return_to_lobby、room_state、kicked 与 game_over。无新增 Socket 事件。对局中及结算后均须使用原昵称和 token 恢复原参赛座位。局内移出由电脑接管原座位、身份、武将、装备、手牌与当前操作窗口，原截止时间不延长。等待室无额外设置。主动回大厅或结算后因人数不足自动回大厅，均清空本局手牌、阵亡状态与私有视角。

**静态图鉴** `GET /api/three-kingdoms` 返回 `{roles, distributions, generals, cards}`。roles 是身份 ID 到中文名的映射。distributions 以人数字符串为键，值是四种身份的数量对象。generals 是 `[{id,name,hp,skill:{name,timing,limit,description}}]`。cards 是 `[{type,name,kind,count,description,slot?,range?}]`。kind 为 basic、trick、delay、equipment，slot 为 weapon、armor、offHorse、defHorse，range 为武器范围。无房间状态、牌实例或牌序。

**客户端动作** 均发 `game_action`，附 `{turnId,action,...参数}`。取最新 `threeKingdoms.turnId`。服务端按身份、时机、手牌、存活、距离和次数生成每人专属 `self.legal`，每项均是可直接回传的动作对象（另附 turnId，弃牌另附 cardIds）。不可用、过期或非法动作只回 `{ok:false,error}`，不代改。成功只回 `{ok:true}`。

| action | 参数 | 适用阶段与说明 |
|---|---|---|
| choose_general | generalId | SELECT_GENERAL，仅当前选将者，从本人的 3 个候选 ID 选 1 个 |
| play_card | cardId，按 legal 组合带 targetId、victimId 或 zone | PLAY，cardId 为本人当前手牌 ID。借刀的 targetId 为持武器者、victimId 为被要求攻击的人。顺手和拆桥可选择 hand、武器/防具/马的槽位或已明置的延时锦囊类型，hand 由服务端随机选，禁止指定他人手牌 |
| end_play | 无 | PLAY，停止主动出牌 |
| respond | cardId | COUNTER 打无懈，RESPOND 打闪或杀，DYING 出桃或濒死者自用酒 |
| shed_equipment | zone | RESPOND 水淹时弃掉指定已装备槽位的牌 |
| pass | 无 | COUNTER 只放弃本人本次无懈机会，RESPOND 放弃应答，DYING 轮到下一名求桃对象 |
| take_card | cardId | HARVEST 选择公开的五谷牌 |
| discard | cardIds | DISCARD，恰好 self.discardCount 张不同的本人手牌 ID |

**room_state.threeKingdoms** 等待室为 null。其余阶段为以下对象，外层 phase 为当前阶段，currentPlayerId 是本回合主人（选将和结算为 null），serverNow 为毫秒。

- turnId 每次进入新的操作窗口都改变，deadlineAt 截止毫秒，终局为 null。turnNumber 从主公第一回合的 1 起递增。lordId 为公开主公，activeId 是回合主人。actorId 是当前应操作座位或 null，COUNTER 无单一 actorId。
- seats 按原座次排列，每项为 `{playerId,alive,role,generalId,hp,maxHp,handCount,range,equipment,delays}`。未选将时 generalId 为 null，体力为 0。role 仅公开主公及已死亡者，未公开为 null。equipment 四个槽位为 Card 或 null，delays 为 Card[]。Card 为 `{id,type,suit,rank}`，suit 为 spade、heart、club、diamond，rank 为 1–13。id 是随机实例标识，与牌序无关。
- distances 为 `{[来源玩家ID]:{[目标玩家ID]:距离}}`，只有不同存活座位。drawCount 与 discardCount 为牌堆和弃牌堆数量。market 为五谷当前公开的 Card[]。
- attackUsed、attackLimit 是当前回合已用和允许的主动杀次数，wine 为已蓄酒布尔值。prompt 为公开的 `{reason,sourceId,targetId,cardType}`，无关值为 null。reason 为 slash、arrows、duel、borrow、flood、counter、rescue 或 null。COUNTER 仅公开 submittedCount 与 requiredCount，其余阶段这两个数为 0。
- events 为最近 32 条公开事件 `{seq,type,playerId,targetId,text,amount?,cardType?,suit?,rank?,victimId?,zone?}`，按房间内 `(roundNumber,seq)` 去重。type 为 general、turn、play、respond、cancel、judge、skip、skill、armor、weapon、transfer、harvest、discard、damage、heal、dying、death、reward、penalty。play 的借刀附 victimId，顺手和拆桥附 zone（暗牌只有 hand）。judge 的 cardType、suit、rank 为公开判定牌。仅公开场上动作、判定与结果，不附隐藏手牌、私有候选、私下放弃状态或牌堆。死亡时身份公开。winnerTeam 终局为 court、rebels 或 spy，此前 null。game_over 发 `{winnerId:null,winnerTeam,reason}`，reason 为 lord_fallen、last_spy 或 court_safe。
- self 为本人 `{role,hand:Card[],candidates:string[],legal:Action[],discardCount,passed,won}`，观众为 null。candidates 只向正在选将者提供。passed 仅表示本人已放弃本次无懈。won 为本人阵营是否获胜，结算前 null。存活者的其他隐藏身份、其他人的手牌和未洗出牌的顺序，即使终局也不提供。

**选将与回合** 主公 lord、忠臣 loyalist、反贼 rebel、内奸 spy 的人数依次为 5 人 1/1/2/1，6 人 1/1/3/1，7 人 1/2/3/1，8 人 1/2/4/1。主公先选，其余顺时针从未被选走的武将中各自随机三选一。每人 30 秒，超时随机选其一。主公体力上限和初始体力均加 1。每人起手 4 张，主公先行。

PREPARE → JUDGE → DRAW（摸 2）→ PLAY（每次操作 40 秒，超时结束出牌）→ DISCARD（手牌数降至当前体力，20 秒超时随机弃足）→ END。自动阶段由服务器推进。按放入顺序判定延时牌。COUNTER 6 秒，所有存活者都可响应，首次合法无懈取消整张锦囊，不连锁反制。全员放弃或到时生效。RESPOND 与 DYING 各 10 秒，超时放弃。HARVEST 每席 10 秒，超时取第一张。死亡打断死者自己的剩余回合，其他已经发出的效果按存活情况继续。

**伤害与胜负** 距离取存活座位环上两向较短者，来源进攻马 −1，目标防御马 +1，下限 1。无武器范围 1。标准每回合 1 次主动杀，装备可调整。体力不大于 0 时从濒死者本人开始顺位求救，同一座位可连续救至正体力或放弃。死亡公开身份并清空其牌。击杀反贼摸 3，主公击杀忠臣弃光手牌与装备。主公死亡时，若仅内奸存活则内奸胜，否则反贼胜。主公存活且反贼和内奸全灭则主忠胜。详见服务端静态图鉴的装备、延时锦囊和武将交互说明。
