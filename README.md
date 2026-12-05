# Mojot

> 一款**程序与词库物理分离**、面向长期开源与多考试复用的全栈 SSR 速筛背词平台。支持 **本地自托管（Bun + SQLite / Docker）** 与 **Cloudflare Workers + D1** 无改代码双目标部署，并原生联动 **Obsidian** 笔记生态。

`SvelteKit 2` · `Svelte 5` · `TypeScript` · `Drizzle ORM` · `Bun / Cloudflare Workers` · `MIT License`

---

## 核心特性

- **程序与词库物理分离**
  - 主仓库只提供通用刷词引擎、账号体系、学习状态机与词库校验/导入工具链，不捆绑单一考试或个人私有数据。
  - 自带 20 词教学示例包 [`examples/sample-deck/`](examples/sample-deck)，任何外部目录只要遵循 [词库数据标准规范](docs/wordbook-schema.md) 即可一键校验导入，轻松扩展 CET-4、CET-6、考研、IELTS、GRE 等词库。
- **两阶段解耦学习流（去静态 Unit + 每遍乱序）**
  - **阶段一 · 全库速筛（Round 1 Screening）**：面向用户彻底取消静态 Unit 分组，消除不同章节生词密度悬殊的问题；**每开启新一遍扫词都会按独立随机种子（`screen_round` + `screen_seed`）全库乱序洗牌**，避免依赖固定相邻位置产生记忆错觉，且支持中途断点续扫不重复、不漏词。
  - **阶段二 · 动态个人分 Unit 精学（Round 2 Dynamic Unit Study）**：仅提取你在初筛中标红的生词，按个人设置的容量（默认 **25 词/Unit**，支持 10–60 自定义）均匀切片为 `Unit 1, Unit 2, ...`；支持随时点击「按剩余未掌握词重新均分 Unit」。仅精学视图完整展开分词性释义、情景例句、熟词僻义 / 高频搭配提示、Web Speech API 发音与个人助记笔记。
- **严格抗遗忘与冷却状态机（服务端强校验）**
  - **Unit 自测禁止直接标为「已掌握」**：Unit 精学与遮挡自测仅提供本轮记忆反馈（未记住的词将在本轮末尾重测），UI 与 `/api/progress` 均不允许跳过复扫直接标为掌握。
  - **纯净扫词连续 3 次晋升**：只有在无例句、无提示、每轮随机打乱的纯净扫词视图（`/sweep`）中，**跨冷却期连续 3 次判定「认识」**才由服务端自动晋升 `mastered`；任一次判定「不认识」立即清零连击并重置冷却计时。
  - **可配冷却间隔（默认 3 小时）**：管理员可在 `/admin` 控制台通过 `3h / 6h / 12h / 24h` 预设或自定义小时数调整最小扫词间隔，未过冷却的单词明确展示剩余倒计时。
- **同学互助与精细权限（`/peers`）**
  - 全站强制登录（由 `src/hooks.server.ts` 统一拦截），支持 `invite_only`（默认，保护免费额度）、`open` 与 `closed` 三种注册模式。
  - 移除任何“首人注册自动提权”的隐式逻辑，管理员一律通过 CLI 工具显式创建或提权。
  - 仅在页面可见且近期有真实操作时累计有效学习时长（每 60 秒低开销心跳 + 切后台 `sendBeacon` 兜底），在 `/peers` 互看小圈子同伴在线状态、今日/累计学习时长、连续打卡天数与各词库进度。
- **原生联动 Obsidian**
  - **模式 A（单文件汇总 `.md`）**：含 YAML frontmatter、可勾选复选框清单、缩进情景例句 Callout、考点提示与个人助记笔记。
  - **模式 B（一词一笔记 `.zip`）**：纯 JS（`fflate`）打包导出总览索引（含 Dataview 查询块）、Obsidian Bases 原生表格配置 `.base` 与 `words/<word>.md` 独立词条。
  - 本地自托管并配置 `LOCAL_EXPORT_DIR` 后，支持一键直写本机指定 Obsidian 导出目录。
- **清爽低饱和度 UI**：默认纯白浅色画布搭配低饱和度冷灰蓝 / 鼠尾草色标示，支持深浅色主题无缝切换。
- **移动端适配与 PWA 体验**：窄屏自动切换为单行顶栏、底部导航 Tab Bar 与横向滑动词库子导航；闪卡与生词复扫支持左右滑卡与安全区底部拇指操作栏，并配备 Manifest、图标与 Service Worker，可直接安装到手机主屏幕全屏使用。

---

## 快捷键速查

| 场景 | 路由 | 快捷键说明 |
| --- | --- | --- |
| **全库扫词（清单流）** | `/decks/[deckId]/screen` | `J` / `K` 或 `↑` / `↓` 移动 · `Home` / `End` 跳首尾 · `Space` / `L` / `Enter` 标红「不会」 · 按住 `V` 偷看简义 · `P` 发音 · `N` / `]` / `Shift+Enter` 完成本批进入下一批（末批完成后前往 Unit 精学） · `[` 返回上一批 · `M` 切换遮挡 · `F` 切至闪卡 |
| **全库扫词（闪卡流）** | `/decks/[deckId]/screen` | `→` / `2` 认识 · `←` / `1` 不会 · `Space` 或按住 `V` 偷看简义 · `Z` 撤销 · `P` 发音 · `G` 回到未扫游标 · `M` 切换遮挡 · `F` 切回清单 · 末页 `N` / `Enter` 前往 Unit 精学、`R` 回到 #1 |
| **纯净生词复扫** | `/decks/[deckId]/sweep` | `Space` / 按住 `V` 核对极简释义 · `→` / `2` 认识（过冷却期计入连击） · `←` / `1` 不会（连击清零） · `P` 发音 · `R` 打乱队列 · `M` 切换遮挡 · 锁定/完成态按 `Enter` 前往下一环节 |
| **Unit 精学总览** | `/decks/[deckId]/study` | `J` / `K` 或方向键选择 Unit · `Enter` 打开选中 Unit · 数字 `1`–`9` 直达对应 Unit |
| **Unit 精学与自测** | `/decks/[deckId]/study/unit/[unitIndex]` | **精学**：`J` / `K` 或 `↑` / `↓` 切换词卡 · `P` 发音 · `E` 聚焦记笔记（`⌘/Ctrl+Enter` 保存、`Esc` 退出） · `[` / `]` 切换上/下一 Unit · `F` 切换自测<br>**自测**：`Space` / `Enter` 翻看释义与例句 · `→` / `2` 想起来了 · `←` / `1` 再练一次 · `P` 发音 · 完成态 `Enter` / `R` 再来一轮 · `[` / `]` 切换 Unit |

> 注：以上所有单键快捷键均会自动放行 `Cmd` / `Ctrl` / `Alt` 组合键以及输入框聚焦状态，不干扰系统或浏览器快捷键。

---

## 技术栈与架构设计

- **全栈框架**：SvelteKit 2 + Svelte 5 + TypeScript，服务端渲染（SSR）与 API 统一部署。
- **编译期双目标切换（`svelte.config.js`）**：通过 `$db-adapter` 与 `$local-export` 别名按 `BUILD_TARGET` 环境变量自动选择运行实现：
  - `BUILD_TARGET=local`：自定义本地适配器 `scripts/adapter-local.js`（封装 `@sveltejs/adapter-node`）+ `bun:sqlite`（WAL 模式）+ 本机文件系统直写导出。
  - `BUILD_TARGET=cloudflare`：`@sveltejs/adapter-cloudflare` + Cloudflare D1（Drizzle ORM）+ 无本地写入空实现。
- **词库分片与省流缓存**：词库按 **400 词/分片**存储于 `deck_chunks` 表并生成 SHA-256 截断 ETag，服务端与客户端通过 `If-None-Match` / `304 Not Modified` 协商缓存，最大程度节省 Cloudflare D1 行读取额度。
- **零外部安全依赖认证**：基于 Web Crypto API（PBKDF2-SHA256 100k 次加盐哈希 + SHA-256 Session Cookie），Workers 与 Bun 环境行为一致。

### 目录结构

```text
.
├── docs/
│   └── wordbook-schema.md        # 词库 JSON 标准格式规范
├── drizzle/
│   ├── 0000_init.sql             # 完整初始化建表 SQL（含默认配置）
│   └── 0001_screen_shuffle.sql   # 已有库升级至“每遍乱序扫词”的增量迁移
├── examples/
│   └── sample-deck/              # 20 词教学示例词库（deck.json + words.json）
├── scripts/
│   ├── adapter-local.js          # 适配 Bun 运行时的本地 Node 适配器封装
│   ├── create-admin.ts           # 创建/提权管理员（支持本地写库与 --d1-sql）
│   ├── import-deck.ts            # 校验并将外部词库分片导入 SQLite 或生成 D1 SQL
│   ├── migrate.ts                # 本地 SQLite 幂等迁移脚本
│   ├── validate-deck.ts          # 外部词库校验脚本
│   └── verify-e2e.ts             # 端到端全链路自动化验收测试
├── src/
│   ├── hooks.server.ts           # 会话校验与全站未登录拦截守卫
│   ├── lib/
│   │   ├── client/               # 在线心跳、Web Speech 发音、触控手势与 PWA 辅助
│   │   ├── components/           # 通用 UI 组件（如极简发音按钮）
│   │   ├── obsidian/             # 单文件 Markdown 与 fflate .zip 导出器
│   │   ├── server/               # 认证、DB 双适配器、分片加载、状态机、统计
│   │   ├── deck-validation.ts    # 词库 schema 与去重/防静态 Unit 校验
│   │   └── shuffle.ts            # 可复现种子洗牌与纯随机洗牌
│   └── routes/
│       ├── (auth)/               # /login, /register
│       ├── (app)/                # /, /decks/[deckId]/*, /peers, /settings, /admin
│       └── api/                  # auth, decks, progress, export, peers, presence
├── static/
│   ├── favicon.svg               # 矢量图标
│   ├── apple-touch-icon.png      # iOS 主屏图标
│   ├── manifest.webmanifest      # PWA 清单文件
│   ├── sw.js                     # Service Worker（静态资源与词库缓存）
│   └── icons/                    # PWA 192 / 512 / maskable PNG 图标
├── Dockerfile                    # Bun 多阶段生产镜像定义
├── ROADMAP.md                    # 架构定位与演进路线图
├── LICENSE                       # MIT 开源许可证
└── wrangler.jsonc                # Cloudflare Workers + D1 配置模板
```

---

## 快速开始（本地开发 / 自托管）

### 环境要求

- [Bun](https://bun.sh/) `>= 1.2`（所有 CLI 脚本与本地运行默认基于 `bun --bun` 与 `bun:sqlite`）

### 1. 安装依赖与配置环境变量

```bash
bun install
cp .env.example .env
```

`.env` 核心变量说明：

| 变量名 | 默认值 / 示例 | 说明 |
| --- | --- | --- |
| `DATABASE_PATH` | `./data/local.db` | 本地 SQLite 数据库文件路径（仅 `BUILD_TARGET=local` 使用） |
| `LOCAL_EXPORT_DIR` | 留空 | 可选。配置后支持一键把 Obsidian 导出直接写入该本地文件夹 |
| `ALLOW_INSECURE_COOKIE` | `true` | 本地非 HTTPS 调试设为 `true`；生产 HTTPS 反代后建议改为 `false` |
| `ORIGIN` | `http://localhost:3000` | `@sveltejs/adapter-node` 未设置时会默认按 `https` 校验；本地 HTTP 运行需保留 `http://localhost:3000`，HTTPS 反代后改为 `https://vocab.example.com` |

### 2. 初始化数据库与创建管理员

```bash
# 1) 幂等建表与迁移
bun run db:migrate

# 2) 显式创建管理员账号（也支持追加 --promote 为已有用户提权）
bun run admin:create \
  --username admin \
  --password your-strong-password \
  --display-name "管理员"
```

### 3. 校验并导入词库

你可以先导入仓库自带的 `examples/sample-deck/` 体验完整流程，再导入你自己的外部词库目录：

```bash
# 校验词库目录结构、字段完整性与重复词检查
bun run deck:validate ./examples/sample-deck

# 将词库按 400 词分片写入本地 SQLite
bun run deck:import ./examples/sample-deck
```

### 4. 启动运行

```bash
# 本地开发模式
bun run dev

# 或构建本地生产包并启动
bun run build:local
bun run start:local
```

浏览器访问本地服务地址，使用刚创建的管理员账号登录后，即可在 `/admin` 中管理邀请码、调整最小扫词冷却时间，或直接上传导入新词库 JSON。

---

## Cloudflare Workers + D1 部署

1. 创建 D1 数据库并更新 `wrangler.jsonc` 中的 `database_id`（默认绑定名为 `DB`，数据库名为 `vocabulary-db`）。
2. 初始化 D1 表结构：
   ```bash
   # 全新部署执行初始化脚本（已包含全部表与默认设置）
   bunx wrangler d1 execute vocabulary-db --remote --file=./drizzle/0000_init.sql

   # 若是从更早版本升级已有 D1 数据库，请额外执行增量迁移：
   # bunx wrangler d1 execute vocabulary-db --remote --file=./drizzle/0001_screen_shuffle.sql
   ```
3. 生成并执行管理员建号 SQL：
   ```bash
   bun run admin:create \
     --username admin \
     --password your-strong-password \
     --display-name "管理员" \
     --d1-sql
   ```
   按终端提示通过 `bunx wrangler d1 execute ... --remote --command "..."` 写入远端 D1。
4. 导出词库导入 SQL 并写入 D1：
   ```bash
   bun run deck:import ./examples/sample-deck --d1-sql ./d1-deck-import.sql
   bunx wrangler d1 execute vocabulary-db --remote --file=./d1-deck-import.sql
   ```
   *(注：`*.sql` 除 `drizzle/*.sql` 外均已在 `.gitignore` 中忽略，不会意外提交。)*
5. 构建并发布到 Cloudflare Workers：
   ```bash
   bun run build:cf
   bunx wrangler deploy
   ```

---

## Docker 部署

项目根目录提供了多阶段 [`Dockerfile`](Dockerfile)（基于 `oven/bun:1-alpine`），容器启动时会自动执行 `bun run db:migrate && bun ./build/index.js`：

```bash
# 构建镜像
docker build -t mojot .

# 启动容器并持久化挂载 SQLite 数据目录
docker run -d \
  --name mojot \
  -p 3000:3000 \
  -e ALLOW_INSECURE_COOKIE=true \
  -e ORIGIN=http://localhost:3000 \
  -v $(pwd)/data:/app/data \
  mojot
```

> 若放在 Nginx / Caddy / Cloudflare Tunnel 等 HTTPS 反向代理之后，请设置 `-e ALLOW_INSECURE_COOKIE=false` 与 `-e ORIGIN=https://your-domain.example`。建议先在宿主机运行 `bun run db:migrate` 与 `bun run admin:create` 完成管理员初始化后再挂载 `./data` 启动容器，随后即可直接在 `/admin` 控制台在线导入新词库 JSON。

---

## 制作自定义词库 & 自动化验证

- **自定义词库规范**：查看 [`docs/wordbook-schema.md`](docs/wordbook-schema.md)，按格式准备独立的 `deck.json` 与 `words.json`（注意：平台设计要求**不得**在 `words.json` 中包含静态 `unit` 或 `group` 字段）。可通过 `bun run deck:validate <目录>` 提前校验。
- **类型检查与 E2E 测试**：
  ```bash
  # Svelte / TypeScript 静态类型检查
  bun run check

  # 运行全链路自动化验收（使用 /tmp 临时数据库与导出目录，不污染本地 data/）
  bun run scripts/verify-e2e.ts
  ```

---

## 路线图与开源协议

- 详细设计与后续演进规划请参阅 [`ROADMAP.md`](ROADMAP.md)。
- 本项目采用 [**MIT License**](LICENSE) 开源许可协议。欢迎提交 Issue 或 Pull Request 一起完善学习体验与更多开源适配。
