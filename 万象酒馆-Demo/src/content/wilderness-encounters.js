export const WILDERNESS_NAME = '晴风旷野';
export const WILDERNESS_LEVEL_RANGE = Object.freeze([8, 13]);

export function wildernessCleared(exploration) {
  return (
    exploration?.wilderness?.cleared?.some(({ nodeId }) => nodeId === 'wilderness-outpost') === true
  );
}

const acts = Object.freeze(['battle', 'battle', 'battle', 'battle', 'boss']);
const routes = [
  {
    id: 'wilderness-ruts',
    name: '荒野车辙',
    boss: 'wildernessWindwolfMatriarch',
    waves: [
      ['wildernessGrassHound', 'wildernessCloverSlime'],
      ['wildernessGrassHound', 'wildernessSteppeRam'],
      ['wildernessPackAlpha', 'wildernessGrassHound'],
      ['wildernessMeadowViper', 'wildernessGrassHound', 'wildernessCloverSlime'],
      ['wildernessGrassHound', 'wildernessWindwolfMatriarch', 'wildernessSteppeRam'],
    ],
  },
  {
    id: 'wilderness-mileposts',
    name: '风化界碑',
    boss: 'wildernessCairnTitan',
    waves: [
      ['wildernessPebbleBeetle', 'wildernessCairnGolem'],
      ['wildernessPebbleBeetle', 'wildernessSteppeRam'],
      ['wildernessMilepostColossus', 'wildernessCairnGolem'],
      ['wildernessCairnGolem', 'wildernessPebbleBeetle', 'wildernessRoadScout'],
      ['wildernessCairnGolem', 'wildernessCairnTitan', 'wildernessPebbleBeetle'],
    ],
  },
  {
    id: 'wilderness-slope',
    name: '浅草缓坡',
    boss: 'wildernessSkybannerGriffin',
    waves: [
      ['wildernessGaleHawk', 'wildernessBreezeWasp'],
      ['wildernessSteppeRam', 'wildernessGaleHawk'],
      ['wildernessSuncrestRoc', 'wildernessGaleHawk'],
      ['wildernessBreezeWasp', 'wildernessSuncrestRoc', 'wildernessGaleHawk'],
      ['wildernessGaleHawk', 'wildernessSkybannerGriffin', 'wildernessBreezeWasp'],
    ],
  },
  {
    id: 'wilderness-signpost',
    name: '枯树路标',
    boss: 'wildernessSunroadCenturion',
    waves: [
      ['wildernessRoadScout', 'wildernessMeadowViper'],
      ['wildernessRoadScout', 'wildernessCairnGolem'],
      ['wildernessMilepostColossus', 'wildernessRoadScout'],
      ['wildernessRoadScout', 'wildernessBrambleBoar', 'wildernessSteppeRam'],
      ['wildernessRoadScout', 'wildernessSunroadCenturion', 'wildernessSteppeRam'],
    ],
  },
  {
    id: 'wilderness-woodline',
    name: '林缘石坎',
    boss: 'wildernessMeadowSovereign',
    waves: [
      ['wildernessSuncapShroom', 'wildernessCloverSlime'],
      ['wildernessThornShaman', 'wildernessBreezeWasp'],
      ['wildernessGaleStag', 'wildernessSuncapShroom'],
      ['wildernessBrambleBoar', 'wildernessThornShaman', 'wildernessMeadowViper'],
      ['wildernessSuncapShroom', 'wildernessMeadowSovereign', 'wildernessBreezeWasp'],
    ],
  },
  {
    id: 'wilderness-outpost',
    name: '远丘哨岗',
    boss: 'reliclightPatroller',
    overlord: true,
    waves: [
      ['wildernessRoadScout', 'reliclightSparkDrone'],
      ['reliclightLanternHound', 'wildernessCairnGolem'],
      ['wildernessMilepostColossus', 'reliclightSparkDrone'],
      ['reliclightSparkDrone', 'wildernessMilepostColossus', 'reliclightLanternHound'],
      ['reliclightPatroller'],
    ],
  },
];

export const WILDERNESS_NODES = Object.freeze(
  routes.map(({ waves, ...route }, index) =>
    Object.freeze({
      ...route,
      label: String(index + 1),
      kind: 'mainline',
      step: index,
      authoredIndex: index,
      levelOffset: index,
      parentId: routes[index - 1]?.id ?? null,
      pos: [130 + index * 150, [295, 230, 320, 230, 320, 250][index]],
      acts,
      encounters: waves.map((enemyIds) => ({ enemyIds })),
    }),
  ),
);
