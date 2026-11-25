# Vocab Studio UI / UX 巡检问题清单

- **巡检日期**：2026-11-25
- **基准代码**：提交 `5664c6f` 及当前工作区（主仪表盘与新手导览改版）
- **实机环境**：本地预览 `http://localhost:4175`，桌面端 `1280×800`（浅色 / 深色模式）与移动端 `390×844`（浅色 / 深色模式）
- **使用方式**：勾选 `- [x]` 表示待修或已修，可按优先级或具体 `#编号` 挑选修复范围。

## 总览分级

| 优先级 | 编号范围 | 数量 | 说明 |
| --- | --- | --- | --- |
| **P0** | `#1 – #4` | 4 项 | 严重布局故障、遮挡重叠、交互阻塞与静默失败（强烈建议全修） |
| **P1** | `#5 – #11` | 7 项 | 跨页面一致性、快捷键/交互统一、深色模式对比度与可访问性硬伤 |
| **P2** | `#12 – #41` | 30 项 | 逐页视觉比例、文案排版、信息密度与微交互细节优化 |

---

## P0｜严重布局与功能级 Bug

- [x] **#1 `.page-enter` 动画持久 `transform` 导致全站 `position: fixed` 失效（一因多果）**
  - **位置**：`src/lib/styles/app.css:444-462`、`src/routes/(app)/+layout.svelte:121`、`src/routes/(app)/decks/[deckId]/+layout.svelte:37`
  - **现象与根因**：`.page-enter` 使用 `animation: pageFadeUp ... both`，动画结束态保留 `transform: translateY(0)`（词库子页还嵌套了两层 `.page-enter`）。持久 `transform` 会创建新的包含块与独立层叠上下文，直接引发 4 个连锁问题：
    1. **移动端 `/sweep` 按钮撞车**：底部 `← 不认识` / `认识 →` 脱离视口吸底，被钉在文档底部并物理压在冷却列表第 3 行的 `重置连击` 按钮上（实测 `y=1012px` 压在 `y=1009px` 上）。
    2. **移动端 `/study/unit/1` 自测操作栏掉出屏幕**：揭晓释义后 `← 还没记住` / `想起来了 →` 掉到首屏外（`y=851px`），每张卡都必须往下滚动。
    3. **弹窗无法遮住顶部导航栏**：新手导览（`z-index: 70`）和 Obsidian 导出弹窗（`z-index: 60`）被锁在 `.page-enter` 层叠上下文内，弹窗打开时顶部导航栏（`z-index: 30`）依然高亮裸露。
    4. **Obsidian 导出弹窗不随视口居中**：弹窗按整个滚动文档高度而非当前视口居中，移动端底部 `下载 .md` 按钮直接被裁到屏幕外（`y=966px`）。
  - **建议方向**：动画结束时将 `transform` 置为 `none`（仅在入场 `from` 阶段位移），或改用无持久 `transform` 的方案 / 将弹窗挂载到顶层容器，避免包裹 `fixed` 元素。

- [x] **#2 移动端 `/` 下半区卡片横向溢出裁切 + 桌面端左右两列不等宽**
  - **位置**：`src/routes/(app)/+page.svelte:958-963`、`src/routes/(app)/+page.svelte:1238-1245`
  - **现象与根因**：`.lower-shelf.two-col` 使用 `grid-template-columns: 1fr 1fr`（移动端 `1fr`），但既未用 `minmax(0, 1fr)` 也未给网格子项设 `min-width: 0`。`switcher-card` 内不换行标题撑大了轨道最小固有宽度（`383.8px`）：
    - 移动端 `390px` 下，卡片右边缘溢出至 `397.8px`，右侧边框被裁切约 `8px`。
    - 桌面端左右两列本应等宽，实测左列 `383.8px`、右列 `344.2px`，视觉不对称。
  - **建议方向**：网格列改用 `minmax(0, 1fr)`，并为 `.switcher-section`、`.peers-section` 及内部 flex 容器补充 `min-width: 0`。

- [x] **#3 表单提交遇到 `403 / 500` 或网络异常时静默失败（零反馈）**
  - **位置**：`src/routes/(auth)/login/+page.svelte:22-28`、`src/routes/(auth)/register/+page.svelte:31-37`、`src/routes/(app)/settings/+page.svelte:70`、`src/routes/(app)/admin/+page.svelte:58`
  - **现象与根因**：`use:enhance` 仅处理了后端 `fail()` 返回的 `form?.error`；当 `POST` 返回 `403 Cross-site POST`、`500` 或断网（`result.type === 'error'`）时，提交按钮恢复空闲却没有任何错误提示。另本地 `start:local` 未设 `ORIGIN=http://localhost:PORT` 时 `adapter-node` 会按 `https` 校验并全部拒收 `403`。
  - **建议方向**：封装统一的 `enhance` 回调处理 `result.type === 'error'` 并显示错误条；在启动文档/脚本提示本地 `ORIGIN` 配置。

- [x] **#4 Obsidian 导出弹窗按 `Esc` 无法关闭，且两处弹窗均未锁定背景滚动**
  - **位置**：`src/routes/(app)/decks/[deckId]/unknowns/+page.svelte:369-371`、`src/lib/components/OnboardingTour.svelte:50-66`
  - **现象与根因**：Obsidian 导出弹窗把 `onkeydown` 绑在未自动聚焦的 `<div class="modal">` 上而非 `<svelte:window>`，导致 `Esc` 失效；且导览与导出两个弹窗打开时背后页面仍可滚动，键盘 `Tab` 焦点也会逃出弹窗。
  - **建议方向**：将导出弹窗的 `Escape` 监听改挂到 `<svelte:window>`，弹窗打开时自动聚焦对话框、锁定 `body` 滚动并收敛背景半透明穿透问题（弹窗本体保持不透明背景）。

---

## P1｜跨页面一致性、交互与可用性硬伤

- [x] **#5 全站页面宽度忽宽忽窄，卡片与页头完全对不齐**
  - **位置**：`src/routes/(app)/+page.svelte:554`（`880px`）、`src/lib/styles/app.css:128-132`（`1120px`）、`src/routes/(app)/decks/[deckId]/screen/+page.svelte:920`（`600px`）、`src/routes/(app)/decks/[deckId]/sweep/+page.svelte:407`（`600px`）、`src/routes/(app)/decks/[deckId]/study/unit/[unitIndex]/+page.svelte:569`（`640px`）
  - **现象与根因**：顶栏切换页签时内容宽度在 `880px` 与 `1120px` 之间跳变；进入扫词闪卡、复扫、自测时，上方页头横跨 `~1080px`，下方学习主卡却缩成 `600px / 640px`，上下边缘完全错位。
  - **建议方向**：规划统一的阅读/学习容器宽度阶梯，让卡片与页头、冷却列表或工具条保持视觉对齐。

- [x] **#6 三个刷词模式的快捷键、按钮文案与揭晓交互全部不统一**
  - **位置**：`src/routes/(app)/decks/[deckId]/screen/+page.svelte:333-380`、`src/routes/(app)/decks/[deckId]/sweep/+page.svelte:179-191`、`src/routes/(app)/decks/[deckId]/study/unit/[unitIndex]/+page.svelte:151-163`
  - **现象与根因**：
    1. `Space` 键在清单扫词里是「标红不会」，在闪卡/复扫里是「切换简义」，在自测里是「展开全部」。
    2. 判定按钮文案与数字键位各自一套：`← 不会` / `认识 →`（扫词闪卡）、`← 不认识 (2)` / `认识 → (1)`（复扫左 2 右 1 顺序反直觉，且箭头放在数字前）、`← 还没记住` / `想起来了 →`（自测）。
    3. 偷看/揭晓样式分裂为「按住虚线框」「点击虚线框」「通栏实心青按钮」三种。
    4. 扫词闪卡与复扫支持左右滑动切卡，但 Unit 自测缺少滑动手势。
  - **建议方向**：梳理统一的心智模型（快捷键、左右手数字顺序、文案与偷看/揭晓控件视觉规范），为自测补齐左右滑卡。

- [x] **#7 多处文案因标签内尾空格被编译裁剪而出现中英粘连**
  - **位置**：`src/routes/(app)/decks/[deckId]/screen/+page.svelte:571`、`src/routes/(app)/decks/[deckId]/screen/+page.svelte:671`、`src/routes/(app)/decks/[deckId]/sweep/+page.svelte:285`
  - **现象与根因**：实际渲染出 `按住鼠标或 V查看简义`、`按住鼠标 / V 或按 Space查看简义`、`Space /点击查看释义`，英文/斜杠和中文之间缺少空格。
  - **建议方向**：使用显式 `{' '}` 或在元素外间隔空白，修复全站同类空格丢失。

- [x] **#8 深色模式多处破功（对比度不足 + 纯白残影 + hover 无效）**
  - **位置**：`static/favicon.svg:2`、`src/lib/styles/app.css:54`、`src/routes/(app)/+page.svelte:843-846`、`src/routes/(app)/decks/[deckId]/screen/+page.svelte:853-858`、`src/lib/components/OnboardingTour.svelte:368-375`
  - **现象与根因**：
    1. 顶栏与认证页 `favicon.svg` 写死纯白底 `#FFFFFF`，深色模式下像一块白贴片。
    2. 深色 `--ink-muted: #6e7d8c` 在 `#1a2026` 卡片上对比度仅 ~3.8:1（低于 WCAG AA 4.5:1），次要标签、状态和链接发灰难辨。
    3. 双环轨道 `.ring-track` 用 `--bg-subtle`（深色和浅色均几乎融进卡片底色），在 `0%` 进度词库上整圈接近隐形。
    4. `.flag-btn.active` 与导览 `.mini-flag` 写死 `color: #ffffff`，在深色浅粉底 `--accent-clay: #d98a86` 上对比度仅 ~2.7:1。
    5. 深色模式下 `.hero-cta.moss` 发光阴影过强，且 `.hero-cta.moss:hover` 背景色未变化。
  - **建议方向**：提亮深色 `--ink-muted`、补强环轨对比度、修复 `.flag-btn.active` / `.mini-flag` 深色文字色并增加专属深色悬停与自适应 Logo 边框/底色。

- [x] **#9 多处按钮 / 触控热区偏小，且移动端与桌面端不一致**
  - **位置**：`src/lib/components/SpeakButton.svelte:105-113`、`src/lib/styles/app.css:218-221`、`src/lib/styles/app.css:375-387`、`src/routes/(app)/settings/+page.svelte:247-253`、`src/lib/components/OnboardingTour.svelte:496-507`
  - **现象与根因**：发声图标 `30×30px`（移动端 `36×36px`）、`.btn-sm` 实测高仅 `31–33px`、设置页头像色圆点 `30×30px`、新手导览步骤点仅 `6×6px`，均小于舒适触控与精确点击尺寸。
  - **建议方向**：对触摸屏或小屏设备放宽 `.btn-sm` / 色板 / 导览圆点点击热区（视觉大小可保留，配合内边距或伪元素扩大到 `40–44px`）。

- [x] **#10 入场动画叠加过重，切换页面瞬间卡片发虚/短暂隐身**
  - **位置**：`src/lib/styles/app.css:444-451`
  - **现象与根因**：外层 `.page-enter`（240ms）叠加内部 `.stagger-item`（`opacity: 0` 起跳 + 延迟最高 260ms + 340ms 动画），导致切入 `/peers`、`/settings` 等页面时前几百毫秒第 1 张卡半透明、后续卡片短暂空白，体感像加载卡顿。
  - **建议方向**：避免在 `.page-enter` 内再叠长延迟 `opacity: 0` 交错动画，缩减延迟与时长或仅做轻位移过渡。

- [x] **#11 细节工艺穿帮：原生亮蓝复选框 & 圆角左边框挤出“弯勾”**
  - **位置**：`src/routes/(app)/decks/[deckId]/study/unit/[unitIndex]/+page.svelte:305`、`src/routes/(app)/decks/[deckId]/study/unit/[unitIndex]/+page.svelte:498-506`、`src/routes/(app)/decks/[deckId]/unknowns/+page.svelte:423`、`src/routes/(app)/decks/[deckId]/unknowns/+page.svelte:569-574`、`src/lib/components/OnboardingTour.svelte:439-444`
  - **现象与根因**：自测「仅未掌握」与 Obsidian 导出「包含个人笔记」露出浏览器默认亮蓝复选框，破坏低饱和青绿配色；多处例句框把 `border-radius: 8–10px` 和 `border-left: 3px solid` 同时使用，在左上下角挤出细小弯勾。
  - **建议方向**：统一为 `input[type='checkbox']` 设置 `accent-color: var(--accent-sage)`；例句框改用内嵌竖条伪元素或去掉左侧圆角以消除弯勾。

---

## P2｜逐页批判清单

### A. 登录 & 注册（`/login`、`/register`）

- [x] **#12 认证页缺少层次：白卡浮在纯白画布上、内部横线呆板**
  - **位置**：`src/routes/(auth)/+layout.svelte:19-43`、`src/routes/(auth)/login/+page.svelte:107-114`
  - **现象与根因**：桌面端左右留出 ~430px 纯白空白，卡片自身也是纯白全靠大阴影硬撑，加上卡片内上下两条通栏分割线，显出较强的传统后台弹框感。
  - **建议方向**：给 `.auth-shell` 极淡画布底色或柔和光晕层次，弱化/精简内部生硬分割线。

- [x] **#13 缺少密码可见性切换（小眼睛），注册无二次校验易输错**
  - **位置**：`src/routes/(auth)/login/+page.svelte:46-56`、`src/routes/(auth)/register/+page.svelte:91-102`
  - **现象与根因**：登录与注册的密码框均为纯 `type="password"` 且无眼睛切换，注册页也无确认密码，输入失误不易察觉。
  - **建议方向**：封装带可见性切换按钮的密码输入框（注册页视需求评估是否加确认提示或明文切换即可）。

- [x] **#14 登录 / 注册页缺少深色模式切换按钮**
  - **位置**：`src/routes/(auth)/+layout.svelte:5-16`
  - **现象与根因**：只有在登录后的 `(app)` 布局里才有主题切换按钮，夜间初次访问认证页会被全屏纯白刺眼。
  - **建议方向**：在认证页角落提供轻量级明暗主题切换图标并同步 `localStorage`。

- [x] **#15 `/register` 卡片高度达 `717px`，矮屏即出滚动条，且邀请码缺乏来源引导**（注：仅优化卡片双列紧凑高度；邀请码来源引导按用户要求跳过）
  - **位置**：`src/routes/(auth)/register/+page.svelte:40-107`
  - **现象与根因**：720–768px 高度的笔记本窗口无法一屏完整放下注册卡片；仅提示“请输入邀请码完成注册”，未说明“向管理员或班级同学获取”。
  - **建议方向**：收紧注册表单纵向间距，在邀请码处补充简洁获取说明。

- [x] **#16 认证页底部引导链接弱 & Logo `alt` 仍为旧名 `Vocabulary`**
  - **位置**：`src/routes/(auth)/+layout.svelte:8`、`src/routes/(auth)/login/+page.svelte:64-68`、`src/routes/(auth)/register/+page.svelte:109-111`
  - **现象与根因**：`使用邀请码注册` / `直接登录` 默认无下划线、存在感偏弱；Logo `alt` 文本仍写着旧名字 `Vocabulary`。
  - **建议方向**：增强链接下划线或微弱底色态，并将 `alt` 更新为 `Vocab Studio`。

### B. 主仪表盘（`/`）与新手导览

- [x] **#17 底部模块栏悬停联动圆环时「标签瞬切、百分比滞后 560ms」**（按用户要求跳过，保持原缓动）
  - **位置**：`src/routes/(app)/+page.svelte:139-162`、`src/routes/(app)/+page.svelte:368-423`
  - **现象与根因**：鼠标悬停 `扫词` 时，圆环小字立刻变成 `扫词`，但数字 `displayPctAnimated` 用 560ms 从 `25%` 往 `10%` 慢慢滚，快速扫过时视觉上像张冠李戴。
  - **建议方向**：悬停切换指标模式时缩短动画时长（如 160–220ms）或同步淡入切换数字，保证标签和数字步调一致。

- [x] **#18 桌面端下半区左右高度失衡，左列下方出现空白空洞**
  - **位置**：`src/routes/(app)/+page.svelte:456-541`、`src/routes/(app)/+page.svelte:958-1003`
  - **现象与根因**：`切换词库` 只有 1 张卡时高度 `106px`，右边 `一起学习` 列表高 `170px+`，左侧下面凭空留出 ~64px 死白。
  - **建议方向**：让左右卡片结构在视觉高度或对齐上更协调（例如补充词库摘要信息、使两列卡片等高拉伸或调整信息密度）。

- [x] **#19 移动端 Hero 区圆环靠左悬空，浪费大片横向空间**
  - **位置**：`src/routes/(app)/+page.svelte:1259-1277`
  - **现象与根因**：`<=640px` 下 `.hero-body` 使用 `column-reverse` 与 `align-items: flex-start`，`96×96` 圆环挂在左上角，右侧空出 `~220px`，把主标题和主 CTA 往下压了 ~110px。
  - **建议方向**：移动端可把双环与右上角文字/进度数字并排展示，或采用更紧凑的横排组合以提升首屏利用率。

- [x] **#20 主舞台细节：双 `<header>` 地标、CTA 阴影过重、Dock `.is-primary` 偏心底块**
  - **位置**：`src/routes/(app)/+page.svelte:243`、`src/routes/(app)/+page.svelte:768`、`src/routes/(app)/+page.svelte:925-928`
  - **现象与根因**：页面已有全局 `<header>` 顶栏，内部问候区又用了一次 `<header>`（应改 `<section>` 或 `<div>`）；主 CTA 投影在绿/青底上偏沉重；Dock 栏里当前建议模块的灰底选中块 `.is-primary` 与 hover 态视觉几乎相同。
  - **建议方向**：替换内部 `<header>` 标签，调轻按钮阴影透明度，用更清晰的指示圆点/微边框区分 `.is-primary` 与悬停态。

- [x] **#21 新手导览第 4 步退出入口冗余，第 2 步按键 `V` 易孤悬换行**
  - **位置**：`src/lib/components/OnboardingTour.svelte:69`、`src/lib/components/OnboardingTour.svelte:136`、`src/lib/components/OnboardingTour.svelte:203-207`
  - **现象与根因**：最后一步已有 `先看总览` 和 `开始第一次扫词 →`，顶部还挂着 `跳过`，变成 3 个离开按钮；第 2 步文案中 `按住 V` 断行时 `V` 会孤立掉到第二行开头。
  - **建议方向**：最后一步隐藏右上角 `跳过`（仅保留明确关闭与主跳转）；用 `white-space: nowrap` 包裹 `按住 <kbd>V</kbd>` 防止断词。

### C. 初筛扫词（`/decks/[deckId]/screen`）

- [x] **#22 清单模式切换到闪卡模式时进度位置跳变**
  - **位置**：`src/routes/(app)/decks/[deckId]/screen/+page.svelte:58-65`、`src/routes/(app)/decks/[deckId]/screen/+page.svelte:426-432`
  - **现象与根因**：清单里停在 `#151`，一点「闪卡」立刻跳去 `cursor` 所在的 `#181`（反之切换回清单也不同步），用户失去当前位置感。
  - **建议方向**：在同批次内切换模式时可优先跟随当前浏览词（或提供一键回到未扫游标 `cursor`），避免无预期跳跃。

- [x] **#23 桌面端闪卡底部 3 个操作按钮间距过大（裂开 ~180px 空隙）**
  - **位置**：`src/routes/(app)/decks/[deckId]/screen/+page.svelte:995-1002`
  - **现象与根因**：`600px` 宽度的闪卡底下用 `justify-content: space-between` 摆 3 颗小按钮，按钮分散在两端与中点，缺乏操作组凝聚感。
  - **建议方向**：适度加宽左右主力判定按钮或收紧对齐方式，让 `不会 / 撤销 / 认识` 组成紧密平衡的一排操作组。

- [x] **#24 移动端清单拉至近 6000px，闪卡顶栏把主卡挤到屏幕下半部**
  - **位置**：`src/routes/(app)/decks/[deckId]/screen/+page.svelte:1010-1075`
  - **现象与根因**：移动端清单每词占 ~105px，50 词页面总高 `5794px`，没有悬浮/快速切批控制；闪卡模式下，上方子导航+状态头占去 ~250px，导致单词主卡片偏低。
  - **建议方向**：紧凑移动端清单行高、增加快捷跳批控件；在移动端闪卡模式适当折叠/精简头部占高。

### D. 生词复扫（`/decks/[deckId]/sweep`）

- [x] **#25 冷却列表里 `连击 0/3` 的单词仍显示「重置连击」按钮**（按方案 2 彻底移除冷却列表重置连击按钮）
  - **位置**：`src/routes/(app)/decks/[deckId]/sweep/+page.svelte:339-346`
  - **现象与根因**：不同于精学页有 `knownStreak > 0` 判断，复扫页冷却清单对 `0/3` 词依然显示 `重置连击`，点击不仅无意义降级，还会把冷却倒计时重新重置满。
  - **建议方向**：为 `重置连击` 增加 `item.progress.knownStreak > 0` 条件。

- [x] **#26 桌面端复扫两颗判定按钮相隔 `388px`**
  - **位置**：`src/routes/(app)/decks/[deckId]/sweep/+page.svelte:500-507`
  - **现象与根因**：同样在 `600px` 宽度下 `space-between` 分居最左与最右，中间空出一长段无意义留白。
  - **建议方向**：统一与闪卡页的按钮组宽度/间距规范，可考虑等宽两栏或带最大间隙限制的居中排列。

- [x] **#27 复扫释义展开后仍保留虚线占位边框**
  - **位置**：`src/routes/(app)/decks/[deckId]/sweep/+page.svelte:483-493`
  - **现象与根因**：`.brief-reveal` 无论遮挡还是展开，都是 `1px dashed var(--border-strong)`，展开后仍像等待点击的占位框。
  - **建议方向**：揭晓后切换为实线柔和背景或无边框居中排版，强化“已翻开”的状态区分。

### E. Unit 精学总览 & 单 Unit 精学/自测（`/study`、`/study/unit/[unitIndex]`）

- [x] **#28 `/study` 页头空分横线、Unit 预览无条件加 `…`、少组数时左半孤立**
  - **位置**：`src/routes/(app)/decks/[deckId]/study/+page.svelte:148`、`src/routes/(app)/decks/[deckId]/study/+page.svelte:183-191`、`src/routes/(app)/decks/[deckId]/study/+page.svelte:209-214`
  - **现象与根因**：删去副标题后，`Unit 精学` 与下方控件间的 `.controls-bar` 上边框显多余；不足预览上限的短 Unit 也会硬加 `…`；当仅 1 个 Unit 时左列孤悬、右侧大块空白。
  - **建议方向**：去掉多余顶线或改为紧凑一行页头；仅当单词数超过预览条数时才显示 `…`。

- [x] **#29 精学卡片头部单行塞入 8–10 个视觉元素，信息噪音过重**（两层头部 + 按方案 2 移除 `重置连击`）
  - **位置**：`src/routes/(app)/decks/[deckId]/study/unit/[unitIndex]/+page.svelte:219-251`
  - **现象与根因**：一行同时放置词头、音标、喇叭、考频星级、多个标签、连击、冷却、重置连击，视觉焦点散乱。
  - **建议方向**：分层排版（例如主行保留单词/音标/发音与掌握状态，考频/标签做弱化元数据归置）。

- [x] **#30 精学笔记区细节粗糙：可横向拖破网格、`保存` 悬空、缺快捷键**
  - **位置**：`src/routes/(app)/decks/[deckId]/study/unit/[unitIndex]/+page.svelte:274-298`、`src/routes/(app)/decks/[deckId]/study/unit/[unitIndex]/+page.svelte:532-537`
  - **现象与根因**：`<textarea>` 默认允许横向拖拽撑坏 `.note-row` 网格；右侧 `保存` 顶部对齐上方留空；不支持 `Cmd/Ctrl + Enter` 快捷键提交。
  - **建议方向**：增加 `resize: vertical; min-height: ...`，支持 `Cmd/Ctrl + Enter` 保存并优化按钮对齐。

- [x] **#31 精学卡片内的冷却倒计时停留页面不自动刷新**（30s + `visibilitychange` + 零请求复用 `data.serverNow` 时差校准 + `可前往复扫` 改用 `badge-moss`）
  - **位置**：`src/routes/(app)/decks/[deckId]/study/unit/[unitIndex]/+page.svelte:133-141`
  - **现象与根因**：`cooldownText` 直接读取页面初载时的 `data.serverNow`，没有复扫页那样的定时器刷新，长时间停留时间不会走字。
  - **建议方向**：接入每分钟轻量化更新当前 `now` 时间戳，保持冷却状态准确。

- [x] **#32 自测模式展开释义后内容过长，桌面端 `1280×800` 也需滚动**（紧凑展开排版 + 统一居中轻量胶囊操作组）
  - **位置**：`src/routes/(app)/decks/[deckId]/study/unit/[unitIndex]/+page.svelte:353-387`、`src/routes/(app)/decks/[deckId]/study/unit/[unitIndex]/+page.svelte:567-622`
  - **现象与根因**：展开释义 + 情景例句 + 考点提示 + 我的笔记 + 操作按钮后高度偏大，在 `800px` 高度桌面端底部的考点提示和判定按钮会被挤出首屏。
  - **建议方向**：紧凑卡片内边距与展开区块垂直间距（必要时把笔记/考点微缩排版），确保常见屏幕一屏直达操作按钮。

### F. 生词本 & Obsidian 导出（`/decks/[deckId]/unknowns`）

- [x] **#33 筛选栏控件高度不一 + 孤儿换行 + 移动端搜索框限宽留空**
  - **位置**：`src/routes/(app)/decks/[deckId]/unknowns/+page.svelte:232-286`、`src/routes/(app)/decks/[deckId]/unknowns/+page.svelte:495-510`
  - **现象与根因**：左侧 `.seg-group` 高 ~31px，右侧输入与下拉高 ~42–44px，高低参差；第 3 个下拉框（`全部连击`）无论桌面还是手机都容易掉到第二行孤悬；移动端搜索框被 `max-width: 240px` 限死，右半边留出空隙。
  - **建议方向**：统一筛选控件高度，合理重排桌面/移动换行网格（移动端取消 `240px` 上限改为占满或两列均分）。

- [x] **#34 生词条目缺少“可点击展开”视觉提示与整行点击支持**
  - **位置**：`src/routes/(app)/decks/[deckId]/unknowns/+page.svelte:297-316`
  - **现象与根因**：既没有展开指示箭头（chevron），点击行空白处也无响应，必须精准点中单词文字按钮才能展开详情。
  - **建议方向**：给条目补充展开方向图标，支持整条（排除内部独立按钮外）点击切换展开/收起。

- [x] **#35 展开后的助记笔记交互与精学页割裂**（同步按方案 2 在展开详情底部增加低频「重新学习（重置进度）」+ 二次确认入口）
  - **位置**：`src/routes/(app)/decks/[deckId]/unknowns/+page.svelte:333-347`
  - **现象与根因**：精学页是多行 `<textarea>` + 失焦自动保存 + `已保存 ✓` 提示；生词本里却是单行 `<input>` + 必须手动点保存 + 保存后无成功提示。
  - **建议方向**：抽出或复用统一的笔记编辑交互，提供已保存状态反馈与多行输入体验。

### G. 同学动态（`/peers`）

- [x] **#36 少成员时三列空出右 1/3、手动刷新无加载反馈、时长格式不统一**（`auto-fit` 双列宽卡、手动刷新加载与报错反馈、抽离 `$lib/format.ts` 统一全站时长格式）
  - **位置**：`src/routes/(app)/peers/+page.svelte:20-29`、`src/routes/(app)/peers/+page.svelte:41-46`、`src/routes/(app)/peers/+page.svelte:182-186`
  - **现象与根因**：仅 2 位成员时固定留空右一列；点 `刷新` 无禁用或加载态过渡；时长写为 `18 分钟 / 1 小时 5 分`，而首页写的是 `18分钟 / 1h5m`。
  - **建议方向**：为 `刷新` 增加 `loading` 状态与明确成功反馈，统一全站时长格式化函数，并按成员数量优化列宽/布局平衡。

### H. 个人设置（`/settings`）

- [x] **#37 设置页内缺少“外观 / 主题模式”设置项**（新增 `$lib/client/theme.ts` 与 `跟随系统 / 浅色 / 深色` 分段切换，并与顶栏及认证页双向实时联动）
  - **位置**：`src/routes/(app)/settings/+page.svelte:59-184`
  - **现象与根因**：浅色/深色切换目前只存在于顶部导航栏图标按钮里，进入「设置」找不到外观选项，也不支持“跟随系统”。
  - **建议方向**：在偏好卡片增加主题模式选项（跟随系统 / 浅色 / 深色）并与顶栏状态联动。

- [x] **#38 桌面端网格拉伸错位 + 新手导览归类不合理 + 移动端退出入口偏僻**（双列 `align-items: start` 重组：`资料与偏好 + 应用与帮助` | `外观 + 账号安全与退出登录`，并接入 `PasswordInput`）
  - **位置**：`src/routes/(app)/settings/+page.svelte:149-183`、`src/routes/(app)/settings/+page.svelte:202-206`
  - **现象与根因**：`.grid` 缺失 `align-items: start` 导致 `修改密码` 卡片底端被硬拉出 ~180px 空白；`添加到主屏幕` 孤占第二行；`查看新手导览` 被塞进 PWA 卡片里逻辑突兀；移动端想退出账号只能去点右上角极小的 `退出`。
  - **建议方向**：给 `.grid` 加 `align-items: start`，整理「应用安装与帮助」「账号安全与退出登录」的分组逻辑。

### I. 管理后台（`/admin`）

- [x] **#39 管理员本人仍渲染可点击的「停用」按钮，且停用/重置密码无二次确认**（当前账号标注「当前账号」且不渲染停用按钮；停用与重置密码均接入就地内联二次确认与 `PasswordInput`）
  - **位置**：`src/routes/(app)/admin/+page.svelte:243-262`、`src/routes/(app)/admin/+page.server.ts:132-134`
  - **现象与根因**：服务端不允许停用当前登录管理员，但前端仍把按钮按普通可点态渲染；停用其他用户或直接重置密码缺少防误触确认。
  - **建议方向**：当前账号行禁用或隐藏「停用」并标注「当前账号」，高风险操作补充确认提示。

- [x] **#40 邀请码生成表单的「可用次数」框缺少可见字段说明**（所有栏位改用显式 `<label class="field">` 顶部说明，并同步升级 `deck.json` / `words.json` 自定义文件选择框替代原生灰按钮）
  - **位置**：`src/routes/(app)/admin/+page.svelte:110-116`
  - **现象与根因**：输入框里只摆着数字 `30`，仅靠电脑端鼠标悬停 `title="可用次数"` 提示，移动端和初看界面完全猜不出 `30` 的含义。
  - **建议方向**：改用带顶部标签 `<label class="field">` 的表单布局，明确标注每个栏位（包括可用次数上限与有效天数）。

- [x] **#41 移动端成员表格 6 列溢出横滚，且重置密码输入框 `12px` 触发 iOS 自动放大**（移除 `12px` 内联字号，`<=720px` 邀请码与成员双表均转换为卡片式列表）
  - **位置**：`src/routes/(app)/admin/+page.svelte:252-260`、`src/routes/(app)/admin/+page.svelte:354-387`
  - **现象与根因**：移动端 `390px` 屏幕下，6 列表格宽达 `506px` 被塞在卡片里只能横向硬滚；重置密码 `<input>` 写了内联 `style="font-size: 12px"`，直接覆盖了全局为防止 iOS Safari 输入聚焦自动放大的 `16px` 规则。
  - **建议方向**：移除内联 `12px` 字体，移动端把宽表切换为卡片式成员列表或折叠管理操作，消除局促横滚。
