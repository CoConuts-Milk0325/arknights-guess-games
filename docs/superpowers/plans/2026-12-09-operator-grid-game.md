# 干员九格（`/grid/`）第三玩法实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在「猜干员」单仓静态总站中新增第三种玩法「干员九格」（`/grid/`），支持 `2×2`–`8×8` 可调规格、默认全星级（443 人）且支持多选星级筛选、纯无限随机局、无限容错与复盘直达档案，并与总站主题风格（浅色默认 + 深浅同步）完全一致。

**Architecture:** 新增原生子模块 `九格填干员/`，通过构建期脚本 `生成九格数据.mjs` 融合 `operators.json` 与 `事实索引.js` 生成精简离线数据 `九格数据.js`；纯逻辑模块 `九格引擎.js` 提供兼容矩阵筛选与二分图最大匹配保解生成；UI 层 `首页.html` / `九格样式.css` / `九格交互.js` 复用 `shared/tokens.css`（新增第三语义色 `--grid`）、`shared/theme.js` 与 `干员搜索索引.js`，并将总站首页扩展为三列对称卡片布局及配套 `portal/assets/grid.webp`。

**Tech Stack:** Node.js 24 (ESM + `node:test`), 原生 HTML5 / CSS3 / ES Module, `shared/tokens.css` & `shared/theme.js`, Cloudflare Pages 静态构建 (`build.mjs`)。

**Spec:** [2026-12-09-operator-grid-game-design.md](../specs/2026-12-09-operator-grid-game-design.md)

## Global Constraints

- 运行环境：Node.js >= 24，零新增 npm 外部依赖，纯静态离线可玩。
- 主题风格：严格与总站 `DESIGN.md` 一致——默认浅色 `#F6F7F8`/`#FFFFFF`，深色 `#101318`/`#171B22`，通过 `localStorage["ri-terminal-theme"]` 无闪烁跨页同步；静息卡片仅用 `1px` 描边不叠阴影；`/grid/` 严格单一强调色 `--grid`（浅 `#0F766E` / 深 `#2DD4BF`）；不使用 emoji 功能图标，统一用 `1.8px` 描边 SVG；所有可点击按钮保留 `:active { transform: scale(0.97) }`、精确指针 `:hover` 隔离和 `prefers-reduced-motion` 适配。
- 页面边界：各子页面保持独立顶栏导航，不新增跨站顶部跳转链接。
- 数据契约：与 `voice-guess-arknights/public/data/operators.json` 和 `猜干员网页游戏/事实索引.js` 的 443 名干员完全对齐；不虚构数据或统计。
- 兼容要求：`npm run build`、`npm test`、`npm run verify:data` 全部通过。

---

## File Structure

- Modify: `shared/tokens.css` — 新增 `--grid` 浅/深双主题语义色变量组。
- Modify: `生成干员搜索索引.mjs` — 同步输出一份 `九格填干员/干员搜索索引.js`。
- Create: `九格填干员/生成九格数据.mjs` — 清洗融合档案基础设定 + 18 条精校机制，输出 `九格填干员/九格数据.js`。
- Create: `九格填干员/九格数据.js` — 构建产物（`window.GRID_DATA`）。
- Create: `九格填干员/九格引擎.js` — 无 DOM 依赖纯逻辑引擎（兼容浏览器 `window.GridEngine` 与 Node ESM `import`）。
- Create: `九格填干员/grid-engine.test.mjs` — Node 原生测试，校验数据完整性、2×2–8×8 全规格保解生成、星级边界兜底与判题逻辑。
- Create: `九格填干员/首页.html` — 玩法主页面。
- Create: `九格填干员/九格样式.css` — 玩法专属样式（含大棋盘双向 `sticky` 表头与响应式布局）。
- Create: `九格填干员/九格交互.js` — 渲染、选格搜索弹窗、十字联动高亮、复盘与本地记录。
- Create: `portal/assets/grid.webp` — 与 `voice.webp` / `clues.webp` 同风格的暗黑极简艺术封图。
- Modify: `portal/index.html`、`portal/style.css` — 总站升级为三列卡片布局，增加「干员九格」入口。
- Modify: `build.mjs`、`package.json` — 接入九格数据生成、静态打包至 `dist/grid/` 及 `npm test`。

---

### Task 1: 扩展共享设计系统 `--grid` 色板与搜索索引同步

**Files:**
- Modify: `shared/tokens.css:30-45,100-115`
- Modify: `生成干员搜索索引.mjs:55-60`

**Interfaces:**
- Produces:
  - CSS 变量 `--grid`, `--grid-hover`, `--grid-solid`, `--grid-solid-hover`, `--grid-on-solid`, `--grid-soft`, `--grid-line`（浅/深双模式）。
  - 文件 `九格填干员/干员搜索索引.js`（定义 `window.OPERATOR_SEARCH_INDEX`）。

- [ ] **Step 1: 在 `shared/tokens.css` 中添加浅色与深色 `--grid` 语义色变量**

浅色块（`:root` 中 `--clues-line` 后）：
```css
  /* 九格模块语义色（清透翡翠绿，浅色满足 5.4:1 AA 对比度） */
  --grid: #0F766E;
  --grid-hover: #115E59;
  --grid-solid: #0F766E;
  --grid-solid-hover: #115E59;
  --grid-on-solid: #FFFFFF;
  --grid-soft: rgba(15, 118, 110, 0.09);
  --grid-line: rgba(15, 118, 110, 0.34);
```

深色块（`:root[data-theme="dark"]` 中 `--clues-line` 后）：
```css
  --grid: #2DD4BF;
  --grid-hover: #5EEAD4;
  --grid-solid: #2DD4BF;
  --grid-solid-hover: #5EEAD4;
  --grid-on-solid: #042F2E;
  --grid-soft: rgba(45, 212, 191, 0.13);
  --grid-line: rgba(45, 212, 191, 0.38);
```

- [ ] **Step 2: 更新 `生成干员搜索索引.mjs` 同步写入 `九格填干员/干员搜索索引.js`**

在 `生成干员搜索索引.mjs` 写入 `猜干员网页游戏/干员搜索索引.js` 后，确保目录存在（`mkdir(..., { recursive: true })`）并同步写入 `九格填干员/干员搜索索引.js`。

- [ ] **Step 3: 运行 `node 生成干员搜索索引.mjs` 验证生成**

Run: `node 生成干员搜索索引.mjs`
Expected: 输出 `干员搜索索引已生成：443 个名字...` 且生成 `九格填干员/干员搜索索引.js`。

- [ ] **Step 4: Commit**

```bash
git add shared/tokens.css 生成干员搜索索引.mjs
git commit -m "feat: 扩展共享翡翠绿语义色并同步九格干员搜索索引"
```

---

### Task 2: 实现九格数据合成管线（`生成九格数据.mjs`）与数据完整性测试

**Files:**
- Create: `九格填干员/生成九格数据.mjs`
- Create: `九格填干员/九格数据.js`（生成产物）
- Create: `九格填干员/grid-engine.test.mjs`（数据完整性测试部分）

**Interfaces:**
- Consumes: `voice-guess-arknights/public/data/operators.json`, `猜干员网页游戏/事实索引.js`
- Produces: `export async function generateGridData()` 与产物 `九格填干员/九格数据.js`（`window.GRID_DATA = { meta, operators, conditions }`）

- [ ] **Step 1: 编写数据完整性失败测试**

在 `九格填干员/grid-engine.test.mjs` 中编写针对 `九格数据.js` 的断言测试：
- `GRID_DATA.operators.length === 443` 且与 `operators.json` 干员名完全一致
- 每名干员均含合法 `rarity` (1..6)、`profession`、`archive`（非外链且指向本地档案）
- 6★ 干员正好 142 人
- `GRID_DATA.conditions` 涵盖全部 12 类维度、无重复 `id`、每条均含非空 `label`/`shortLabel`/`note` 且 `members.length >= 2`、下标均在 `0..442` 范围内且严格递增。

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test "九格填干员/grid-engine.test.mjs"`
Expected: FAIL（`九格数据.js` 尚未生成）。

- [ ] **Step 3: 编写 `九格填干员/生成九格数据.mjs`**

实现清洗与合成逻辑：
1. 读取 `operators.json`（按 `干员` 建立映射）与 `猜干员网页游戏/事实索引.js`（通过 `vm.runInNewContext` 读取 `window.GUESS_DATA`），严格校验两侧 443 名干员一致。
2. 沿用 `GUESS_DATA.operators` 顺序输出 `operators` 数组（每项含 `id`, `name`, `rarity`, `profession`, `subProfession`, `archive`）。
3. 清洗生成 12 类条件（含精确中文 `note`）：
   - `profession`、`rarity`、`position`、`block`（`阻挡数.split('→').pop()`，并自动统计该阻挡涵盖的职业-分支列表写入 `note`）、`race`（排除未知/未公开）、`faction`（`标志`）、`birthplace`（排除未知/未公开）、`gender`（排除未公开）、`infection`（排除未公开）、`year`（`上线时间` 正则提取 `YYYY`）、`obtain`（按关键词拆分为标准寻访/中坚寻访/公开招募/限定寻访/活动赠送/联动获取）。
   - 18 条精选机制（从 `GUESS_DATA.facts` 按精确 ID 提取）：`air:normal_attack`, `air:solo_none`, `attack:true_aoe`, `attack:speed_up`, `attack:all_blocked`, `damage:only:physical`, `damage:can:arts`, `damage:can:true`, `damage:can:elemental`, `damage:over_time`, `heal:direct_other`, `summon:has`, `control:can:stun`, `control:can:slow`, `control:can:root`, `control:can:push`, `control:can:pull`, `control:can:silence`, `ally:output:attack`, `ally:survival_nonheal`（共 20 条高频清晰机制，全部存在且人数 12–215）。
4. 过滤全池人数 `< 2` 的条件，写入 `九格填干员/九格数据.js`。

- [ ] **Step 4: 运行生成脚本并执行测试确认通过**

Run: `node "九格填干员/生成九格数据.mjs" && node --test "九格填干员/grid-engine.test.mjs"`
Expected: 生成成功且数据完整性测试全部 PASS。

- [ ] **Step 5: Commit**

```bash
git add 九格填干员/生成九格数据.mjs 九格填干员/九格数据.js 九格填干员/grid-engine.test.mjs
git commit -m "feat: 新增九格数据合成脚本与完整性测试"
```

---

### Task 3: TDD 实现纯逻辑棋盘生成、二分图匹配与判题引擎（`九格引擎.js`）

**Files:**
- Create: `九格填干员/九格引擎.js`
- Modify: `九格填干员/grid-engine.test.mjs`

**Interfaces:**
- Consumes: `GRID_DATA`（`{ operators, conditions }`）
- Produces（导出并挂载至 `globalThis.GridEngine`）:
  - `getPoolByRarities(data, selectedRarities): Set<number>`
  - `getActiveConditions(data, poolSet): Array<{ ...cond, poolMembers: number[], poolSet: Set<number> }>`
  - `hasPerfectMatching(cellCandidates: number[][]): number[] | null`
  - `getMaxFeasibleSize(data, poolSet): number`
  - `generateBoard(data, { rarities, size, rng? }): { ok: true, size, rows, cols, cells, solution } | { ok: false, error, maxSize, poolCount }`
  - `evaluateGuess(board, row, col, opIndex, placedMap): { ok, reason, duplicateCell?, matchRow, matchCol }`

- [ ] **Step 1: 在 `grid-engine.test.mjs` 追加引擎测试（红灯）**

覆盖：
- 全星级（443 人）下 `2×2` 到 `8×8` 每个规格连续生成 5 盘，验证：行列无重复、每格交集非空、`solution` 长度为 $N^2$ 且全部干员严格互不重复、每个解确实同时满足对应行与列条件。
- 纯 6★（142 人）下 `2×2` 到 `8×8` 每个规格连续生成 5 盘，且确认没有任何 `group === 'rarity'` 的无效条件混入。
- 极端小池子（仅 2★ 共 5 人）：`getMaxFeasibleSize` 正确 ≤ 2，请求 `4×4` 返回 `{ ok: false, error: 'INSUFFICIENT_POOL' }` 不抛错。
- `evaluateGuess` 全分支测试：答对、行不满足、列不满足、双不满足、已被其他格占用（返回占用坐标）、覆盖当前格本身允许替换。

- [ ] **Step 2: 运行测试确认失败**

Run: `node --test "九格填干员/grid-engine.test.mjs"`
Expected: FAIL（`九格引擎.js` 尚未实现）。

- [ ] **Step 3: 实现 `九格填干员/九格引擎.js`**

采用 UMD 风格双兼容（`typeof module` / `export` 与浏览器 `window.GridEngine`；使用普通 `<script>` 时无 ESM CORS 问题，Node 测试使用 `vm` 或 ESM 加载，为了浏览器离线直接双击 `file://` 也可用，采用标准 IIFE 挂 `globalThis.GridEngine` 并在 `grid-engine.test.mjs` 通过 `vm.runInNewContext` 加载，与 `猜干员网页游戏/` 架构 100% 统一！）。
核心实现：
- `hasPerfectMatching`：按候选数升序排列格子，DFS 增广路查找完美匹配并返回长度为 $N^2$ 的分配数组。
- `generateBoard`：预建严格兼容矩阵（交集非空且非子集蕴含）与宽松兼容矩阵（交集非空）；阶段 1 采样 240 次（`size <= 4` 支持 25% 单轴同主题、`size >= 5` 偏好宽覆盖高连通节点），阶段 2 宽松兜底 240 次；每次命中双团后用 `hasPerfectMatching` 验证全盘完备解。
- `getMaxFeasibleSize`：以 `Math.min(8, Math.floor(Math.sqrt(poolSet.size)))` 为上限，自上而下做快速生成验证（对人数 ≥ 100 直接允许到 8；小池子精准探测最大可达规格）。

- [ ] **Step 4: 运行测试确认全绿**

Run: `node --test "九格填干员/grid-engine.test.mjs"`
Expected: 全部 PASS 且运行时间迅速（< 2 秒）。

- [ ] **Step 5: Commit**

```bash
git add 九格填干员/九格引擎.js 九格填干员/grid-engine.test.mjs
git commit -m "feat: 实现 2x2-8x8 干员九格保解生成与判题引擎"
```

---

### Task 4: 实现干员九格页面 UI 与交互（`首页.html` / `九格样式.css` / `九格交互.js`）

**Files:**
- Create: `九格填干员/首页.html`
- Create: `九格填干员/九格样式.css`
- Create: `九格填干员/九格交互.js`

**Interfaces:**
- Consumes: `/shared/tokens.css`, `/shared/theme.js`, `九格数据.js` (`window.GRID_DATA`), `干员搜索索引.js` (`window.OPERATOR_SEARCH_INDEX`), `九格引擎.js` (`window.GridEngine`)
- Produces: 完整的 `/grid/` 独立交互网页

- [ ] **Step 1: 编写 `九格填干员/首页.html`**

严格遵循总站结构：
- `<head>` 包含 `color-scheme`、`theme-color`、FOUC 防护内联脚本（读取 `localStorage["ri-terminal-theme"]`）、`/shared/tokens.css`、`九格样式.css`、`defer` 加载 `/shared/theme.js`、`九格数据.js`、`干员搜索索引.js`、`九格引擎.js`、`九格交互.js`。
- 独立顶栏：九格描边 SVG 图标 + `干员九格`、右侧「规则说明」按钮 + 共享 `.theme-toggle`。
- 紧凑设置栏：
  - 星级筛选区（`<details>` 展开/收起，与 `/clues/` 一致风格，内含 `1★`–`6★` 按钮 +「全部」「仅 6★」快捷按钮与当前干员池数量）。
  - 规格选择条：`2×2` 至 `8×8` 分段按钮组（默认 `3×3`），附当前规格状态与不可达原因提示。
- 对局状态与操作栏：`进度 X / N²`、`尝试 M 次`、`失误 K 次`（`tabular-nums`），右侧「换一盘」「交卷看答案」。
- 结算成绩横幅（通关或交卷后展示，含「再来一盘」按钮）。
- 棋盘主区域（含可访问滚动容器 `tabindex="0" role="region"` 与 `<div class="grid-board">`）。
- 三个无障碍轻量弹窗（`<dialog>` 或固定遮罩 `role="dialog" aria-modal="true"`）：
  1. 选人填格弹窗（显示行列条件、搜索框 + 候选列表、错误精确原因提示、已填格「清空此格」按钮）。
  2. 条件口径说明弹窗（点击任意表头弹出）。
  3. 结算全解弹窗（结算态点击任意格子弹出全部可行干员，每项链接至 `../干员档案展示版/干员档案/<干员名>.html`）与规则说明弹窗。
- 底部本地战绩栏（`已完成 X 局 · 满盘通关 Y 局` + 清除记录）与创作者链接（B站、抖音、GitHub）。

- [ ] **Step 2: 编写 `九格填干员/九格样式.css`**

- 在 `:root` 将页面强调色覆写为 `--accent: var(--grid)` 系列。
- 严格遵守 `DESIGN.md`：中性浅/深画布、1px `--line` 静息描边、仅浮层/弹窗使用 `--pop-shadow`、按钮 `:active { transform: scale(0.97) }`、精确指针 `@media (hover: hover) and (pointer: fine)`、`prefers-reduced-motion` 完整适配。
- 大棋盘适配：
  - 通过 `data-size="2"..."8"` 控制列宽、格子最小尺寸与字号；
  - `5×5`–`8×8` 展宽主容器至 `max-width: 1120px`，滚动容器内实现顶部列标题 `position: sticky; top: 0; z-index: 3;`、左侧行标题 `position: sticky; left: 0; z-index: 2;`、左上角空块 `position: sticky; top: 0; left: 0; z-index: 4;`；
  - 十字联动高亮类 `.is-axis-hover` 为当前悬停/聚焦格的对应行、列表头添加柔和 `--accent-soft` 底色与 `--accent-line` 描边。

- [ ] **Step 3: 编写 `九格填干员/九格交互.js`**

实现全部交互闭环：
- 读取并持久化星级偏好（`grid-game-rarities-v1`）、尺寸偏好（`grid-game-size-v1`）与战绩记录（`grid-game-record-v1`）。
- 搜索算法与 `/clues/` 100% 一致（NFKC 标准化、ü→v、去音调，按本名 > 外号 > 全拼 > 首字母排序；空搜索时展示当前星级池前 60 名或引导输入筛选，输入即时过滤）。
- 完整键盘交互：弹窗打开自动聚焦搜索框、`↑`/`↓` 移动高亮项、`Enter` 提交、`Esc` 关闭弹窗。
- 精确错因提示（指出不满足行条件 / 列条件 / 两者皆不满足）、已占用干员置灰标坐标、已填格支持替换或清空。
- 结算态计算每格可行解数量（`<= 2` 答对标「稀缺」）、展示参考未填解、点击格子弹出全解列表并直达对应干员本地档案。

- [ ] **Step 4: Commit**

```bash
git add 九格填干员/首页.html 九格填干员/九格样式.css 九格填干员/九格交互.js
git commit -m "feat: 实现干员九格页面 UI、大棋盘交互与复盘体验"
```

---

### Task 5: 总站首页三卡改版、暗黑极简封图与构建/测试集成

**Files:**
- Create: `portal/assets/grid.webp`
- Modify: `portal/index.html`
- Modify: `portal/style.css`
- Modify: `build.mjs`
- Modify: `package.json`

**Interfaces:**
- Consumes: `九格填干员/生成九格数据.mjs`, `九格填干员/首页.html` 等静态文件
- Produces: `dist/grid/` 完整路由与三卡总站首页 `dist/index.html`

- [ ] **Step 1: 生成与 `voice.webp` / `clues.webp` 同风格的 `portal/assets/grid.webp`**

调用 `image-generator` 生成暗黑极简艺术静物图（16:10 比例，深邃炭黑背景上悬浮 3×3 蚀刻微光透明玻璃矩阵方格，柔和翡翠青绿光丝勾勒行列交叉点，极简无文字），转换为 `1280×800` `.webp` 放入 `portal/assets/grid.webp`（若无 webp CLI 工具则用 Node/Python 转换或检查已安装工具）。

- [ ] **Step 2: 更新 `portal/index.html` 与 `portal/style.css`**

- `portal/index.html`：更新 `<meta name="description">`，在 `.games` 导航中新增第三张卡片 `<a class="game-card game-grid" href="/grid/">`，含 `grid.webp`、标题「干员九格」、描述「看行列条件，填入符合干员」、底部 `开始玩 →` 与 `2×2 ~ 8×8 · 离线可玩`。
- `portal/style.css`：
  - 容器 `max-width` 增至 `1140px`，桌面端 `.games` 调整为 `grid-template-columns: repeat(3, minmax(0, 1fr))`；
  - `≤ 920px` 适配为两列或紧凑排版，`≤ 680px` 单列堆叠；
  - 新增 `.game-grid .card-cta { color: var(--grid); }`、悬停边框 `var(--grid)` 与 `:focus-visible` 外环。

- [ ] **Step 3: 接入 `build.mjs` 与 `package.json`**

- `build.mjs`：导入 `generateGridData`，在构建中执行 `await generateGridData()`；创建 `dist/grid/`，拷贝 `九格样式.css`、`九格引擎.js`、`九格交互.js`、`九格数据.js`、`干员搜索索引.js`，将 `九格填干员/首页.html` 注入 `<base href="/grid/">` 写入 `dist/grid/index.html` 与 `dist/grid/首页.html`。
- `package.json`：`test` 脚本追加 `&& node --test "九格填干员/grid-engine.test.mjs"`。

- [ ] **Step 4: 运行全量构建与全套测试**

Run: `npm run build && npm test && npm run verify:data`
Expected: 构建成功，所有单元测试（语音 + 线索 + 九格）与数据校验全部 PASS。

- [ ] **Step 5: Commit**

```bash
git add portal/ build.mjs package.json
git commit -m "feat: 总站升级三玩法入口并将干员九格接入构建与测试"
```

---

### Task 6: 实机浏览器多端双主题验收与细节打磨

**Files:**
- Verify only (fix any visual or behavioral issues found during live testing)

- [ ] **Step 1: 启动本地预览服务**

Run: `npm run preview`（后台 daemon 模式运行在 `http://127.0.0.1:4173/`）。

- [ ] **Step 2: 委托 `browser` 子代理进行端到端实机验证**

检查清单：
1. `/` 总站首页：桌面宽屏三卡对称对齐、浅色/深色主题切换无闪烁、`grid.webp` 风格与前两张一致、点击进入 `/grid/`。
2. `/grid/` 默认 `3×3`：浅色与深色主题观感一致；点击表头查看口径弹窗；点击格子搜索外号（如 `dbl` → `W`）和中文名/拼音，验证答错精准提示与答对落格、已占用干员置灰、已填格替换/清空。
3. `/grid/` 规格切换与星级筛选：切换至 `2×2` 和 `8×8`，确认 `8×8` 在桌面与手机宽度下表头双向冻结滚动顺滑、十字高亮清晰；切到「仅 6★」及「仅 2★」验证边界禁灰/降档提示。
4. `/grid/` 交卷复盘：点击「交卷看答案」验证每格可行人数显示、点击任意格子弹出全部可行干员并确认档案链接有效。
5. 确认无任何 Console 报错或 404 资源。

- [ ] **Step 3: 清理后台预览进程并确认最终 `git status` 与测试全绿**

停止预览服务，若有视觉/交互微调则补测并提交。
