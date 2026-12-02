# 装备系统重构与变量 API 对接需求指导文档

> **文档性质**：AI 开发交接规格说明书（基于 2026-11 讨论定稿，当前阶段仅针对**装备系统重构、去以太 AI、以及预留变量 API 接口**；主剧本 API 与变量 API 本身的后台异步调度在下一阶段接入）。
> **执行前必读**：仓库根目录 `AGENTS.md`、[`开发规范.md`](开发规范.md) 与 [`架构.md`](架构.md)。严禁新增官设副本内容，严禁在表现层重算战斗伤害，所有改动须通过 `node tools/test.mjs` 定向验收。

---

## 一、 核心改造目标与整体架构

1. **彻底移除「以太造物 AI API (`creation`)」与「凝聚」流程**：打造/获取装备不再发起等待式的 AI 请求；原以太凝聚器弹窗中的**「凝聚」页面及造物设置直接删除**。
2. **保留并精简「兑换」与「第四槽宝石」**：
   - 保留**兑换页**，**以太与兑换券（`voucher`）统一用于在该页直接兑换已入库装备**；
   - **第四槽「宝石 (`gem`)」保持完全独立**：沿用 [`src/content/gems.js`](src/content/gems.js) 的低概率掉落、不走 AI、专注**纯探索 DC 检定属性**的定位，**不参与**武器/护甲/挂坠的一二三维构筑，也不进铁匠铺升级/重铸。
3. **主装备三槽（`weapon` 武器 / `armor` 护甲 / `pendant` 挂坠）全面重构为「三维 + 怪猎崛起（MHR）式配装」**：
   - **第一维度 · 基础数值**：含部位软偏向（非死锁）+ 等级与品质合模计算 + 合法偏移区间；**「防御」明确映射为 `startingShield`（开场护盾）**；
   - **第二维度 · 固有技能（每件必带）**：类似《怪猎》防具自带的超会心、耳塞等技能点；技能实质是**提前在代码中预制合模的事件触发/光环规则组合**（第一批先做 **20 个**），自带部位软偏向、等级上限（`Lv.Max`）与强弱不同的**占模权重**；
   - **第三维度 · 宝珠孔位与「宝珠」**：每件主装备按合模拥有 **1 / 2 / 3 级孔位**（不设混技能复合珠）；**「宝珠」**由打怪、遭遇与通关副本掉落，对应 20 个技能，**每颗固定加 1 级**，程序自动命名、无需简介，支持跨装备无损插拔（转移或拆下需提示确认）。
   - **三维总预算跷跷板**：第一、二、三维度**共享同一套总模型预算控制（跷跷板合模）**，品质越高总体预算与上限越高（低级装可 0 孔或极少技能）。
4. **铁匠铺重构为《怪猎崛起》式「升级 + 怪异炼化重铸 + 出售」**：
   - **删除**原共享词条系统（`赋词`、`洗词`）及 **`升阶`（`ascend`）**；
   - **保留并重做**：**升级**（稳步提升装备等级与基础数值，不动技能/孔位）、**重铸**（怪异炼化风格：同时重洗基础数值偏移、固有技能与宝珠孔位，允许真正洗出一定超模的极品组合，**必须带新旧预览对比确认替换，并自动无损退回原镶嵌宝珠**）、**出售**。
5. **为未来「变量 API」留好唯一标准对接入口**：装备的名字、建议售价（`value`/`price`）与简介（`flavor`）由即将接入的**变量 API** 生成；代码在拿到该外壳描述后，通过纯函数接口当场抽取并合模得出完整三维。

---

## 二、 需清理 / 删除的旧模块与关联点

接手 AI 在动工时，请核对以下引用链并做安全清理（不破坏旧存档恢复与其余 6 类 API）：

1. **移除 `creation` AI API 链路**：
   - 逻辑与协议层：[`src/ai/pipeline/creation-request.js`](src/ai/pipeline/creation-request.js)、[`src/equipment-generation.js`](src/equipment-generation.js)（原 AI `equipmentGenerationPlan` / `compileEquipmentDesign`）。
   - 注册与设置枚举：检查 [`src/ai/api-client.js`](src/ai/api-client.js)、[`src/ai/static-backend.js`](src/ai/static-backend.js)、[`src/ai/connection-store.js`](src/ai/connection-store.js)、[`src/ai/browser-stores.js`](src/ai/browser-stores.js)、[`src/ai/worldbook.js`](src/ai/worldbook.js)、[`src/ai/worldbook-triggers.js`](src/ai/worldbook-triggers.js)、[`src/ai/journey-memory-worldbook.js`](src/ai/journey-memory-worldbook.js)、[`src/app/anti-route.js`](src/app/anti-route.js)、[`src/app/request-controls.js`](src/app/request-controls.js) 中与 `creation` 相关的用途枚举与入口（保留旧设置存档反序列化兼容，避免读老存档报错）。
2. **删除凝聚页 UI，收口至「装备兑换」**：
   - [`src/app/equipment.js`](src/app/equipment.js)：移除 `#ether-forge` 内 `data-forge-page="construct"`（凝聚页）、`#forge-config`、`#forge-refine`、`#forge-animation`、`creation-raw-response` 及 AI 请求逻辑；保留**兑换页**能力，让**兑换券（`voucher`）与以太（`ether`）直接在兑换页换取成品装备**；排查 [`src/app/forge-results.js`](src/app/forge-results.js)、[`src/app/ledger-sidebar.js`](src/app/ledger-sidebar.js) 与 [`src/tavern/index.js`](src/tavern/index.js) 中的文案/入口统一为兑换语义（不再显示需 AI 凝聚的引导）。
3. **移除旧共享词条（赋词 / 洗词）与升阶（`ascend`）**：
   - [`src/equipment-affixes.js`](src/equipment-affixes.js)、[`src/content/equipment-affixes.js`](src/content/equipment-affixes.js)：停止在 [`equippedDefinitions`](src/equipment.js#L414) 与 [`compileEquipmentAffixes`](src/equipment-affixes.js#L179) 中挂接旧词条；
   - [`src/app/blacksmith.js`](src/app/blacksmith.js) 与 [`src/app/blacksmith-fx.js`](src/app/blacksmith-fx.js)：移除 `affix`、`reroll`、`ascend` 三项服务。

---

## 三、 三大槽位三维数据结构与合模规则

### 1. 「防御 = `startingShield`（开场护盾）」引擎打通

- [`src/engine.js`](src/engine.js) 第 121、1822 行与 [`src/growth.js`](src/growth.js) 已原生读取 `combat.startingShield` 并在开战时直接转化为初始护盾。
- 必须补通以下四处，无需改动战斗内核伤害结算公式：
  1. [`src/equipment-scale.js`](src/equipment-scale.js)：在 `EQUIPMENT_STATS` 与 `STAT_UNIT_COSTS` 加入 `startingShield: '开场护盾'`，并按 [`combatScale(level)`](src/combat-scale.js) 做等级缩放（参考 `hp` / `attack` 量级设定合理单位费用，并与 `growth.js` 同步成长基准）；
  2. [`src/equipment-combat.js`](src/equipment-combat.js#L21)：在 `applyEquipment()` 中累加 `result.startingShield = (result.startingShield || 0) + (item.stats.startingShield || 0)`；
  3. [`src/skill-text.js`](src/skill-text.js#L51)：在 `EQUIPMENT_STAT_FORMATTERS` 加入 ``startingShield: (value) => `开场护盾 +${value}` ``；
  4. 属性展示与对比组件（如 `statRangeBarsHtml`、`details` 详情页）。

### 2. 第一维度：基础数值与部位软偏向

- **参与属性池**：`attack`（普攻伤害）、`skillDamage`（技能伤害）、`startingShield`（开场护盾/防御）、`hp`（生命上限）、`mp`（SP/法力上限）、稀有属性 `manaCost`（技能耗蓝降低）、`limit`（行动次数，须保留 `applyEquipment` 中 `limit <= 6` 与 `manaCostReduction <= 4` 的硬上限）。
- **部位软偏向（加权随机抽取，非完全锁死）**：
  - **`weapon`（武器）**：约 **65%～75%** 权重偏向抽取 `attack`、`skillDamage`；其余概率允许跨界出现 `hp`、`mp`、`startingShield` 或稀有属性。
  - **`armor`（护甲）**：约 **65%～75%** 权重偏向抽取 `startingShield`、`hp`；其余概率允许出现 `mp`、`skillDamage` 或稀有属性。
  - **`pendant`（挂坠）**：约 **65%～75%** 权重偏向抽取 `mp` 以及稀有属性（`manaCost`、`limit`，受高品质与足够剩余预算约束）；其余概率允许跨界抽取攻防基础数值。
- **合模计算与偏移**：
  - 可用基础预算 = `总合模预算 - 技能占用预算 - 孔位占用预算`（设有合理保底，避免基础数值跌穿至 0 或极小无效数）；
  - 根据抽取到的主副属性按权重分配可用预算，再套用 `levelStatScale(key, level)` 并附加合理百分比偏移（例如 `±15%` 区间并记录 `rollPercent` / 区间参考），保证同等级同品质下强度处于可控区间。

### 3. 三维「跷跷板」合模预算模型

- 延续 [`EQUIPMENT_QUALITIES`](src/equipment-scale.js#L19) 五档品质（`common` 普通、`uncommon` 精良、`rare` 稀有、`epic` 史诗、`legendary` 传说），并允许在**普通重铸（怪异炼化）**时按分布产生预算上浮或超模波动：
  - **品质分级特征（参考指南，具体数值可校准写入 `equipment-scale.js`）**：
    - **`common`（普通）**：总预算最低；**0～1 个小孔（至多 1 级孔）**，**1 条**低/中占模技能（默认 +1 级）。
    - **`uncommon`（精良）**：**0～2 个孔（含 1 级孔，小概率出 2 级孔）**，**1～2 条**技能点数。
    - **`rare`（稀有）**：**1～2 个孔（常见 1~2 级孔）**，**1～2 条**技能点数，挂坠开始解锁 `manaCost`。
    - **`epic`（史诗）**：**1～3 个孔（可出 2/3 级孔）**，**2～3 条**技能点数，解锁 `limit` 与高模技能。
    - **`legendary`（传说）**：总预算最高；**2～3 个孔（稳定带高阶孔，允许 `[3, 2, 1]` 等高配组合）**，**2～3 条**技能点数（可出单条 +2 级或高占模大技能）。
  - **跷跷板扣除顺序建议**：先按品质权重与重铸波动确定本件的 `总模型预算(TotalBudget)` → 抽取**第三维孔位**并扣除孔位费（例如 `1级孔 ≈ 低费`，`2级孔 ≈ 中高费`，`3级孔 ≈ 高费`）→ 从剩余预算里按部位偏向抽取**第二维固有技能**并扣除各技能对应的**占模费**（绝不允许扣成负到把第一维榨干，必须留出最低基础预算比例，例如至少 25%～35%）→ **剩余全部预算交给第一维基础数值分配**。
  - **重铸（怪异炼化）超模机制**：
    - 铁匠铺重铸时，不要只在 `±5%` 原位微调；参考《怪猎崛起：曙光》怪异炼化，引入**小概率大幅偏科/增幅池**（例如：允许“总预算在 `0.85x ~ 1.30x` 间偏移”，甚至有较小概率以“略降一项基础面板”换取“额外升一档孔径 / 多出 1 个高模技能”，从而能洗出真正比白板/初版**显著超模**的毕业装！）。

---

## 四、 第二维度：首批 20 个预制技能蓝图与汇总编译规则

### 1. 核心约束（必须严格对齐战斗引擎 [`src/triggers.js`](src/triggers.js) 与 [`src/buffs.js`](src/buffs.js)）

- **只能使用引擎已支持原语**，严禁虚构不存在的字段（如不存在独立暴击率、`mark` 属于角色专属机制禁止用于通用装备/宝珠）：
  - **支持事件 `TRIGGER_EVENTS`**：`battleStart`、`roundStart`、`roundEnd`、`enterFront`、`enterRear`、`beforeAttack`、`afterAttack`、`skillCast`、`damageDealt`、`damageTaken`、`kill`、`healed`、`manaSpent`、`manaRestored`、`itemUsed`、`gainPositive`、`gainNegative`、`gainBuff`。
  - **支持条件**：`front`、`rear`、`hasPositive`、`hasNegative`、`hasBuff`、`hasShield`、`noBuff`、`hpBelow`、`hpAbove`、`mpBelow`、`mpAbove`、`roundAtLeast`、`buff`（层数）。
  - **支持正面状态 `GENERATED_POSITIVE_BUFFS`**：`strength`（力量：每层直接伤 +10%）、`guard`（守势：每层获盾 +20%）、`iron`（铁皮：每层受击减伤 10%，最高 70%）、`flying`（飞行：伤害减半，回合末 -1）、`regen`（再生：回合末回 3%/层最大HP，-1）、`haste`（敏捷：每层每回合行动上限 +1，最多 +2）、`overload`（超限：上限 1 层，下次行动重复生效 ×2）、`artifact`（人工制品：抵消 1 次负面施加）。_(注：`continuous` 持续光环模式禁止 `artifact`)_。
  - **支持负面状态**：`weak`、`vulnerable`、`poison`、`bleed`、`slow`、`bind`、`blind`、`confusion`。
  - **支持动作效果**：`damage`、`heal`、`mana`、`shield`、`buff`、`cleanse`。
- **怪猎式等级汇总与去重编译**：
  - 角色出战前（在 `equippedDefinitions` / `applyEquipment` 编译入口），将身上 **武器、护甲、挂坠自带的 `skillGrants`** 与 **所有孔位中嵌入的宝珠（每颗 +1 级）** 按 `skillId` 合并累加点数；
  - 截断为 `level = Math.min(totalPoints, skillDef.maxLevel)`；
  - 根据最终 `level` **直接查表生成一组对应的 `rules`（或静态数值加成）**，**绝不能**把同 ID 技能拆成多条重复事件导致翻倍触发；溢出点数在整备 UI 上标注 `已达上限 / 溢出 +X`（参考怪猎灰色溢出点数体验）。

### 2. 第一批 20 个预制技能目录（分低/中/高占模与 1/2/3 孔径）

> 以下 20 个技能全部可直接用现行 `triggers.js` + `combatScale(level)` 规则表实现；具体数值系数与占模权重请在 `src/content/equipment-skills.js` 中集中注册、便于后续统一平衡调优。

| 编号 | 技能名           | 对应孔径 / 宝珠级 | 上限 | 占模权重 | 部位偏向  | 怪猎灵感与引擎可执行规则定义（随 `Lv.1 -> Max` 阶梯增强）                                                                                                                                                             |
| :--- | :--------------- | :---------------: | :--: | :------: | :-------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S01  | **毒抗性**       |      1 级孔       | Lv.3 |    低    | 护甲/通用 | **免疫/清毒**：`gainNegative` 时若目标自身带 `poison`（或回合始 `roundStart`），高概率/按每场次数上限触发 `cleanse(['poison'])`；满级额外给少量再生或次数显著提高。                                                   |
| S02  | **止血韧性**     |      1 级孔       | Lv.3 |    低    | 护甲/通用 | **防流血**：受到伤害或 `gainNegative` 时触发 `cleanse(['bleed'])`（Lv1~3 提升每场生效次数与附带微量护盾）。                                                                                                           |
| S03  | **坚壁加护**     |      1 级孔       | Lv.3 |    低    | 护甲      | **加护/精灵加护感**：`battleStart` 赋予自身随等级成长的 `shield` 与 `guard`（守势：放大护盾获取）。                                                                                                                   |
| S04  | **体力回复量UP** |      1 级孔       | Lv.3 |    低    | 护甲/挂坠 | **治愈强化**：`healed`（获得治疗时，带每回合/每场限次防递归）或 `roundEnd` 自身 `regen`（再生），Lv1→3 提高层数与限次。                                                                                               |
| S05  | **魔泉回流**     |      1 级孔       | Lv.3 |    低    | 挂坠      | **集中回蓝向**：`manaSpent`（消耗法力时）每回合/每场限次回复 `mana`（法力）。                                                                                                                                         |
| S06  | **急行备战**     |      1 级孔       | Lv.3 |    低    | 武器/挂坠 | **开局势能**：`battleStart` 自身获得 `strength`（力量，Lv1:1层 -> Lv3:2层，满级加少量直伤/盾）。                                                                                                                      |
| S07  | **灵药巧手**     |      1 级孔       | Lv.3 |    低    | 挂坠/护甲 | **道具达人/广域感**：`itemUsed`（使用道具时）额外为 `lowestAlly`（或 Lv3 `allAllies`）提供护盾或治疗，每场限次随等级提升。                                                                                            |
| S08  | **弱点洞察**     |      1 级孔       | Lv.3 |   中低   | 武器      | **破甲施压**：`afterAttack` 对 `lowestEnemy` 施加 `vulnerable`（易伤），Lv2/3 增加每场/每回合可触发次数并在 `beforeAttack` 额外附带 `strength`。                                                                      |
| S09  | **磐石耳塞**     |      2 级孔       | Lv.3 |    中    | 护甲/挂坠 | **《怪猎》耳塞对应技（防打断控制）**：`battleStart` 赋予自身 `artifact`（人工制品，抵消负面施加 `Lv1:1层 -> Lv3:2层`），且每当 `gainNegative` 时限次 `cleanse(['bind', 'confusion', 'blind'])`。                      |
| S10  | **昂扬战意**     |      2 级孔       | Lv.5 |    中    | 武器      | **攻击叠力（对标攻7/挑战者）**：`afterAttack`（进攻后，限次随等级提高）给自身施加 `strength`（力量）；Lv3 起附带每场首次攻击高额追击 `damage`。                                                                       |
| S11  | **超会心**       |      2 级孔       | Lv.3 |   中高   | 武器      | **重击爆发感（无暴击率时的万象版超心）**：`skillCast`（释放主动技能时）对 `lowestEnemy` 追加额外随 `combatScale` 缩放的追加伤害 `damage`，Lv2/3 解锁满足自身 `strength >= 2` 时额外触发 `weak` 或更高爆发追伤。       |
| S12  | **无伤**         |      2 级孔       | Lv.3 |    中    | 武器/挂坠 | **《怪猎》无伤（满血强攻）**：`continuous` 光环模式，条件 `hpAbove(85~80)`，持续赋予自身 `strength`（Lv1:1层 -> Lv3:3层）。                                                                                           |
| S13  | **逆境不屈**     |      2 级孔       | Lv.3 |    中    | 护甲/武器 | **逆境/怨恨**：`damageTaken`（受到直接生命伤害后）立即反补自身 `strength` 与 `shield`（Lv1→3 提高每场限次与数值）。                                                                                                   |
| S14  | **挑衅铁壁**     |      2 级孔       | Lv.3 |    中    | 护甲      | **前排坦度核心**：`continuous` 光环条件 `front`（位于前场），持续赋予 `iron`（铁皮减伤，Lv1:1层 -> Lv3:3层），前排必抢保命珠。                                                                                        |
| S15  | **剧毒侵蚀**     |      2 级孔       | Lv.3 |    中    | 武器      | **异常流派核心**：`damageDealt` 对目标/最低生命敌人施加缩放 `poison`（中毒）；Lv2/3 提高层数与每回合限次。                                                                                                            |
| S16  | **裂伤收割**     |      2 级孔       | Lv.3 |    中    | 武器      | **流血联动**：`afterAttack` 施加 `bleed`（流血），并在 `kill`（击杀敌人时）触发回血 `heal` 与 `mana`。                                                                                                                |
| S17  | **游走换位**     |      2 级孔       | Lv.3 |    中    | 挂坠/护甲 | **万象六格换位核心技**：`enterFront`（进前场时）给自身 `shield`+`strength`；`enterRear`（进后场时）恢复 `mana` 并赋予 `flying`（飞行减半伤），鼓励玩家打换位战术。                                                    |
| S18  | **迅捷连动**     |      3 级孔       | Lv.3 |    高    | 挂坠/武器 | **对标高费行动/翔虫体系**：`roundAtLeast(2)` 或 `battleStart` / `kill` 限次赋予自身 `haste`（敏捷：增加本回合行动次数上限），Lv1 每副本限 1 次，Lv3 每场限 1~2 次。                                                   |
| S19  | **龙气炼化**     |      3 级孔       | Lv.3 |   极高   | 护甲/武器 | **《怪猎崛起》天彗龙同名神技**：`hpBelow(60/70/80)`（高难血线阈值随等级放宽）触发高额 `strength` + `iron`（兼顾爆发攻击与高额铁皮减伤！），与无伤互斥形成残血背水 Build。                                             |
| S20  | **超载协奏**     |      3 级孔       | Lv.3 |   极高   | 挂坠      | **高占模核心质变（对应超限机制）**：`skillCast` 或 `roundStart` 在满足条件（如 `roundAtLeast(3)` 或 `mpAbove(60)`）时每场/每副本限次赋予自身 `overload`（超限：下次行动重复生效 ×2！）或对 `allAllies` 提供群体增益。 |

> **实施提示**：请检查 [`src/triggers.js`](src/triggers.js) 中条件 `subject: 'target'` 的规范（[`equipment-generation.js`](src/equipment-generation.js#L98) 曾禁用过 `subject === 'target'`，故上表全部条件优先锚定施放者/穿戴者自身状态 `self` 及 `front/rear/hpAbove/hpBelow/roundAtLeast` 等 100% 已验证通路）。

---

## 五、 第三维度：宝珠孔位与宝珠掉落、镶嵌系统

### 1. 宝珠实体定义与库存结构

- 注册表（`src/content/decorations.js` 或同类模块）：从上述 20 个技能自动派生 **20 种单技能宝珠**，每种宝珠仅含固定属性：
  - `id`、`skillId`、`slotSize`（`1 | 2 | 3`，无混技能 4 级珠）、`points: 1`（每颗固定 +1 级）。
  - **自动命名规则（无需 AI 写简介）**：如 `毒抗珠【1】`、`护壁珠【1】`、`耳塞珠【2】`、`超心珠【2】`、`迅捷珠【3】`、`龙气珠【3】`。
- **物理库存与一对一占用约束**：
  - 在 `library.equipment` 下新增宝珠库存（例如 `decorations: [{ id, decorationId }]` 或按模板计数+实例占用追踪，建议与装备一致采用唯一实例或记录 `{ decorationId, count, socketedOn: [{ equipmentId, slotIndex }] }`，确保**有 N 颗该宝珠才能同时镶嵌 N 个孔位**）；
  - 每件主装备在实例上记录 `sockets: [1|2|3, ...]` 与 `socketed: [decorationInstanceId | null, ...]`，校验 **`slotSize <= sockets[idx]`**（大孔能插小珠，小孔不可插大珠）。
  - **拆装确认交互**：
    - 允许随时免费、无损拆卸与替换宝珠；
    - 当玩家**手动点击摘下已镶嵌的宝珠**、或者**选中一颗已插在 A 装备（甚至另一名队友身上）的宝珠强行转插到 B 装备**时，UI **必须弹出/显示明确的确认提示（“确定将【XX珠】从【装备A】上摘下吗？”）**；
    - 若目标装备当前孔位已有旧珠，替换时自动将旧珠退回背包并提示。

### 2. 宝珠掉落配置（纯本地规则，参考 [`rollGemDrop`](src/content/gems.js#L164)）

- 掉落时机与位置（对接 `expedition` / `journey` / 遭遇战与副本通关结算）：
  - **野怪 / 普通战**：高概率掉落 1 级宝珠（少量概率出 2 级宝珠）；
  - **精英战**：稳定掉落或高概率 1～2 级宝珠（低概率出 3 级宝珠）；
  - **副本 Boss / 通关结算**：必掉或高概率 2 级宝珠，中高阶地图/Boss 开放 3 级稀有宝珠掉落。
- 掉落弹窗/战利品结算区直接展示宝珠名称与所属技能说明，一键入库。

---

## 六、 铁匠铺操作重构（[`src/app/blacksmith.js`](src/app/blacksmith.js)）

删掉 `赋词`、`洗词`、`升阶`，铁匠铺固定保留 **3 项核心服务**（针对 `weapon / armor / pendant`，宝石不可强化/重铸）：

1. **升级（沿用并改造 `temper`）**
   - 消耗金币，稳定提高装备等级（上限受 `maxUnlockedEquipmentLevel` 约束）。
   - **只按合模公式提升第一维度基础数值**；**绝对不改变**该装备的第二维固有技能和第三维宝珠孔位。
2. **重铸 / 怪异炼化（改造 `reforge`）**
   - 消耗金币，对**第一维基础数值偏移、第二维固有技能、第三维宝珠孔位**同时进行一次合规的随机重抽（保持名称、部位、品质与简介不变，但总预算可按炼化分布小概率出现显著超模或偏科强力结果）。
   - **强制两段式对比交互**：
     - 点击「重铸」扣费生成候选结果 `pendingReforge` 后，铁匠铺工作台必须**并排/高亮展示「旧属性/旧技能/旧孔位」vs「新结果（标出升降与超模高亮）」**；
     - 玩家可选择 **「确认替换」**（正式覆盖，若孔位变化或原本插有宝珠，**先提示并将已镶嵌宝珠无损退回宝珠背包**）或 **「保留原版」**（舍弃候选结果）。
3. **出售（保留 `sell`）**
   - 穿戴中不可出售；若卸下后仍插着宝珠，确认提示先自动退回全部宝珠后再按规则折算金币。

---

## 七、 兑换页、兑换券与新手教学修改

1. **兑换页融合兑换券（[`src/app/equipment.js`](src/app/equipment.js)）**：
   - 删除原 `construct` 页后，界面直接默认为装备兑换库界面；
   - 保留**「以太兑换」**与**「使用兑换券兑换」**按钮：使用兑换券可从当前可解锁目录中兑换/按本地蓝图抽取一件对应当前最高解锁等级的随机主槽装备（不走 AI）。
2. **新手教学调整（[`src/app/onboarding.js`](src/app/onboarding.js) & [`src/content/edith-guide.js`](src/content/edith-guide.js)）**：
   - 替代原 `condenser`（教“点凝聚页等造物接口”）步骤，改为串联三段短教学（保持轻量、不强制额外付费调用）：
     1. **认识兑换台**：引导打开装备兑换界面（介绍以太与兑换券直接换装备，不再提“先凝聚再兑换”）；
     2. **认识装备与宝珠**：引导了解主装备三维（基础数值 + 自带技能 + 1~3 级孔位镶嵌宝珠）与第 4 槽纯 DC 宝石的区别（可并入 `preparationOpened` 或独立提示）；
     3. **认识铁匠铺**：指引铁匠铺的位置与「升级（稳定加基础数值）+ 重铸（改写技能、孔位与基础偏移的怪异炼化）」入口位置。

---

## 八、 【交接核心】为后续「变量 API」预留的标准对接契约

后续另一个任务将上线双 AI 结构（轻量主剧本 API + 战中后台异步**「变量 API」**）。本阶段改造必须严格把装备生成的「文案壳」与「数值骨肉」彻底切开，暴露出清晰的无副作用纯函数入口，保证以后变量 API 只需吐出名称、售价与介绍即可无缝接入。

### 1. 预留标准输入描述对象 `EquipmentVariableDescriptor`

未来「变量 API」或本地兜底掉落只需构造以下扁平描述（**绝不要求 AI 填写 `stats`、`rules`、`skillGrants` 或 `sockets`**）：

```js
/**
 * 未来「变量 API」或掉落来源传入的装备外壳描述
 * @typedef {Object} EquipmentVariableDescriptor
 * @property {string} id            - 唯一模板/物品 ID
 * @property {string} name          - 装备名称（由变量 API 命名）
 * @property {string} flavor        - 装备简介/风味背景（由变量 API 决定）
 * @property {number} value         - 建议价值/基础售价（由变量 API 决定，用于映射默认品质与售价）
 * @property {'weapon'|'armor'|'pendant'} [category] - 部位；缺失时由 inferLegacyEquipmentCategory 推断
 * @property {number} [level]       - 目标等级（1~99）；缺失时取当前探索/队内解锁等级
 * @property {'common'|'uncommon'|'rare'|'epic'|'legendary'} [quality] - 显式品质；缺失时由 value + 关卡难度映射
 * @property {number} [seed]        - 随机种子；缺失时基于 id/name/value/visitId 哈希
 * @property {Object} [source]      - 来源记录（map, runId, sourceName, sourceDescription 等）
 */
```

### 2. 必须抽出的标准对接函数（建议导出在 [`src/equipment.js`](src/equipment.js)）

1. **`instantiateEquipmentFromDescriptor(descriptor, options)`（核心纯生成入口）**：
   - 输入 `EquipmentVariableDescriptor`，内部依次执行：确定品质与等级 → 三维总预算分配 → 抽取宝珠孔位 → 按部位软偏向抽取 20 技能库 → 分配第一维基础数值（含 `startingShield`）→ 返回完整可用模板与实例对象。
   - **必须做到**：未来变量 API 一旦返回一批装备的 `name`、`value`、`flavor`，上层控制器只需循环调用这一行函数并写入 `library.equipment.catalog`（或直接 `grant` 进背包），即立刻具备全部合法技能、孔位和售价。
2. **`upgradeToV2GearModel(legacyItem, context)`（旧存档与未凝聚遗产迁移器）**：
   - 专门用来平滑处理**过去保存在 `library.archives.items` 里的“未构筑物品”**以及**旧版 `equipment.catalog` / `owned`**；
   - 遇未构筑历史道具：不再要求“去凝聚页等 AI”，直接自动转成 `EquipmentVariableDescriptor` 喂给 `instantiateEquipmentFromDescriptor` 落地为标准新装备进入可兑换清单；
   - 遇旧版已持有老装备：保底兼容读取（保留老名称与简介，若缺少 `skillGrants` / `sockets`，按其既有 `level` 与 `quality` 惰性补全默认合法三维，旧版固定 `rules` 可择一保底保留或平滑转换，**严禁读旧档崩溃**）。
3. **本地兜底名称与简介生成器（无变量 API 触发时的补充）**：
   - 提供一个轻量的纯本地模板函数（按部位 + 品质 + 主技能生成默认名称与一句话简介），供“兑换券随机兑换且变量 API 目录为空”或“单机无 API 测试模式”调用，**不影响变量 API 接管正式装备的命名与简介权**。

---

## 九、 交付与测试检查清单（交接 AI 执行参考）

1. **纯净数据单测**：
   - 验证部位软偏向分布统计合理且不完全锁死（例如 100 次样本中武器/护甲/挂坠各自偏向主轴占比显著大于其他项，但存在合法跨界样本）；
   - 验证三维跷跷板合模预算守恒、重铸对比取消不扣错状态/确认替换无损退回宝珠；
   - 验证 `20 个技能 × Lv1~Max` 与宝珠叠加汇总去重编译进 `triggers.js`、溢出上限截断、大孔插小珠校验、拆装确认与第 4 槽 `gem` 完全隔离不掺和；
   - 验证 `startingShield` 经 `applyEquipment` 正确进入 `combat` 并在开战首帧化为护盾，且不破坏原伤害预演协议。
2. **UI 与流程检查**：
   - 凝聚页与所有 `creation` AI 接口及设置入口彻底清理干净；
   - 铁匠铺确认只有「升级 / 重铸（含对比预览与退珠） / 出售」三项核心流程；
   - 宝珠转移或摘下均有明确二次确认提示；
   - 新手教学已更新为兑换、装备与铁匠铺引导，且无 AI 阻塞弹窗。
3. **验收指令**：
   - 修改完成后按 `AGENTS.md` 将本轮关联 scope 写入 `万象酒馆-Demo/tools/testing/checklist.json`（如 `quality`、`core`、`equipment`、`shop-workspace`、`preparation`、`onboarding`、`settings`、`ai`、`anti-route` 等相关有效项），使用 `node tools/test.mjs` 执行集中验收。
