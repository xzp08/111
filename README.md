# 💣🐱 拆弹猫（Bomb Cat Online）

4–8 人实时联机网页卡牌对战游戏，原生适配手机竖屏与电脑浏览器，纯 CSS + Emoji 绘制全部原创卡牌，服务端权威判定防作弊。

## 快速本地启动（一个命令）

```bash
npm start
```

> 首次运行前若尚未安装依赖，先执行一次 `npm install`。

启动后默认监听 `http://localhost:3000`，同时会在终端输出本机局域网地址（同一 Wi-Fi 下手机可直接扫码/输入访问）。

### 房主验收调试模式

在浏览器地址栏加上 `?debug=1`（例如 `http://localhost:3000/?debug=1`），**仅房主**在对局界面中会看到调试工具栏，可一键测试：
- `💣 下张抽爆炸猫`
- `✂️ 补1张拆除`
- `🚫 补1张否决`
- `🗑️ 清空我的拆除`（方便快速测试无拆除爆炸出局）

正式对局默认关闭，普通链接不会显示任何调试入口。

## 牌堆配比（玩家数 n = 4–8）

| 卡牌类型 | 数量公式 | 4 人局 | 6 人局 | 8 人局 |
| --- | --- | --- | --- | --- |
| 爆炸猫 💣🐱 | `n - 1` | 3 | 5 | 7 |
| 拆除 ✂️🧯 | `n + 2`（每人开局 1 张，余 2 张洗入牌堆） | 6 | 8 | 10 |
| 攻击 / 跳过 / 索要 / 洗牌 | 各 `n` 张 | 各 4 | 各 6 | 各 8 |
| 预见未来 / 否决 | 各 `n + 1` 张 | 各 5 | 各 7 | 各 9 |
| 5 种猫咪牌（每种） | `max(4, ceil(n × 0.75))` | 各 4 | 各 5 | 各 6 |
| **开局手牌 / 牌堆余张 / 总牌数** | 每人 8 张 | 32 / 23 / 55 | 48 / 28 / 76 | 64 / 33 / 97 |

## 运行自动化测试

```bash
npm test
```

## 部署到公网（让外网朋友直接加入）

### 方式一：最快临时公网联机（无需注册服务器，30 秒搞定）

在本地先运行 `npm start`，另开一个终端使用 Cloudflare Quick Tunnel（完全免费、支持 WebSocket）：

```bash
npx cloudflared tunnel --url http://localhost:3000
```

终端会生成一个 `https://xxxx.trycloudflare.com` 公网链接，直接发给微信/QQ 好友即可手机和电脑外网联机（关闭终端即停止）。

### 方式二：永久部署到 Render（免费云托管，支持 WebSocket）

1. 将本目录推送到你的 GitHub 仓库。
2. 打开 [render.com](https://render.com) → **New +** → **Web Service** → 关联仓库。
3. 配置如下：
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - （服务器已自动读取 `process.env.PORT` 并监听 `0.0.0.0`）
4. 点击 **Create Web Service**，等待 1–2 分钟即可获得永久公网 HTTPS 地址。

### 方式三：Railway / Fly.io / 自有云服务器

- **Railway**: 导入 GitHub 仓库后会自动识别 `package.json` 中的 `npm start` 并暴露公网域名。
- **自有 Linux VPS**: 上传代码后运行 `npm install && PORT=3000 npm start`（建议配合 `pm2 start server/index.js --name bomb-cat` 后台守护，并用 Nginx 开启 WebSocket 反向代理）。
