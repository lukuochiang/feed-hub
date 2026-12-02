# Feed Hub

**Your feeds, one simple place.**

轻量级信息聚合平台。把你关注的博客、新闻网站、技术社区、GitHub 更新和 YouTube 频道聚合到一个统一的信息流中。

官网：<https://feed.nastu.net> · 开源协议：MIT · 当前版本：V2.0

## 部署架构

**单一仓库、单一 Cloudflare 项目、单一部署流程。**

前端由 Vite 构建为静态资源，Worker 通过 Cloudflare Workers Static Assets 与前端一起部署。
浏览器只访问 `https://feed.nastu.net`，API 全部使用同源相对路径 `/api/rss/*`，不存在独立 Worker 域名，也不使用 Cloudflare Pages。

- `GET /` — 前端首页（Vue Router）
- `GET /feeds` — 订阅管理
- `GET /favorites` — 收藏文章
- `GET /settings` — 设置
- `GET /api/rss/health` — 健康状态
- `GET /api/rss/fetch?url=...` — 抓取并规范化 RSS / Atom / JSON Feed / GitHub / YouTube
- `GET /api/rss/discover?url=...` — 从网站发现订阅地址

静态文件优先由 Static Assets 处理；`/api/*` 由 Worker 优先处理；其余前端路由回退到 `index.html`。

## 设计原则

- 简洁易用，内容优先，阅读体验优先
- 隐私优先：无需注册登录，**没有服务器端用户数据库**
- 订阅、分类、文章缓存、已读/收藏、搜索历史与 AI 配置全部保存在浏览器 IndexedDB
- 服务器只做公开信息源的获取代理，不保存任何个人数据
- 零账号、低成本、易扩展：所有来源统一映射为同一数据模型

## 功能

### V1 — RSS / Atom 阅读器

- 添加 / 删除 / 重命名 / 改分类 / 修改订阅地址 / 手动刷新 / 刷新全部订阅
- 订阅手动排序、按名称/未读数排序、批量改分类与批量删除
- 侧栏订阅搜索、分类分组折叠、分类顺序调整
- 并发刷新（3 路）与逐源进度反馈
- RSS 2.0、RSS 1.0 (RDF)、Atom 解析（GUID / ID / URL 三级去重）
- 多订阅源统一聚合，已读 / 未读 / 收藏 / 最近阅读与批量已读
- OPML 2.0 导入（预览、去重、确认）与导出（保留分类）
- 浅色 / 深色 / 跟随系统主题，桌面三栏与移动端抽屉式布局

### V2 — 信息聚合增强

- **本地全文检索**：多关键词 AND、引号短语、按相关度排序与搜索历史
- **内容过滤**：按排除关键词隐藏命中文章
- **订阅发现**：服务端解析网站 `<link rel="alternate">`，并校验每条候选地址
- **订阅目录**：内置经过真实请求验证的推荐源
- **PWA**：可安装到桌面/主屏，应用外壳离线可用；API 与第三方内容永不缓存

### V3 — 多信息源聚合

- JSON Feed 1.0 / 1.1、GitHub Releases/Commits、YouTube 频道订阅
- 所有来源共用 `Feed` / `Article` / `NormalizedArticle` 数据模型

### V4 — AI 阅读助手（可选）

- 摘要、翻译、正文提取、主题归纳与文章问答
- 默认关闭，不内置第三方 AI 服务；端点与密钥只存本地 IndexedDB
- 结果本地缓存，可一键清除

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | Vue 3 + Vite + TypeScript + Tailwind CSS + Pinia + Vue Router + Lucide Icons |
| 部署 | Cloudflare Workers + Workers Static Assets + `@cloudflare/vite-plugin` + Wrangler |
| 本地存储 | Dexie.js（IndexedDB，schema v4） |
| HTML 消毒 | DOMPurify |
| 测试 | Vitest + @vue/test-utils + fake-indexeddb |

## 快速开始

要求 Node.js ≥ 20、pnpm ≥ 9。

```bash
pnpm install
pnpm dev
```

打开 <http://localhost:5173>。前端页面与 `/api/rss/*` 由同一个开发服务器提供，不需要单独启动 Worker。

`npm run dev` 会自动从 `.dev.vars.example` 生成本地 `.dev.vars`，默认关闭 DoH 域名解析校验，
避免本机无法访问 `cloudflare-dns.com` 时添加订阅报 `DNS_CHECK_FAILED`。生产环境仍由
`wrangler.jsonc` 保持 `RSS_DNS_CHECK = "true"`；修改本地变量后需重启开发服务器。

## 命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 统一本地开发（前端 + Worker API 同源） |
| `npm run build` | 类型检查 + 构建前端静态资源与 Worker |
| `npm run preview` | 在 Workers runtime 中预览生产构建 |
| `npm run deploy` | 构建并部署到 Cloudflare（`feed-hub`） |
| `npm test` | 前端测试 |
| `npm run worker:test` | Worker 安全与解析测试 |

## 目录结构

```
feed-hub/
├── src/                   Vue 3 前端
├── worker/src/            同源 API Worker（代理、SSRF 防护、解析、发现）
├── public/                PWA manifest、Service Worker、图标
├── tests/                 前端测试
├── wrangler.jsonc         唯一部署配置（Worker + Static Assets）
├── vite.config.ts         Cloudflare Vite Plugin 集成
├── docs/DEPLOYMENT.md     部署文档
└── README.md
```

## 部署

一条命令完成构建与部署：

```bash
npm run deploy
```

域名绑定与首部署步骤见 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)。

## 许可证

MIT
