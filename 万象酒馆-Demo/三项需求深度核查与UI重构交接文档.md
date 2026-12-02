# 三项需求深度核查与 UI 重构交接文档

日期：2026-12-01  
项目：`万象酒馆-Demo`  
当前 Git 分支：`develop`（已完成从误建 `d` 分支快进合入、提交本地交接工作区并推送至 `origin/develop`，本地 `d` 与远程 `origin/d` 已清理；后续严格按 [AGENTS.md](file:///d:/万界酒馆/AGENTS.md) 仅使用 `develop` 分支）  
前置参考文档：

- [三项需求整合收尾交接.md](file:///d:/万界酒馆/万象酒馆-Demo/三项需求整合收尾交接.md)
- [装备重构与变量API对接需求文档.md](file:///d:/万界酒馆/万象酒馆-Demo/装备重构与变量API对接需求文档.md)
- [双API重构与后台调度交接需求文档.md](file:///d:/万界酒馆/万象酒馆-Demo/双API重构与后台调度交接需求文档.md)

---

## 一、交接现状与测试基线汇总

### 1.1 工作区与前序收尾状态

- 前任开发于 [三项需求整合收尾交接.md](file:///d:/万界酒馆/万象酒馆-Demo/三项需求整合收尾交接.md) 中声明已完成上下文上限配置持久化、星隙工坊等待入口接入、输出边界后移与部分测试脚本调整；此前遗留的 `d` 分支 4 个提交（`2b62eb5`～`8b72daa`）与本地 16 个未提交修改、7 个已删除旧文档及 2 份交接文档已统一归档提交并推送到 `develop`（`origin/develop`），误建的 `d` 分支已清理。
- 本次复核发现：**前序交接声称“已收尾”，但实测与全量回归均未过关**，且多个核心需求在交互逻辑、数据结构落地与 UI/UX 层面均存在**实质性不合格项**，当前**严禁对外合入 `main` 或宣布完成**。

### 1.2 测试报告实况（`.runtime/tests/report.json`）

- 当前 [report.json](file:///d:/万界酒馆/万象酒馆-Demo/.runtime/tests/report.json)（记录时间 `2026-11-30T15:33:19.084Z`）`currentRun` 共 **13 项全部失败（`passed: false`）**；前序记录的 `--failed` 复测在中断前仅观察到 `workshop` 通过，且未写回完整报告：
  1. `core`：115/118 通过，3 项断言失败：
     - [generation-boundary.test.js#L120](file:///d:/万界酒馆/万象酒馆-Demo/tests/generation-boundary.test.js#L120)：输出边界分段之后未检测到 `'不续写战斗'`；
     - [worldbook-split.test.js#L108](file:///d:/万界酒馆/万象酒馆-Demo/tests/worldbook-split.test.js#L108)：最后一条消息未包含 `'【数据生成输出边界】'`；
     - [worldbook.test.js#L259](file:///d:/万界酒馆/万象酒馆-Demo/tests/worldbook.test.js#L259)：最后一条消息未包含 `'CHARACTER v4'`。
  2. `quality`：Prettier 格式检查未通过（涉及 [api-client.js](file:///d:/万界酒馆/万象酒馆-Demo/src/ai/api-client.js)、[connection-store.js](file:///d:/万界酒馆/万象酒馆-Demo/src/ai/connection-store.js) 等，前序报告涉及 74 个文件）。
  3. 11 项浏览器测试全红：
     - `daily`：等待 `.api-background-status` 中的 `开始约见` 按钮超时（12000ms）；
     - `overland`：等待 `#inn-frame iframe` 内 `泛生界大地图` 的 `[data-detail="region"]` 可见超时（30000ms）；
     - `equipment`：点击 `#prepare-done`（`返回`）超时，元素不可见；
     - `mobile`：卡在 [mobile.mjs#L520](file:///d:/万界酒馆/万象酒馆-Demo/tests/browser/mobile.mjs#L520) 点击 `#archive-dialog [data-archive-tab="memory"]`（见 2.4 节根因）；
     - `workshop`：等待 `#workshop-completion` 可见超时（仍为 `hidden`）；
     - `generation-experience`：等待 `#workshop-dialog` 可见超时（仍为 `hidden`）；
     - `onboarding`：`page.waitForFunction` 超时（60000ms）；
     - `settings`：`page.waitForFunction` 超时（30000ms）；
     - `chat`：等待 `#party-panel` 可见超时（仍为 `hidden`）；
     - `preparation`：等待 `确认编队 · 开始生成` 按钮可见超时（30000ms）；
     - `destinations`：`AssertionError [ERR_ASSERTION]: false == true`。
- 另：[checklist.json](file:///d:/万界酒馆/万象酒馆-Demo/tools/testing/checklist.json) 仍包含 `tests/creation-api.test.js` 与 `tests/equipment-affixes.test.js`，需结合已退役功能清理或更新测试矩阵。

---

## 二、全面核查发现的 P0 实测 Bug 与功能/协议不合格项

### 2.1 【PC 实测崩溃】整备页面「背景 / 营业 / 技能」UI 全部错乱

- **根因定位**：[equipment.js#L329-L330](file:///d:/万界酒馆/万象酒馆-Demo/src/app/equipment.js#L329-L330) 在 `preparationEquipment()` 末尾多写了一个孤立的 `</div>`：
  - 第 328 行已经闭合了 `<div class="prepare-equipment-skill-progress">`；
  - 第 329 行多出来的 `</div>` 紧跟在 `</section>`（第 330 行）之前。
- **DOM 级联破坏路径**：
  - 在 [prep-view.js#L554-L593](file:///d:/万界酒馆/万象酒馆-Demo/src/app/prep-view.js#L554-L593) 中，`data-prepare-panel="status"` 位于 `skill`、`job`、`lore` 面板之前；
  - 这个多出来的 `</div>` 导致浏览器依次提前闭合 `.prepare-equip-pane` → `.prepare-status-split` → `[data-prepare-panel="status"]` → `.prepare-tabpanels`，把后续的 `skill`（技能）、`job`（营业）、`lore`（背景）三个面板直接弹出 `.prepare-tabpanels`，变成 `section.prepare-inspector-col` 的直系散落节点，PC 端页面结构与显隐完全崩坏。
- **修复建议**：删除 [equipment.js#L329](file:///d:/万界酒馆/万象酒馆-Demo/src/app/equipment.js#L329) 孤立的 `</div>`，并补一条 PC 整备面板 DOM 层级与 Tab 切换断言防止回归。

---

### 2.2 需求一（装备重构、以太界面与铁匠铺）不合格项

#### （1）纯数据已搭好底子，但前端表现层全面“缺图标、残样式”

- **已落地基础**：三维数值模型（含 `startingShield`）、20 预设技能、`DECORATION_POOL`（20 颗宝珠）与 `rollDecorationDrop`、`instantiateEquipmentFromDescriptor`、`upgradeToV2GearModel`、`socketDecoration` / `unsocketDecoration` 等纯数据规则已落地。
- **不合格缺陷**：
  1. **槽位 / 宝珠 / 装备技能全部没有图标**：
     - 整备页孔位 [equipment.js#L244-L251](file:///d:/万界酒馆/万象酒馆-Demo/src/app/equipment.js#L244-L251) 只渲染纯文字 `${size}级孔 · ${mountedDefinition?.name || '空'}` + 原生 `<select>`，且全仓库**不存在任何 `.prepare-socket-controls` 或 `.prepare-socket-row` 的 CSS 样式**；
     - 整备页技能汇总 [equipment.js#L322-L328](file:///d:/万界酒馆/万象酒馆-Demo/src/app/equipment.js#L322-L328) 只是一堆 `<p>` 纯文字（`Lv.x/y`），没有图标、等级点阵格或溢出视觉区分；
     - 全仓库无任何 `socket-icon` / `decoration-icon` / `skill-icon` 相关图标定义；
     - 战斗角色详情 [details.js#L127-L139](file:///d:/万界酒馆/万象酒馆-Demo/src/app/details.js#L127-L139) 渲染装备卡调用 `badge(item.name, equipmentDescription(item), active, ...)` 时**未传入 `iconHtml`**（同文件第 165 行入场技传了 `damageTypeChip(...)`），同样退化成了纯文本卡片。
  2. **以太熔炉 `#ether-forge` 样式损坏且未重构界面**：
     - [equipment.css#L1411](file:///d:/万界酒馆/万象酒馆-Demo/styles/equipment.css#L1411) 存在 CSS 语法错误 `#forge-catalog) {`（多了一个闭合括号，会直接破坏后续媒体查询解析）；
     - `styles/equipment.css` 第 398–830 行混入大量无关弹窗 `#arcade-dialog` 的样式，文件职责混乱；
     - `#ether-forge` 仍保留旧的左列表 + 右 `#forge-catalog` 详情壳层，未按新三维装备体系做图标化、槽位/技能视觉重设计。

#### （2）铁匠铺重铸算法偏离需求：成了“整件全重抽”，且把比喻词写进了 UI

- **比喻术语泄漏（必须全部剔除）**：需求文档中的「怪异炼化」「超模」「极品度」属于帮助理解机制的**参考比喻**，严禁直接作为游戏界面文案输出。当前源码中共有 8 处违规直写：
  - [blacksmith.js#L36](file:///d:/万界酒馆/万象酒馆-Demo/src/app/blacksmith.js#L36)（`生成一次怪异炼化候选...`）
  - [blacksmith.js#L103](file:///d:/万界酒馆/万象酒馆-Demo/src/app/blacksmith.js#L103)（`` `超模 +${item.rollPercent - 100}%` `` / `` `炼化倍率 ${...}%` ``）
  - [blacksmith.js#L109](file:///d:/万界酒馆/万象酒馆-Demo/src/app/blacksmith.js#L109)（`怪异炼化 · 候选对比`）
  - [blacksmith.js#L186](file:///d:/万界酒馆/万象酒馆-Demo/src/app/blacksmith.js#L186)（`怪异炼化完成`）
  - [blacksmith.js#L264](file:///d:/万界酒馆/万象酒馆-Demo/src/app/blacksmith.js#L264)（`极品度 ${...}%`）
  - [equipment.js#L81](file:///d:/万界酒馆/万象酒馆-Demo/src/app/equipment.js#L81)（`<span class="roll-pill">极品度 ${rollPercent}%</span>`）
  - [equipment.js#L391](file:///d:/万界酒馆/万象酒馆-Demo/src/app/equipment.js#L391)（`...怪异炼化重铸...`）
  - [equipment.js#L659](file:///d:/万界酒馆/万象酒馆-Demo/src/app/equipment.js#L659)（`（极品度 ${owned.rollPercent ?? 100}%）`）
- **重铸机制本质错误（“全重抽” vs 《怪猎崛起：曙光》普通怪异炼化）**：
  - 当前 [prepareReforgeEquipment](file:///d:/万界酒馆/万象酒馆-Demo/src/equipment.js#L333-L358) 直接调 [instantiateEquipmentFromDescriptor](file:///d:/万界酒馆/万象酒馆-Demo/src/equipment-v2.js#L225-L240)（`mode: 'reforge'`），完全忽略装备当前的 `stats`、`skillGrants`、`sockets`，直接把全件装备的三维全部清空重写。
  - **对照联网核查的《曙光》普通怪异炼化机制**：普通怪异炼化是**基于原件保留主干**，在预算池（Cost）平衡下随机执行**有限条目的局部增减**（最多数条：正收益如升级/新增 1 个孔位、加 1 级技能、小幅加基础属性；若预算不足则配对 1 条负代价如扣减部分基础数值或拆除/降级 1 级原有技能来换预算）。因此它改的是装备**一部分**，原装备的大多数属性、技能、孔位定位应得以保留和微调，而非整把武器彻底变成另一种装备。
- **铁匠铺舞台坐标错位**：
  - [blacksmith.css#L129-L185](file:///d:/万界酒馆/万象酒馆-Demo/styles/blacksmith.css#L129-L185) 中，铁砧 `.blacksmith-stage::before` 为 `inset: 62% auto auto 50%; translate: -50% 0;`、装备 `.blacksmith-workpiece` 为 `translate: 0 -10%;`、锤子 `.blacksmith-stage .forge-operation-feedback::before` 为 `inset: auto auto 40% calc(50% - 12px);`；三者分别套用不同基准坐标系与硬编码 `-12px` 偏移，在弹窗缩放或不同容器宽比下必然发生锤子、铁砧与装备错位。

---

### 2.3 需求二（双 API 重构、后台调度与羁绊系统）不合格项

1. **旧并发锁 `session.ai.busy` 清理不彻底**：
   - [saves.js#L782](file:///d:/万界酒馆/万象酒馆-Demo/src/app/saves.js#L782)、[#L839](file:///d:/万界酒馆/万象酒馆-Demo/src/app/saves.js#L839)、[#L873](file:///d:/万界酒馆/万象酒馆-Demo/src/app/saves.js#L873) 及 [developer-tools.js#L139](file:///d:/万界酒馆/万象酒馆-Demo/src/app/developer-tools.js#L139) 仍用 `session.ai.busy` / `!session.ai.busy` 阻断读写档与部分操作，而前台路径（`generation.js:724`）仍在读写该标志。
2. **变量 API 配置仍残存旧通道回退**：
   - `src/ai/connection-store.js:130-139` 会在缺省 `variable` 配置时把 legacy `creation` 档案复制到 `profiles.variable`；第 160–162 行还会在 `['map', 'variable']` 缺失预设时回落到 `profiles.chat.promptPresetId`。
3. **每日约见好感度写入位置被 `pairs` 遮蔽**：
   - `daily-invitation.js:297-311` 直接累加 `library().relationships[run.member].affection`，而未同步更新 `library().relationships.pairs`；但 [relationships.js#L1-L7](file:///d:/万界酒馆/万象酒馆-Demo/src/relationships.js#L1-L7) 会优先读取 `pairs` 组合键，导致只要存在 pair 记录，约见增加的好感就无法体现。
4. **主角羁绊剧情说话人匹配错位 & 标签泄漏**：
   - `generation.js:697-700` 存储 `protagonistBond` 台词时保留了 `【对白：user】...` / `【对白：id】...` 前缀，而 `input.js:216-227` 在播放 `story.lines` 时按 `story.pair[index % 2]` 交替硬配说话人并把带前缀原串传给 `text`，既可能配错说话人，又把内部标签直接渲染给玩家看。
5. **图鉴标签缺失 & 提示词世界书核心回归失败**：
   - [records.js#L70-L76](file:///d:/万界酒馆/万象酒馆-Demo/src/app/records.js#L70-L76) 图鉴 `#archive-dialog` 仅渲染了 `npcs` / `items` / `enemies` / `records` / `manual` 5 个按钮，`data-archive-tab="memory"` 缺失，直接引发 [mobile.mjs#L520](file:///d:/万界酒馆/万象酒馆-Demo/tests/browser/mobile.mjs#L520) 超时（且第 25 行还留着未接标签的 `memory.js` 导入）。
   - `core` 中 [generation-boundary.test.js#L120](file:///d:/万界酒馆/万象酒馆-Demo/tests/generation-boundary.test.js#L120)、[worldbook-split.test.js#L108](file:///d:/万界酒馆/万象酒馆-Demo/tests/worldbook-split.test.js#L108)、[worldbook.test.js#L259](file:///d:/万界酒馆/万象酒馆-Demo/tests/worldbook.test.js#L259) 均未通过，需与 [prompts.js](file:///d:/万界酒馆/万象酒馆-Demo/src/ai/pipeline/prompts.js) 最终消息注入顺序一并对齐。

---

### 2.4 需求三（独立手机版 UI + 设置切换入口）不合格项

1. **设置界面缺少「手机版 UI / PC UI」切换入口**：
   - 经全仓排查，`document.documentElement.dataset.gameLayout` 仅在 [display.js#L51-L60](file:///d:/万界酒馆/万象酒馆-Demo/src/app/display.js#L51-L60) 通过 URL 参数 `?layout=mobile|desktop` 或 `isHandheld()` 自动判断；
   - `#ai-dialog` 与 `generation-settings-view.js` 内没有任何面向玩家的布局模式设置项及持久化存储；[index.html#L575](file:///d:/万界酒馆/万象酒馆-Demo/index.html#L575) 的 `#mobile-simulator-open` 是藏在开发者区域里的 `hidden` 调试入口。
2. **手机端只是在桌面 DOM 上打 CSS 补丁，而非真正独立的横屏手游 UI**：
   - 目前 `:root[data-game-layout='mobile']` 散落在 [mobile-game.css](file:///d:/万界酒馆/万象酒馆-Demo/styles/mobile-game.css) 以及 `adventure.css`、`destinations.css`、`dice.css`、`display.css`、`equipment.css`、`preparation.css`、`supplies.css`、`tavern.css` 等多个桌面样式文件中（且像 `#city-blacksmith` 这类新增弹窗甚至未纳入全屏去框选择器 [mobile-game.css#L9-L40](file:///d:/万界酒馆/万象酒馆-Demo/styles/mobile-game.css#L9-L40)）。
   - 具体破洞：
     - [prep-view.js#L540-L546](file:///d:/万界酒馆/万象酒馆-Demo/src/app/prep-view.js#L540-L546) 的 `.prepare-mobile-actions` 新增了 `羁绊` 按钮变成 **5 项**，但 [mobile-game.css#L548](file:///d:/万界酒馆/万象酒馆-Demo/styles/mobile-game.css#L548) 仍是 4 列 `grid-template-columns: repeat(4, minmax(0, 1fr))`，第 5 个按钮被挤换行破坏单行动作区。

---

### 2.5 【新增功能需求】玩家进入游戏后主动弹出「下一关 / 旅程去哪」选择

- **玩家痛点**：每次重新进入游戏回到酒馆后，界面停在酒馆大厅不动，玩家每次都得自己再去手动点选下一关去哪。
- **代码现状核查**：
  - 仓库已有 `#journey-reservation-dialog`（「预约下一段旅程」，见 [daily.js#L116-L126](file:///d:/万界酒馆/万象酒馆-Demo/src/app/daily.js#L116-L126) 及 [daily.js#L1372-L1381](file:///d:/万界酒馆/万象酒馆-Demo/src/app/daily.js#L1372-L1381)，可直接选 `context.destinations.open()` 或约见）；
  - 但 `offerNextJourney()`（[daily.js#L731-L737](file:///d:/万界酒馆/万象酒馆-Demo/src/app/daily.js#L731-L737)）目前**只在 [daily.js#L754](file:///d:/万界酒馆/万象酒馆-Demo/src/app/daily.js#L754) 通关结算 `complete()` 结束副本/约见后才触发**；
  - 当玩家**新进/重进游戏进入酒馆**时（例如 [application.js#L155-L163](file:///d:/万界酒馆/万象酒馆-Demo/src/app/application.js#L155-L163) 启动直接回到酒馆、[first-run.js#L274-L289](file:///d:/万界酒馆/万象酒馆-Demo/src/app/first-run.js#L274-L289) 点击「开启旅程」、或从 [saves.js](file:///d:/万界酒馆/万象酒馆-Demo/src/app/saves.js) 读档回到酒馆），均未主动弹出下一关选择。
- **改造要求**：
  - 当玩家进入酒馆自由阶段时（满足 `session.runtime.mode === 'inn'`、已完成开局与引导 `!session.runtime.needsStart && (!library().campaign || library().campaign.tutorial === 'complete')`、无阻断主弹窗打开、且当前没有进行中外出/战斗/已就绪可直接出发的预约剧本），**自动弹出下一关 / 旅程去哪选择**（复用 `#journey-reservation-dialog` 或直达目的地选择，可随批整合）；
  - 同步覆盖 PC 与独立手机版 UI 样式（手机端按左宫格/无框全屏规则，点关闭可随时回酒馆日常）。

---

## 三、UI 设计思路与完整美术指导（Art Direction & UX Specification）

> 本章节为后续 UI 重构与样式开发的唯一视觉与交互基准。涉及配色、文案质感与动效审美，需严格对齐仓库既有资产气质，遵循 [AGENTS.md](file:///d:/万界酒馆/AGENTS.md) 多模型协作约定（由主架构设计把关视觉与体验）。

### 3.1 统一视觉识别系统：「星界黄铜 × 深空羊皮纸（Astral Tavern）」

经核对 [foundation.css#L3-L65](file:///d:/万界酒馆/万象酒馆-Demo/styles/foundation.css#L3-L65)、[equipment.css#L1-L168](file:///d:/万界酒馆/万象酒馆-Demo/styles/equipment.css#L1-L168) 与 [equipment-art.js#L3-L25](file:///d:/万界酒馆/万象酒馆-Demo/src/app/equipment-art.js#L3-L25)，全项目已确立清晰且高级的奇幻酒馆星象视觉基调，所有新界面与重绘组件必须沿用这套 Token，严禁混入现代扁平白卡、霓虹赛博或无衬线系统默认控件质感：

| 视觉维度             | 既有核心 Token / 色值                                                                                                                                                        | 美术使用规范                                                                                                                                            |
| :------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **深空底板**         | `--astral-ink: #0b0d1f` / `--astral-navy: #131836`<br>`--astral-panel-bg: radial-gradient(ellipse 80% 60% at 50% 0%, #2a3478, #0b0d1f 74%)`                                  | 主面板采用深靛夜空径向光晕做景深，叠加 `--astral-hatch` 45°/±45° 细斜织纹（透明度仅 `0.022`）压出古铜雕版/羊皮星图底纹。                                |
| **黄铜金属线**       | `--astral-gold: #e2c078` / `--astral-gold-hi: #fff1c4`<br>`--astral-gold-dim: #8f7440` / `--astral-line: rgba(226, 192, 120, 0.34)`                                          | 主边界用 `1px` 低透黄铜金线；选中态与主操作按钮才允许使用 `#fff1c4 → #dab262 → #b4863a` 竖向鎏金渐变，避免满屏亮金造成视觉疲劳。                        |
| **以太与兑换券微光** | `--astral-cyan: #8fd6f0` / `--teal: #5ec8e8`<br>兑换券薄荷青：`#9df3e1` / `#cffaf1`                                                                                          | 专属于「以太、魔力、宝珠孔位激活、系统提示」的冷调能量色，与暖黄铜形成冷暖对撞。                                                                        |
| **羊皮纸字体层级**   | `--display-serif: Georgia, 'Songti SC', 'STSong', 'Microsoft YaHei', serif`<br>正文：`--astral-text: #efe6cf` / 次级 `#cabfa4` / 辅助 `#9b927f`                              | 仪式感大标题用衬线体 + 2px~3px 字距；数值面板必须开启 `font-variant-numeric: tabular-nums` 确保对比列表齐平；小标题可用古铜副标但手机端必须砍掉省高度。 |
| **五档品质光谱**     | `common`: `#d4ccb8` / `#6e6a61`<br>`uncommon`: `#91d5a6` / `#427c60`<br>`rare`: `#a2d6ff` / `#416d9e`<br>`epic`: `#dfb6ff` / `#7852a5`<br>`legendary`: `#ffe39b` / `#ab7538` | 统一通过 `--q-color` 与 `--q-border` 驱动装备描边、左侧 `2px~3px` 品质竖条、大图标底盘辉光与等级徽章；**禁止用粗俗高饱和彩虹边框**。                    |
| **矢量图标笔触语言** | 见 [equipment-art.js#L46-L130](file:///d:/万界酒馆/万象酒馆-Demo/src/app/equipment-art.js#L46-L130)                                                                          | `1.5px~2px` 圆角描边（`stroke-linecap: round; stroke-linejoin: round`）+ 暗部填充底色 + 亮色高光切面（`opacity: 0.72~0.82`）+ `#fff4d2` 四芒星高光点。  |

**核心审美与文案克制原则**：

- 开发文档中的一切比喻（`怪异炼化`、`超模`、`极品度`、`合模预算`、`跷跷板`）均视为内部数值规则词。**界面 UI 必须使用符合世界观的纯净术语**：如 `重铸 / 秘法炼成`、`变化详情`、`潜能共鸣` 或直接用绿/金差值符号标出改动点，**严禁暴露“超模 / 极品度 / 怪异炼化 / 合模率”等词**。

---

### 3.2 装备三维图标体系规范（槽位 / 宝珠 / 装备技能同源 SVG 库）

建议新建纯渲染工具模块 `src/app/equipment-icons.js`（与 [equipment-art.js](file:///d:/万界酒馆/万象酒馆-Demo/src/app/equipment-art.js) 并列、零状态纯函数），一次输出高质量内联 SVG 与语义化节点，同时供给 **整备界面、以太熔炉、铁匠铺、战棋详情页 [details.js](file:///d:/万界酒馆/万象酒馆-Demo/src/app/details.js)**。

#### 1. 孔位（1 / 2 / 3 级槽位）图标规范 — 轮廓一眼辨级

参考《怪物猎人》经典的多边形孔位槽语言，融合本作星象黄铜基座（统一 `22×22px` 或 `24×24px` 视框）：

- **1 级孔**：简洁单环菱形/圆拱嵌座（底座带 **1 枚星点/棱角突起**）；
- **2 级孔**：双翼切角六边形嵌座（底座带 **2 枚对称金羽/双棱**）；
- **3 级孔**：皇冠八角星芒嵌座（底座顶部带 **3 枚星棘托爪**，显眼突出高阶孔稀缺感）。
- **状态变化**：
  - **空槽**：深空底（`rgba(11,13,31,0.75)`）+ `--astral-gold-dim` 细线镂空，居中微弱虚点；
  - **已镶嵌**：中心亮起对应宝珠的切面晶体缩略图 + `--q-color` 柔和内发光，提示“可直接点击替换或右键/按钮摘下”。

#### 2. 宝珠（20 种 Decoration）图标规范 — 「分级底座 + 切面晶石 + 功能色」

- **禁止再用通用圆点/纯下拉文字**；每颗宝珠用「**外框孔级底座（1/2/3 级棱刺） + 内嵌多面切割宝石（参照 `gemTints` 明暗双色切面 + 白色高光菱点）**」组合绘制；
- 按技能偏向区分宝珠色相族，保证不看字也能大致辨别方向：
  - **输出/会心/破甲系**（昂扬战意、超会心、弱点洞察等）：琥珀金 / 炽绯红（`#ffb37a` / `#d9534f`）；
  - **守备/抗性/生存系**（坚壁加护、挑衅铁壁、毒抗性、磐石耳塞等）：苍穹钢蓝 / 翠盾绿（`#8fd6f0` / `#7ed49c`）；
  - **魔力/行动/质变系**（魔泉回流、迅捷连动、超载协奏、龙气炼化等）：星界紫 / 秘银青（`#cfa2ff` / `#9df3e1`）。
- **镶嵌交互重设计**：把当前难用的孤立 `<select>` 改造为「**可视化孔位插槽卡片行**」——左侧槽位大图标（空槽虚影 / 已嵌宝珠亮面），中间展示「孔径 + 宝珠名 + 技能简效」，右侧仅保留 1 枚紧凑动作区（点槽位弹出轻量宝珠选择器只列出 `slotSize <= socketSize` 的可用宝珠，带库存数量 `×N` 与已装配队友标记）。

#### 3. 装备技能（20 种 Equipment Skill）徽章与等级格 — 怪猎式点阵进度条

- **图标徽章（`18×18px`）**：沿用战场 [details.js#L66](file:///d:/万界酒馆/万象酒馆-Demo/src/app/details.js#L66) 已有的 `damageTypeChip` 视觉体量，按技能归类设计 5～8 套可识别母题微章（如盾牌+波纹=防御抗性、交叉双刃=攻击增益、裂纹靶心=弱点会心、沙漏星轨=敏捷超载、逆血双翼=龙气不屈）搭配类别色点亮。
- **等级点数槽（消除纯文字 `Lv.x/y` 堆叠）**：
  - 每条汇总技能渲染为一行紧凑徽章卡片：`[技能微章] [技能名] [□□■ 2/3]`；
  - 用横向排列的小菱形/竖方格（`maxLevel` 格，3 格或 5 格）直观展示当前激活等级（亮金填充 `--astral-gold-hi`）与未激活空格（`1px solid rgba(226,192,120,0.3)`）；
  - **溢出处理**：当总点数超过 `maxLevel` 时，在最后一格右侧额外高亮小号暗金/灰青标记 `+1 溢出`（视觉降噪，提示可换下多余宝珠），同时把整备页、以太界面、战斗细节面板三处统一。

---

### 3.3 以太界面（`#ether-forge`）UI 重构蓝图

1. **样式清理先行**：
   - 修复 [equipment.css#L1411](file:///d:/万界酒馆/万象酒馆-Demo/styles/equipment.css#L1411) 语法错误 `#forge-catalog) {`；
   - 将 `#arcade-dialog`（第 398–830 行周边）全部剥离回独立 `styles/arcade.css`，让 `styles/equipment.css` 专职装备、槽位与以太锻炉。
2. **PC 端以太锻炉重设计布局（三段式圣物工坊布局）**：
   - **顶栏（Header + Toolbar）**：保留古铜星轨标题 `ETHER FORGE · 以太锻炉`、右侧以太余额（`--astral-cyan` 胶囊）与兑换券数量（`#9df3e1` 胶囊）及关闭按钮；下方工具条放「按部位筛选（全部 / 武器 / 护甲 / 挂坠 / 宝石）」与**「使用兑换券随机锻造」**醒目鎏金按键。
   - **左栏「蓝图名录」（占比 ~32%）**：每条卡片带 `36×36` `equipmentArt` 缩略图、左侧 `3px` 品质竖条、名称、基础价格，以及**底角一行微缩孔位预览图标 + 固有技能小徽章**，不用点进去就能先筛选流派底子。
   - **右栏「星穹检视台」（占比 ~68%，取消散乱纯文本）**：
     - **上部展示舞台**：深空光晕底盘中居中悬浮高清 `equipmentArt` + 品质纹章 + 部位/等级；
     - **中部分维视觉块（取代混杂一团的文字说明）**：
       - 「基础潜力」区：主副属性以双列铜框数值条显示（带 `tabular-nums`）；
       - 「固有技能」区：复用技能徽章 + 等级点阵格 + 技能效果卡；
       - 「圣物孔位」区：横排大号 1/2/3 级空孔槽标，直觉展示最大镶嵌上限；
     - **底部铸造台**：风味文案收至弱对比斜体/引文区，固定底部为醒目的「消耗以太兑换 / 兑换券铸造」双 CTA 按钮与状态回执。

---

### 3.4 铁匠铺（`#city-blacksmith`）舞台校准与「局部炼成」视觉方案

1. **铁砧 / 装备 / 锤子对齐重制（统一坐标系）**：
   - 取消 `blacksmith.css` 里分散在伪元素上的绝对百分比与 `-12px` 硬偏移；
   - 在 `.blacksmith-stage` 中改用单个居中的**舞台锚点盒（`.blacksmith-anvil-rig`，固定 `aspect-ratio` 或可控 `max-width/height`）**：
     - 铁砧底座放在 `anvil-rig` 下部居中 `left: 50%; bottom: 10%; transform: translateX(-50%)`；
     - 装备展示卡 `.blacksmith-workpiece` 锚在铁砧打击面上方 `left: 50%; bottom: 38%`，保证装备中心永远落在砧面正中；
     - 锤子击打层 `.forge-operation-feedback::before` 与火光粒子层 [blacksmith-fx.js](file:///d:/万界酒馆/万象酒馆-Demo/src/app/blacksmith-fx.js) 同样以砧面装备中心 `(50%, 38%)` 作为挥锤落点坐标，彻底根治视口缩放时的偏移现象。
2. **「普通怪异炼化」式局部重铸 UI 表达（无黑话、高亮 Diff）**：
   - **机制配合前提**：在 `src/equipment.js` + `src/equipment-v2.js` 中，将 `mode: 'reforge'` 改为读取原件当前 `stats`、`skillGrants`、`sockets`，在总预算平衡约束下抽选 **2～4 条局部变动项**（升/开 1 孔、技能 ±1 级、增减部分属性），保留大部分原底子。
   - **视觉对比重构**：
     - 对比面板标题改为**「重铸预览 · 锻造变化对照」**；
     - 左右保留简洁卡面但**引入「变化标记（Diff Badge）」**：
       - **未变动项**：降至半透明中性羊皮纸色（`opacity: 0.72`），不抢视线；
       - **正向强化项**：翡翠青/金辉高亮前缀 `+`（例如 `孔位升级：[1] → [2]`、`固有技能：【超会心】 +1`、`攻击 +3`）；
       - **代价调剂项**：柔和琥珀/朱红提示前缀 `-`（例如 `生命 -14`、`固有技能：【急行备战】 -1`）；
       - **孔位变更保护提示**：若重铸替换会导致孔位缩减/变动且原件嵌有宝珠，使用星界青胶囊高亮提示 `原已镶嵌的 × 颗宝珠将无损退回背包`。

---

### 3.5 独立手机版横屏 UI 完整设计方案与美术指导

> **设计总纲：PC 端像素级零改动，手机端完全按横屏手游逻辑独立搭建，保留相同的「星界黄铜 × 深空羊皮纸」视觉血统，但在空间架构与交互范式上彻底重构。**

#### 1. 系统入口与零污染隔离机制

- **设置内可见切换开关**：在 `#ai-dialog`（玩家设置弹窗）新增 **「界面布局」分段控件：`自动检测 | PC 桌面 | 手机横屏`**，写入本地存储偏好，由 [display.js#L51-L60](file:///d:/万界酒馆/万象酒馆-Demo/src/app/display.js#L51-L60) 在页面启动时读取（优先级：`URL 参数 > 用户设置偏好 > isHandheld()`）；明确定义切换确认提示并执行重载或完整重挂载，防止 PC 与手机两套结构状态残留。
- **架构严格隔离**：所有手机端专用容器（如 `.prepare-mobile-topbar`、`Left Rail`、二级推入容器）只在 `:root[data-game-layout='mobile']` 下激活与样式生效，`desktop` 模式完全屏蔽。将手机专属结构收拢至 [mobile-game.css](file:///d:/万界酒馆/万象酒馆-Demo/styles/mobile-game.css) 与独立移动端 UI 模块（并把 `#city-blacksmith`、对话选择等漏网弹窗一并纳入全屏容器规范）。

#### 2. 针对横屏手机痛点（宽 800px+ × 高 360～412px）的六大设计铁律

1. **去掉“壳子”，全屏 `100vw × 100dvh` 铺满**：
   - 在手机端取消所有弹窗外边距、大圆角与沉重的双层边框阴影（省下每边 24~40px 与高达 160px+ 的标题/Footer 高度）；
   - 改用**「1px 低透黄铜金线分隔 + 深靛半透亚克力质感底板 + 细小斜角选中框」**来保持 Astral Tavern 风格识别度——“有神韵但不占像素”。
2. **全游统一 `36px` 极简顶条**：
   - 垂直方向永远压缩为「**`36px` 顶条 + 剩余全部 `324px~376px` 满高主工作区**」；
   - 顶条左侧放 `44×44px` 隐形热区的 `← 返回` 与当前模块名；右侧内嵌当前最关联资源胶囊（金币/以太/回合数），砍掉一切 `.eyebrow` 英文装饰副标题与独立底栏 `<footer>`。
3. **横向借空间：取消顶部横向 Tab，一律改为左侧 `56px～64px` 竖向导航轨（Left Rail）**：
   - 利用横屏 800px+ 的充足宽度，把原本压扁内容区的横向页签立起来放到最左侧安全区内（贴合 `var(--safe-left)` 避开挖孔/灵动岛），用**紧凑图标 + 2~4 字竖向标签**呈现；右侧剩余 `720px+ × 324px+` 整块交给当前单页。
4. **「二级推入（Drill-Down）+ 左宫格右定桩」取代 PC 三栏瀑布流**：
   - **任意时刻全屏最多只允许 1 个区域滚动**（杜绝 `touch-scroll.js` 下多层滚动互相抢手势）：
   - **整备面板（两段式）**：
     - **一级态（编队总览）**：左半屏 `2×3` 站位矩阵 + 右下角大号「出发/确认」主按钮；右半屏紧凑 4 列头像网格（只露头像、定位角标、Lv），一屏看完所有成员。
     - **二级态（单角色深度养成）**：最左 `48px` 竖向队友头像速切条 + 紧邻 `56px` 竖向页签栏（包含修复后的 `属性配装 | 技能 | 营业 | 背景 | 羁绊` 全部 **5** 项，彻底修复之前 5 按钮挤进 4 列 grid 导致换行的问题）+ 右侧单页完整展示区（其中「配装页」左卡槽位与宝珠图标区、右卡属性与技能徽章格并排展示，零纵向长滚动）。
   - **以太熔炉 / 铁匠铺 / 虚空商店 / 存档 / 图鉴（左宫格右定桩）**：
     - 左 `58%` 采用 3~4 列紧凑图标+核心价签方格（可单区纵向轻滑）；右 `42%` 为**锁死不滚动的详情结算台**，主按钮（「锻造 / 重铸 / 购买 / 读取」）固定压在右下角右手拇指舒适区。
5. **战斗 HUD 棋盘最大化 + 点选式手牌排轴**：
   - 收掉全宽 58px 顶栏和常驻右侧边栏 `.right-rail`——左上角仅保留半透明微缩胶囊（`≡ 菜单` + 回合 + 倍速）；
   - 点击角色仅在底部呼出紧凑「**技能手牌条 + 1-click 快捷状态抽屉**」，默认采用**“点技能卡（预演提示上浮）→ 点时间轴空槽/目标直接排入”**，兼顾长按查看完整词条与 AP 大按钮执行回合，不再逼玩家在小屏上硬拽断触。
6. **酒馆入口触控与软键盘专注态**：
   - 酒馆主舞台顶条浓缩为右上角双货币胶囊，操作 Dock 收束至安全区贴边；`tavern.html` 等 `<iframe>` 同步接收 `gameLayout`；
   - 针对聊天、AI 设置、邀约、世界生成等输入场景，监听 `window.visualViewport`：键盘弹起（可视高度 `< 260px`）时自动折叠顶条与背景列表，让当前聚焦输入框与「发送/确认」直接顶满剩余安全空间。

#### 3. 分批落地节奏与 PC 真机仿真验收标尺

- **先行验收基建**：保留/完善 PC 端手游仿真工作台，预设 **3 套硬性分辨率遮罩**（`844×390` 刘海横屏、`800×360` 紧凑安卓横屏、`780×310` 带地址栏极限矮屏）+ **软键盘塌缩模拟开关（`175px`）** + **90° 旋转触摸验证** + **嵌套滚动与小热区（`<44px`）红框雷达**。
- **四批次隔离推进**：
  1. **第一批（共享底座与整备/装备系）**：`36px` 顶条与 Left Rail 通用底座 + 整备一级/二级态 + 以太锻炉 + 铁匠铺 + 商店/背包；
  2. **第二批（战斗 HUD 系）**：战斗顶角胶囊 + 抽屉详情页（同步接入装备/技能图标）+ 点选排轴；
  3. **第三批（酒馆日常与出行系）**：酒馆 HUD + 目的地/出征 + 邀约 + 餐饮 + 图鉴（补齐或对齐 `memory` 标签）；
  4. **第四批（系统与表单系）**：AI 设置弹窗（左侧 4~5 栏导航 + 双列紧凑表单）+ 设置中 `PC / 手机 / 自动` 切换开关 + 存档/世界书/账本。

---

## 四、接手执行建议与待用户拍板事项

### 4.1 动手前需先向用户确认的 2 项规则边界

1. **铁匠铺重铸连续洗炼基准**：连续对同一件装备第 2 次、第 3 次重铸时，是以**“这件装备当前已保留的新属性/孔/技能”**为底子继续局部改写（可逐步微雕，也可另附重置回初版选项），还是每次始终以**初始形态**重新局部改写一次？
2. **设置切换「PC UI / 手机 UI」生效方式**：在玩家设置中变更界面布局模式后，是提示确认并自动刷新页面重建界面（最干净、零残留状态），还是要求无刷新热重绘全部 DOM？

### 4.2 建议施工顺序（遵循先止血、后按批重构原则）

0. **Pre-Batch（仓库分支清理 — ✅ 已完成）**：
   - 已将误建的 `d` 分支提交与交接时刻工作区合并提交并推送至 `origin/develop`，本地 `d` 与远程 `origin/d` 已删除；后续开发与推送统一在 `develop` 进行，严禁再建缩写自造分支。
1. **Batch 0（快速止血，低风险高回报）**：
   - 修 [equipment.js#L329](file:///d:/万界酒馆/万象酒馆-Demo/src/app/equipment.js#L329) 多余 `</div>` 恢复 PC 整备页；
   - 修 [equipment.css#L1411](file:///d:/万界酒馆/万象酒馆-Demo/styles/equipment.css#L1411) CSS 语法错误并拆出 `#arcade-dialog`；
   - 清理 `saves.js` / `developer-tools.js` 残留 `session.ai.busy`、修 `daily-invitation` pair 好感覆盖、修主角羁绊台词说话人/标签泄露、补齐/对齐图鉴 `memory` 标签与 `core` 3 项边界测试，并按 2.5 节需求接入**进游戏主动弹出下一关/旅程选择**。
2. **Batch 1（装备表现层与重铸逻辑落地）**：
   - 实现 `equipment-icons.js`（孔位 / 20 宝珠 / 20 技能徽章与点阵条）并接入整备、`details.js`、以太锻炉；
   - 重写 `prepareReforgeEquipment` 为预算驱动的局部微调算法 + 清除 8 处禁用术语 + 校准铁匠铺舞台坐标并改版 Diff 对比预览。
3. **Batch 2（独立手机版 UI 四批次重写 + 设置内切换）**：
   - 落地设置中 `PC / 手机 / 自动` 持久化开关与 `mobile-simulator` 红框巡检工具；
   - 严格按照第三章四批次独立重构手机横屏 UI，逐批跑通 [checklist.json](file:///d:/万界酒馆/万象酒馆-Demo/tools/testing/checklist.json) 对应 Playwright 与单元测试，绝不修改任何 PC 布局表现。

---

## 五、接手 AI 执行纪律与防通病红线（强制约束）

> 本节专门防范 GPT / Astra 等模型在接手长交接单时最常出现的**防御性编程、无止境勘察、做一点测一万遍、擅自新建分支/乱加戏**等通病；须与 [AGENTS.md](file:///d:/万界酒馆/AGENTS.md) 同步强制生效。

1. **严禁防御性编程与“兜底掩盖真实错误”**
   - **禁止静默吞错与多套兼容并存**：不准为了“保险起见”到处套空 `try/catch(() => {})`、随意加 `?.` / `|| fallbackValue` 去屏蔽本该暴露的数据缺失或契约错误（典型反例：变量 API 缺省时私自回退旧 `creation` 或 `chat` 预设、缺少标签或字段时返回假空数组让界面“看起来不报错却没功能”）。
   - **单一可信数据源**：遇到旧结构残留（如 `session.ai.busy` 互斥锁、旧好感单键），直接按新规则清理并删掉死分支，严禁“新旧两套同时写一边防崩”；规则只在纯数据引擎写一次，界面只消费结果。
   - **失败必须显式暴露**：协议校验失败、接口类型不匹配、必填配置缺失必须直接报错或阻断，不得偷偷自动修补或换通道降级糊弄通过。

2. **严禁开发前“全仓漫游式勘察”与原地空转推演**
   - 本文档已将问题文件的**精确路径、行号与根因**全部标清。接手后**禁止把全仓所有无关文件从头读到尾做“全面摸底”**，只读当前这一批直接要改的 2～5 个目标文件，定位后**立刻开始写代码**。
   - 禁止在未写一行代码前反复推理各种“万一发生”的假想边界，禁止写长篇大论的自证审计报告拖延执行；非核心细节直接按现有最简惯例落地，只在收尾时用 1 句话提示风险即可。

3. **严禁“做一点测一万遍”与无限验收死循环**
   - **按批完成再测试**：每批先完成该批全部需求，编码期间不穿插 Playwright、E2E 或回归测试。
   - **允许按需多轮闭环**：整批完成后统一测试并收集该轮全部失败，集中修完再复测失败及受修复影响的范围。复测若发现新问题，先集中修完这一轮全部问题后继续复测；不设固定轮数上限，直到本批通过或遇到真实阻塞／用户要求停止。不得放宽断言或重复运行已通过且未受后续修改影响的检查。
   - **禁止用作弊换绿灯 / 空转刷命令**：严禁放宽或删除测试断言、严禁已通过且未再修改的测试重复重跑、严禁反复 `git status` / `git diff` / 重读未修改文件“再确认一下”。

4. **严禁乱理解简写、乱建分支与顺手“加戏”**
   - 用户说 `d` 一律按 [AGENTS.md](file:///d:/万界酒馆/AGENTS.md) 理解为 `develop`；**严禁自行创建个人临时分支**，也禁止顺手重写/格式化清单外历史文件（尤其禁止因 `quality` 告警而去全仓重排 74 个无关历史文件，只需保证本轮改动文件格式合规）。
   - 严格按单与按批交付：不要自创用户未要求的主观验收门槛（例如强行要求全部分辨率逐像素人工截图对齐后才肯结项），每批收口只简短汇报「已完成 / 未覆盖 / 阻塞点」。
