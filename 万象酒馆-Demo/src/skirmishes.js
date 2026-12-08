/** Fire-Emblem-style wild skirmish pools, 3x3 tier/wave encounters, and known-route tracking. */
import { DEFINITIONS } from './data.js';
import { INGREDIENTS } from './content/dining.js';
import { rollGemDrop } from './content/gems.js';
import { IMPERIAL_CROSSROADS } from './content/imperial-network.js';
import { claimBattleRewards } from './rewards.js';

export const SKIRMISH_SAFE_HUBS = Object.freeze(['outskirts', 'road-capital', 'eternal-city']);

export const SKIRMISH_TIERS = Object.freeze(['normal', 'elite', 'boss']);
export const SKIRMISH_WAVE_COUNTS = Object.freeze([1, 2, 3]);

export const SKIRMISH_REWARD_PROFILES = Object.freeze({
  'normal:1': Object.freeze({
    goldBase: 24,
    equipmentVouchers: 1,
    ingredients: 1,
    gemChance: 0.04,
  }),
  'normal:2': Object.freeze({
    goldBase: 36,
    equipmentVouchers: 1,
    ingredients: 2,
    gemChance: 0.07,
  }),
  'normal:3': Object.freeze({
    goldBase: 50,
    equipmentVouchers: 2,
    ingredients: 2,
    gemChance: 0.1,
  }),
  'elite:1': Object.freeze({
    goldBase: 42,
    equipmentVouchers: 2,
    ingredients: 2,
    gemChance: 0.09,
  }),
  'elite:2': Object.freeze({
    goldBase: 62,
    equipmentVouchers: 2,
    ingredients: 3,
    gemChance: 0.13,
  }),
  'elite:3': Object.freeze({
    goldBase: 84,
    equipmentVouchers: 3,
    ingredients: 3,
    gemChance: 0.18,
  }),
  'boss:1': Object.freeze({
    goldBase: 68,
    equipmentVouchers: 2,
    ingredients: 3,
    gemChance: 0.15,
  }),
  'boss:2': Object.freeze({
    goldBase: 96,
    equipmentVouchers: 3,
    ingredients: 4,
    gemChance: 0.22,
  }),
  'boss:3': Object.freeze({
    goldBase: 128,
    equipmentVouchers: 4,
    ingredients: 5,
    gemChance: 0.3,
  }),
});

export const SKIRMISH_ELIGIBLE_NODES = Object.freeze([
  ...IMPERIAL_CROSSROADS.map((node) => node.id),
  'road-bridge',
  'road-reeds',
  'eternal-road-orchard',
  'eternal-road-mill',
  'eternal-road-checkpoint',
  'ainoblin',
]);

export const SKIRMISH_ECOLOGIES = Object.freeze({
  plains: Object.freeze({
    label: '草原哨路巡逻队',
    arena: 'wilderness',
    mobs: [
      'mossSlime',
      'sprout',
      'pebble',
      'hound',
      'patrolHound',
      'greyProwler',
      'facetSkitter',
      'trailArbalist',
      'banditCutthroat',
      'banditPoacher',
      'goblinScavenger',
      'goblinSlinger',
    ],
    elites: [
      'warden',
      'corridorGuard',
      'hollowSentry',
      'oathlessDuelist',
      'banditExecutioner',
      'goblinWolfRider',
    ],
    bosses: ['ruinsGate', 'mossGulon', 'manyShellBeast', 'banditSyndicateKing', 'goblinKingGorg'],
    ingredients: ['flour', 'butter', 'herb', 'honey', 'tomato', 'egg', 'pork'],
  }),
  ruins: Object.freeze({
    label: '古迹游荡魔物群',
    arena: 'ruins',
    mobs: [
      'stoneBallista',
      'viperShadow',
      'raptorStorm',
      'stoneBeetle',
      'brassSeeker',
      'tombBeetle',
      'cultistSpecter',
      'blackOoze',
      'voidParasite',
      'erosionCrawler',
      'erosionSpitter',
      'erosionHound',
      'erosionSapper',
      'erosionStalker',
      'erosionWeaver',
    ],
    elites: [
      'shadowStalker',
      'ruinsMudGolem',
      'tombWarden',
      'warden',
      'erosionJuggernaut',
      'erosionVanguard',
      'erosionCrystallizer',
      'erosionRavager',
    ],
    bosses: [
      'ruinsGate',
      'chasmBeast',
      'brassColossus',
      'cinderPriest',
      'bossGate',
      'erosionRiftTyrant',
      'erosionCrystalColossus',
      'erosionAbyssHerald',
    ],
    ingredients: ['mushroom', 'garlic', 'cheese', 'amber-root', 'frost-oyster', 'wine'],
  }),
  forest: Object.freeze({
    label: '深林异动妖植群',
    arena: 'forest',
    mobs: [
      'livingVine',
      'moonMoth',
      'bogLeech',
      'fogSpore',
      'moonWorker',
      'honeyLarva',
      'scaleWarrior',
      'scaleArcher',
      'twistedSapling',
      'barkAcolyte',
      'moonTendril',
      'goblinScavenger',
      'goblinShaman',
      'banditPoacher',
    ],
    elites: [
      'bogDrifter',
      'hiveGuard',
      'scaleShield',
      'rootHauler',
      'rootSentry',
      'goblinWolfRider',
    ],
    bosses: [
      'mossGulon',
      'bogElemental',
      'scaleCaptain',
      'maskedForester',
      'bossBloom',
      'goblinKingGorg',
    ],
    ingredients: ['mushroom', 'berry', 'honey', 'milk', 'chicken', 'fir-shoot', 'ruby-berry'],
  }),
  highland: Object.freeze({
    label: '北境矿道警戒群',
    arena: 'frost',
    mobs: [
      'rustMiner',
      'drillWorm',
      'railSpider',
      'greyStinger',
      'dustHexer',
      'veilMender',
      'banditBruiser',
      'banditAlchemist',
      'goblinSapper',
      'erosionWing',
    ],
    elites: [
      'frostBorer',
      'hollowSentry',
      'crystalBeetle',
      'banditExecutioner',
      'erosionJuggernaut',
    ],
    bosses: [
      'frostCrusher',
      'drillMatriarch',
      'crystalDevourer',
      'repairOverseer',
      'settlementLeader',
      'unmooredJudge',
      'banditSyndicateKing',
    ],
    ingredients: ['potato', 'beef', 'onion', 'chili', 'cheese', 'game-bird', 'wine'],
  }),
  coast: Object.freeze({
    label: '东境荒潮异兽群',
    arena: 'tide',
    mobs: [
      'cinderImp',
      'tideJelly',
      'hexer',
      'riftMote',
      'shellGatherer',
      'brassSeeker',
      'erosionCrawler',
      'erosionSpitter',
      'erosionWing',
      'erosionSapper',
      'erosionStalker',
      'erosionWeaver',
    ],
    elites: [
      'crystalBeetle',
      'hollowSentry',
      'oathlessDuelist',
      'tombWarden',
      'erosionJuggernaut',
      'erosionVanguard',
      'erosionCrystallizer',
      'erosionRavager',
    ],
    bosses: [
      'bossTide',
      'returningCore',
      'unmooredJudge',
      'manyShellBeast',
      'brassColossus',
      'erosionRiftTyrant',
      'erosionCrystalColossus',
      'erosionAbyssHerald',
    ],
    ingredients: ['fish', 'honey-kelp', 'mint-leaf', 'salt', 'silverfin', 'moonflower'],
  }),
  reliclight: Object.freeze({
    label: '遗光机械巡游阵',
    arena: 'wilderness',
    mobs: [
      'reliclightSparkDrone',
      'reliclightLanternHound',
      'reliclightClockSpider',
      'reliclightAegisPawn',
      'reliclightPrismTurret',
      'reliclightChimeMoth',
      'reliclightScribeAutomaton',
      'reliclightHalberdSentry',
      'reliclightCenserFloater',
      'reliclightBladeDancer',
      'reliclightRepairBeetle',
    ],
    elites: [
      'reliclightCoronaKnight',
      'reliclightAstrolabeMage',
      'reliclightBastionWalker',
      'reliclightBellWarden',
    ],
    bosses: ['reliclightSolarValkyrie', 'reliclightGrandOrrery', 'reliclightSovereignAutomaton'],
    ingredients: ['flour', 'herb', 'honey', 'salt', 'cheese', 'amber-root'],
  }),
  mistgrave: Object.freeze({
    label: '暮雾墓镇亡灵游荡群',
    arena: 'mistgrave-town',
    mobs: [
      'graveLanternWisp',
      'graveBellShade',
      'graveCoffinCrawler',
      'graveGallowsCrow',
      'graveHearthPoltergeist',
      'graveBurialHound',
      'graveMourningBride',
      'graveDrownedCaretaker',
      'graveTombScribe',
      'graveGraveyardMoth',
      'gravePaleMourner',
    ],
    elites: [
      'graveGhoulPatriarch',
      'graveWraithMarshal',
      'graveCryptBehemoth',
      'graveShroudCaller',
    ],
    bosses: [
      'graveUndertakerAbomination',
      'graveWhiteCoffin',
      'graveBellMatron',
      'graveCorruptedKeeper',
    ],
    ingredients: ['mushroom', 'garlic', 'wine', 'frost-oyster', 'stargrain'],
  }),
  dragonhuskSanctum: Object.freeze({
    label: '赤曜龙蜕圣堂构装群',
    arena: 'dragonhusk-sanctum',
    mobs: [
      'shedChapelServo',
      'shedRuneMoth',
      'shedReliquaryCrab',
      'shedVotiveHound',
      'shedCandleDrone',
      'shedScriptureTurret',
      'shedAegisPawn',
      'shedCantor',
      'shedGearDeacon',
      'shedHaloSentry',
      'shedBellMechanist',
    ],
    elites: ['shedAshenSexton', 'shedCrimsonAuditor', 'shedReliquaryBishop', 'shedDragonLector'],
    bosses: ['shedSanctumLancer', 'shedVotiveColossus', 'shedChoirArchon', 'shedPrismaticCube'],
    ingredients: ['honey', 'salt', 'game-bird', 'ruby-berry', 'amber-root'],
  }),
  dragonhuskLaboratory: Object.freeze({
    label: '龙蜕废弃研究所鳞化样本群',
    arena: 'dragonhusk-laboratory',
    mobs: [
      'huskShedling',
      'huskScaleDrudge',
      'huskClawTechnician',
      'huskVialSpitter',
      'huskWingRover',
      'huskFossilStalker',
      'huskToxinCenser',
      'huskRivetDevourer',
      'huskBloodArchivist',
      'huskNestWarden',
      'huskPitRunner',
    ],
    elites: ['huskSpecimenAlpha', 'huskScaleCaptain', 'huskWyrmHandler', 'huskChimeraSenior'],
    bosses: ['huskLimbSculptor', 'huskPaleHydra', 'huskThroneReclaimer', 'huskProfessor'],
    ingredients: ['game-bird', 'chili', 'salt', 'garlic', 'amber-root'],
  }),
  erosion: Object.freeze({
    label: '矿洞裂隙蚀鳞群',
    arena: 'ruins',
    mobs: [
      'erosionCrawler',
      'erosionSpitter',
      'erosionHound',
      'erosionWing',
      'erosionSapper',
      'erosionStalker',
      'erosionWeaver',
    ],
    elites: ['erosionJuggernaut', 'erosionVanguard', 'erosionCrystallizer', 'erosionRavager'],
    bosses: [
      'erosionAlphaHound',
      'erosionBroodScorpion',
      'erosionRiftTyrant',
      'erosionCrystalColossus',
      'erosionAbyssHerald',
    ],
    ingredients: ['mushroom', 'amber-root', 'chili', 'game-bird', 'garlic'],
  }),
});

const ECOLOGIES = SKIRMISH_ECOLOGIES;

const NODE_ECOLOGY_MAP = Object.freeze({
  'cross-meadow': { ecology: 'plains', level: 5 },
  'road-bridge': { ecology: 'plains', level: 3 },
  'road-reeds': { ecology: 'plains', level: 2 },
  'cross-downs': { ecology: 'plains', level: 9 },
  'eternal-road-orchard': { ecology: 'plains', level: 2 },
  'eternal-road-mill': { ecology: 'forest', level: 3 },
  'eternal-road-checkpoint': { ecology: 'ruins', level: 4 },
  mill: { ecology: 'plains', level: 2 },
  ruins: { ecology: 'ruins', level: 22 },
  'cross-pines': { ecology: 'forest', level: 12 },
  forest: { ecology: 'forest', level: 14 },
  'cross-ridge': { ecology: 'highland', level: 17 },
  frost: { ecology: 'highland', level: 19 },
  ainoblin: { ecology: 'highland', level: 18 },
  'cross-orchard': { ecology: 'coast', level: 18 },
  'cross-aqueduct': { ecology: 'coast', level: 22 },
  forge: { ecology: 'coast', level: 24 },
  'cross-causeway': { ecology: 'coast', level: 26 },
  'mistgrave-town': { ecology: 'mistgrave', level: 13 },
  'dragonhusk-sanctum': { ecology: 'dragonhuskSanctum', level: 21 },
  'dragonhusk-laboratory': { ecology: 'dragonhuskLaboratory', level: 23 },
  tide: { ecology: 'coast', level: 29 },
  'moss-hollow': { ecology: 'plains', level: 3 },
  'border-watch': { ecology: 'ruins', level: 7 },
  'whisper-grove': { ecology: 'forest', level: 11 },
  'silver-cistern': { ecology: 'highland', level: 16 },
  'ash-foundry': { ecology: 'coast', level: 22 },
  'astral-sanctum': { ecology: 'coast', level: 27 },
  'graystone-quarry': { ecology: 'erosion', level: 5 },
});

function hashSeed(input) {
  let hash = 2166136261;
  for (const ch of String(input || 'skirmish')) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function validEnemy(id) {
  return Boolean(DEFINITIONS[id]);
}

export const isReliclightEnemy = (id) => /^reliclight/u.test(String(id || ''));

export const isErosionEnemy = (id) =>
  /^erosion/u.test(String(id || '')) || id === 'darkscaleWarlord';

const normalizedTier = (value) => (SKIRMISH_TIERS.includes(value) ? value : 'elite');
const normalizedWaveCount = (value) => (SKIRMISH_WAVE_COUNTS.includes(value) ? value : 3);

function rangeSample(seed, minimum, maximum, integer = false) {
  const ratio = hashSeed(seed) / 0xffffffff;
  const value = minimum + (maximum - minimum) * ratio;
  return integer ? Math.round(value) : Math.round(value * 100) / 100;
}

function normalizeSkirmishMobs(enemyIds, seed) {
  return Object.fromEntries(
    [...new Set(enemyIds)]
      .map((id) => {
        const definition = DEFINITIONS[id];
        if (!definition || definition.elite || definition.boss) return null;

        const strongestMove = Math.max(
          1,
          ...(definition.intents || []).map((move) => {
            const targetCount = move.slots?.length || (move.adjacent ? 2 : 1);
            const damage = (move.effects || []).reduce((total, effect) => {
              if (effect.type === 'damage') return total + effect.value;
              if (effect.type === 'buff' && ['poison', 'bleed'].includes(effect.buff))
                return total + effect.value;
              return total;
            }, 0);
            return damage * targetCount;
          }),
        );
        const profile =
          strongestMove <= 8
            ? { hp: [25, 31], actionBudget: [7, 9], growthRate: [0.88, 0.96] }
            : strongestMove <= 16
              ? { hp: [36, 44], actionBudget: [10, 12], growthRate: [0.97, 1.04] }
              : { hp: [48, 56], actionBudget: [13, 15], growthRate: [1.05, 1.12] };
        const sampleKey = `${seed}:${id}`;
        const hp = rangeSample(`${sampleKey}:hp`, ...profile.hp, true);
        const actionBudget = rangeSample(`${sampleKey}:action`, ...profile.actionBudget, true);
        const growthRate = rangeSample(`${sampleKey}:growth`, ...profile.growthRate);
        const scale = Math.min(1, actionBudget / strongestMove);
        const intents = (definition.intents || []).map((move) => ({
          ...move,
          effects: (move.effects || []).map((effect) => {
            const scalesWithDamage =
              effect.type === 'damage' ||
              (effect.type === 'buff' && ['poison', 'bleed'].includes(effect.buff));
            return scalesWithDamage
              ? { ...effect, value: Math.max(1, Math.round(effect.value * scale)) }
              : effect;
          }),
          ...(move.selfShield
            ? { selfShield: Math.max(1, Math.round(move.selfShield * scale)) }
            : {}),
          ...(move.selfHeal ? { selfHeal: Math.max(1, Math.round(move.selfHeal * scale)) } : {}),
        }));

        return [
          id,
          {
            ...definition,
            hp,
            skirmishGrowthRate: growthRate,
            intents,
          },
        ];
      })
      .filter(Boolean),
  );
}

function compatibleEnemyPool(list, ecologyKey) {
  const reliclight = ecologyKey === 'reliclight';
  return list.filter(
    (id) => validEnemy(id) && (reliclight ? !isErosionEnemy(id) : !isReliclightEnemy(id)),
  );
}

function pickFrom(list, seed, offset = 0, ecologyKey = 'plains') {
  const valid = compatibleEnemyPool(list, ecologyKey);
  if (!valid.length) return ecologyKey === 'reliclight' ? 'reliclightSparkDrone' : 'mossSlime';
  return valid[hashSeed(`${seed}:${offset}`) % valid.length];
}

function skirmishLabel(ecology, tier, waveCount) {
  const tierName = tier === 'boss' ? '首领遭遇' : tier === 'elite' ? '精锐游击' : '巡逻哨';
  return `${ecology.label} · ${tierName}（${waveCount}波）`;
}

function buildWaveEnemies({ tier, waveIndex, waveCount, ecology, ecologyKey, seed, level }) {
  const isFinal = waveIndex === waveCount - 1;
  const pick = (pool, offset) => pickFrom(pool, seed, offset, ecologyKey);
  const pickMob = (offset) =>
    pickFrom(
      ecology.mobs.filter((id) => !DEFINITIONS[id]?.elite && !DEFINITIONS[id]?.boss),
      seed,
      offset,
      ecologyKey,
    );

  if (tier === 'boss' && isFinal) {
    const flank = waveCount === 1 || level >= 6 ? [pick(ecology.elites, 32)] : [pickMob(33)];
    return [pick(ecology.bosses, 31 + waveIndex), ...flank];
  }
  if (tier === 'boss') {
    if (waveCount === 3 && waveIndex === 0) {
      return [pickMob(11), pickMob(12), pickMob(13)];
    }
    return [pick(ecology.elites, 21), pickMob(22), pickMob(23)];
  }
  if (tier === 'elite') {
    if (waveCount === 1) {
      return [pick(ecology.elites, 11), pick(ecology.elites, 12), pickMob(13)];
    }
    if (waveIndex === 0) {
      return [pick(ecology.elites, 11), pickMob(12), pickMob(13)];
    }
    if (isFinal && waveCount === 3) {
      return [pick(ecology.elites, 31), pick(ecology.elites, 32), pick(ecology.elites, 33)];
    }
    return [
      pick(ecology.elites, 21 + waveIndex),
      pick(ecology.elites, 22 + waveIndex),
      pickMob(23 + waveIndex),
    ];
  }
  if (waveIndex === 0) {
    return [pickMob(11), pickMob(12)];
  }
  return [pickMob(21 + waveIndex * 3), pickMob(22 + waveIndex * 3), pickMob(23 + waveIndex * 3)];
}

export function edgeExploreKey(a, b) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export function routeExploreKey(from, to) {
  return `${from}->${to}`;
}

export function restoreOverlandExploration(value) {
  const routes = Array.isArray(value?.routes)
    ? [
        ...new Set(value.routes.filter((item) => typeof item === 'string' && item.includes('->'))),
      ].slice(-200)
    : [];
  const legs = Array.isArray(value?.legs)
    ? [
        ...new Set(value.legs.filter((item) => typeof item === 'string' && item.includes(':'))),
      ].slice(-200)
    : [];
  return { routes, legs };
}

export function isOverlandRouteKnown(library, from, to) {
  if (!from || !to) return false;
  return Boolean(library?.overlandExploration?.routes?.includes(routeExploreKey(from, to)));
}

export function isAtlasLegKnown(library, a, b) {
  if (!a || !b) return false;
  return Boolean(library?.overlandExploration?.legs?.includes(edgeExploreKey(a, b)));
}

/** Record an overland plan as explored (full origin->destination route plus each road edge). */
export function markOverlandRouteExplored(library, planOrFrom, maybeTo) {
  if (!library) return;
  const plan =
    typeof planOrFrom === 'string' && typeof maybeTo === 'string'
      ? { from: planOrFrom, to: maybeTo, legs: [] }
      : planOrFrom;
  if (!plan?.from || !plan?.to) return;
  const store = (library.overlandExploration ||= { routes: [], legs: [] });
  const key = routeExploreKey(plan.from, plan.to);
  if (!store.routes.includes(key)) store.routes.push(key);
  for (const leg of plan.legs || []) {
    if (!leg?.from?.id || !leg?.to?.id) continue;
    const legKey = edgeExploreKey(leg.from.id, leg.to.id);
    if (!store.legs.includes(legKey)) store.legs.push(legKey);
  }
  store.routes = store.routes.slice(-200);
  store.legs = store.legs.slice(-200);
}

/** Spawn an immediate wild skirmish on an atlas stop for an accepted bounty. */
export function spawnBountySkirmish(library, bountyOrQuest) {
  const spawn = bountyOrQuest?.spawnSkirmish;
  const nodeId = spawn?.nodeId;
  if (!library || !nodeId || !SKIRMISH_ELIGIBLE_NODES.includes(nodeId)) return null;
  const state = (library.skirmishes = restoreSkirmishes(library.skirmishes));
  const meta = NODE_ECOLOGY_MAP[nodeId] || { ecology: 'plains', level: 3 };
  const ecologyKey = Object.hasOwn(ECOLOGIES, spawn.ecology) ? spawn.ecology : meta.ecology;
  const ecology = ECOLOGIES[ecologyKey];
  const tier = normalizedTier(spawn.tier);
  const waveCount = normalizedWaveCount(spawn.waveCount);
  const level = Number.isInteger(spawn.level) ? Math.min(99, Math.max(1, spawn.level)) : meta.level;
  const bountyId = bountyOrQuest.bountyId || bountyOrQuest.id || '';
  const created = {
    id: `bounty-skirmish-${bountyId || nodeId}`,
    nodeId,
    ecology: ecologyKey,
    label:
      typeof spawn.label === 'string' && spawn.label.trim()
        ? spawn.label.trim()
        : `${ecology.label} · 悬赏目标（${waveCount}波）`,
    tier,
    waveCount,
    level,
    ...(bountyId ? { bountyId } : {}),
    seed: hashSeed(`bounty:${bountyId}:${nodeId}`),
  };
  state.nodes[nodeId] = created;
  return created;
}

/** Refresh 4~5 Fire-Emblem-style wild skirmish markers inside 艾尔德兰帝国. */
export function refreshWorldSkirmishes(library, seedInput = Date.now()) {
  const prev = library?.skirmishes || {};
  const generation = (Number.isInteger(prev.generation) ? prev.generation : 0) + 1;
  const seed = `${seedInput}:gen-${generation}`;
  const count = 4 + (hashSeed(`${seed}:count`) % 2);
  const pool = [...SKIRMISH_ELIGIBLE_NODES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = hashSeed(`${seed}:shuffle:${i}`) % (i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked = pool.slice(0, count);
  const nodes = {};
  for (let i = 0; i < picked.length; i++) {
    const nodeId = picked[i];
    const meta = NODE_ECOLOGY_MAP[nodeId] || { ecology: 'plains', level: 3 };
    const reliclightRoll = hashSeed(`${seed}:${nodeId}:reliclight`) % 100;
    const ecologyKey = reliclightRoll < 24 ? 'reliclight' : meta.ecology;
    const ecology = ECOLOGIES[ecologyKey] || ECOLOGIES.plains;
    const tierRoll = hashSeed(`${seed}:${nodeId}:tier`) % 100;
    const tier = tierRoll < 18 ? 'boss' : tierRoll < 52 ? 'elite' : 'normal';
    const waveCount = 1 + (hashSeed(`${seed}:${nodeId}:waves`) % 3);
    const level = meta.level;
    nodes[nodeId] = {
      id: `skirmish-${generation}-${nodeId}`,
      nodeId,
      ecology: ecologyKey,
      label: skirmishLabel(ecology, tier, waveCount),
      tier,
      waveCount,
      level,
      seed: hashSeed(`${seed}:${nodeId}`),
    };
  }
  // Keep wild skirmish targets for active uncompleted bounties pinned on the atlas.
  const activeBounties = new Set(
    (library?.tavernQuests || [])
      .filter(
        (q) =>
          q?.type === 'bounty' &&
          q.status === 'active' &&
          !q.claimed &&
          !(q.objectives || []).every((o) => (o.current || 0) >= (o.target || 1)),
      )
      .map((q) => q.bountyId)
      .filter(Boolean),
  );
  for (const [nodeId, raw] of Object.entries(prev.nodes || {})) {
    if (
      raw?.bountyId &&
      activeBounties.has(raw.bountyId) &&
      SKIRMISH_ELIGIBLE_NODES.includes(nodeId)
    ) {
      nodes[nodeId] = { ...raw };
    }
  }
  const state = { version: 1, generation, nodes };
  if (library) library.skirmishes = state;
  return state;
}

export function restoreSkirmishes(value) {
  if (!value || typeof value !== 'object' || !value.nodes || typeof value.nodes !== 'object') {
    return { version: 1, generation: 0, nodes: {} };
  }
  const nodes = {};
  for (const [nodeId, raw] of Object.entries(value.nodes)) {
    if (!SKIRMISH_ELIGIBLE_NODES.includes(nodeId) || !raw || typeof raw !== 'object') continue;
    nodes[nodeId] = {
      id: typeof raw.id === 'string' ? raw.id.slice(0, 80) : `skirmish-${nodeId}`,
      nodeId,
      ecology: Object.hasOwn(ECOLOGIES, raw.ecology) ? raw.ecology : 'plains',
      label: typeof raw.label === 'string' ? raw.label.slice(0, 60) : '荒野遭遇战',
      tier: normalizedTier(raw.tier),
      waveCount: normalizedWaveCount(raw.waveCount),
      level: Number.isInteger(raw.level) ? Math.min(99, Math.max(1, raw.level)) : 2,
      ...(typeof raw.bountyId === 'string' && raw.bountyId
        ? { bountyId: raw.bountyId.slice(0, 80) }
        : {}),
      seed: Number(raw.seed) >>> 0,
    };
  }
  return {
    version: 1,
    generation: Number.isInteger(value.generation) ? Math.max(0, value.generation) : 0,
    nodes,
  };
}

export function clearWorldSkirmish(library, nodeId) {
  if (!library?.skirmishes?.nodes?.[nodeId]) return;
  delete library.skirmishes.nodes[nodeId];
}

/** Generate a tier- and wave-scaled pure-code battle plan (3x3 combinations) and loot table. */
export function buildSkirmishEncounterPlan(skirmish, fallbackLevel = 1) {
  const ecologyKey = Object.hasOwn(ECOLOGIES, skirmish?.ecology) ? skirmish.ecology : 'plains';
  const ecology = ECOLOGIES[ecologyKey];
  const arena = ecology.arena || 'forest';
  const seed = skirmish?.seed ?? 1;
  const level = Math.max(fallbackLevel, skirmish?.level || 2);
  const tier = normalizedTier(skirmish?.tier);
  const waveCount = normalizedWaveCount(skirmish?.waveCount);
  const waveTitles =
    waveCount === 1
      ? [tier === 'boss' ? '游荡首领' : tier === 'elite' ? '精锐强敌' : '前哨巡逻']
      : [
          '先遣遭遇',
          '中坚伏击',
          tier === 'boss' ? '游荡首领' : tier === 'elite' ? '精锐收尾' : '巡逻合围',
        ];

  const encounters = Array.from({ length: waveCount }, (_, waveIndex) => {
    const enemies = buildWaveEnemies({
      tier,
      waveIndex,
      waveCount,
      ecology,
      ecologyKey,
      seed,
      level,
    });
    return {
      name: waveTitles[waveIndex] || `第 ${waveIndex + 1} 波`,
      enemies,
      enemyDefinitions: normalizeSkirmishMobs(enemies, `${ecologyKey}:${seed}:${waveIndex}`),
      level,
      boss: tier === 'boss' && waveIndex === waveCount - 1,
      arena,
    };
  });

  const allEnemyIds = encounters.flatMap((wave) => wave.enemies);
  if (allEnemyIds.some(isReliclightEnemy) && allEnemyIds.some(isErosionEnemy)) {
    throw new Error('Reliclight and Erosion enemies cannot coexist in the same skirmish');
  }

  const profile = SKIRMISH_REWARD_PROFILES[`${tier}:${waveCount}`];
  const gold = profile.goldBase + level * 4;
  const ingredients = {};
  for (let i = 0; i < profile.ingredients; i++) {
    const candidate =
      ecology.ingredients[hashSeed(`${seed}:ing:${i}`) % ecology.ingredients.length];
    if (INGREDIENTS[candidate]) {
      ingredients[candidate] = (ingredients[candidate] || 0) + 1;
    }
  }
  const gem = rollGemDrop(`${skirmish?.id || seed}:reward`, profile.gemChance);

  return {
    id: skirmish?.id || `skirmish-${seed}`,
    nodeId: skirmish?.nodeId || 'cross-meadow',
    ecology: ecologyKey,
    arena,
    label: skirmish?.label || skirmishLabel(ecology, tier, waveCount),
    level,
    tier,
    waveCount,
    encounters,
    rewards: {
      summonContracts: 0,
      gold,
      ether: gold,
      equipmentVouchers: profile.equipmentVouchers,
      ingredients,
      gems: gem ? [{ gemId: gem.id, instanceId: `gem-${skirmish?.id || seed}` }] : [],
    },
  };
}

/** Claim 1~3-wave skirmish rewards (gold, ether, equipment vouchers, ingredients, optional gem) and clear node. */
export function settleSkirmishVictory(library, plan) {
  if (!library || !plan?.rewards) return { claimed: false };
  const claimId = `skirmish:${plan.id}`;
  const rewards = { ...plan.rewards, ether: plan.rewards.gold || 0 };
  const claimed = claimBattleRewards(library, claimId, {
    summonContracts: rewards.summonContracts || 0,
    gold: rewards.gold || 0,
    ether: rewards.ether,
    equipmentVouchers: rewards.equipmentVouchers || 0,
    gems: rewards.gems || [],
  });
  if (claimed && plan.rewards.ingredients) {
    library.dining ||= { inventory: {}, active: null, tutorial: 'done' };
    library.dining.inventory ||= {};
    for (const [id, count] of Object.entries(plan.rewards.ingredients)) {
      if (!Object.hasOwn(INGREDIENTS, id) || count <= 0) continue;
      library.dining.inventory[id] = Math.min(9999, (library.dining.inventory[id] || 0) + count);
    }
  }
  clearWorldSkirmish(library, plan.nodeId);
  return { claimed, rewards };
}
