# 保留的建模工具

这些脚本原先混在旧版目录，已迁至此处。依赖Python和NumPy，根路径由脚本位置推导。

- `build_tavern.py`：酒馆体素源资产及可复用导出工具。
- `build_battlefield.py`：遗迹战场源模型，复用酒馆导出函数。
- `build_forest.py`：古林源模型，复用酒馆导出函数和遗迹卡牌。
- `build_realms.py`：霜晶矿窟、余烬铸坊、潮汐星殿、三只小怪与星潮Boss。
- `build_early_enemies.py`：生成早期六只普通敌人及两只早期首领的体素源JSON与GLB，模型同时导出到 `万象异境-体素模型/早期敌人/`、模型根目录和Demo的 `assets/`；随后在Demo目录运行 `node tools/build-enemy-portraits.mjs`生成统一等距体素卡面。
- `build_humanoid_enemies.py`：复用异境模型导出器，将人形敌人的共享体素数据导出为六套真实GLB。统一重建入口为在Demo目录执行 `node tools/build-humanoid-enemies.mjs`，此命令同时生成卡面、保留JSON源并调用该Python导出器，无需重建地图。
- `build_arena_qualifiers.py`：海选赛独立入口，新增10小怪、10精英、6首领和铁臂教头霸主。用 `.venv\Scripts\python.exe build_arena_qualifiers.py` 重建；`--verify-only` 检查现有产物，`--only <slug>` 限定单个模型。方块源和GLB保存在 `万象异境-体素模型/首都内部竞技场/海选赛/`，霸主另存 `霸主非体素模型/`。小怪22–58块、精英60–110块、首领112–210块；霸主是朴素低面数关节模型，动作沿用七段标准命名。名册由 `src/content/arena-qualifier-roster.json` 提供，图鉴独立登记，不写入战斗遭遇。
- `build_silver_crown_syndicate.py`：银冠黑市续集的独立入口。用 `.venv\Scripts\python.exe build_silver_crown_syndicate.py` 重建四只体素小怪、两只体素精英、白鸦公爵骨骼模型与七张 SVG 卡面。体素方块源保存在 `万象异境-体素模型/银冠黑市模型/`，霸主源模型保存在 `万象异境-体素模型/霸主非体素模型/`。`--verify-only` 校验现有导出，`--only <slug>` 限定为一只。
- `build_theme_arenas.py`：在原有五张战场后追加八张主题战场及对应微缩预览，复用`build_realms.py`导出器。
- `build_graystone_quarry.py`：灰岩旧采石场独立战斗盘与副本之门微缩预览双模型（非对称两翼与多模块组合远景）。
- `build_city_market.py`：灯影商街（城市街道商区）独立战斗盘与微缩预览双模型（非对称东西两翼商街与多模块组合外围建筑群）。
- `build_black_market.py`：暗巷黑市独立战斗盘与微缩预览双模型（非对称地下黑市拱廊、运河暗栈与拍卖台组合外围群）。
- `build_duel_and_exhibition.py`：决斗场和银盾镇展览馆的战斗场景与微缩模型，共四个 GLB，复用战斗卡牌锚点和现有体素导出器。
- `build_demo_floor.py`：从保留的两套源GLB生成Demo地板、装饰和固定基座。源GLB与此前的两个GLB备份经SHA-256比对一致，因此不再保留重复备份。
- `build_alchemical_puppet.mjs`：生成炼金傀偶的几何与动画。先在仓库根目录运行 `npm ci` 安装固定版本的 Three.js，再运行该脚本。纹理由 `texture_alchemical_puppet.py` 处理。
- `validate_*.py`：对应源资产的几何验证。

## 霸主动画导出注意事项

- 新增或改版霸主默认严格使用七段标准动作：`Idle`、`Charge_Up`、`Normal_Attack`、`Special_Attack`、`Special_Action`、`Talon_Rend`、`Break_Stagger`（其中开场／转阶段演出默认复用 `Special_Action`）。
- 禁止为每个意图名或入场单独复制同类换皮动作（如多余的 `Entrance` 或多套参数微调的同质扑咬／摆击轨），避免 GLB 膨胀与图鉴出现垃圾动作；同一形态的招式直接复用标准 4 个行动轨，并在游戏端 `archiveAnimationLabels` 写清中文对应关系。
- 仅当霸主机制确实存在完全不同的专属动作且代码已实际消费（如 `Bomb_Toss`）时，才允许超出七段标准；严禁导出战斗中永不触发的孤儿剪辑。

## 新模型接入与世界书同步

- 每次通过本目录脚本或 Blender 制作、导出新怪物/场景模型并接入 `万象酒馆-Demo/assets/` 时，**必须顺便更新对应的世界书条目**并运行 `node 万象酒馆-Demo/tools/build-builtin-world.mjs` 同步内置世界书。
- 普通小怪与换皮精英按种类合并压缩写入（十余字交代变体差异），Boss/霸主保留独立详写条目；具体规则见 `万象酒馆-Demo/新地图与新副本制作步骤.md` 与 `万象酒馆-Demo/世界书与世界观创作指引.md`。

只有修改模型时才运行生成和几何验证。生成脚本会覆盖对应输出，按酒馆、遗迹、古林、异境、主题战场、Demo地板的顺序使用；UI和普通玩法修改不执行这些脚本。

开发环境使用Python 3.12与本目录 `.venv`，依赖精确冻结在 `requirements-dev.txt`；安装命令为 `.venv\Scripts\python -m pip install -r requirements-dev.txt`。格式由Black统一，统一测试的 `--scope models` 不执行体素重建。
