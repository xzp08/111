# 双线协作约定（COLLAB.md）

本项目由 **Antigravity** 与 **Codex** 双线协作开发。为避免冲突并确保前后端接口严格一致，双方必须遵守以下目录边界、分支规则与接口变更流程。

---

## 1. 目录分工与修改权限

| 角色 | 负责范围 | 允许修改的路径 | 禁止修改的路径 |
| :--- | :--- | :--- | :--- |
| **Antigravity（前端）** | 界面布局、场景美术、动画演出、镜头与交互体验、前端音效 | `public/` 下所有文件（`public/index.html`、`public/app.js`、`public/styles.css`、`public/styles/*`、`public/js/*`） | `server/`、`test/`、`CONTRACT.md`、构建与部署配置（`Dockerfile`、`render.yaml`、`package.json`、`DEPLOY.md`） |
| **Codex（服务端）** | 游戏规则判定、权威状态隔离、联机通信、机器人 AI、自动化测试、部署运维与契约维护 | `server/`、`test/`、`CONTRACT.md`、`package.json`、`package-lock.json`、`Dockerfile`、`.dockerignore`、`render.yaml`、`DEPLOY.md` | `public/` 下所有前端样式、页面与客户端脚本 |

### 共享接口契约约束（严格执行）
1. **唯一接口依据**：项目根目录的 [CONTRACT.md](./CONTRACT.md) 定义了全部 HTTP 接口、Socket.IO 事件名、方向与数据结构。
2. **契约单方写入权**：`CONTRACT.md` 以及所有共享接口文件（事件名、数据结构定义，无论所在目录）**只有 Codex 可以修改**，Antigravity **只读**。
3. **变更先写契约再写代码**：任何新增/调整事件名或字段，必须先由 Codex 更新 `CONTRACT.md`，再在服务端与前端分别实现。
4. **前端提需求方式**：Antigravity 若在 UI/演出开发中需要新字段或新事件，**不得自行修改服务端或编造字段**，必须在本文件下方「接口需求」区留言说明，待 Codex 评审并更新 `CONTRACT.md` 与服务端后再对接。
5. **协作文档双方可追加**：`COLLAB.md` 的「接口需求」区与「进度」区双方均可按格式追加，不删除他人历史记录。

---

## 2. Git 分支与合并规则

- **`main`**：可运行的基线与发布分支（连接 Render 自动部署，始终保持 `npm test` 全部通过）。
- **`ui/antigravity`**：Antigravity 专属开发分支，仅提交 `public/` 与 `COLLAB.md` 改动。
- **`server/codex`**：Codex 专属开发分支，仅提交 `server/`、`test/`、`CONTRACT.md`、部署配置与 `COLLAB.md` 改动。
- 合并回 `main` 前须先同步最新 `main` 并确认全量自动化测试（`npm test`）通过。

本地基线为 `f314cb3`。两个工作树属于同一仓库，`bomb-cat/` 对应 `ui/antigravity`，`bomb-cat-codex/` 对应 `server/codex`。各自在对应目录工作。分支中的文档随提交同步，合并时保留双方的需求与进度记录。

---

## 3. 接口需求（Antigravity → Codex 留言区）

> 格式：`- [日期] [状态: 待处理/已确认/已完成] [所属游戏] 需求描述 + 期望字段/事件建议`

- [2026-12-19] [状态: 已完成] [宴会抢铃] Codex 已按 Antigravity 的留言补充目录、主题果实、翻牌张数和拍铃后复盘。请按 `server/codex` 的 `CONTRACT.md` 第 3.4、4.5、5.5 节对接。顶牌字段为 `topCard`，拍铃必传 `flipId`，复盘见 `lastBellResult`。未开放可选调试改牌入口，测试用例覆盖拍对和拍错。
- [2026-12-19] [状态: 已完成] [宴会抢铃] Codex 已按需求在 `server/codex` 的 `CONTRACT.md`（第 3.4、4.5、5.5 节）完成契约定义与服务端实现；Antigravity 已严格按契约完成前端对接与联调验收。
- [2026-12-20] [状态: 已完成] [怪咖运动会] 秘密派人阶段（`LINEUP`）隐私审计发现两处逐人泄露：① `server/games/freakGames/module.js` 第 2208 行下发了 `submittedPlayerIds: [...fg.lineupSubmissions.keys()]`（暴露谁已派及派人顺序）；② 第 352 行 `ctx.addLog('🔒 ... 已秘密提交本场出战名单')`（暴露谁已派及派人时间）。建议 Codex 更新 `CONTRACT.md` 第 5.4 节与服务端：揭晓前仅下发 `submittedCount`（已派总人数）、`totalLineupCount`（应派总人数）及 `myLineup`（仅本人选择），移除逐人派人日志，并在 `test/freakGames.test.js` 增加同款线缆隐私断言测试。前端 `freakGamesClient.js` 已先行兼容 `submittedCount`/`totalLineupCount` 并隐藏逐人状态标签。

---

## 4. 进度

> 每完成一个任务，在下方追加一行：`日期 | 谁 | 做了什么 | 改了哪些文件 | 自测结果`

| 日期 | 谁 | 做了什么 | 改了哪些文件 | 自测结果 |
| :--- | :--- | :--- | :--- | :--- |
| 2026-12-19 | Antigravity | 初始化双线协作文档与全量接口契约，建立 `main` 基线提交并切换至 `ui/antigravity` 分支 | `COLLAB.md`, `CONTRACT.md` | 未改业务代码；沿用已通过的 `npm test` 25/25 基线并核对全部 48 个 Socket 事件与 5 个 HTTP 端点 |
| 2026-12-19 | Codex | 核验基线并为 `server/codex` 建独立工作树，校正事件统计、请求、回执和各游戏视角字段 | `COLLAB.md`、`CONTRACT.md` | `npm test` 25/25 通过，服务端 20 个上行与 26 个下行业务事件逐项匹配，原 48 项另含内置断线与前端预留各 1 项 |
| 2026-12-19 | Codex | 先提交宴会抢铃契约，新增 2–6 人规则、首拍判定、托管、电脑、结算和重连复盘 | `CONTRACT.md`、`server/games/banquetBell/module.js`、`server/gameEngine.js`、`server/index.js`、`test/banquetBell.test.js`、`package.json`、`COLLAB.md` | `npm test` 37/37 通过（新 12、回归 25），2/6 人局 62/67 次翻牌自然结束，三档误拍率 7.99% / 3.80% / 1.00% |
| 2026-12-19 | Antigravity | 按 `CONTRACT.md` 完成第四款游戏《宴会抢铃》前端场景与演出：城堡大厅第 4 扇宴会厅烛光金铃拱门、俯视宴会长桌、4 种原创 SVG 果实牌（1–5 点清晰排布）、金铃呼吸/拍铃手掌/金光四射/哑铃罚牌/结算后 5 果高亮复盘、空格键与拇指防误触大金铃按钮及 5 种专属音效 | `public/index.html`, `public/app.js`, `public/styles/castle.css`, `public/js/shared/sfx.js`, `public/js/games/banquetBellArt.js`, `public/js/games/banquetBellClient.js`, `public/styles/banquetBell.css`, `COLLAB.md` | 与 `server/codex` 实机联调通过：五门大厅、4 人全景、翻牌瞬间（无提前提示）、拍对收牌（5 果复盘）、拍错罚牌、手机竖屏（390×844，翻牌与拍铃间距 20px 防误触 + 刷新重连）全部截图验收，前端 DOM 与脚本校验全过，未触碰服务端与契约文件 |
| 2026-12-19 | Codex | 按本次前端任务升级派对城堡主菜单，加入原创 SVG 动画、选游戏轮播、设置、玩法和本地战绩 | `public/index.html`、`public/app.js`、`public/art/party-castle.svg`、`public/js/shared/partyArt.js`、`public/js/shared/partyDecor.js`、`public/js/shared/partyMenu.js`、`public/styles/partyMenu.css`、`COLLAB.md` | 回归 37/37，四款游戏双端建房进房通过，拆弹猫与圆桌骑士各完整一局，刷新保存与 Chrome 模拟手机触控通过 |
| 2026-12-19 | Codex | 优化主菜单帧率，拆分城堡底图和局部动画，按帧更新视差，选卡时暂停背景，修复关闭动画后仍重绘 | `public/index.html`、`public/art/party-castle.svg`、`public/art/party-flag.svg`、`public/js/shared/partyDecor.js`、`public/js/shared/partyMenu.js`、`public/styles/partyMenu.css`、`COLLAB.md` | Chrome 1600×900 动画开启，首页静置及鼠标视差约 120 帧/秒，连续选卡 77–105 帧/秒，关闭动画后活动动画数为 0，四款建房进房和手机触控通过 |
| 2026-12-19 | Codex | 已将用户确认的主菜单优化版 `dac9415` 交接至 `ui/antigravity`。后续前端开发请保留城堡底图和动画分层，避免整幅 SVG 持续重绘 | `COLLAB.md`，同步上一行所列 6 个前端文件 | 两侧菜单文件内容一致，Antigravity 工作树的两个菜单脚本语法检查通过 |
| 2026-12-20 | Codex | 清理退出后的游戏提示、浮层、延迟任务和动画队列。房间二维码加载时用扫码图占位，失败时提示使用房间码 | `public/app.js`、`public/index.html`、`public/styles.css`、`public/js/shared/platformUI.js`、`public/js/games/` 下的 `bombCatClient.js`、`avalonClient.js`、`freakGamesClient.js`、`banquetBellClient.js`、`COLLAB.md` | Chrome 验证四款游戏提示清理、快速换房、二维码慢加载与失败回退，拆弹猫与圆桌骑士各完整一局，回归 37/37 通过 |
| 2026-12-20 | Antigravity | 《怪咖运动会》横版跑道新增纯表现层缩放与镜头控制：默认 130% 跟随视角、50%–200% 右下角缩放滑杆与 +/- 按钮、鼠标滚轮以指针为中心缩放、手机双指捏合缩放、拖拽自由平移（拖动暂停跟随、点「跟随」或轮到自己自动恢复）、「全景」一键 0–30 格同框、Fullscreen API 全屏与 localStorage 缩放/全屏偏好记忆、名牌反向缩放防糊、固定尺寸 UI 层与顶部迷你进度条视野框、动态离屏提示箭头 | `public/js/games/freakGamesClient.js`, `public/styles/freakGames.css`, `COLLAB.md` | `npm test` 37/37 全部通过，未改动任何服务端或规则判定；实机浏览器完成默认 130%、放大 200% 特写+滚轮+拖拽+刷新重连恢复 200%、全屏切换、全景 30 格同框、手机竖屏（390×844）175% 缩放验收，选手格数与服务端实时名次完全一致 |
| 2026-12-20 | Antigravity | 派对城堡表现层小修：1) 游戏选择轮播侧边卡桌面与手机竖屏均可点击并平滑切至正面，正面卡保持进入房间逻辑；2) 《宴会抢铃》放大果实图案并以形状+颜色双重区分（炽红尖焰/冰蓝棱晶/明黄五角星/深紫弯月），数字大小与清晰度不变、无总数提示；3) 新增零依赖前端 ISO 二维码生成（`quickQr.js`，约 1.4ms 与服务端 bit-exact 一致）并在建房/进房瞬间预拉取，localhost 320ms 兜底确保占位严格 < 0.5s | `public/js/shared/partyMenu.js`, `public/styles/partyMenu.css`, `public/js/games/banquetBellArt.js`, `public/styles/banquetBell.css`, `public/js/shared/quickQr.js`, `public/index.html`, `public/app.js`, `COLLAB.md` | `npm test` 37/37 全部通过，`quickQr.js` V1–V6 与 `qrcode` 逐位完全一致；实机截图验收桌面/手机轮播侧卡切换前后、建房 30ms 瞬出二维码、4 人《宴会抢铃》放大牌面与图鉴特写，未触碰服务端与契约 |
| 2026-12-20 | Antigravity | 派对城堡前端缺陷修复：1) 修复圆桌骑士身份卡 3D 翻转在盖住态出现镜像正面透出问题（补齐 3D `translateZ` / `z-index` + 盖住态严格隐藏正面 `visibility/opacity`，点击盖住与 10 秒自动盖住双验证）；2) 修复角色图鉴总览弹窗 `overflow: hidden` 截断问题，改为头部/底部固定 + 内部网格纵向滚动，同时将手机日志/图鉴抽屉高度限定为 `calc(100dvh - 46px)`；3) 拆弹猫等房间「开始游戏」加防重排签名缓存、立即禁用与「正在发牌开局…」加载态及 8s 超时保护 | `public/styles/avalon.css`, `public/js/games/avalonClient.js`, `public/styles.css`, `public/index.html`, `public/app.js`, `COLLAB.md` | `npm test` 37/37 全部通过；实机验证拆弹猫 4 人首击即开局、圆桌骑士身份卡初始/10s 自动盖住/点击盖住均仅显纯卡背无透字、图鉴总览桌面 4×2 与手机 390×844 滚到底部完整露出奥伯伦与爪牙、手机抽屉高度严格贴合视口 |
| 2026-12-20 | Codex | 圆桌骑士秘密选择仅发送 `selectedCount` 与 `hasSelected`，移除逐人进度和刺客预告，修复无效刺杀取消计时，恢复对局座位时核验原凭据。客户端和服务端需同步更新 | `CONTRACT.md`、`server/games/avalon/module.js`、`server/platform/platformManager.js`、`public/app.js`、`public/js/games/avalonClient.js`、`test/avalon.test.js`、`COLLAB.md` | npm test 39/39 通过。5 人加观战者逐包比较，验证重连、拒绝错误凭据、投齐与超时只揭晓一次。Chrome 验证座位标记、刷新和原标签页手动重进 |
| 2026-12-20 | Antigravity | 圆桌骑士投票阶段（`TEAM_VOTE` / `QUEST_VOTE`）表现层外观完全统一：投票期间所有座位统一使用 `.seat-voting-uniform`（透明度/亮度/边框/阴影/盾徽一致，不显示队长旗、出征标、上轮亮盾标与任何逐人图标），他人投票时对手座位 DOM 不重绘；本人提交后仅在自己操作栏显示「✅ 已提交，等待其他人（已投票 X/Y）」，取消个人投票音效；全员结束后统一亮盾揭晓并恢复座位区分。同时完成《怪咖运动会》秘密派人阶段审计：前端改为仅展示汇总进度并登记 `COLLAB.md` 接口需求供 Codex 清理服务端字段与补断言测试 | `public/js/games/avalonClient.js`, `public/styles/avalon.css`, `public/js/games/freakGamesClient.js`, `COLLAB.md` | `npm test` 39/39 通过；双窗口（玩家A + 玩家B 同房 2YG7DJ）实机截图验收：A 投票后 B 界面中 A 与未投票者外观 100% 一致、日志无逐人投票记录、任务投票同样统一、全员结束后统一亮盾揭晓 |
| 2026-12-20 | Codex | 怪咖运动会秘密派人移除点名日志和提交者 ID，日志与派人面板只显示汇总进度，过滤旧版点名日志，阵容揭晓照常 | `CONTRACT.md`、`server/games/freakGames/module.js`、`public/app.js`、`public/js/games/freakGamesClient.js`、`test/freakGames.test.js`、`COLLAB.md` | npm test 41/41 通过。3 名玩家和 1 名观战者逐包核对，2 人局超时揭晓、桌面与模拟手机旧日志过滤通过 |
| 2026-12-20 | Codex | 第五款《第六桶》独立服务端接入，支持 2–10 人、秘密出牌隔离、选排超时、66 分连赛、并列胜、三档电脑、令牌重连与调试发牌。前端可按 CONTRACT.md 第 3.1、3.2 E、5.6 节接入 | `CONTRACT.md`、`server/gameEngine.js`、`server/index.js`、`server/platform/platformManager.js`、`server/games/sixthBarrel/{module,rules}.js`、`test/sixthBarrel.test.js`、`package.json`、`COLLAB.md` | npm test 53/53 通过，含专项 12 项。3 名玩家与 1 名观战者逐包断言，断线恢复出牌与选排，三档 10 人局、并列胜及 66 分连赛通过。生产环境调试禁用验证通过 |
| 2026-12-20 | Antigravity | 按 `CONTRACT.md` 第 3.2 E 与 5.6 节完成第五款《第六桶》纯表现层前端开发：城堡酒窖四排木质酒桶架（每排 6 桶位、尾牌数字与张数最高优先级、满 5 张木架吱呀晃动+实色红边警示、无模板发光脉冲）、原创 SVG 橡木桶牌面（大字号+分级裂纹/酒滴罚分标记）、秘密出牌扇形手牌与 100% 统一座位外观（仅显「已提交 x/N 人」）、全员亮牌中央舞台+从小到大飞牌落位碰撞音效与轻震、吃排整排酒桶滚落+飘字罚分、小牌自选排四排高亮与 15s 倒计时条、低到高排行榜加冕与 66 分连赛终点线进度条，以及派对城堡第五张游戏卡/橡木桶吉祥物与手机竖屏适配 | `public/js/games/sixthBarrelArt.js`, `public/js/games/sixthBarrelClient.js`, `public/styles/sixthBarrel.css`, `public/js/shared/sfx.js`, `public/js/shared/partyArt.js`, `public/js/shared/partyMenu.js`, `public/styles/partyMenu.css`, `public/index.html`, `public/app.js`, `COLLAB.md` | `npm test` 53/53 全通过，未触碰 `server/`、`test/` 与 `CONTRACT.md`；实机浏览器 0 报错完成全部 6 项截图验收（出牌阶段、揭晓逐张结算、吃排滚落动画帧、小牌自选排、66 分连赛结算页、390×844 手机竖屏全貌）及刷新重连验证 |
| 2026-12-21 | Codex | 运动会改四轮密封竞拍，首拍和补选保底、随机平局、令牌重连、三档电脑估值。2–6 人均每场派一人。前端见契约 3.2 C 和 5.4 | `CONTRACT.md`、`server/games/freakGames/auction.js`、`server/games/freakGames/module.js`、`test/freakGames.test.js`、`COLLAB.md` | 首拍和补选 3 人加观战逐包隔离通过。2 人局 5 次、6 人局 10 次出价阶段，均跑完 4 场。全量 npm test 60/60 通过 |
| 2026-12-21 | Codex | 导出原始核心 24 名选手审计表，附实际触发边界和数值，不修改 36 人池及选手平衡 | 工作区交付文件 `outputs/freak-games-24.md`、`COLLAB.md` | 逐行核对 24 条 ID、姓名、稀有度、时机和原说明，racers.js 无差异 |
| 2026-12-21 | Codex | 拆弹猫座位效果及 card_effect 事件，幸运草拆弹和选择倒计时、封印及甩锅生效与解除。前端见契约 5.2 | `CONTRACT.md`、`server/games/bombCat/module.js`、`test/expansion.test.js`、`COLLAB.md` | 4 个客户端验证归属、时效、牌面隔离和结算。无效选牌后 30 秒超时仍生效。全量 npm test 60/60 通过 |
| 2026-12-21 | Antigravity | 按试玩改进指令与 `CONTRACT.md` §3.2C / §4.2 / §5.2 / §5.4 完成表现层升级：1) 《怪咖运动会》四轮密封竞拍界面（常驻预算/保底/已竞得/剩余轮次/倒计时顶栏、大卡面稀有度与完整能力说明、出价滑杆+1/5/10/20/全下保底快捷按钮、出价期座位外观 100% 一致仅显「已出价 x/N 人」、揭晓全员亮价+竞得飞牌+金币飘字+拍卖槌/金币音效、补选提示、390×844 手机竖屏横向滑卡与拇指区出价台）；2) 《拆弹猫》扩展卡高对比一行效果条、长按/右键手牌详规弹窗、座位持续状态+剩余回合/倒计时徽章（`🔒 封印·剩1回合`/`↪️ 甩锅+N回合`/`🍀 选牌/拆弹 --s`）、幸运草 30s 倒计时与接入 `card_effect` 的中央舞台生效演出 | `public/js/games/freakGamesClient.js`, `public/styles/freakGames.css`, `public/js/games/bombCatClient.js`, `public/styles/bombcat-fx.css`, `public/js/shared/sfx.js`, `public/index.html`, `public/app.js`, `COLLAB.md` | `npm test` 60/60 全通过，未触碰 `server/`、`test/` 与 `CONTRACT.md`；实机浏览器完成全部 5+1 项截图验收（竞拍出价页、揭晓页含飞牌与金币飘字、补选页、手机竖屏竞拍全貌 390×844 + 刷新重连、幸运草卡面+长按详规、幸运草中央舞台生效演出+封印座位剩1回合），全程 0 报错 |
| 2026-12-25 | Codex | 《午夜证词》服务端接入，六类动作、分角色视角、验尸官禁言及托管、120 张牌、六块场景板、电脑与翻盘。前端按 CONTRACT.md §5.7 接入，重连携带原座位 token | CONTRACT.md、COLLAB.md、server/gameEngine.js、server/platform/platformManager.js、server/games/midnightTestimony/{cards,bots,module}.js、test/midnight.test.js、package.json | npm test 81/81，专项 21/21。两局各 8 人加 1 观战，Socket.IO 共检查 320 个事件包，翻盘成功和失败均通过 |
| 2026-12-26 | Antigravity | 按 `CONTRACT.md` §5.7 完成第六款游戏《午夜证词》纯表现层前端开发：城堡验尸房夜景（深石墙+烛光暖黄+羊皮纸场景板+深色橡木长桌，零 emoji 图标、零模板发光脉冲与点阵）、120 张原创 SVG 证物插画（60 凶器 + 60 线索）与 5 角色纹章/实体红蜡封印章（盖章落印动画+音效）、左下角 3D 翻盖身份卷宗（严格防透字镜像 + 10s 自动盖住）、凶手仅本人可见的高亮选真相交互、三步正式指控与中央核验舞台演出（仅公开对/错、失败后本方徽章置灰）、讨论快捷短语与禁言提示、目击者翻盘交互与结算真相揭晓档案、等待室房主指定验尸官设置及派对城堡第六张游戏卡与提灯官吉祥物 | `public/js/games/midnightArt.js`, `public/js/games/midnightClient.js`, `public/styles/midnight.css`, `public/js/shared/partyArt.js`, `public/js/shared/partyMenu.js`, `public/styles/partyMenu.css`, `public/index.html`, `public/app.js`, `COLLAB.md` | `npm test` 81/81 全通过，未触碰 `server/`、`test/` 与 `CONTRACT.md`；实机浏览器 0 报错完成全部 6 项截图验收（验尸官视角、凶手选真相、调查员视角无真相泄露、中央指控演出与徽章置灰、结算揭晓档案、390×844 手机竖屏零溢出与刷新重连恢复） |
| 2026-12-27 | Codex | 《全押酒馆》2–8 人、8 轮秘密下注与决策、六种命运、五种老千牌、借还款、幽灵注、净资产排名、三类电脑和令牌重连。前端按 CONTRACT.md §5.8 接入，入口与桌面注明「虚拟筹码，仅供娱乐」 | CONTRACT.md、COLLAB.md、server/gameEngine.js、server/platform/platformManager.js、server/games/allInTavern/{rules,view,bots,module}.js、test/allInTavern.test.js、package.json | npm test 101/101，专项 20/20。两客户端和观众检查 157 个事件包。2 人、8 人各完成 8 轮，另 140 局随机模拟核对 5,600 条结算 |
| 2026-12-27 | Codex | 生产配置联机复测发现第八轮进入 GAME_OVER 未刷新阶段标识，已统一生成 turnId，方便前端按阶段播放终局 | server/games/allInTavern/module.js、test/allInTavern.test.js、COLLAB.md | npm test 101/101，140 局逐阶段标识无重复。Render 上《午夜证词》翻盘成功、失败两局检查 320 包通过 |
| 2026-12-27 | Antigravity | 按 `CONTRACT.md` §5.8 完成第七款游戏《全押酒馆》纯表现层前端开发：城堡地下酒馆赌桌（深橡木桌沿+绿呢桌布+暖烛光+木啤酒杯+虚拟筹码堆，零模板发光脉冲/点阵与零 emoji 图标，入口与桌面常驻「虚拟筹码，仅供娱乐」）、原创 SVG 红黑数字牌/筹码/六种命运徽记/五种老千牌/酒馆老板递钱袋与红色欠条、0–21 刻度风险进度条与常驻侧边赔付倍率表（当前档高亮并动态适配双倍/绝地）、命运翻牌演出/筹码飞向桌心/全押梭哈全屏横幅与音效/3D 翻牌与红牌 +5 奖励/收手木牌与爆掉冒烟/借贷老板递钱袋与轮间 1:1 主动还债/破产幽灵注、秘密下注与决策期间全员座位 100% 一致防泄露、终局净资产并列排名与「欠酒馆一屁股债」印章、派对城堡第七张游戏卡与酒馆掌柜吉祥物及 390×844 手机竖屏大按钮+倒计时环适配 | `public/js/games/allInTavernArt.js`, `public/js/games/allInTavernClient.js`, `public/styles/allInTavern.css`, `public/js/shared/sfx.js`, `public/js/shared/partyArt.js`, `public/js/shared/partyMenu.js`, `public/styles/partyMenu.css`, `public/index.html`, `public/app.js`, `COLLAB.md` | `npm test` 101/101 全通过，未触碰 `server/`、`test/` 与 `CONTRACT.md`；实机浏览器 0 报错完成双身份同房秘密下注不泄露验收、4 人完整 8 轮含梭哈/老千牌（换牌+逼宫）/借贷欠条/21 点满贯/主动还债/第 8 轮双倍决胜/并列冠军与负资产标签结算、以及 390×844 手机竖屏零溢出与刷新重连恢复截图验收 |
| 2026-12-27 | Codex | 《全押酒馆》按新版规则更新含本金返还。≤16 点 0.6 倍，双倍之夜只翻盈利，绝地翻盘 17 点起加 1 倍。算计电脑取最近的可用面额。用户授权同步修正酒馆客户端倍率读取与对应提示，未改样式、演出和其他游戏 | CONTRACT.md §5.8、COLLAB.md、server/games/allInTavern/{rules,bots,module,view}.js、public/js/games/allInTavernClient.js、test/allInTavern.test.js | npm test 105/105，专项 24/24。140 局核对 5,600 条结算，双身份和观众检查 157 包。390×844 和 1366×768 浏览器双倍夜 16 点显示 0.6×，17 点押 20 返 32，21 点押 30 返 270，无报错 |
| 2026-12-27 | Codex | 在用户授权的同一酒馆客户端文件中同步本人保险叠加和跟风返还提示，结算读取本人 paidAt。未改样式、演出、接口与结算逻辑 | public/js/games/allInTavernClient.js、test/allInTavern.test.js、COLLAB.md | npm test 106/106，专项 25/25。手机和桌面双视角核对保险 50% / 75% 与跟风 17 点押 30 返 39。线上 65b8169 双身份 2 人、双身份加 6 电脑各完成 8 轮，753 个事件包、80 笔结算通过 |
| 2026-12-27 | Antigravity | 按《怪咖运动会》玩法丰富全栈指令独立完成服务端+前端+测试+部署：前置盘点确认密封竞拍已实现、补齐丘比特连心与影子削弱（单次最多追 +3、每场限 2 次/6 格封顶）；新增 6 种天气与赛道事件（含 3D 翻牌演出、赛道雨丝/冰面/风线/迷雾氛围与常驻顶部徽章、魔法迷雾无目标明示）；新增 6 种跨场道具卡与秘密同时 `ITEM_PHASE` 结算（按座位顺序结算、护身符自动抵挡、智能电脑出牌、中央舞台使用者→道具→目标箭头演出）；新增/升级 8 名机制型选手至 42 人池（邮差、乌龟爷爷固定2免减速/后退、啦啦队长、影分身、赌徒含保底与上限、园丁迷香花、快递员、守门员终点前 3 格禁超越）及 42 人大图图鉴弹窗；新增接力赛（双棒 15 格交棒区与交棒演出）与淘汰大奖赛（5 场与温暖掌声欢送流程）；新增观战/已完赛玩家秘密虚拟纪念币竞猜（严密隔离且不影响排名）；并修复桌面秘密道具面板与手机竖屏底部操作栏重叠问题 | `server/games/freakGames/{extras,racers,auction,module}.js`, `public/js/games/{freakPortraits,freakGamesClient}.js`, `public/styles/freakGames.css`, `public/app.js`, `test/freakGames.test.js`, `CONTRACT.md`, `COLLAB.md` | `npm test` 112/112 全通过（含怪咖专项 20 项及含全押酒馆新版规则在内的全部 7 款游戏回归）；真实 Socket.IO 双人+观战逐包验证秘密道具与秘密竞猜零泄露；实机浏览器 1366×768 与 390×844 完成天气翻牌、道具演出、42 人新运动员图鉴、接力交棒（含丘比特连心）与手机竖屏零遮挡全部截图验收 |
| 2026-12-28 | Codex | 《午夜证词》按 4–10 人分配唯一身份。第二目击者 5 人局只收线索类别，6 人起只收共犯。补 12 板、换板历史、验尸官禁言、终局指控、双目击者翻盘及托管。身份卡文案由 self.roleText 下发，前端交 Antigravity | CONTRACT.md §5.7、server/games/midnightTestimony/{roles,cards,bots,module}.js、server/index.js、test/midnight.test.js、COLLAB.md | 专项 34/34。49 组真人和电脑配比逐席检查，100 组发牌验证类别不能唯一定位。四局真实连接含观众共核对 534 个事件包，断线重连、超时和结算均通过 |
| 2026-12-28 | Codex | 共享房间层增加房主权限校验、移出通知、房间会话限制、局内原座位电脑接管、顺位交接和临时电脑清理。保留五款旧游戏规则 | CONTRACT.md §3–4、server/index.js、server/platform/platformManager.js、package.json、test/{roomTakeover,game,banquetBell,sixthBarrel,freakGames}.test.js、COLLAB.md | 专项 11/11。五款旧游戏逐款真实连接建房、加入、开局、重连、踢人和回收通过。六人证词局踢凶手后自动选真相和指认，移出者后续零收包 |
| 2026-12-28 | Codex | 《全押酒馆》支持自定义整数下注。明示拒绝原因，原封保留托管前的下注、决策、筹码、债务和老千牌。未改借贷、计息、赔率、排名、电脑出价策略或前端 | CONTRACT.md §5.8、server/games/allInTavern/{rules,module}.js、test/allInTavern.test.js、COLLAB.md | 专项 31/31。下注和决策阶段的已交、未交四种接管均完成八轮，157 包隔离检查、140 局共 5600 条账目核对通过。全量 npm test 142/142 |
| 2026-12-28 | Codex | 发布前复跑发现房主断线误触顺位移交。区分主动离房和刷新，主动离房立即交接，断网保留默认 60 秒重连窗口。回收时清除移交计时器 | CONTRACT.md §3、server/index.js、server/platform/platformManager.js、test/roomTakeover.test.js、COLLAB.md | npm test 144/144，房间专项 13/13。圆桌骑士原联机投票隔离测试原样连续 12 次通过。五款旧游戏规则目录和 public/ 无改动 |
