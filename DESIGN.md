# IELTS Study · 全系统 UI 重设计指南（v2 「Focus」）

> 给接手的 agent：本文件是雅思公开站 `Natsu-1-op/ielts`（本目录）**唯一的视觉与交互规范**。
> 目标是**彻底替换**当前的「暖米纸 + 宋体 + 朱红细线」纸本学术风（`839.quest` 风格），改为**现代学习工具风**（参考 Linear / Notion / Raycast）。
> 开工前请完整读完本文件，再读 [第 9 节 硬约束](#9-硬约束必须遵守)。

---

## 0. 一句话目标

**冷静、专注、好用。** 冷灰中性底 + 唯一靛蓝主色，大留白、清晰层级、细腻但克制的动效；打开就知道「今天该练什么、点哪里开始」。

### 必须摒弃（当前风格的所有特征）

| 现在（删掉） | 改为 |
| --- | --- |
| 暖米纸底 `#f7f5f0`、护眼 sepia 主题 | 冷灰中性底，仅保留 浅色 / 深色 / 跟随系统 |
| 宋体 / 衬线刊头（`Songti SC` 等） | 全站无衬线，靠字重与字号建立层级 |
| 朱红 `#b81c24` 短横线、左侧红色竖条、红色 Tab 下划线 | 删除所有装饰线；选中态用主色底 + 主色文字 |
| 「刊头 masthead」、出版物式大标题 | 紧凑页面标题 + 一行说明 |
| 中文单字方块图标（「考」「课」「说」…） | 统一线性图标（Lucide 风格，内联 SVG） |
| 学术蓝 `#004b8d` | 靛蓝 `#5e6ad2` |
| 顶栏堆满 6 个按钮的同步条 | 状态点 + 「⋯」更多菜单 |

---

## 1. 设计原则

1. **内容优先**：界面元素是为题目和数据服务的，装饰为零。能用留白分隔就不用边框，能用边框就不用阴影。
2. **一个主色，一个主操作**：每屏只有一个实心主色按钮（如「开始练习」），其余全部是次级/幽灵按钮。
3. **可预期的交互**：所有可点元素都有 hover / active / focus-visible 三态；危险操作二次确认；异步操作必有加载与结果反馈。
4. **跨设备一致**：用户主要在 **Windows 宿舍 PC（Chrome/Edge）** 和 iPhone 上使用，两端都要好看，字体回退必须覆盖 Windows。
5. **安静的反馈**：成功用 toast，错误内联说明原因 + 下一步；不用 `alert()`，尽量少用 `confirm()`（用自定义对话框替代）。

---

## 2. 设计令牌（Design Tokens）

所有页面**只能**通过下列 CSS 变量取值，禁止在组件里写死十六进制颜色。令牌统一放在新文件 `shared/ui/tokens.css`。

### 2.1 颜色 · 浅色（默认）

```css
:root {
  color-scheme: light;
  /* 中性层级：背景 → 表面 → 凹陷 */
  --bg:            #f7f8fa;   /* 页面底色（冷灰） */
  --surface:       #ffffff;   /* 卡片 / 面板 */
  --surface-2:     #f2f3f5;   /* 输入框底、分段控件底、表头 */
  --surface-hover: #eef0f3;   /* 列表行 / 幽灵按钮 hover */
  --border:        #e3e5ea;   /* 默认 1px 边框 */
  --border-strong: #cfd3da;   /* 输入框、次级按钮边框 */

  /* 文字 */
  --text:   #111318;          /* 标题、正文 */
  --text-2: #4a4f5c;          /* 次要正文 */
  --text-3: #868b98;          /* 说明、占位、元数据 */
  --text-on-primary: #ffffff;

  /* 主色：靛蓝（唯一品牌色） */
  --primary:        #5e6ad2;
  --primary-hover:  #4f5bc4;
  --primary-active: #4450b5;
  --primary-text:   #4b56c0;  /* 主色用作文字/链接时用这个，保证对比度 ≥ 4.5 */
  --primary-soft:   rgba(94, 106, 210, .10);  /* 选中底、徽章底 */
  --primary-ring:   rgba(94, 106, 210, .35);  /* focus 光圈 */

  /* 语义色（只用于状态，不做装饰） */
  --success: #1a9a68;  --success-soft: rgba(26, 154, 104, .10);
  --warning: #c27803;  --warning-soft: rgba(217, 119, 6, .12);
  --danger:  #d6363c;  --danger-soft:  rgba(229, 72, 77, .10);

  /* 科目识别色（仅用于图标底 / 小圆点，面积 ≤ 32px） */
  --subject-reading:  #5e6ad2;
  --subject-writing:  #12a594;
  --subject-speaking: #e5793a;
  --subject-vocab:    #8e5bd8;
}
```

### 2.2 颜色 · 深色

```css
:root[data-theme="dark"] {
  color-scheme: dark;
  --bg:            #0f1013;
  --surface:       #16171b;
  --surface-2:     #1c1d22;
  --surface-hover: #222329;
  --border:        #26282e;
  --border-strong: #34363d;
  --text:   #ececef;
  --text-2: #a3a6b0;
  --text-3: #6e727c;
  --primary:        #7480ec;
  --primary-hover:  #8590f0;
  --primary-active: #6672e0;
  --primary-text:   #949df3;
  --primary-soft:   rgba(116, 128, 236, .16);
  --primary-ring:   rgba(116, 128, 236, .45);
  --success: #3dbf8a;  --success-soft: rgba(61, 191, 138, .14);
  --warning: #e5a23a;  --warning-soft: rgba(229, 162, 58, .14);
  --danger:  #f0686c;  --danger-soft:  rgba(240, 104, 108, .14);
}
```

主题规则：
- 只有三种：`light` / `dark` / `system`（默认 `system`，跟随 `prefers-color-scheme`）。
- 存储键沿用 `localStorage['ielts-theme']`；旧值 `sepia` 一律迁移为 `light`。
- 在 `<head>` 最前面用内联脚本同步设置 `data-theme`，避免首屏闪白。

### 2.3 字体

```css
:root {
  --font-sans: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI Variable", "Segoe UI",
               "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif;
  --font-mono: "JetBrains Mono", "SF Mono", ui-monospace, Menlo, Consolas, monospace;
}
body { font-family: var(--font-sans); font-feature-settings: "cv11", "ss01"; -webkit-font-smoothing: antialiased; }
.num, td.num, .stat-value { font-variant-numeric: tabular-nums; }
```

- **禁止引用 Google Fonts / 任何境外字体 CDN**（用户在国内，会卡死首屏）。Inter 若要用，只能自托管 latin 子集 woff2（≤ 120 KB，`font-display: swap`），否则直接用系统字体栈。
- **禁止任何衬线字体。**

字号阶梯（px / 行高 / 字重）：

| 令牌 | 尺寸 | 用途 |
| --- | --- | --- |
| `--fs-xs` | 12 / 16 / 500 | 徽章、元数据、表头 |
| `--fs-sm` | 13 / 20 / 400 | 说明文字、按钮（紧凑） |
| `--fs-base` | 14 / 22 / 400 | 默认正文、按钮、输入框 |
| `--fs-md` | 16 / 24 / 500 | 卡片标题、移动端正文 |
| `--fs-lg` | 20 / 28 / 600 | 区块标题 |
| `--fs-xl` | 24 / 32 / 600 | 页面标题 |
| `--fs-2xl` | 32 / 40 / 600 | 统计大数字 |

标题统一 `letter-spacing: -0.01em`；中文正文不加字距。**一个页面最多 3 种字号同时出现在首屏。**

### 2.4 间距、圆角、阴影、层级

```css
:root {
  /* 4px 栅格 */
  --sp-1: 4px;  --sp-2: 8px;  --sp-3: 12px; --sp-4: 16px;
  --sp-5: 20px; --sp-6: 24px; --sp-8: 32px; --sp-10: 40px; --sp-12: 48px;

  --radius-sm: 6px;    /* 徽章、小按钮、输入框内元素 */
  --radius:    8px;    /* 按钮、输入框、列表行 */
  --radius-lg: 12px;   /* 卡片、面板、对话框 */
  --radius-full: 999px;/* 仅头像、状态点、开关 */

  --shadow-xs: 0 1px 2px rgba(16, 18, 24, .05);
  --shadow-md: 0 4px 12px rgba(16, 18, 24, .08), 0 1px 3px rgba(16, 18, 24, .06);  /* 下拉、popover */
  --shadow-lg: 0 16px 40px rgba(16, 18, 24, .16);  /* 对话框 */

  --z-sticky: 20; --z-dropdown: 40; --z-overlay: 80; --z-toast: 100;
}
:root[data-theme="dark"] {
  --shadow-xs: none;
  --shadow-md: 0 8px 24px rgba(0, 0, 0, .45);
  --shadow-lg: 0 20px 50px rgba(0, 0, 0, .6);
}
```

规则：卡片默认**只用 1px `--border`，不加阴影**；只有浮层（下拉、popover、对话框、toast）才用阴影。禁止渐变、禁止毛玻璃大面积使用（仅顶栏允许 `backdrop-filter: blur(12px)`）、禁止彩色发光阴影。

### 2.5 动效

```css
:root {
  --ease-out: cubic-bezier(.2, .8, .2, 1);
  --dur-fast: 120ms;   /* hover、颜色变化 */
  --dur-base: 180ms;   /* 展开、切换 Tab、下拉出现 */
  --dur-slow: 260ms;   /* 对话框、抽屉 */
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; }
}
```

- 允许：透明度、`translateY(4px→0)`、`scale(.98→1)`、背景色/边框色过渡。
- 禁止：弹跳、旋转、视差、持续循环动画（加载 spinner 除外）、卡片 hover 上浮超过 1px。
- 按钮 `:active` → `transform: scale(.98)`。

---

## 3. 图标

- 统一使用 **Lucide** 风格线性图标，以内联 SVG 写入（不要引外链图标字体/CDN）：`stroke-width: 1.75`，尺寸 16px（按钮内）/ 18px（导航）/ 20px（卡片）。颜色继承 `currentColor`。
- **删除界面上所有 emoji 图标**（📊📚📝⚙️🗑️💾 等，包括阅读机考里由 HTML 写死的 Tab 和按钮文案），替换为 SVG 或纯文字。
- 推荐映射：总览 `layout-dashboard`、题库 `library`、练习记录 `history`、设置 `settings`、阅读 `book-open`、写作 `pen-line`、口语 `mic`、词卡 `layers`、同步 `refresh-cw`、复制 `clipboard-copy`、退出 `log-out`、更多 `more-horizontal`、主题 `sun` / `moon` / `monitor`。

---

## 4. 布局与应用外壳（App Shell）

所有页面共享同一个外壳，由新文件 `shared/ui/shell.js` + `shared/ui/shell.css` 注入，**各页面不再各写一套顶栏**。

### 4.1 桌面（≥ 1024px）

```
┌──────────┬──────────────────────────────────────────────┐
│ Sidebar  │ Topbar：面包屑（雅思 / 阅读机考）   同步状态 ⋯ │
│ 232px    ├──────────────────────────────────────────────┤
│          │                                              │
│ ● 今日   │   页面内容（max-width 1080px，左右 32px）     │
│ 阅读机考 │                                              │
│ 阅读复习 │                                              │
│ 写作课堂 │                                              │
│ 写作词卡 │                                              │
│ 雅思口语 │                                              │
│ 一天一点 │                                              │
│ ──────── │                                              │
│ 题库管理 │                                              │
│          │                                              │
│ [主题切换] [云端：已连接 ●] │                            │
└──────────┴──────────────────────────────────────────────┘
```

- **Sidebar**：背景 `--bg`，右侧 1px `--border`；导航项高 32px、圆角 `--radius`、左内边距 10px，图标 + 文字；当前项 `background: var(--primary-soft); color: var(--primary-text); font-weight: 500`；hover `--surface-hover`。可折叠为 56px 图标栏（记忆在 `localStorage['ielts-sidebar']`）。
- **Topbar**：高 52px，`position: sticky`，背景 `color-mix(in srgb, var(--bg) 85%, transparent)` + `backdrop-filter: blur(12px)`，底部 1px `--border`。左侧面包屑（`--fs-sm`，`--text-3` / 当前页 `--text`），右侧放本页的工具（同步状态、「⋯」菜单）。
- 内容区背景 `--bg`，卡片放在上面形成层级。

### 4.2 平板 / 手机（< 1024px）

- Sidebar 收起，改为顶栏左侧汉堡按钮打开**左侧抽屉**（`--dur-slow` 滑入 + 遮罩）。
- 手机（< 640px）额外提供**底部 Tab Bar**（今日 / 阅读 / 写作 / 口语 / 更多），高 56px + `env(safe-area-inset-bottom)`，当前项主色。
- 内容左右边距 16px；所有可点区域 ≥ 44×44px；输入框字号 ≥ 16px（防止 iOS 缩放）。

### 4.3 页面骨架

```html
<header class="page-head">
  <h1 class="page-title">阅读机考</h1>          <!-- --fs-xl -->
  <p class="page-desc">分栏机考、套题计时与云端同步</p>  <!-- --fs-sm --text-3 -->
  <div class="page-actions">…</div>               <!-- 右对齐，最多 1 个主按钮 -->
</header>
<nav class="tabs">…</nav>                         <!-- 可选：页内二级导航 -->
<main class="page-body">…</main>
```

区块之间垂直间距 `--sp-8`；卡片内边距 `--sp-5`（桌面）/ `--sp-4`（手机）；卡片网格间距 `--sp-4`。

---

## 5. 组件规范

全部写在 `shared/ui/components.css`，类名统一前缀 `ui-`，避免与旧代码冲突。

### 5.1 按钮 `.ui-btn`

| 变体 | 样式 | 用途 |
| --- | --- | --- |
| `.ui-btn--primary` | 实心 `--primary`，白字，hover `--primary-hover` | 每屏唯一主操作 |
| `.ui-btn--secondary` | `--surface` 底 + 1px `--border-strong`，`--text` 字，hover `--surface-hover` | 常规操作 |
| `.ui-btn--ghost` | 透明底无边框，`--text-2` 字，hover `--surface-hover` | 工具栏、次要操作 |
| `.ui-btn--danger` | 次级样式 + `--danger` 文字；确认态实心 `--danger` | 删除、退出、清空 |

尺寸：`sm` 28px / 默认 34px / `lg` 40px；水平内边距 10 / 14 / 18px；圆角 `--radius`；图标与文字间距 6px；`font-weight: 500`。
状态：`:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--primary-ring); }`；`:disabled { opacity: .45; cursor: not-allowed; }`；加载中显示 14px spinner 并禁用。

### 5.2 输入 `.ui-input` / `.ui-select` / `.ui-textarea`

高 34px、圆角 `--radius`、背景 `--surface`、1px `--border-strong`、占位 `--text-3`；focus 边框 `--primary` + `--primary-ring` 光圈；错误态边框 `--danger` + 下方 12px 错误文字。搜索框左侧内嵌 16px 搜索图标，右侧显示 `/` 快捷键提示或清除按钮。原生 `<input type="file">` 必须包装成虚线拖放区（`border: 1px dashed var(--border-strong)`，hover 主色）。

### 5.3 卡片 `.ui-card`

`background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-lg); padding: var(--sp-5);`
- 可点击卡片：hover `border-color: var(--border-strong)` + `--surface-hover` 极淡底；不上浮、不加阴影。
- 卡片头：标题 `--fs-md` 500 + 右侧幽灵按钮/元数据；与内容间距 `--sp-3`。**不要再给卡片头加分隔线。**

### 5.4 列表行 `.ui-row`（替代大量卡片堆叠）

Linear 式密集列表：行高 44px（手机 56px），左侧图标/状态点、中间标题 + 次级元数据、右侧徽章与操作（操作按钮 hover 行时才显示，触屏常显）。行间 1px `--border` 分隔，hover `--surface-hover`，选中 `--primary-soft`。

### 5.5 分段控件 / Tabs

- **页内 Tabs**（如阅读机考的 总览/题库/记录/设置）：文字 Tab，高 36px，未选 `--text-2`；选中 `--text` + 500 字重 + 底部 2px **主色**指示条（不是红色），指示条位移动画 `--dur-base`。
- **分段控件**（如 高频/中频/低频、全部/阅读）：容器 `--surface-2` 底、2px 内边距、圆角 `--radius`；选中项 `--surface` 底 + `--shadow-xs` + `--text`。

### 5.6 徽章 `.ui-badge`

高 20px、内边距 0 6px、圆角 `--radius-sm`、`--fs-xs` 500。默认 `--surface-2` 底 `--text-2` 字；语义变体使用对应 `-soft` 底 + 实色字。
频次映射：**高频 = danger、中频 = warning、低频 = 中性**。难度用文字 `难度 3.5`，不要用彩色大块。

### 5.7 统计卡 `.ui-stat`

上：标签 `--fs-xs` `--text-3`；中：数值 `--fs-2xl` 600 tabular-nums；下：趋势 `+3.2%`（success / danger 小字）或说明。4 个一行（手机 2×2），卡片高度一致。

### 5.8 浮层

- **下拉菜单 / Popover**：`--surface` + 1px `--border` + `--shadow-md`，圆角 `--radius-lg`，内边距 4px；菜单项高 32px、圆角 `--radius-sm`。出现动画：`opacity 0→1` + `translateY(-4px→0)`，`--dur-base`。
- **对话框 `.ui-dialog`**：宽 440px（手机全宽底部弹出），遮罩 `rgba(10,11,14,.45)`，`--shadow-lg`，圆角 `--radius-lg`；标题 `--fs-lg`，底部按钮右对齐（次级在左、主操作在右）；`Esc` 关闭、焦点锁定、打开时聚焦首个输入。
- **Toast**：右下角（手机底部居中），`--surface` + `--shadow-md`，左侧 16px 语义图标，3 秒自动消失，可手动关闭；同时最多 3 条。替换现有的「系统初始化完成」居中气泡等所有临时提示。

### 5.9 空状态 / 加载 / 错误

- 空状态：居中 40px 线性图标（`--text-3`）+ 一句标题 + 一句说明 + 一个主操作按钮。
- 加载：列表与卡片用骨架屏（`--surface-2` 块 + 1.2s 微光），整页加载用顶部 2px 主色进度条，**不要全屏遮罩**。
- 错误：内联提示条（`--danger-soft` 底、`--danger` 图标与标题、`--text-2` 说明）+「重试」按钮，文案说明原因和下一步（例：「无法读取私有题库（401）。Token 可能已过期，请重新连接。」）。

### 5.10 云同步状态（全站统一组件）

替代现在顶栏一长串按钮：
- 状态点 + 短文案：`● 已同步 09:26`（success）/ `◌ 同步中…`（primary，带旋转）/ `● 同步失败`（danger，可点击查看原因）/ `○ 未连接`（`--text-3`，点击打开连接对话框）。
- 旁边一个「⋯」菜单收纳：立即同步、复制 AI 体检包（仅阅读）、题库管理、断开连接。
- 连接私有库对话框沿用 `shared/github-bank.js` 的逻辑，只换皮；Token 输入框 `type=password` + 「显示」切换。

---

## 6. 交互规范

1. **快捷键**（桌面）：`/` 聚焦当前页搜索；`G` 然后 `R/W/S` 跳转阅读/写作/口语；`Esc` 关闭浮层；`⌘/Ctrl + K` 打开命令面板（P2，可后做）。在帮助菜单里列出。
2. **焦点可见**：所有交互元素必须有 `:focus-visible` 光圈，Tab 顺序与视觉顺序一致。
3. **危险操作**：清除记录、退出登录、删除题目一律用 `.ui-dialog` 二次确认，确认按钮写清后果（「清除 12 条本地记录」）。
4. **乐观反馈**：点击「同步」立刻进入同步中状态；保存/复制成功给 toast；失败保留用户输入。
5. **记忆状态**：侧边栏折叠、各列表筛选条件、上次打开的 Tab 记在 `localStorage`，刷新后恢复。
6. **文案**：简体中文、动词开头、去掉感叹号和营销腔；数字与单位间加空格（`239 篇`、`35 分钟`）。

---

## 7. 各页面改造要求

> 范围：下列全部页面。**不包含** 阅读机考做题页 `ielts-reading-exam/assets/generated/reading-exams/reading-practice-unified.html`（保持官方机考样式，一律不动）。

### 7.1 总入口 `index.html` → 「今日」仪表盘

- 页面标题「今日」+ 日期 + 一句问候（不要大刊头）。
- 第一行：**继续上次**卡片（读取各科本地 `localStorage` 中最近一次练习；读不到就显示「开始一篇阅读机考」）。主按钮「继续」。
- 第二行：科目卡片网格（3 列 / 平板 2 列 / 手机 1 列）：左上 32px 科目色图标底、标题、一行说明、底部元数据（如「239 篇 · 已练 12」，拿不到数据就只显示说明）。整卡可点。
- 右侧或底部：云端连接状态卡（未连接时引导连接，已连接时显示仓库名与最近同步时间）。

### 7.2 阅读机考首页 `ielts-reading-exam/index.html`

这是旧框架打包出来的页面，**JS bundle 不可改**，只能通过 CSS 覆写层 + 少量 HTML 调整完成：

- 删除 `css/quest-theme.css`，新建 `css/focus-theme.css`（在所有旧 CSS 之后、最后一个引入），把旧变量（`--shui-*`、`--color-*`、`--exam-item-*`、`--bauhaus-*` 等）全部映射到第 2 节令牌，再逐个覆写组件。
- 页面放进 App Shell（4 节）；页面标题区 + 页内 Tabs（总览 / 题库 / 练习记录 / 设置），Tab 文案去掉 emoji。
- **总览**：P1/P2/P3 三张卡改为 `.ui-card`，数字大、按钮小；「套题模式」为本页唯一主按钮，「无尽模式」为次级。
- **题库**：工具栏一行 = 搜索框（flex:1）+ 频次分段控件 + 「排序筛选」次级按钮；题目列表**改为 `.ui-row` 密集列表**（标题、`P2 · 高频 · 难度 3.5` 徽章、完成状态点、收藏星标、右侧「开始」按钮），而不是现在的三列大卡片。
- **练习记录**：4 个 `.ui-stat` + 趋势图卡 + 热力图卡 + 历史 `.ui-row` 列表。图表配色改为主色单色系（热力图 5 级：`--surface-2` → `--primary` 透明度 0.2/0.4/0.65/1）。
- **设置**：分组列表式（左标题说明、右控件），不要按钮墙。
- 隐藏/替换：启动遮罩改为顶部进度条；「系统初始化完成」气泡改为 toast 或直接不显示。
- 所有原有元素 ID、`data-*` 属性、类名**保留**（旧 JS 依赖），只追加类或用 CSS 覆写。

### 7.3 题库管理 `ielts-reading-exam/manage.html`

- 上方：页面标题 + 连接状态 + 主按钮「上传新文章」（打开 `.ui-dialog` 或右侧抽屉放上传表单，而不是常驻大表单）。
- 主体：可筛选的数据表（表头 sticky、`--surface-2` 底），行内「编辑」为幽灵按钮；编辑用对话框。
- 文件选择改为拖放区；批量导入提示放在对话框底部的说明文字里。

### 7.4 写作课堂 `ielts-writing-class/`

- 左右分栏（桌面）：左侧题目与要求（可折叠）、右侧编辑器；计时条放在编辑器顶部工具栏，用小号等宽数字 + 状态色（正常 `--text-2` / 剩余 5 分钟 `--warning` / 超时 `--danger`）。
- 批注卡片使用 `.ui-card` + 左上角编号徽章，已完成项降低不透明度并打勾；进度「3/8 已改」显示在批注区标题右侧。
- 编辑器：16px 正文、行高 1.75、最大宽度 72ch，聚焦时外框主色。

### 7.5 写作词卡 `ielts-writing/` 与 阅读复习 `ielts-reading/`（含 `manage.html`）

- 学习卡片居中（最大宽 640px），题面 `--fs-lg`，答案区揭示用 `--dur-base` 淡入。
- 评分按钮（不会 / 模糊 / 会了）用三个等宽次级按钮，选中后语义色描边；键盘 `1/2/3` 快捷评分、`Space` 翻面。
- 顶部统计改为一行紧凑的 `今日 12/30 · 待复习 5`，进度条 4px 主色。
- 原句高亮 `<mark>`：`--primary-soft` 底 + `--primary-text` 字，圆角 4px。

### 7.6 雅思口语 AI `ielts-speaking-ai/`（移动端优先）

- 对话式布局：考官问题气泡（`--surface-2`）左对齐、用户回答（`--primary-soft`）右对齐；底部固定输入/录音栏（56px + safe-area）。
- 「旧错热身」「战报」用 `.ui-card`，战报 5 行用列表行 + 语义图标，不要大段色块。
- 云同步按钮换成 5.10 的统一状态组件。

### 7.7 一天一点 `ielts-speaking/`

- 课程选择用 `.ui-row` 列表（课程号、标题、时长、已学状态点）；播放器固定在底部，含进度条（主色）、播放/暂停、倍速分段控件。
- PDF 讲义区域背景 `--surface`，四周留 `--sp-4`，深色模式下讲义容器保持白底以保证可读。

---

## 8. 实施步骤（建议顺序）

1. **地基**：新建 `shared/ui/tokens.css`、`components.css`、`shell.css`、`shell.js`、`icons.js`（导出 SVG 字符串）。写一个临时 `shared/ui/_preview.html` 展示所有组件的浅/深色效果，自查后再推进（上线前删除或保留为 `/shared/ui/preview.html` 均可）。
2. **总入口**改造（最简单，验证外壳与令牌）。
3. **阅读机考首页 + 题库管理**（最复杂，覆写层）。
4. **写作课堂 → 写作词卡 → 阅读复习 → 口语 AI → 一天一点**。
5. 删除旧风格残留：`ielts-reading-exam/css/quest-theme.css`、各页 `style.css` 中的宋体 / `#f7f5f0` / `#b81c24` / `#004b8d` / `sepia` 相关代码（用 `grep -rnE 'Songti|f7f5f0|b81c24|004b8d|sepia' .` 确认清零）。
6. 每完成一个页面就截图自查（见第 10 节），全部完成后统一提交。

---

## 9. 硬约束（必须遵守）

1. **隐私红线**：本仓库是公开的 GitHub Pages。严禁写入任何题库原文/文章标题、个人背景、笔记原话、Token。示例数据一律用占位文本（`Sample Passage Title`）。
2. **不破坏功能**：不改任何 JS 业务逻辑与数据结构；不删除/重命名被 JS 引用的 ID、类名、`data-*` 属性；`ielts-reading-exam/js/bundles/*.bundle.js` 与 `reading-practice-unified.html` **禁止修改**。
3. **鉴权与同步逻辑不动**：`shared/github-bank.js`、`ielts-reading-exam/js/github-bank-client.js` 只允许改样式注入与 DOM 挂载位置，不改 API 调用、Token 存储键（`ielts_reading_bank_token` 等）和同步流程。
4. **缓存版本**：每改一个页面的 CSS/JS，必须同步升级引用处的 `?v=`；`ielts-writing/sw.js`、`ielts-speaking/sw.js` 的 `CACHE` 版本号也要 +1（否则用户会一直看到旧样式）。
5. **无外部依赖**：不引入 npm 构建、不引入 CDN（字体、图标、CSS 框架都不行），纯静态文件即可在 GitHub Pages 运行。
6. **兼容性**：Chrome / Edge（Windows）、Safari（iOS 16+）最新两个大版本；`color-mix()`、`:has()` 可用但要有合理降级。
7. **Git 纪律**：小步提交、写清 commit message；**严禁 `git push --force`**；推送后等待 Pages 构建为 `built`。

---

## 10. 验收清单

每个页面都要逐项通过：

- [ ] 浅色、深色、跟随系统三种主题下都正确，无闪白、无硬编码颜色残留
- [ ] 1440px、1024px、390px（iPhone）三个宽度截图检查，无溢出、无遮挡、无横向滚动
- [ ] 首屏只有一个实心主色按钮；无 emoji、无衬线字体、无红色装饰线、无渐变
- [ ] 所有可点元素有 hover / active / focus-visible；键盘可完整操作
- [ ] 文字对比度：正文 ≥ 4.5:1，大字与图标 ≥ 3:1
- [ ] 加载、空、错误三种状态都有设计
- [ ] `node --check` 所有改动过的 JS；`for f in ielts-reading/tests/*.test.cjs; do node "$f"; done` 全部 PASS
- [ ] 端到端回归：登录私有库 → 阅读机考加载 239 篇 → 打开一篇做题 → 交卷记录同步 → 题库管理改标签 → 写作课堂交稿 → 口语 AI 同步，全流程 0 个未捕获 JS 异常
- [ ] 线上 `https://natsu-1-op.github.io/ielts/` 各页面强制刷新后为新样式，引用的新版 CSS/JS 返回 200

完成后在回复中附上：改动文件列表、commit hash、各页面浅/深色截图、验收结果。
