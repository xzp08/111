# 桌游小游戏平台（拆弹猫 / 圆桌骑士）公网部署指南

本项目采用**前后端同源单服务架构**：Express 托管 `public/` 静态页面，Socket.IO 实时联机挂载在同一 HTTP 服务与同一端口上，生产环境同源访问、**无需配置跨域**，所有链接均使用相对路径。

推荐按「**先零成本隧道试玩 → 确认延迟与联机稳定后再固定部署**」的顺序上线。

---

## 路线 A：Cloudflare Quick Tunnel 临时试玩（零成本、零注册）

适合先发给不同网络/手机流量的朋友快速打一局，验证连通性与延迟。

### 特点与限制
- **零成本、无需注册账号**，立即可得 `https://*.trycloudflare.com` 公网 HTTPS 链接（天然支持 WebSocket / Socket.IO 与手机扫码进房）。
- **临时链接**：每次重启 `cloudflared` 都会生成一个新的随机域名。
- **电脑需保持开机**：且本机服务窗口与隧道窗口都不能关闭。

### 步骤
1. **安装 `cloudflared`**（首次使用，任选其一）：
   - Windows（PowerShell，winget）：
     ```powershell
     winget install --id Cloudflare.cloudflared
     ```
   - 或从 Cloudflare 官方 Releases 下载 `cloudflared` 可执行文件。
2. **启动本地游戏服务**（终端窗口 1，在项目根目录执行）：
   ```powershell
   npm ci --omit=dev
   npm start
   ```
   > 如需更换端口（例如 `4000`）：
   > ```powershell
   > $env:PORT=4000; npm start
   > ```
3. **开启公网临时隧道**（终端窗口 2，端口与上一步一致）：
   ```powershell
   cloudflared tunnel --url http://localhost:3000
   ```
4. 复制终端输出的 `https://xxxx-xxxx.trycloudflare.com` 发给朋友即可（或进房后直接把等待室二维码截图发给朋友，服务端已开启 `trust proxy`，二维码会自动生成对应的 `https://` 邀请链接）。

---

## 路线 B：Render 免费 Web Service 固定部署

适合试玩通过后，需要一个长期固定 HTTPS 链接且不想一直开着自己电脑。

### 特点与限制
- 支持 WebSocket / Socket.IO，提供固定 `https://<你的服务名>.onrender.com` 地址。
- **免费档休眠机制**：连续 **15 分钟** 无任何请求会自动休眠；下次有人打开需要等待 **约 1 分钟** 冷启动唤醒。**对局中只要有玩家保持连接就不会休眠。**
- 国内直连海外托管节点的速度与稳定性受运营商影响，请先通过手机流量实测。

### 步骤
1. 将本仓库代码推送到你的 GitHub（或 GitLab）仓库。
   > `.gitignore` 已自动忽略 `node_modules/`、`.env*` 与日志文件；推送前请再次确认仓库中**不包含任何密钥、令牌或个人文件**。
2. 登录 [Render](https://render.com/)，点击 **New + → Web Service**，连接你的代码仓库。
3. 选择以下任一部署方式：
   - **方式 1（Node 原生运行时，推荐）**：
     - **Runtime**：`Node`
     - **Build Command**：`npm ci --omit=dev`
     - **Start Command**：`npm start`
     - **Health Check Path**：`/health`
   - **方式 2（Docker 运行时）**：
     - **Runtime**：`Docker`（Render 会自动识别根目录 `Dockerfile`，使用 `package-lock.json` 安装依赖并内置 `/health` 健康检查）。
     - **Health Check Path**：`/health`
4. **Instance Type** 选择 `Free`。
5. 在 **Environment Variables** 中按需添加环境变量（均非必填，见下表）。
6. 点击 **Create Web Service** 等待构建完成即可。

---

## Docker 一条命令本地构建与启动（可选）

```bash
docker build -t boardgame-platform . && docker run --rm -p 3000:3000 -e PORT=3000 boardgame-platform
```

---

## 环境变量清单（仅列名，不列值）

所有参数均有合理默认值，**不填即可直接运行**；如有特殊需求，请在宿主机或 Render 后台填入：

| 变量名 | 说明 |
| :--- | :--- |
| `PORT` | 服务监听端口（Render 会自动注入） |
| `HOST` | 服务监听网卡地址（默认绑定所有网卡 `0.0.0.0`） |
| `NODE_ENV` | 运行环境标识（建议生产设为 `production`） |
| `PUBLIC_BASE_URL` | 可选；反向代理场景下强制指定生成二维码的公网基础地址 |
| `CORS_ORIGIN` | 可选；仅当需要跨域名访问时指定允许的来源（逗号分隔），默认同源不开启跨域 |
| `TURN_TIMEOUT_MS` | 可选；拆弹猫默认回合超时毫秒数 |
| `NOPE_WINDOW_MS` | 可选；拆弹猫默认否决窗口毫秒数 |
| `DEFUSE_TIMEOUT_MS` | 可选；拆弹猫默认拆除放回倒计时毫秒数 |
| `BOT_DELAY_MS` | 可选；AI 电脑思考延迟毫秒数 |
| `AVALON_PROPOSE_MS` | 可选；圆桌骑士默认队长组队倒计时毫秒数 |
| `AVALON_VOTE_MS` | 可选；圆桌骑士默认组队公投倒计时毫秒数 |
| `AVALON_QUEST_MS` | 可选；圆桌骑士默认任务投票倒计时毫秒数 |
| `EMPTY_ROOM_TTL_MS` | 可选；无在线真人玩家房间的自动清理超时毫秒数 |
| `FINISHED_ROOM_TTL_MS` | 可选；已结束对局房间的自动清理超时毫秒数 |
| `IDLE_LOBBY_TTL_MS` | 可选；长期闲置等待室的自动清理超时毫秒数 |
| `ROOM_GC_INTERVAL_MS` | 可选；后台房间自动清理轮询间隔毫秒数 |

---

## 安全底线与运行维护

- 仓库与 Docker 镜像中**不存放任何密钥、令牌、账号凭据或个人文件**。
- 服务端自带 `GET /health` 健康检查（返回 HTTP `200` 与运行状态 JSON）。
- 服务端已内置后台自动清理机制：无在线真人的空房间（默认 30 分钟）、已结束对局（无人在线 15 分钟 / 有人停留 60 分钟）及长期闲置等待室（4 小时）会自动释放定时器与内存，长时间无人访问不堆积内存。
- **断线重连**：刷新页面后前端自动凭 `sessionStorage` 中的房间会话恢复座位与手牌/身份；换设备或清理缓存后，输入相同**房间码 + 昵称**在原连接断开时也可直接恢复。

---

## 朋友试玩验收三件事

1. 朋友在**手机流量**（非同一 Wi-Fi）下能否正常打开链接并加入房间。
2. 完整打完一局（含拆弹猫或圆桌骑士）是否流畅不断线。
3. 对局中途**刷新页面**后能否自动回到原座位并恢复手牌/身份。
