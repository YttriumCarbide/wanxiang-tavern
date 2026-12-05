export const PROLOGUE_GOLD_REWARD = 30;

export const PROLOGUE_ENCOUNTERS = Object.freeze([
  Object.freeze({
    id: 'prologue-0',
    name: '序章 · 晴风旷野',
    map: 'wilderness',
    arena: 'wilderness',
    boss: false,
    elite: false,
    enemyIds: ['reliclightSparkDrone'],
  }),
  Object.freeze({
    id: 'prologue-1',
    name: '序章 · 遗光群袭',
    map: 'wilderness',
    arena: 'wilderness',
    boss: false,
    elite: true,
    enemyIds: ['reliclightAegisPawn', 'reliclightChimeMoth'],
  }),
]);
