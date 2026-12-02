# Feed Hub

**Your feeds, one simple place.**

轻量级信息聚合平台。把你关注的博客、新闻网站、技术社区、GitHub 更新和 YouTube 频道聚合到一个统一的信息流中。

官网：<https://feed.nastu.net> · 开源协议：MIT · 当前版本：V2.0

## 设计原则

- 简洁易用，内容优先，阅读体验优先
- 隐私优先：无需注册登录，**没有服务器端用户数据库**
- 订阅、分类、文章缓存、已读/收藏、搜索历史和 AI 配置全部保存在浏览器 IndexedDB
- 服务器只做公开信息源的获取代理，不保存任何个人数据
- 零账号、低成本、易扩展：所有来源统一映射为同一数据模型

## 功能

### V1 — RSS / Atom 阅读器

- 添加 / 删除 / 重命名 / 改分类 / **修改订阅地址** / 手动刷新 / 刷新全部订阅
- 订阅管理：手动排序（上移/下移）、按名称/未读数排序、批量改分类与批量删除
- 侧栏订阅搜索、分类分组折叠、分类顺序调整
- 并发刷新（3 路）与逐源进度反馈；刷新失败记录保留在订阅设置中
- RSS 2.0、RSS 1.0 (RDF)、Atom 解析（GUID / ID / URL 三级去重）
- 多订阅源统一聚合，按发布时间倒序，缺省时间用抓取时间兜底
- 文章列表、阅读视图、摘要兜底与原文链接
- 已读 / 未读 / 已读文章 / 最近阅读 / 收藏与批量已读
- 按订阅源与分类筛选，缓存数量上限（收藏文章不被清理）
- OPML 2.0 导入（预览、去重、确认）与导出（保留分类）
- 浅色 / 深色 / 跟随系统主题，桌面三栏与移动端抽屉式布局
- 首次访问欢迎页与真实可用的示例订阅源

### V2 — 信息聚合增强

- **本地全文检索**：标题、摘要、正文、作者、来源联合检索，支持引号短语与多关键词 AND，按相关度排序
- **搜索历史**：最近 8 条搜索词保存在本地，可一键清除
- **内容过滤**：按排除关键词隐藏标题/摘要命中的文章
- **订阅发现**：输入网站地址自动探测 RSS / Atom / JSON Feed 链接（服务端校验每一条候选地址）
- **订阅目录**：内置经过真实请求验证的推荐源，含分类筛选与一键添加
- **PWA**：可安装到桌面/主屏，应用外壳离线可用；API 与第三方内容永不缓存

### V3 — 多信息源聚合

- **JSON Feed 1.0 / 1.1** 原生解析
- **GitHub Releases / Commits** Atom 订阅识别为独立来源类型
- **YouTube 频道**订阅按 `yt:videoId` 去重并提取视频缩略图
- **博客 / 新闻网站**通过页面 `<link rel="alternate">` 自动发现订阅
- 所有来源共用 `Feed` / `Article` / `NormalizedArticle` 数据模型；新增来源只需增加 Worker 适配器与 `SourceType`

### V4 — AI 阅读助手（可选）

- 摘要、翻译（中文 / English / 日本語）、正文提取、当前列表主题归纳、针对文章的智能问答
- **默认关闭**，不内置任何第三方 AI 服务；需用户自行配置兼容 OpenAI Chat Completions 的端点（例如本地 Ollama）
- API Key 与端点只存本地 IndexedDB；只有主动点击生成时才发送当前文章文本，Feed Hub 的服务器不参与转发
- 结果按「文章 + 操作 + 模型 + 内容哈希」缓存在 IndexedDB，可一键清除

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | Vue 3 + Vite + TypeScript + Tailwind CSS + Pinia + Vue Router + Lucide Icons |
| 本地存储 | Dexie.js（IndexedDB，schema v4） |
| HTML 消毒 | DOMPurify（仅在浏览器端消毒后渲染） |
| 服务端代理 | Cloudflare Workers + TypeScript + Fetch API + fast-xml-parser |
| PWA | manifest + Service Worker（无额外构建依赖） |
| 测试 | Vitest + @vue/test-utils + fake-indexeddb |

## 快速开始

要求 Node.js ≥ 20、pnpm ≥ 9。

```bash
# 前端依赖
pnpm install

# Worker 依赖
cd worker && pnpm install && cd ..

# 可选：自定义本地 Worker 地址（默认 http://localhost:8787）
cp .env.example .env

# 启动 Worker（终端 1）
pnpm worker:dev

# 启动前端（终端 2）
pnpm dev
```

打开 <http://localhost:5173>。首次打开可在侧栏点击「发现订阅」一键添加示例源。

> 若本机无法访问 `cloudflare-dns.com`，本地 Worker 的 DNS 安全校验会失败。可复制
> `worker/.dev.vars.example` 为 `worker/.dev.vars` 并设 `RSS_DNS_CHECK = "false"` 仅供本地开发使用；
> 生产环境务必保持开启。

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 启动前端开发服务器 |
| `pnpm build` | 类型检查 + 生产构建（输出到 `dist/`） |
| `pnpm test` | 前端单元测试（检索、OPML、AI、PWA、持久化、组件） |
| `pnpm typecheck` | 前端类型检查 |
| `pnpm worker:dev` | 启动本地 Worker（:8787） |
| `pnpm worker:test` | Worker 安全、解析、发现测试 |
| `pnpm worker:typecheck` | Worker 类型检查 |

## 目录结构

```
feed-hub/
├── src/
│   ├── components/      导航、列表、阅读区、发现、AI 面板与弹窗
│   ├── views/           主页面
│   ├── stores/          Pinia：订阅、文章、分类、设置、UI、AI
│   ├── services/        Worker 客户端、OPML、订阅目录、AI、PWA
│   ├── database/        Dexie v3 表结构与迁移
│   ├── utils/           日期、URL、筛选、全文检索、HTML 消毒
│   └── types/           统一数据模型（含 SourceType）
├── worker/              独立 Cloudflare Worker 项目
│   ├── src/             代理入口、SSRF 防护、RSS/Atom/JSON Feed 解析、订阅发现
│   ├── test/            安全、解析与路由测试
│   └── wrangler.toml
├── tests/               前端测试
├── docs/DEPLOYMENT.md   部署文档
└── README.md
```

## Worker 接口

- `GET /api/rss/health` — 健康状态、版本与能力清单
- `GET /api/rss/fetch?url={encodedUrl}` — 抓取并规范化 RSS / Atom / JSON Feed / GitHub / YouTube
- `GET /api/rss/discover?url={encodedUrl}` — 从网站页面发现订阅链接
- `OPTIONS` — CORS 预检；其他方法返回 405

## 部署

完整步骤见 [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)：前端部署到 Cloudflare Pages（`feed.nastu.net`），
Worker 只绑定 `feed.nastu.net/api/rss/*` 路由，不覆盖 Pages 页面。

## 许可证

MIT
