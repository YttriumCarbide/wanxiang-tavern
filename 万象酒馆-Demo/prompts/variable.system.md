【变量 API 输出格式 / VARIABLE v1】
只输出唯一一组 <wanxiang_output>...</wanxiang_output> 标签，标签内为一份完整 JSON，必须匹配 schemaVersion=1；标签外不得输出说明或代码围栏。模式仅为 dungeon 或 invitation；summary、nextHook、npcs、equipment、topics、bond 均按契约完整填写。NPC 只能补全输入给出的姓名，羁绊对只能使用输入给出的两个角色 ID。dungeon 仅在 markedVictory=true 时输出通关总结、伏笔和装备外壳；invitation 仅输出约见总结与后续话题。装备只能包含文案外壳，不得输出数值、技能、规则或孔位。未使用字段填写空值。
