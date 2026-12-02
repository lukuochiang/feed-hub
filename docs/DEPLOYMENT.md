# Feed Hub 部署文档

目标：前端部署到 Cloudflare Pages（`https://feed.nastu.net`），RSS 代理部署到 Cloudflare Workers，
Worker 只接管 `feed.nastu.net/api/rss/*`，不影响 Pages 的其他页面。

---

## 1. GitHub 仓库初始化

```bash
cd feed-hub
git init
git add .
git commit -m "feat: Feed Hub v1.0"
git remote add origin git@github.com:<你的账号>/feed-hub.git
git branch -M main
git push -u origin main
```

仓库为公开或私有均可，Pages 都能连接。注意 `.dev.vars`、`.env` 已在 `.gitignore` 中，不会被提交。

## 2. 本地环境配置

- Node.js ≥ 20（推荐 22 LTS）
- pnpm ≥ 9
- Cloudflare 账号，并安装 CLI：`pnpm add -g wrangler` 或使用项目内的 `pnpm --dir worker exec wrangler`
- 登录：`wrangler login`

## 3. 安装依赖

```bash
pnpm install
cd worker && pnpm install && cd ..
```

## 4. 启动开发环境

```bash
# 终端 1：Worker，监听 http://localhost:8787
pnpm worker:dev

# 终端 2：前端，监听 http://localhost:5173
cp .env.example .env   # 可选，默认已指向本地 Worker
pnpm dev
```

本地验证：

```bash
curl http://localhost:8787/api/rss/health
curl --get --data-urlencode 'url=https://hnrss.org/frontpage' \
  http://localhost:8787/api/rss/fetch
curl --get --data-urlencode 'url=https://www.jsonfeed.org/feed.json' \
  http://localhost:8787/api/rss/fetch
curl --get --data-urlencode 'url=https://blog.cloudflare.com/' \
  http://localhost:8787/api/rss/discover
```

如果本机不能访问 `cloudflare-dns.com`，DoH 校验会返回 `DNS_CHECK_FAILED`。仅本地可复制
`worker/.dev.vars.example` 为 `worker/.dev.vars`，设置 `RSS_DNS_CHECK = "false"`；**生产环境不要关闭**。

## 5. 构建与测试

```bash
pnpm typecheck        # 前端类型检查
pnpm test             # 前端测试
pnpm build            # 生成 dist/

pnpm worker:typecheck # Worker 类型检查
pnpm worker:test      # Worker 安全与解析测试
```

当前基线：前端 47 项测试通过，Worker 24 项测试通过，`pnpm build` 成功。

IndexedDB schema 当前为 v4：新增订阅手动排序与 `feedSortOrder` 设置，并清理历史数据中未使用的 favicon 地址。升级由 Dexie 在浏览器端自动完成，旧订阅按创建时间赋初始顺序，已读/收藏/文章缓存不受影响。

## 6. 部署 Cloudflare Pages

1. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**。
2. 选择 `feed-hub` 仓库，分支 `main`。
3. 构建配置：
   - Framework preset：`Vue`
   - Build command：`pnpm build`
   - Build output directory：`dist`
   - Root directory：若仓库根目录就是 `feed-hub`，留空
   - Node version：22（在 Pages 环境变量中设置 `NODE_VERSION = 22`）
4. 环境变量：生产环境 **无需** 设置 `VITE_WORKER_URL`，前端会通过同域 `/api/rss/*` 访问 Worker。
   如果 Worker 使用独立域名，则设置 `VITE_WORKER_URL = https://<worker-domain>`。
5. `public/` 下的 `manifest.webmanifest`、`sw.js` 与图标会随 `dist/` 一起发布；PWA 注册仅在生产构建生效，
   且需要 HTTPS（Cloudflare Pages 默认满足）。
6. 保存并部署，记录 Pages 预览地址用于验证。

## 7. 部署 Cloudflare Worker

```bash
cd worker
wrangler deploy
```

`wrangler.toml` 中的默认变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `ALLOWED_ORIGIN` | `*` | CORS 允许来源；如需收紧可设为 Pages 域名 |
| `RSS_TIMEOUT_MS` | `12000` | 上游请求超时（毫秒） |
| `RSS_MAX_BYTES` | `2097152` | 单个订阅响应上限（2 MiB） |
| `RSS_MAX_ITEMS` | `100` | 单次返回文章数上限 |
| `RSS_RATE_LIMIT` | `30` | 每个 IP 每分钟请求次数 |
| `RSS_DNS_CHECK` | `true` | 通过 Cloudflare DoH 校验域名解析结果 |

部署后验证：

```bash
curl https://<worker-domain>/api/rss/health
```

## 8. 绑定域名与路由

1. Pages → `feed-hub` 项目 → **Custom domains** → 添加 `feed.nastu.net`，按提示配置 DNS。
2. Workers & Pages → `feed-hub-rss-proxy` → **Settings** → **Routes** → **Add route**：
   - Zone：`nastu.net`
   - Route：`feed.nastu.net/api/rss/*`
3. **不要**添加 `feed.nastu.net/*`，否则 Worker 会覆盖 Pages 页面。
4. 验证：

```bash
curl https://feed.nastu.net/                       # 应返回前端首页 HTML
curl https://feed.nastu.net/api/rss/health         # 应返回 {"ok":true,...}
curl --get --data-urlencode 'url=https://hnrss.org/frontpage' \
  https://feed.nastu.net/api/rss/fetch            # 应返回规范化 JSON
curl --get --data-urlencode 'url=https://www.jsonfeed.org/feed.json' \
  https://feed.nastu.net/api/rss/fetch            # format/sourceType 均为 json
```

## 9. AI 助手配置（可选）

AI 功能默认关闭，Feed Hub 不内置也不转发任何 AI 服务请求。若需使用：

1. 打开「设置 → AI 阅读助手」并启用。
2. 填写兼容 OpenAI Chat Completions 的端点，例如自有服务或本地 Ollama：
   `http://localhost:11434/v1/chat/completions`（浏览器所在机器需能访问）。
3. 填写模型名（如 `gpt-4o-mini`、`llama3`）与可选 API Key。
4. 打开文章，点击阅读区顶部的星芒图标即可生成摘要、翻译、主题或提问。

端点与密钥仅保存在当前浏览器的 IndexedDB；结果缓存也在本地，可在设置中清除。
生产环境的 HTTPS 页面请求本地 `http://localhost` 端点在多数浏览器中属于安全上下文，若被浏览器拦截请改用可被 HTTPS 访问的自有端点。

## 10. 常见问题排查

| 现象 | 原因与处理 |
| --- | --- |
| 前端提示「无法连接代理服务」 | 开发时 Worker 未启动或端口不是 8787；生产时检查路由 `feed.nastu.net/api/rss/*` 是否生效，`VITE_WORKER_URL` 是否误设 |
| Worker 返回 `DNS_CHECK_FAILED` | 本地网络无法访问 `cloudflare-dns.com`；本地可关闭 `RSS_DNS_CHECK`（见第 4 节），生产环境请保持开启 |
| Worker 返回 `UNSAFE_URL` | 目标为内网地址、云元数据地址、非标准端口或解析到私有 IP；这是预期的 SSRF 防护 |
| Worker 返回 `RATE_LIMITED` | 单 IP 每分钟超过 30 次；稍后再试或提高 `RSS_RATE_LIMIT` |
| 订阅报「无法识别 RSS / Atom 格式」 | 目标地址返回 HTML 页面、登录页或错误页；确认使用真正的 feed 地址 |
| Atom 订阅报「XML 解析失败」 | 若正文转义实体数量很大，确认 Worker 已部署包含 `processEntities` 配置的版本 |
| 刷新后数据丢失 | 浏览器禁用了第三方/站点存储，或无痕模式；检查 IndexedDB 权限 |
| 文章正文出现脚本 | 不会发生：Worker 返回原始 HTML，前端 `sanitizeHtml` 消毒后才允许渲染；若发现异常请提交 issue |
| OPML 导入失败 | 检查文件是否为 OPML 2.0；重复地址会自动跳过；单个源抓取失败会列出原因，其余源继续导入 |
| 搜索没有结果 | 多关键词默认是 AND；可用引号包裹短语；检查是否设置了排除关键词 |
| 网站检测不到订阅 | 部分网站用 JS 动态加载链接且没有 `<link rel="alternate">`；可改用「发现订阅」目录或手动填写 feed 地址 |
| PWA 无法安装 | 需要 HTTPS 与有效 manifest；本地开发模式不注册 Service Worker（避免缓存热更新） |
| AI 面板提示未配置 | 到设置中启用并填写端点/模型；未启用时仅「提取正文」可用，不会发起任何网络请求 |

---

## 安全说明

Worker 是公开的代理服务，所有目标地址都在服务端校验，不能只依赖前端检查：

- 仅 HTTP / HTTPS，禁止用户名密码、非 80/443 端口
- 禁止 localhost、`.local`、`.internal`、保留域名与 Cloudflare Workers 内部域名
- 禁止 IPv4 私有 / 回环 / 链路本地 / 元数据 / 组播网段与 IPv6 私有地址
- 通过 Cloudflare DoH 解析域名，解析到内网地址时拒绝
- 重定向手动处理，每一跳重新执行全部校验，最多 3 跳
- 12 秒超时、2 MiB 响应上限、按 IP 每分钟 30 次限流
- `/api/rss/discover` 发现的每一条候选链接同样做 URL 校验后再返回给浏览器

限流状态保存在 Worker isolate 内存中，属于尽力而为的防护；如需跨 isolate 严格限流，可替换为 KV 或 Durable Object，但当前版本保持零额外服务。

AI 助手的端点与密钥不会经过 Feed Hub 的 Worker：浏览器在用户主动触发时直连用户配置的服务端点。
