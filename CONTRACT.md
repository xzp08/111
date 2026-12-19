# 前后端通信接口契约（CONTRACT.md）

> **维护权**：本文件为 Antigravity（前端）与 Codex（服务端）之间的**唯一接口依据**，仅由 **Codex** 修改，Antigravity 只读。任何接口新增或字段变更须**先更新本文件，再写代码**。
>
> **基线版本**：2026-12-19（覆盖平台公共层 + 拆弹猫 `bomb_cat` + 圆桌骑士 `avalon` + 怪咖运动会 `freak_games`）

---

## 1. HTTP 接口（5 个 GET 端点）

| 方法与路径 | 说明 | 响应数据结构 |
| :--- | :--- | :--- |
| `GET /health` | 健康检查 | `{ ok: true, status: "ok", uptimeSec: number, rooms: number, games: string[] }` |
| `GET /api/health` | 健康检查别名 | 同 `GET /health` |
| `GET /api/games` | 获取平台游戏目录与共享表情/短语 | `{ games: PublicGameMeta[], emotes: string[], phrases: string[] }` |
| `GET /api/cards` | 获取拆弹猫卡牌元数据（兼容端点） | `{ cards: Record<string, CardDef>, requestableTypes: string[], phrases: string[] }` |
| `GET /api/qr?code=<6位房间码>` | 生成房间邀请链接的 SVG 二维码 | `Content-Type: image/svg+xml`；响应头含 `X-Invite-Url` |

`PublicGameMeta` 字段：`{ id, name, subtitle, badge, icon, themeClass, minPlayers, maxPlayers, comingSoon, supportsBots, supportsDebug, settingsSchema, rulesHtml }`。

---

## 2. Socket.IO 通用约定

- **传输方式**：同源 Socket.IO（生产环境不依赖跨域配置）。
- **C2S 回调（Ack）统一格式**：
  - 成功：`{ ok: true, ...result }`
  - 失败：`{ ok: false, error: string }`
- **总事件数统计**：**48 个 Socket 事件** = **21 个 Client → Server（C2S）** + **27 个 Server → Client（S2C）**；其中 `game_action` 内部路由 **20 个游戏子动作**。

---

## 3. Client → Server（C2S）事件清单（共 21 个）

### 3.1 平台共享事件（12 个）

| # | 事件名 | 请求 Payload | Ack 响应附加字段 | 说明 |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `create_room` | `{ nickname: string, gameType?: "bomb_cat" \| "avalon" \| "freak_games" }` | `{ roomCode, gameType, playerId, token, nickname }` | 创建房间（默认 `bomb_cat`） |
| 2 | `join_room` | `{ roomCode: string, nickname: string, token?: string }` | `{ roomCode, gameType, playerId, token, nickname, reconnected: boolean }` | 加入房间或凭房间码+昵称/token 断线重连 |
| 3 | `add_bot` | `{}` | `{ botId, nickname }` | 房主在等待室添加 AI 电脑玩家 |
| 4 | `remove_bot` | `{ targetPlayerId: string }` | `{}` | 房主在等待室移除 AI 电脑玩家 |
| 5 | `update_settings` | `Record<string, any>`（按游戏 `settingsSchema` 键名传入补丁） | `{ settings }` | 房主在等待室修改房间设置 |
| 6 | `leave_room` | `{}` | `{}` | 离开房间（对局中标记离线保留座位） |
| 7 | `start_game` | `{}` | `{}` | 房主开局（校验 `minPlayers..maxPlayers`） |
| 8 | `rematch` | `{}` | `{}` | 结束后一键再来一局 |
| 9 | `return_to_lobby` | `{}` | `{}` | 结束后返回等待室 |
| 10 | `kick_player` | `{ targetPlayerId: string }` | `{}` | 房主踢出离线玩家（等待室可移 bot） |
| 11 | `send_emote` | `{ emoji: string }` | `{}` | 发送表情或快捷短语（800ms 节流） |
| 12 | `disconnect` | *（Socket.IO 内置事件）* | *（无 Ack）* | 连接断开，服务端标记玩家离线 |

### 3.2 统一游戏动作路由（1 个，内含 20 个子动作）

| # | 事件名 | 请求 Payload | Ack 响应附加字段 | 说明 |
| :-: | :--- | :--- | :--- | :--- |
| 13 | `game_action` | `{ action: string, ...params }` | `{ ok: true, ... }` | 按房间当前游戏模块路由至 `game.handleAction` |

#### `game_action.action` 子动作全集（20 个）

**A. 拆弹猫（`bomb_cat`，8 个）**
- `play_cards`：`{ cardIds: string[], targetPlayerId?: string, requestedCardType?: string }`
- `play_nope`：`{ cardId?: string \| null }`
- `give_favor_card`：`{ cardId: string }`
- `draw_card`：`{}`
- `defuse_bomb`：`{ position: "top" \| "second" \| "bottom" \| "random" }`
- `respond_shield`：`{ use: boolean }`
- `resolve_clover`：`{ keepCardId: string, returnPosition: "top" \| "bottom" }`
- `debug_action`（仅房主）：`{ action: "next_bomb" \| "give_defuse" \| "give_nope" \| "give_favor" \| "give_attack" \| "give_copycat" \| "give_shield" \| "give_swap" \| "give_peek" \| "give_clover" \| "give_pass_bomb" \| "give_seal" \| "give_coin" \| "give_target_shield" \| "set_turns_2" \| "clear_my_defuse" }`

**B. 圆桌骑士（`avalon`，4 个）**
- `propose_team`：`{ teamIds: string[] }`（队长提名本轮出征队员）
- `vote_team`：`{ approve: boolean }`（全员公投赞成/反对）
- `vote_quest`：`{ success: boolean }`（出征队员任务投票；好人强制仅可 `true`）
- `assassinate`：`{ targetPlayerId: string }`（刺杀阶段刺客指认梅林）

**C. 怪咖运动会（`freak_games`，8 个）**
- `draft_pick`：`{ racerId: string }`（蛇形选秀挑选选手）
- `submit_lineup`：`{ racerIds: string[] }`（秘密提交本场出战选手；2 人局 2 名，3–6 人局 1 名）
- `roll_dice`：`{}`（当前行动选手掷骰）
- `respond_prompt`：`{ choice: string }`（响应能力交互弹窗 `ABILITY_PROMPT`）
- `next_race`：`{}`（房主在 `RACE_RESULT` 阶段进入下一场或终局结算）
- `set_fast_anim`（仅房主）：`{ enabled: boolean }`（切换跳过跑动动画的快速模式，保留能力播报）
- `set_anim_speed`（仅房主）：`{ speed: 1 \| 2 }`（切换电脑演出倍速）
- `debug_action`（仅房主）：`{ cmd: "force_roll" \| "set_runner_ability" \| "set_runner_pos" \| "set_last_gold" \| "set_sat_out" \| "set_track" \| "set_current_runner" \| "auto_finish_draft" \| "spread_demo" \| "finish_demo", value?, runnerId?, abilityId?, pos?, trackType? }`

### 3.3 拆弹猫兼容直连别名（8 个）

以下 8 个事件均直接转发至同名 `game_action`，保留向后兼容：

| # | 事件名 | 对应 `game_action` |
| :-: | :--- | :--- |
| 14 | `play_cards` | `game_action("play_cards", payload)` |
| 15 | `play_nope` | `game_action("play_nope", payload)` |
| 16 | `give_favor_card` | `game_action("give_favor_card", payload)` |
| 17 | `draw_card` | `game_action("draw_card", {})` |
| 18 | `defuse_bomb` | `game_action("defuse_bomb", payload)` |
| 19 | `debug_action` | `game_action("debug_action", payload)` |
| 20 | `respond_shield` | `game_action("respond_shield", payload)` |
| 21 | `resolve_clover` | `game_action("resolve_clover", payload)` |

---

## 4. Server → Client（S2C）事件清单（共 27 个）

### 4.1 平台共享事件（4 个）

| # | 事件名 | 投递范围 | Payload 数据结构 |
| :-: | :--- | :--- | :--- |
| 1 | `room_state` | 私发（按玩家隔离视角） | 见第 5 节《`room_state` 权威视角数据结构》 |
| 2 | `player_emote` | 房间广播 | `{ playerId, nickname, avatar, emoji, isPhrase: boolean, ts: number }` |
| 3 | `game_over` | 房间广播 | 个人胜：`{ winnerId, winnerName, winnerAvatar }`；阵营/总冠军胜：`{ winnerId, winnerTeam, reason }` |
| 4 | `kicked` | 私发（预留/前端已监听） | `{ message?: string }` |

### 4.2 拆弹猫事件（`bomb_cat`，16 个）

| # | 事件名 | 投递范围 | Payload 数据结构 |
| :-: | :--- | :--- | :--- |
| 5 | `card_played` | 房间广播 | `{ actorId, actorName, actorAvatar, actionType, mainCardType, card: CardDef \| null, cardCount, actionLabel, isCopycat, copiedActionName, targetId, targetName }` |
| 6 | `nope_played` | 房间广播 | `{ playerId, nopeCount, cancelled: boolean }` |
| 7 | `action_cancelled` | 房间广播 | `{ actorId, actorName, actionType, mainCardType, nopeCount }` |
| 8 | `shield_blocked` | 房间广播 | `{ blockerId, blockerName, attackerId, attackerName, actionLabel }` |
| 9 | `player_attacked` | 房间广播 | `{ attackerId, attackerName, victimId, victimName, turnsRemaining }` |
| 10 | `card_transferred` | 房间广播 | `{ fromPlayerId, toPlayerId, kind: "favor" \| "cat_pair" \| "cat_triple" \| "swap" }` |
| 11 | `coin_flipped` | 房间广播 | `{ actorId, actorName, result: "heads" \| "tails" }` |
| 12 | `bomb_drawn` | 房间广播 | `{ playerId, playerName, hasDefuse: boolean }` |
| 13 | `bomb_defused` | 房间广播 | `{ playerId, playerName }` |
| 14 | `player_exploded` | 房间广播 | `{ playerId, playerName, avatar }` |
| 15 | `future_peek` | 私发 | `{ cards: Card[] }`（牌堆顶最多 3 张，仅出牌者可见） |
| 16 | `private_peek_card` | 私发 | `{ targetId, targetName, card: Card }`（透视结果，仅出牌者可见） |
| 17 | `card_drawn` | 私发 | `{ card: Card }`（抽到的安全牌） |
| 18 | `target_alert` | 私发 | `{ type: "shield" \| "favor" \| "steal" \| "swap" \| "peek" \| "pass_bomb" \| "seal", title, desc, expiresAt?, durationMs? }` |
| 19 | `toast_info` | 私发（亦被 `freak_games` 复用） | `{ text?: string, message?: string }` |
| 20 | `toast_warn` | 私发 | `{ text?: string, message?: string }` |

### 4.3 圆桌骑士事件（`avalon`，4 个）

| # | 事件名 | 投递范围 | Payload 数据结构 |
| :-: | :--- | :--- | :--- |
| 21 | `avalon_phase_change` | 房间广播 | `{ phase: "TEAM_PROPOSE" \| "TEAM_VOTE" \| "QUEST_VOTE" \| "ASSASSINATE", questNumber?, captainId?, captainName?, teamNames?, assassinId? }` |
| 22 | `avalon_vote_result` | 房间广播 | `{ approved: boolean, approveIds: string[], rejectIds: string[], approveNames: string[], rejectNames: string[], teamNames: string[], rejectStreak: number }` |
| 23 | `avalon_quest_result` | 房间广播 | `{ questNumber: number, result: "success" \| "fail", successCount: number, failCount: number, teamNames: string[], failsRequired: number }` |
| 24 | `avalon_assassinate_result` | 房间广播 | `{ assassinId, assassinName, targetId, targetName, targetRoleId, targetRoleName, hitMerlin: boolean }` |

### 4.4 怪咖运动会事件（`freak_games`，3 个）

| # | 事件名 | 投递范围 | Payload 数据结构 |
| :-: | :--- | :--- | :--- |
| 25 | `fg_event` | 房间广播 | `{ seq: number, ts: number, kind: "race_start" \| "dice" \| "move" \| "ability" \| "tile" \| "trip" \| "finish", anim?: "move" \| "star" \| "trip" \| "teleport" \| "swap", racerId?, abilityId?, runnerId?, targetRunnerId?, fromPos?, toPos?, steps?, value?, tilePos?, scoreDelta?, rank?, raceNumber?, trackType?, title?, desc?, tone?: "info" \| "good" \| "warn" \| "danger" \| "gold" }` |
| 26 | `fg_dice` | 房间广播 | `{ runnerId, runnerName, ownerName, value: number, rawValue: number, rerolled: boolean, ts: number }` |
| 27 | `fg_race_end` | 房间广播 | `{ raceNumber, totalRaces, trackType, trackName, goldPoints, silverPoints, gold: FinishAward \| null, silver: FinishAward \| null, bonusNotes: string[], oracleReveals: OracleReveal[], isFinalRace: boolean }` |

---

## 5. `room_state` 权威视角数据结构

### 5.1 平台基础字段（所有游戏共有）

```jsonc
{
  "code": "ABC123",
  "gameType": "bomb_cat | avalon | freak_games",
  "gameName": "string",
  "gameIcon": "string",
  "themeClass": "string",
  "status": "lobby | playing | finished",
  "phase": "LOBBY | ...各游戏阶段 | GAME_OVER",
  "roundNumber": 1,
  "hostId": "playerId",
  "winnerId": "playerId | null",
  "winnerTeam": "good | evil | champion | null",
  "minPlayers": 2,
  "maxPlayers": 8,
  "supportsBots": true,
  "supportsDebug": true,
  "settings": {},
  "settingsSchema": [],
  "me": { "id", "nickname", "avatar", "seatIndex", "alive", "spectator", "isBot", "isHost" },
  "players": [
    { "id", "nickname", "avatar", "seatIndex", "alive", "spectator", "isBot", "connected", "isHost", "handCount" }
  ],
  "logs": [{ "id", "time", "text", "tone" }]
}
```

### 5.2 拆弹猫附加字段（`gameType === "bomb_cat"`）
- 顶层混入：`deckCount`, `bombsRemaining`, `discardCount`, `topDiscard`, `currentPlayerId`, `nextPlayerId`, `turnsRemaining`, `myHand`（仅本人）, `turnTimer`, `pendingAction`, `pendingFavor`, `pendingShield`, `pendingClover`（仅本人）, `lastPlayedFunctional`, `copycatUsedThisTurn`, `myShieldCount`, `playerStatuses`（`{ [playerId]: { sealed, extraPendingTurns } }`）, `pendingDefuse`。
- 阶段值：`LOBBY`, `PLAYER_TURN`, `NOPE_WINDOW`, `SHIELD_WINDOW`, `WAITING_FAVOR`, `CLOVER_PENDING`, `DEFUSE_PENDING`, `GAME_OVER`。

### 5.3 圆桌骑士附加字段（`gameType === "avalon"`）
- 顶层含 `serverNow` 与 `avalon` 对象：`questIndex`, `questNumber`, `quests`, `currentQuest`, `goodScore`, `evilScore`, `captainId`, `captainName`, `consecutiveRejects`, `proposedTeamIds`, `votedTeamPlayerIds`, `myTeamVote`, `lastVoteResult`, `votedQuestPlayerIds`, `myQuestVote`, `lastQuestResult`, `isAssassin`, `assassinHintId`, `assassinationResult`, `winReason`, `phaseTimer`, `speakingOrder`, `roleDistributionSummary`, `myRole`（仅本人）, `knownPlayers`（仅本人按视野规则隔离）, `revealedRoles`（终局前恒为 `null`）。
- 阶段值：`LOBBY`, `TEAM_PROPOSE`, `TEAM_VOTE`, `QUEST_VOTE`, `ASSASSINATE`, `GAME_OVER`。

### 5.4 怪咖运动会附加字段（`gameType === "freak_games"`）
- 顶层含 `serverNow` 与 `freakGames` 对象：`raceIndex`, `raceNumber`, `totalRaces`, `track`（`{ type, name, length, stars, trips, arrows }`）, `medals`, `allMedalPoints`, `allTrackTypes`, `picksPerRace`, `lastGoldRacerName`, `draft`, `myRoster`（仅本人）, `rosterCounts`, `submittedPlayerIds`, `myLineup`（仅本人）, `runners`（含 `id, laneIndex, ownerSeatIndex, ownerId, ownerName, ownerAvatar, racerId, name, category, rarity, color, desc, effectiveAbility, effectiveName, effectiveDesc, copiedFromName, pos, tripped, jinxed, rerollUsed, satOutLastRace, finished, finishRank, isCurrent, liveRank`）, `currentRunnerId`, `finishOrder`, `myOraclePredictions`（仅本人，结算前保密）, `activePrompt`（非本人时 `options` 为空数组）, `phaseTimer`, `lastDice`, `lastRaceSummary`, `raceHistory`, `standings`, `forcedRollsCount`, `racersCatalog`。
- 阶段值：`LOBBY`, `DRAFT`, `LINEUP`, `PRE_RACE`, `RACE_TURN`, `ABILITY_PROMPT`, `RACE_RESULT`, `GAME_OVER`。
