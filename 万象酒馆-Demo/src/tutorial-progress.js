import { TUTORIAL_TARGETS } from './content/mill-encounters.js';
import { FINAL_ENCOUNTER } from './content/journey-rules.js';

export function tutorialTasks(campaign) {
  return (campaign.tasks ||= {});
}

/** Inspect only engine events; tutorial gates never recompute damage or resource gains. */
export function demonstrated(result, name) {
  const events = result.events || [];
  if (name === 'opening') return events.some((event) => ['hero', 'item'].includes(event.type));
  if (name === 'dodge')
    return events.some(
      (event, index) =>
        event.type === 'swap' &&
        !event.targets.some(Boolean) &&
        events.slice(index + 1).some((later) => later.type === 'enemy' && !later.targets.length),
    );
  if (name === 'vulnerable')
    return events.some(
      (event) =>
        event.type === 'hero' &&
        event.targets.includes(TUTORIAL_TARGETS.vulnerable) &&
        event.after.units[TUTORIAL_TARGETS.vulnerable]?.buffs.vulnerable &&
        event.logs.some((line) => line.includes('→') && line.includes('伤害')),
    );
  if (name === 'slow')
    return events.some((event, index) => {
      if (event.type !== 'item' || event.skill !== 'slow-potion') return false;
      const target = event.targets.find((id) => id === TUTORIAL_TARGETS.slow) || event.targets[0];
      return (
        target &&
        event.after.units[target]?.buffs.slow >= 1 &&
        !events
          .slice(0, index)
          .some((earlier) => earlier.type === 'enemy' && earlier.actor === target) &&
        events.slice(index + 1).some((later) => later.type === 'enemy' && later.actor === target)
      );
    });
  if (name === 'mana')
    return events.some(
      (event) =>
        event.type === 'item' &&
        event.skill === 'mana-potion' &&
        event.logs.some((line) => /回复[1-9]\d*法力/u.test(line)),
    );
  if (name === 'armour')
    return events.some(
      (event, index) =>
        event.type === 'enemy' &&
        event.actor === TUTORIAL_TARGETS.armour &&
        event.after.units[event.actor]?.block >
          (index ? events[index - 1].after.units[event.actor]?.block || 0 : 0),
    );
  return false;
}

export function prologueCommitIssue(campaign, stageIndex, state, forecast) {
  if (!campaign) return '';
  const tasks = tutorialTasks(campaign);
  const victory = state.enemyIds.every((id) => forecast.final.units[id].hp <= 0);
  if (stageIndex === 0) {
    if (state.phase === 'opening' && !demonstrated(forecast, 'opening'))
      return '先在◇先手格编排并执行一次行动。';
    if (state.phase !== 'opening') {
      if (!tasks.intent) return '先点击敌方时间格，查看敌人的意图。';
      if (!tasks.dodge && !demonstrated(forecast, 'dodge'))
        return '请在敌人行动前移到空位，让攻击落空后再结算。';
    }
    if (victory && !(tasks.intent && (tasks.dodge || demonstrated(forecast, 'dodge'))))
      return '先完成查看意图和换位躲避的教学。';
    return '';
  }
  if (stageIndex === 1) {
    if (!tasks.crossfire) return '先点击上方敌人或敌方时间格，在回合开始前看清所有敌人的意图。';
    if (
      state.phase !== 'opening' &&
      state.enemyIds.some((id) => state.units[id]?.hp > 0) &&
      !tasks.slow &&
      !demonstrated(forecast, 'slow')
    )
      return '打开背包，选择迟缓药水并点选一名尚未行动的遗光机械，排在它行动之前，再确认结算。';
  }
  return '';
}

export function tutorialCommitIssue(library, state, forecast) {
  const campaign = library.campaign;
  if (!campaign || campaign.completed) return '';
  const tasks = tutorialTasks(campaign);
  const index = state.encounter;
  const victory = state.enemyIds.every((id) => forecast.final.units[id].hp <= 0);
  if (index === 0 && state.phase === 'opening' && !demonstrated(forecast, 'opening'))
    return '先在◇先手格编排并执行一次行动。';
  if (index === 0 && state.phase !== 'opening') {
    if (!tasks.intent) return '先点击敌方时间格，查看敌人的意图。';
    if (!tasks.dodge && !demonstrated(forecast, 'dodge'))
      return '请在敌人行动前移到空位，让攻击落空后再结算。';
  }
  if (index === 0 && victory && !(tasks.intent && (tasks.dodge || demonstrated(forecast, 'dodge'))))
    return '先完成查看意图和换位躲避的教学。';
  if (
    index === (campaign.adventureTutorial ? 2 : 1) &&
    !tasks.vulnerable &&
    (state.phase !== 'opening' || victory) &&
    !demonstrated(forecast, 'vulnerable')
  )
    return '先用一次伤害攻击命中带有易伤的伤人荨麻，观察增伤。';
  if (index === 2 && !tasks.slow && (!campaign.adventureTutorial || tasks.vulnerable)) {
    if (state.phase === 'opening' && forecast.events.some((event) => event.skill === 'slow-potion'))
      return '先结算先手，迟缓药水请在正式回合、巨型田鼠行动之前使用。';
    if ((state.phase !== 'opening' || victory) && !demonstrated(forecast, 'slow'))
      return '打开背包，选择迟缓药水并点选巨型田鼠，排在它行动之前，再确认结算。';
  }
  if (index === 3 && !tasks.crossfire && state.phase !== 'opening')
    return '先点敌方时间格，一起查看两名敌人的意图。';
  if (
    campaign.adventureTutorial &&
    index === 2 &&
    tasks.slow &&
    !tasks.crossfire &&
    state.phase !== 'opening'
  )
    return '先点敌方时间格，一起查看两名敌人的意图。';
  if (
    campaign.adventureTutorial &&
    index === 2 &&
    victory &&
    !(tasks.vulnerable && tasks.slow && tasks.crossfire)
  )
    return '先完成易伤、迟缓药水和查看两名敌人意图的教学，再完成精英战。';
  if (
    index === FINAL_ENCOUNTER &&
    !tasks.mana &&
    forecast.events.some((event) => event.skill === 'mana-potion') &&
    !demonstrated(forecast, 'mana')
  )
    return '魔力药水需要实际回复法力。先施法消耗法力，再安排药水。';
  if (index === FINAL_ENCOUNTER && victory) {
    if (!tasks.mana && !demonstrated(forecast, 'mana'))
      return '先使用魔力药水，为一名队友实际回复法力，再完成最终战。';
    if (!tasks.armour && !demonstrated(forecast, 'armour'))
      return '先观察一次田鼠头鼠行动后的护盾，再完成最终战。';
  }
  return '';
}

export function recordTutorialResult(campaign, opening, result) {
  const tasks = tutorialTasks(campaign);
  for (const name of ['dodge', 'vulnerable', 'slow', 'mana', 'armour'])
    if (demonstrated(result, name)) tasks[name] = true;
  if (opening && demonstrated(result, 'opening')) tasks.opening = true;
}
