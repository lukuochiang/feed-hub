# Feed Hub 统一部署文档

Feed Hub 采用 **Cloudflare Workers Static Assets 一体化架构**：

- 只有一个 GitHub 仓库：`feed-hub`
- 只有一个 Cloudflare Worker 项目：`feed-hub`
- 只有一个部署命令：`npm run deploy`
- 只有一个正式域名：`https://feed.nastu.net`
- **不使用 Cloudflare Pages，不部署独立 Worker 域名，不配置 Worker Routes**

Vite 构建出 `dist/client/`（静态资源）和 `dist/worker/`（Worker + 输出用 `wrangler.json`）。
Cloudflare Vite Plugin 会自动把静态资源目录写入部署配置；`wrangler deploy` 直接使用该输出。

---

## 1. GitHub 仓库

```bash
cd feed-hub
git init
git add .
git commit -m "feat: Feed Hub unified Workers deployment"
git remote add origin git@github.com:<你的账号>/feed-hub.git
git branch -M main
git push -u origin main
```

`.dev.vars*`、`.wrangler/`、`node_modules/`、`dist/` 已在 `.gitignore` 中，不会被提交。

## 2. 本地环境

- Node.js ≥ 20（推荐 22 LTS）
- pnpm ≥ 9（也可使用 npm，`npm run ...` 脚本均可执行）
- Cloudflare 账号，登录：`npx wrangler login`

## 3. 安装依赖

```bash
pnpm install
```

根目录已包含 `@cloudflare/vite-plugin`、`wrangler` 与 `@cloudflare/workers-types`。
Worker 子目录仅保留测试与类型检查脚本，**没有独立部署配置**。

## 4. 本地开发

```bash
npm run dev
```

打开 <http://localhost:5173>。同一端口同时提供前端和 API：

```bash
curl http://localhost:5173/api/rss/health
curl http://localhost:5173/feeds      # 返回 SPA 的 index.html
```

`npm run dev` 会自动从 `.dev.vars.example` 生成本地 `.dev.vars`，其中 `RSS_DNS_CHECK = "false"`，
用于解决本机无法访问 `cloudflare-dns.com` 时添加订阅报 `DNS_CHECK_FAILED` 的问题。
该项**仅用于本地开发**，生产环境保持 `wrangler.jsonc` 中的 `true`；修改本地变量后需要重启开发服务器。

## 5. 构建与预览

```bash
npm run build
npm run preview
```

构建产物：

```
dist/client/              静态资源（由 Workers Static Assets 提供）
dist/worker/index.js      Worker 产物
dist/worker/wrangler.json 输出用部署配置（自动生成）
```

`npm run preview` 在 Workers runtime 中运行构建产物，行为与线上一致。

验证基线：前端 55 项测试、Worker 24 项测试、类型检查与生产构建全部通过。

## 6. 部署

```bash
npm run deploy
```

该命令依次执行：

1. `vue-tsc --noEmit` 类型检查
2. `vite build` 构建前端静态资源与 Worker
3. 生成 `dist/worker/wrangler.json`（包含 `assets.directory`）
4. `wrangler deploy` 上传 Worker 与静态资源
5. 部署到 Cloudflare 项目 `feed-hub`

部署日志应显示类似：

```
Using redirected Wrangler configuration: dist/worker/wrangler.json
Read N files from the assets directory .../dist/client
```

若首次部署提示未登录，先执行 `npx wrangler login`。

## 7. 绑定正式域名

在 Cloudflare Dashboard：

1. **Workers & Pages** → `feed-hub` → **Settings** → **Domains & Routes** → **Custom Domains**
2. 添加 `feed.nastu.net`，按提示完成 DNS 验证
3. **不要**添加 Workers Routes；静态资源与 API 已由同一个 Worker 处理
4. **不要**创建 Cloudflare Pages 项目

## 8. 验证

```bash
curl https://feed.nastu.net/                       # 前端首页 HTML
curl https://feed.nastu.net/feeds                  # SPA 回退，仍返回首页 HTML
curl https://feed.nastu.net/api/rss/health         # {"ok":true,...}
curl --get --data-urlencode 'url=https://hnrss.org/frontpage' \
  https://feed.nastu.net/api/rss/fetch
```

静态资源请求（例如 `/assets/index-*.js`）由 Static Assets 直接返回，不会执行 Worker 逻辑。

## 9. 路由规则说明

`wrangler.jsonc` 中的关键配置：

```jsonc
{
  "main": "./worker/src/index.ts",
  "assets": {
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*"]
  }
}
```

- 静态文件命中时优先由 Static Assets 返回
- `/api/*` 强制先经过 Worker，不会被 SPA 回退覆盖
- 其他未命中静态文件的页面路径回退到根 `index.html`，保证 Vue Router 可直接访问 `/feeds`、`/favorites`、`/settings`

前端 API 客户端（`src/services/rssProxy.ts`）只使用相对路径：
`/api/rss/health`、`/api/rss/fetch`、`/api/rss/discover`。不存在 `VITE_WORKER_URL` 之类的独立域名配置。

## 10. 常见问题

| 现象 | 原因与处理 |
| --- | --- |
| 本地启动报 compatibility date 不受支持 | 调整 `wrangler.jsonc` 的 `compatibility_date` 为当前 Wrangler/Workerd 支持的日期 |
| `/api/rss/fetch` 返回 `DNS_CHECK_FAILED` | 本地网络无法访问 `cloudflare-dns.com`；本地用 `.dev.vars` 关闭校验，生产保持开启 |
| `/feeds` 直接访问 404 | 确认 `wrangler.jsonc` 中 `not_found_handling` 为 `single-page-application` |
| `/api/rss/health` 返回 HTML | 确认 `run_worker_first` 包含 `/api/*`，且前端请求使用相对路径 |
| 部署后页面资源 404 | 确认通过 `npm run deploy` 构建，不要手动只部署 `dist/client` |
| Worker 返回 `UNSAFE_URL` | 目标为内网/元数据地址或解析到私有 IP，属于预期 SSRF 防护 |
| AI 功能不可用 | AI 默认关闭且需自填端点，详见 README；服务器不代理 AI 请求 |

---

## 安全说明

- 仅 HTTP/HTTPS，禁止内网 IPv4/IPv6、localhost、云元数据与非标准端口
- 通过 Cloudflare DoH 校验域名解析结果，重定向逐跳重新校验（最多 3 跳）
- 12 秒超时、2 MiB 响应上限、按 IP 每分钟 30 次限流
- 用户订阅、阅读状态、搜索历史与 AI 密钥只存浏览器 IndexedDB，服务器不保存个人数据
