---
name: 猜干员 · 明日方舟双模式小游戏站
description: 清爽、低文字密度、浅色默认且支持全站同步深色切换的明日方舟猜干员小游戏与资料站设计系统。
colors:
  canvas-light: "#F6F7F8"
  surface-light: "#FFFFFF"
  muted-light: "#EEF0F3"
  ink-primary: "#14181F"
  ink-secondary: "#4A5363"
  ink-muted: "#5D6778"
  border-light: "#E3E6EC"
  border-strong-light: "#C9CFD9"
  canvas-dark: "#101318"
  surface-dark: "#171B22"
  muted-dark: "#202631"
  ink-dark: "#F3F5F8"
  ink-dark-secondary: "#9AA4B4"
  voice-sky: "#0369A1"
  voice-sky-hover: "#075985"
  voice-sky-dark: "#38BDF8"
  voice-on-dark: "#082F49"
  clues-coral: "#BE2E24"
  clues-coral-hover: "#9C241C"
  clues-coral-dark: "#F26B5E"
  clues-solid-dark: "#C83228"
  state-ok: "#15803D"
  state-err: "#DC2626"
  state-gold: "#A16207"
typography:
  display:
    fontFamily: "\"PingFang SC\", \"HarmonyOS Sans SC\", \"Microsoft YaHei UI\", \"Microsoft YaHei\", system-ui, -apple-system, sans-serif"
    fontSize: "clamp(30px, 4.4vw, 44px)"
    fontWeight: 800
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "\"PingFang SC\", \"HarmonyOS Sans SC\", \"Microsoft YaHei UI\", \"Microsoft YaHei\", system-ui, -apple-system, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.015em"
  title:
    fontFamily: "\"PingFang SC\", \"HarmonyOS Sans SC\", \"Microsoft YaHei UI\", \"Microsoft YaHei\", system-ui, -apple-system, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "-0.01em"
  body:
    fontFamily: "\"PingFang SC\", \"HarmonyOS Sans SC\", \"Microsoft YaHei UI\", \"Microsoft YaHei\", system-ui, -apple-system, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "0em"
  label:
    fontFamily: "ui-monospace, \"Cascadia Mono\", \"SFMono-Regular\", Consolas, monospace"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0em"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
  full: "9999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "16px"
  lg: "24px"
  xl: "40px"
components:
  button-voice-primary:
    backgroundColor: "{colors.voice-sky}"
    textColor: "{colors.surface-light}"
    rounded: "{rounded.md}"
    padding: "10px 18px"
  button-voice-primary-hover:
    backgroundColor: "{colors.voice-sky-hover}"
  button-clues-primary:
    backgroundColor: "{colors.clues-coral}"
    textColor: "{colors.surface-light}"
    rounded: "{rounded.md}"
    padding: "12px 24px"
  button-clues-primary-hover:
    backgroundColor: "{colors.clues-coral-hover}"
  button-theme-toggle:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.sm}"
    width: "36px"
    height: "36px"
  card-surface:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "20px"
  input-search:
    backgroundColor: "{colors.surface-light}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "12px 14px"
  chip-tag:
    backgroundColor: "{colors.muted-light}"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
---

# Design System: 猜干员 · 明日方舟双模式小游戏站

## Overview

**Creative North Star: "一秒上手的清爽双色游乐场"**

整套站点以"零门槛、低文字密度、打开就能玩"为核心气质：统一采用干净的中性灰白画布与 1px 清晰描边，让语音播放器、线索卡片、干员头像和游戏封图成为视觉主角，而不是让世界观术语、英文眉题或花哨装饰喧宾夺主。

全站默认采用高可读浅色主题，并在每个页面右上角提供统一的深/浅色一键切换（通过 `localStorage` 的 `ri-terminal-theme` 键在 `/`、`/voice/`、`/clues/`、`/clues/规则说明.html` 与 449 个干员档案静态页间无闪烁同步）。各子页面保持自身独立的页面导航结构，不强行拼装跨站顶部导航条。

**Key Characteristics:**
- 统一中性浅/深画布 + 双模块语义强调色（语音天蓝 / 线索与档案珊瑚红），一眼分辨玩法归属。
- 静息卡片只用 1px 边框定义边界，绝不叠加冗余阴影或卡片套卡片；仅浮层、抽屉、搜索下拉使用柔和投影。
- 全部交互遵循物理手感：按钮按压 `scale(0.97)`、自定义缓动曲线、仅在精确指针设备启用悬停反馈、完整尊重 `prefers-reduced-motion`。
- 使用国产高速加载系统无衬线字体与等宽表格数字（`tabular-nums`），零外部字体 CDN 阻塞。

## Colors

中性画布退居幕后，由语音天蓝与线索珊瑚红分别点亮各自玩法的主行动与高亮焦点，全站正文、弱提示及实心按钮均满足 WCAG AA（≥ 4.5:1）对比度。

### Primary
- **Voice Sky（语音天蓝）** (`#0369A1` 浅色 / `#38BDF8` 深色): 专用于语音猜干员（`/voice/`）与总站语音入口卡片的主行动按钮、音频播放键、水平进度条填充与高亮边框。深色模式下实心天蓝按钮配深海墨文字（`#082F49`），确保 10.6:1 极高可读性。

### Secondary
- **Clues Coral（线索珊瑚红）** (`#BE2E24` 浅色 / `#F26B5E` 深色文字 / `#C83228` 深色实心按钮): 专用于四线索猜干员（`/clues/`）、规则说明页、总站线索入口卡片与干员档案站的主按钮、核心高亮数字、编号与攻击范围自身格。

### Neutral
- **Light Canvas（浅色画布）** (`#F6F7F8`): 浅色模式页面背景，与纯白卡片形成轻微层次。
- **Light Surface（浅色表面）** (`#FFFFFF`): 浅色卡片、顶栏、输入框与表格主体。
- **Light Muted（浅色次级底）** (`#EEF0F3`): 分段开关槽位、音频未播进度槽、标签与表头底色。
- **Ink Primary / Secondary / Muted** (`#14181F` / `#4A5363` / `#5D6778`): 浅色模式主标题、说明文字与辅助元信息。
- **Hairline Border / Strong Border** (`#E3E6EC` / `#C9CFD9`): 浅色静息卡片与悬浮/分隔描边。
- **Dark Canvas / Surface / Muted** (`#101318` / `#171B22` / `#202631`): 深色模式冷炭黑层级，避免纯黑刺眼。
- **Dark Ink Primary / Secondary** (`#F3F5F8` / `#9AA4B4`): 深色模式高可读正文与次级文字。

### Named Rules
**The Dual-Lane Accent Rule.** 每个页面只使用一种模块强调色（语音页只用天蓝，线索/规则/档案页只用珊瑚红；仅总站首页在两张玩法卡片上并置双色以区分入口），且强调色仅落于主操作与关键状态，占比控制在视口 10% 以内。

## Typography

**Display Font:** `"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei UI", "Microsoft YaHei", system-ui, -apple-system, sans-serif`
**Body Font:** `"PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei UI", "Microsoft YaHei", system-ui, -apple-system, sans-serif`
**Label/Mono Font:** `ui-monospace, "Cascadia Mono", "SFMono-Regular", Consolas, monospace`

**Character:** 现代、克制、无阻塞的中文字体阶梯，结合 `tabular-nums` 等宽数字，让分数、倒计时、语音时长与干员属性表在跳动时零抖动。

### Hierarchy
- **Display** (`800`, `clamp(30px, 4.4vw, 44px)`, `1.15`): 总站首页、线索开局页与规则/档案主标题，紧凑字距 `-0.025em`。
- **Headline** (`700`, `20px`, `1.3`): 玩法卡片标题、结算干员名与章节一级标题。
- **Title** (`700`, `16px`, `1.4`): 顶栏站点名、分组标题与卡片小标题。
- **Body** (`400`, `15px`, `1.65`): 线索正文、台词与规则段落；长阅读场景（规则与档案正文）限制行宽至 `68ch–72ch`。
- **Label** (`600`, `12px`, `1.3`): 题号、分值、语言徽章、数据快照统计与快捷键序号，统一开启 `font-variant-numeric: tabular-nums`。

### Named Rules
**The Zero-Cosplay Copy Rule.** 界面文案直奔主题、一秒看懂，不硬凑世界观术语或无信息量的英文装饰眉题，让标题与数字本身承担层级。

## Layout

全站采用居中限宽弹性容器，结合任务类型分配空间密度：
- **总站首页 (`/`)**：`max-width: 960px`，桌面双列对称卡片（展示原始 `voice.webp` / `clues.webp` 16:10 封图），移动端 `< 720px` 单列堆叠，首屏零滚动即可直达两大玩法。
- **语音猜干员 (`/voice/`)**：`max-width: 1040px`，桌面端双栏工作台（左栏音频播放卡片列，右栏 `sticky` 作答/结算区），移动端 `< 840px` 自动转为纵向阅读流；水平播放进度条与结算后 `68×68` 真实干员头像完整保留。
- **四线索猜干员 (`/clues/`)**：`max-width: 1040px` 顶栏与星级筛选条，主体开局与对局区聚焦居中（`720px–960px`），保持答题注意力集中。
- **规则说明与干员档案 (`/clues/规则说明.html`, `/干员档案展示版/`)**：规则页桌面端左侧 `230px` 粘性目录 + 右侧阅读正文，移动端折叠为 `<details>`；档案详情页配备可包裹/可横向滚动的粘性页内目录，宽表格包裹在带 `tabindex="0"` 与 `role="region"` 的 `.横向表格` 容器内。

## Elevation & Depth

本系统采用**"平面描边为主、浮层轻投影为辅"**的扁平层次模型：静息卡片与面板依靠背景明度差（画布 `#F6F7F8` → 卡片 `#FFFFFF`）和 1px 清晰边框建立边界，不添加装饰阴影；只有在弹窗、搜索联想下拉菜单与设置抽屉离开文档流浮于内容之上时，才施加单层克制的环境阴影。

### Shadow Vocabulary
- **Popover Elevation** (`box-shadow: 0 18px 40px -12px rgba(15, 23, 42, 0.14), 0 2px 6px rgba(15, 23, 42, 0.05)` 浅色 / `0 24px 52px -12px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.08)` 深色): 仅用于搜索候选下拉框、设置侧边抽屉与浮层菜单。

### Named Rules
**The Flat-By-Default Rule.** 静息状态下的常规卡片与按钮绝不叠加边框与投影（避免双层灰蒙感）；层次优先靠画布对比度与 1px 边框表达。

## Shapes

全站统一使用克制的现代小圆角几何体系，避免过度圆润的胶囊化或生硬直角：
- **小控件 (`--r-sm: 8px`)**：顶栏次级按钮、主题切换按钮、星级芯片、标签徽章、快捷编号块。
- **主按钮与输入框 (`--r-md: 12px`)**：主行动 CTA、选项按钮、搜索输入框、游戏封图裁切框、攻击范围底座。
- **容器卡片 (`--r-lg: 16px`)**：入口大卡、音频播放卡、线索卡、结算卡与档案资料卡。
- **轨道与圆形 (`--r-full: 9999px` / `50%`)**：音频水平进度条、圆形播放按钮与状态指示点。

## Components

所有组件强调即时微交互反馈、高对比度状态区分与触控友好尺寸（主交互控件高度 ≥ 36px–46px）。

### Buttons
- **Shape:** 主行动按钮 `12px` 圆角，工具栏/次级按钮 `8px` 圆角。
- **Primary:** 语音页使用 `--accent`（浅 `#0369A1` 配白字 / 深 `#38BDF8` 配 `#082F49`）；线索页使用 `--accent-solid`（浅 `#BE2E24` / 深 `#C83228`，均配白字）。
- **Hover / Focus:** 仅在 `@media (hover: hover) and (pointer: fine)` 触发色值加深；按压 `:active` 触发 `transform: scale(0.97)`（150ms `--ease-out`）；键盘 `:focus-visible` 显示 `2px solid var(--accent)` 外环。
- **Secondary / Theme Toggle:** 白底（深色 `#171B22`）+ 1px `--line` 描边，悬停轻变底色或高亮边框；主题按钮固定 `36×36px`，内置纯 SVG 日/月切换图标。

### Chips
- **Style:** 浅灰底（`--muted-bg`）+ 次级文字，圆角 `8px`；星级/语言/已猜历史以语义柔色底（`--ok-soft` / `--err-soft` / `--gold-soft`）配合高对比前景色表达。
- **State:** 选中态使用 `--accent-soft` 底色与 `--accent-line` 描边，清晰区分未选态。

### Cards / Containers
- **Corner Style:** `16px`（`--r-lg`）。
- **Background:** `--surface`（浅 `#FFFFFF` / 深 `#171B22`）。
- **Shadow Strategy:** 静息无投影；入口大卡悬停时平滑切换模块色边框并轻抬封图。
- **Border:** `1px solid var(--line)`；激活态音频卡使用 `1px solid var(--accent-line)`。
- **Internal Padding:** 常规卡片 `18px–22px`，避免边缘拥挤或过度嵌套。

### Inputs / Fields
- **Style:** `1px solid var(--line)`、`--surface` 底色、`12px` 圆角、最小高度 `44px`，保留 `caret-color: var(--accent)` 与原生选区高亮。
- **Focus:** 边框高亮为 `--accent` 并配合清晰 `:focus-visible` 轮廓。
- **Dropdown:** 搜索候选列表采用 `--pop-shadow` 浮层样式，键盘上下选中项使用 `--accent-soft` 高亮。

### Navigation
- **顶栏:** `sticky top: 0` 毛玻璃背景（`--glass` + `backdrop-filter: blur(12px)`）与底部 1px 分隔线，高 `60px–64px`；各页面维持自身独立导航，仅右侧统一挂载主题切换按钮。
- **移动端:** 顶栏精简非核心统计文字，保证核心操作按钮一屏可触达；档案页内目录在桌面自动换行平铺，移动端切换为可横滑条。

### Signature Component: 音频水平进度播放器 & 干员头像结算卡
- **音频播放器 (`AudioPlayer.vue`)**：圆形天蓝播放键 + 8px 高可点击水平进度槽（`.progress-track` / `.progress-fill`）+ 等宽时间读数，完整保留点击拖拽跳转与加载/就绪/错误状态指示。
- **结算头像卡 (`ResultCard.vue`)**：作答结束后在右栏立即呈现 `68×68px` 真实干员头像（`.op-avatar`）、中英文名、6★ 徽章与职业/势力标签，历史记录行同步保留 `36×36px` 缩略头像（`.row-avatar`）。

## Do's and Don'ts

### Do:
- **Do** 在新增或修改页面时引入 `shared/tokens.css` 与 `shared/theme.js`（或保持同源变量与 `ri-terminal-theme` 同步机制），并在 `<head>` 中放置无阻塞 FOUC 防护脚本与 `<meta name="color-scheme" content="light dark">`。
- **Do** 为语音页严格使用天蓝语义色、为线索/规则/档案页严格使用珊瑚红语义色，并确保深浅两套主题下实心按钮文字对比度 ≥ 4.5:1。
- **Do** 为所有可交互按钮添加 `:active { transform: scale(0.97); }` 反馈，并将 `:hover` 包裹在 `@media (hover: hover) and (pointer: fine)` 中。
- **Do** 为横向溢出数据表格提供 `tabindex="0"` 与 `role="region"`，并使用 `font-variant-numeric: tabular-nums` 对齐所有数值列。

### Don't:
- **Don't** 添加无意义的英文装饰眉题、生硬的世界观角色扮演文案或 emoji 功能图标（统一用简洁中文与 1.5px–1.8px 描边 SVG）。
- **Don't** 在各独立页面之间强行插入跨站顶部导航链接；尊重总站、语音页、线索页与档案站的独立边界。
- **Don't** 用假垂直波形柱替换语音页原有的可点击水平进度条，也不要移除结算卡和历史记录中的真实干员头像槽位。
- **Don't** 给静息卡片同时叠厚重阴影和粗边框，也不要使用 `scrollbar-width: none` 隐藏需要用户手动滚动的区域滚动条。
