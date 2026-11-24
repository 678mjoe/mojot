# Project Roadmap / 项目路线图

> 一款 **程序与词库物理分离**、面向长期开源与多考试复用的全栈 SSR 速筛背词平台。支持 **本地自托管（Bun/Node + SQLite）** 与 **Cloudflare Workers + D1** 双目标部署，并原生联动 **Obsidian** 笔记生态。

---

## 一、项目定位与核心原则

1. **程序与词库物理分离**：
   - 本仓库（`vocabulary`）只承载通用刷词引擎、账号体系、学习状态机与开源文档，**绝不硬编码任何个人本机路径**。
   - 词库作为独立标准化数据包目录存在（如 `CET4/`、`examples/sample-deck/`），通过环境变量或 CLI 参数挂载与导入，天然支持 CET-4、CET-6、考研、IELTS、GRE 等任意考试扩展。
2. **双目标无改代码部署**：
   - **本地自托管（`BUILD_TARGET=local`）**：`@sveltejs/adapter-node` + `bun:sqlite`（WAL 模式），支持 Docker 容器化部署在个人服务器/NAS/本机，并支持一键将 Obsidian 笔记直写本地指定目录（`LOCAL_EXPORT_DIR`）。
   - **Cloudflare 边缘托管（`BUILD_TARGET=cloudflare`）**：`@sveltejs/adapter-cloudflare` + Cloudflare D1（SQLite），前端零重型 UI 库、词库分片 + ETag 缓存，最大化压低 D1 读写开销（小圈子/校园范围零成本运行）。
3. **面向开源的工程规范**：
   - MIT 协议开源，提供 `.env.example`、标准词库规范（`docs/wordbook-schema.md`）、开箱可跑的示例词库（`examples/sample-deck/`）与完整的双模式部署文档（`README.md`）。

---

## 二、核心学习与抗遗忘规则

### 1. 两阶段解耦学习流
- **阶段一：初筛扫词（Round 1 Screening）**
  - **去 Unit 化 & 每遍随机打乱**：面向用户完全取消静态 Unit（避免出现某些 Unit 几乎全认识、某些 Unit 生词扎堆导致完成度极其不均的问题），仅以全局连续进度游标（`round1_cursor`）按顺序扫词；且**每一遍扫词均按独立随机种子（`screen_round` / `screen_seed`）全库乱序洗牌**，避免依赖固定相邻位置产生假会，同时支持中途断点续扫不重复不漏词。
  - **零干扰极简卡片/清单**：不展示情景例句、不展示考点提示、不展示 Unit 标签，只展示 **单词 + IPA 音标 + 一行极简释义（可一键遮挡偷看）**，实现极致速筛与标红。
- **阶段二：动态个人分 Unit 精学（Round 2 Dynamic Unit Study）**
  - **按个人生词均匀切片**：只针对用户自己在初筛中标红的生词，按个人设定的容量（默认 **25 词/Unit**，支持 10–60 自定义）动态切分为 `Unit 1, Unit 2, ...`，保证每个 Unit 实际背诵负担完全均匀。
  - **按需重排**：已掌握一批词汇后，可一键「按剩余未掌握词重新均分 Unit」，让考前冲刺始终保持节奏均衡。
  - **全量精学内容**：仅在精学阶段才完整展开 **分词性完整释义、情景例句（英文 + 中文译文 + 场景标签）、熟词僻义/高频搭配提示、Web Speech API 英/美发音** 与 **个人助记笔记**。

### 2. 严格掌握判定与扫词冷却机制（服务端强校验）
- **Unit 遮挡自测禁止标记已掌握**：在动态 Unit 精学与 Unit 遮挡自测中，只提供本轮记忆反馈（未想起来的词在本轮末尾重测），**UI 与 API 均不允许直接把生词标为「已掌握」**，彻底杜绝短期记忆错觉。
- **唯一晋升路径——纯净扫词连续 3 次「认识」**：
  - 每个被标为未掌握的词记录 `known_streak`（`0 → 3`）与 `last_sweep_at`。
  - 只有在 **纯净扫词视图**（无例句、无提示、可遮挡极简释义，且**每次进入均随机打乱词序**）中判定「认识」才令 `known_streak + 1`；连续达到 **3 次** 时由服务端自动晋升为 `mastered`（已掌握）。
  - 任一次判定「不认识」，`known_streak` **立即清零**并重置冷却计时，须重新累计连续 3 次。
  - Unit 遮挡自测每轮同样自动乱序洗牌，消除顺序惯性记忆。
- **两次扫词最小冷却间隔（默认 3 小时）**：
  - `app_settings.min_sweep_interval_hours` 默认设为 **`3` 小时**（管理员可在 `/admin` 通过 `3h / 6h / 12h / 24h` 预设或自定义小时数灵活调整）。
  - 未过冷却期的生词在服务端拒绝计次「认识」（返回 `409 cooldown` 与剩余倒计时），界面明确区分 **「当前可复扫」** 与 **「冷却中（倒计时）」**。

---

## 三、同学互助与权限模型

1. **全站强制登录**：由 `hooks.server.ts` 统一拦截所有非认证路由（未登录页面重定向 `/login`，API 返回 `401`），**暂不开放游客试用**。
2. **显式 CLI 指定管理员**：移除任何“首位注册自动提权”的隐式规则，管理员统一通过 `bun run admin:create`（本地直接写库或输出 `--d1-sql` 给线上执行）显式创建或提权。
3. **邀请码与开放策略**：注册模式支持 `invite_only`（默认，防刷 D1 额度）、`open` 与 `closed`；管理员可在 `/admin` 生成、启用/停用、复制邀请码及管理用户。
4. **同学动态面板（`/peers`）**：
   - 面向关系较好的小圈子同伴，展示每位成员的 **实时在线状态**（在线学习中 + 当前正在做的词库/模块、刚刚活跃、离线时间）、**今日学习时长 / 累计学习时长 / 连续打卡天数（Streak）**，以及每个词库的 **初筛进度** 与 **生词掌握进度**。
   - **极低开销心跳**：仅在页面可见且 2 分钟内有真实交互时累计有效秒数，每 60 秒上报一次心跳（切后台/关闭页面使用 `sendBeacon` 兜底）。

---

## 四、Obsidian 联动

- **模式 A（默认）**：一键预览并下载单文件汇总笔记 `CET4-生词本.md`（带 YAML frontmatter、复选框清单、缩进情景例句 Callout、考点提示与个人助记笔记）。
- **模式 B**：一键打包下载 `CET4-obsidian-notes.zip`（纯 JS `fflate` 打包，Workers/浏览器通用），内含：
  - `00-CET4生词总览.md`（纯 Wiki 链接目录 + Dataview 查询块）
  - `CET4生词库.base`（Obsidian Bases 原生表格视图配置）
  - `words/<word>.md`（完整 YAML 属性 + 情景例句 Callout + 个人笔记）
- **本地开发直写**：在本地部署且配置了 `LOCAL_EXPORT_DIR` 时，额外支持一键直接将 Mode A 单文件或 Mode B 笔记目录写入本地词库导出文件夹。

---

## 五、分阶段实施清单

### Phase 1：工程骨架、双环境 DB 适配、账号与权限系统
- [x] 初始化 SvelteKit 2 + Svelte 5 + TypeScript 工程与 `@sveltejs/adapter-node` / `@sveltejs/adapter-cloudflare` 双构建配置
- [x] 配置 `wrangler.jsonc`、MIT `LICENSE`、`.gitignore`、`.env.example`、`Dockerfile`、`docs/wordbook-schema.md`、`examples/sample-deck/`、`README.md`
- [x] 完成 Drizzle ORM Schema（10 张核心表）、幂等迁移 SQL（`drizzle/0000_init.sql`）与双适配器（`$db-adapter`：`adapter-local.ts` / `adapter-cf.ts`）
- [x] 实现纯 Web Crypto 认证（PBKDF2-SHA256 100k + SHA-256 Session Cookie）、`hooks.server.ts` 全站未登录强制跳转守卫
- [x] 实现 CLI 管理员工具（`scripts/create-admin.ts`，支持 `--d1-sql`）、`/login`、`/register`、`/settings` 与 `/admin`（注册模式、最小扫词间隔默认 3h、邀请码、用户管理、词库上传）

### Phase 2：词库工具链与 CET-4 核心高频词库构建
- [x] 实现 `scripts/validate-deck.ts` 与 `scripts/import-deck.ts`（支持分片 ETag、导入本地 SQLite 与导出 D1 SQL）
- [x] 在外部目录 `CET4/` 构建并校验完成 **1,600–1,800 个 CET-4 核心高频词**（剔除极基础词，含音标、极简初筛释义、完整释义、情景例句与译文、熟词僻义/搭配提示，无静态 Unit 字段）
- [x] 校验通过并导入本地数据库，同时校验开源示例词库 `examples/sample-deck/`

### Phase 3：两阶段刷词、严格掌握状态机、同学动态、Obsidian 导出与全量验证
- [x] 实现服务端严格掌握与 3h 冷却状态机（`/api/progress`）及心跳统计接口（`/api/presence/heartbeat`）
- [x] 实现仪表盘 `/`、Round 1 极速初筛 `/decks/[deckId]/screen`（清单流 & 闪卡流，无例句/无 Unit）与纯净生词复扫 `/decks/[deckId]/sweep`
- [x] 实现 Round 2 动态个人分 Unit 精学 `/decks/[deckId]/study` & `/unit/[unitIndex]`（全量例句/考点/发音/笔记 + 无掌握按钮的遮挡自测）
- [x] 实现生词总表与 Obsidian 双模式导出 `/decks/[deckId]/unknowns`（`.md` / `.zip` / 本地直写）与同学动态 `/peers`
- [x] 通过 `bun run check`、`deck:validate`、全链路自动化验证 `scripts/verify-e2e.ts` 与 `build:local` / `build:cf` 双构建验证
- [x] 移动端体验升级与 PWA 应用壳（单行顶栏、底部 Tab Bar、横向词库导航、左右滑卡手势、底部安全区操作栏、PWA 图标 / `manifest.webmanifest` / `sw.js`）

---

## 六、后续演进路线图（v1.x / v2+ Future）

- **面向公众开放的多租户/班级隔离（Group System）**：引入 `groups` / `group_members` 表，支持创建不同班级的学习小组与独立排行榜，不干扰原小圈子体验。
- **用户自定义词库管理**：允许普通用户上传个人 `.json` / `.csv` / `.tsv` 词库（私有或分享给同组同学），提供在线轻量词条校对器。
- **更多官方开源词库包**：持续按统一规范整理 CET-6 核心词、考研英语核心词、IELTS 核心词汇、计算机/学术专业英语词包。
- **更多账号认证方式**：接入 Cloudflare Turnstile 人机验证、邮件密码重置（Resend / Mailchannels）及可选 OAuth 登录。
- **完整离线增量同步（PWA 进阶）**：已完成可安装桌面 PWA 应用壳、图标、安全区适配与静态资源/词库读取缓存；后续补充离线刷词变更队列，支持彻底无网状态下地铁刷词、恢复联网自动合并同步。
- **学习分析增强**：个人遗忘曲线热力图、高频易错词榜（同学共同易错词脱敏统计）、每日复习提醒。
