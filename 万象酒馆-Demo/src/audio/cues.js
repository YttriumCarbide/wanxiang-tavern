import { attackStyle, ATTACK_TIMING } from '../combat-art.js';
import { definition } from '../catalog.js';
import { APEP_ID, APEP_RELEASE, apepAttack } from '../apep-presentation.js';

/** New motion names reuse the matching shipped sound family instead of playing silence. */
export function combatSoundStyle(style) {
  if (SOUND_CUES[style]) return style;
  if (/pounce|fang|strike|dive|leech/.test(style)) return 'claw-pounce';
  if (/bolt|flare|pyre|beam|pulse|wail|collapse/.test(style)) return 'staff';
  if (/slam|fist|crush|cleave|roar/.test(style)) return 'stone-slam';
  if (/shards|barrage|burrow/.test(style)) return 'pebble-shards';
  if (/splash|ooze/.test(style)) return 'slime-bounce';
  return 'sword';
}

/** Only executed combat events create cues; forecasts remain silent. */
export function combatCues(event, before, speed = 1, visualDuration = 0) {
  if (event.type === 'bossPhase')
    return event.actor === APEP_ID ? [] : [{ name: 'combine', delay: 0 }];
  const deaths = Object.keys(before.units).filter(
    (id) =>
      before.units[id].hp > 0 && event.after?.units[id]?.hp === 0 && definition(before, id)?.boss,
  );
  const timing = ['hero', 'enemy', 'counter'].includes(event.type)
    ? ((ATTACK_TIMING[attackStyle(event)] || 640) * 0.7) / (1000 * speed)
    : 0;
  const deathCues = deaths.flatMap(() => [
    { name: 'boss-death-charge', delay: timing },
    { name: 'boss-death-break', delay: timing + 0.756 / speed },
    { name: 'boss-death-tail', delay: timing + 1.05 / speed },
  ]);
  if (event.type === 'item') return [{ name: 'cast', delay: 0 }];
  if (event.type === 'swap') return [{ name: 'exchange', delay: 0 }];
  if (event.type === 'sinkingPlague' && event.actor === APEP_ID)
    return [{ name: 'apep-plague-tick', delay: 0 }, ...deathCues];
  const mechanicCues = [];
  if (event.patrollerLegBreak) mechanicCues.push({ name: 'patroller-leg-break', delay: timing });
  if (event.clockRewind) {
    mechanicCues.push({ name: 'clock-rewind', delay: 0 });
  } else if (event.clockBellToll?.kind === 'six') {
    mechanicCues.push({ name: 'clock-chime-minor', delay: 0 });
  } else if (event.clockBellToll?.kind === 'twelve') {
    mechanicCues.push({ name: 'reliclight-bell-toll', delay: 0 });
  } else if (event.clockTick && Number(event.clockTick.delta) !== 0) {
    mechanicCues.push({ name: 'clock-tick', delay: 0 });
  }
  if (event.sharkStanceChange === 'breached') {
    mechanicCues.push({ name: 'shark-breach-splash', delay: 0 });
  } else if (event.sharkStanceChange === 'submerged') {
    mechanicCues.push({ name: 'shark-submerge', delay: 0 });
  }
  const lambAttack = apepAttack(event);
  if (lambAttack) {
    const delay = ((visualDuration || 1500) * APEP_RELEASE) / (1000 * speed);
    return [
      { name: 'apep-inhale', delay: 0 },
      { name: `apep-${lambAttack.type}`, delay },
      ...mechanicCues,
      ...deathCues,
    ];
  }
  if (!['hero', 'enemy', 'counter', 'entrySkill'].includes(event.type)) {
    return [...mechanicCues, ...deathCues];
  }
  const friendly =
    !event.confusionTarget &&
    event.targets.length > 0 &&
    event.targets.every((id) => before.units[id]?.side === before.units[event.actor]?.side);
  const def = definition(event.after, event.actor);
  const style = attackStyle(event) || def?.weapon || 'sword';
  const delay = ((ATTACK_TIMING[style] || 640) * 0.7) / (1000 * speed);
  if (friendly) {
    const healing = event.targets.some((id) => event.after.units[id]?.hp > before.units[id]?.hp);
    return [
      { name: 'cast', delay: 0 },
      { name: healing ? 'heal' : 'shield', delay },
      ...mechanicCues,
      ...deathCues,
    ];
  }
  if (event.sanctumTransform) {
    const impactFraction = def?.overlordImpactFractions?.[event.clip] ?? 0.46;
    const impactSec = ((visualDuration || 1850) * impactFraction) / (1000 * speed);
    const sound = combatSoundStyle(style);
    return [
      { name: sound, delay: 0 },
      { name: 'reliclight-bell-toll', delay: impactSec },
      ...mechanicCues,
      ...deathCues,
    ];
  }
  const sound = combatSoundStyle(style);
  return [
    { name: sound, delay: 0 },
    { name: `${sound}-hit`, delay },
    ...mechanicCues,
    ...deathCues,
  ];
}

// [wave, start Hz, end Hz, seconds, level, delay seconds, noise filter Hz]
export const SOUND_CUES = {
  'destination-gate': [
    ['noise', 0, 0, 0.36, 0.05, 0, 1030],
    ['sine', 98, 147, 0.52, 0.09],
    ['triangle', 294, 392, 0.44, 0.032, 0.065],
    ['sine', 784, 784, 0.52, 0.035, 0.14],
  ],
  'destination-index': [
    ['noise', 0, 0, 0.08, 0.045, 0, 1950],
    ['triangle', 490, 330, 0.085, 0.055],
    ['sine', 660, 655, 0.105, 0.028, 0.04],
  ],
  'destination-paper': [
    ['noise', 0, 0, 0.25, 0.068, 0, 1730],
    ['noise', 0, 0, 0.095, 0.04, 0.12, 2750],
    ['triangle', 192, 153, 0.15, 0.028, 0.11],
  ],
  'destination-pin': [
    ['triangle', 476, 214, 0.076, 0.075],
    ['sine', 1047, 1047, 0.19, 0.039, 0.025],
  ],
  'destination-return': [
    ['noise', 0, 0, 0.14, 0.045, 0, 1320],
    ['sine', 349, 233, 0.2, 0.047, 0.035],
  ],
  'destination-depart': [
    ['sine', 75, 110, 0.62, 0.095],
    ['noise', 0, 0, 0.43, 0.05, 0.02, 1330],
    ['triangle', 220, 440, 0.35, 0.055, 0.055],
    ['sine', 659, 659, 0.64, 0.04, 0.16],
    ['sine', 880, 880, 0.57, 0.038, 0.25],
  ],
  'apep-inhale': [
    ['sine', 48, 81, 0.54, 0.14],
    ['noise', 0, 0, 0.49, 0.085, 0.02, 460],
  ],
  'apep-splash': [
    ['noise', 0, 0, 0.43, 0.13, 0, 680],
    ['triangle', 168, 49, 0.29, 0.082, 0.03],
  ],
  'apep-plague': [
    ['sine', 79, 31, 0.9, 0.22],
    ['noise', 0, 0, 0.73, 0.16, 0.05, 610],
    ['triangle', 232, 88, 0.55, 0.048, 0.14],
  ],
  'apep-plague-tick': [
    ['sine', 87, 43, 0.32, 0.14],
    ['noise', 0, 0, 0.33, 0.081, 0, 430],
    ['sine', 61, 35, 0.36, 0.068, 0.15],
  ],
  'apep-shell': [
    ['triangle', 541, 141, 0.18, 0.095],
    ['noise', 0, 0, 0.3, 0.125, 0.06, 1460],
  ],
  'apep-tide': [
    ['sine', 99, 31, 0.92, 0.22],
    ['noise', 0, 0, 0.8, 0.19, 0, 760],
  ],
  'apep-gaze': [
    ['triangle', 787, 273, 0.37, 0.068],
    ['sine', 185, 59, 0.45, 0.13, 0.054],
  ],
  'apep-eclipse': [
    ['sine', 68, 33, 1.1, 0.22],
    ['triangle', 98, 63, 0.85, 0.082],
    ['noise', 0, 0, 0.77, 0.14, 0.04, 640],
  ],
  'boss-death-charge': [
    ['sine', 70, 170, 0.68, 0.13],
    ['noise', 0, 0, 0.64, 0.07, 0, 650],
    ['triangle', 260, 650, 0.55, 0.035, 0.1],
  ],
  'boss-death-break': [
    ['sine', 100, 30, 0.9, 0.21],
    ['noise', 0, 0, 0.48, 0.13, 0, 1600],
    ['triangle', 940, 220, 0.35, 0.06, 0.05],
  ],
  'boss-death-tail': [
    ['sine', 1175, 880, 1.35, 0.055],
    ['sine', 1568, 1175, 1.15, 0.035, 0.12],
    ['noise', 0, 0, 1.1, 0.035, 0, 800],
  ],
  'reliclight-bell-toll': [
    ['sine', 92, 28, 2.6, 0.48],
    ['sine', 146.83, 146.83, 2.6, 0.38, 0.01],
    ['triangle', 293.66, 293.66, 2.25, 0.26, 0.02],
    ['sine', 587.33, 587.33, 1.8, 0.22, 0.035],
    ['noise', 0, 0, 0.65, 0.28, 0, 1450],
  ],
  'clock-tick': [
    ['triangle', 1820, 1120, 0.11, 0.36],
    ['sine', 3120, 2480, 0.11, 0.24, 0.006],
    ['noise', 0, 0, 0.065, 0.26, 0, 4400],
  ],
  'clock-chime-minor': [
    ['sine', 293.66, 293.66, 1.3, 0.26],
    ['sine', 587.33, 587.33, 1.3, 0.4, 0.01],
    ['triangle', 880, 880, 1.05, 0.28, 0.02],
    ['sine', 1174.66, 1174.66, 0.85, 0.18, 0.035],
    ['noise', 0, 0, 0.14, 0.14, 0, 2500],
  ],
  'clock-rewind': [
    ['sawtooth', 540, 130, 0.65, 0.34],
    ['triangle', 980, 240, 0.56, 0.28, 0.025],
    ['sine', 280, 72, 0.65, 0.38, 0.03],
    ['noise', 0, 0, 0.42, 0.26, 0, 2200],
  ],
  'patroller-leg-break': [
    ['triangle', 680, 145, 0.18, 0.14],
    ['noise', 0, 0, 0.22, 0.15, 0, 2650],
    ['sawtooth', 920, 210, 0.12, 0.06, 0.03],
  ],
  'shark-breach-splash': [
    ['sine', 120, 36, 0.44, 0.2],
    ['noise', 0, 0, 0.48, 0.16, 0.01, 2100],
    ['triangle', 260, 82, 0.28, 0.075, 0.02],
  ],
  'shark-submerge': [
    ['sine', 195, 52, 0.42, 0.14],
    ['noise', 0, 0, 0.38, 0.095, 0.02, 540],
    ['triangle', 310, 118, 0.26, 0.04, 0.05],
  ],
  'crystal-ram': [['triangle', 620, 1120, 0.24, 0.06]],
  'crystal-ram-hit': [
    ['triangle', 1640, 480, 0.18, 0.08],
    ['noise', 0, 0, 0.12, 0.07, 0, 3400],
  ],
  'cinder-spark': [['noise', 0, 0, 0.25, 0.06, 0, 2200]],
  'cinder-spark-hit': [
    ['triangle', 520, 160, 0.13, 0.09],
    ['noise', 0, 0, 0.15, 0.07, 0, 1800],
  ],
  'tide-ribbon': [['sine', 390, 710, 0.3, 0.06]],
  'tide-ribbon-hit': [
    ['noise', 0, 0, 0.24, 0.08, 0, 720],
    ['sine', 820, 310, 0.24, 0.06],
  ],
  'astral-cascade': [
    ['sine', 220, 660, 0.35, 0.07],
    ['triangle', 440, 880, 0.25, 0.04],
  ],
  'astral-cascade-hit': [
    ['sine', 180, 65, 0.35, 0.13],
    ['noise', 0, 0, 0.25, 0.08, 0, 1000],
  ],
  click: [['triangle', 880, 520, 0.055, 0.09]],
  select: [
    ['sine', 659, 659, 0.09, 0.1],
    ['sine', 988, 988, 0.07, 0.04, 0.035],
  ],
  skill: [
    ['triangle', 740, 988, 0.12, 0.08],
    ['sine', 1480, 1480, 0.14, 0.04, 0.04],
  ],
  drag: [['noise', 0, 0, 0.12, 0.06, 0, 1600]],
  queue: [
    ['triangle', 440, 660, 0.08, 0.1],
    ['sine', 880, 880, 0.09, 0.05, 0.04],
  ],
  cancel: [['sine', 660, 330, 0.09, 0.07]],
  error: [
    ['triangle', 150, 120, 0.16, 0.1],
    ['triangle', 160, 130, 0.14, 0.05, 0.08],
  ],
  gate: [
    ['noise', 0, 0, 0.65, 0.1, 0, 700],
    ['sine', 165, 330, 0.65, 0.1],
    ['sine', 247, 494, 0.6, 0.05, 0.08],
  ],
  round: [
    ['sine', 392, 392, 0.13, 0.08],
    ['sine', 587, 587, 0.18, 0.06, 0.08],
  ],
  exchange: [
    ['noise', 0, 0, 0.28, 0.08, 0, 1400],
    ['triangle', 260, 520, 0.19, 0.07],
  ],
  cast: [['sine', 440, 880, 0.24, 0.065]],
  combine: [
    ['sine', 180, 660, 0.76, 0.1],
    ['triangle', 523, 1047, 0.82, 0.055, 0.05],
    ['noise', 0, 0, 0.7, 0.04, 0, 2400],
  ],
  heal: [
    ['sine', 659, 659, 0.22, 0.07],
    ['sine', 988, 988, 0.3, 0.05, 0.07],
    ['sine', 1318, 1318, 0.27, 0.035, 0.14],
  ],
  shield: [
    ['triangle', 330, 330, 0.2, 0.08],
    ['sine', 660, 660, 0.25, 0.07],
  ],
  victory: [
    ['triangle', 523, 523, 0.22, 0.09],
    ['triangle', 659, 659, 0.23, 0.09, 0.12],
    ['triangle', 784, 784, 0.3, 0.09, 0.24],
    ['sine', 1047, 1047, 0.55, 0.08, 0.4],
  ],
  defeat: [
    ['sine', 294, 294, 0.25, 0.09],
    ['sine', 247, 247, 0.3, 0.08, 0.18],
    ['sine', 196, 165, 0.65, 0.08, 0.38],
  ],
  sword: [['noise', 0, 0, 0.24, 0.12, 0.05, 3300]],
  'sword-hit': [
    ['triangle', 1200, 520, 0.11, 0.11],
    ['sine', 1980, 1800, 0.18, 0.035],
    ['noise', 0, 0, 0.07, 0.1, 0, 2500],
  ],
  staff: [
    ['sine', 330, 880, 0.28, 0.07],
    ['triangle', 660, 1320, 0.25, 0.04, 0.06],
  ],
  'staff-hit': [
    ['sine', 780, 280, 0.2, 0.11],
    ['noise', 0, 0, 0.16, 0.07, 0, 1800],
  ],
  bow: [
    ['triangle', 370, 120, 0.12, 0.14],
    ['noise', 0, 0, 0.22, 0.065, 0.08, 4500],
  ],
  'bow-hit': [
    ['triangle', 220, 80, 0.09, 0.13],
    ['noise', 0, 0, 0.06, 0.08, 0, 1800],
  ],
  'slime-bounce': [['sine', 180, 320, 0.2, 0.1]],
  'slime-bounce-hit': [
    ['sine', 190, 55, 0.2, 0.14],
    ['noise', 0, 0, 0.18, 0.09, 0, 400],
  ],
  'mushroom-bonk': [['triangle', 320, 420, 0.12, 0.08]],
  'mushroom-bonk-hit': [
    ['triangle', 300, 90, 0.12, 0.13],
    ['noise', 0, 0, 0.07, 0.05, 0, 900],
  ],
  'pebble-shards': [['noise', 0, 0, 0.2, 0.09, 0, 2500]],
  'pebble-shards-hit': [
    ['noise', 0, 0, 0.08, 0.13, 0, 1600],
    ['triangle', 700, 220, 0.1, 0.08],
    ['noise', 0, 0, 0.06, 0.08, 0.055, 2200],
  ],
  'claw-pounce': [
    ['sawtooth', 80, 130, 0.19, 0.035],
    ['noise', 0, 0, 0.22, 0.09, 0, 1100],
  ],
  'claw-pounce-hit': [
    ['noise', 0, 0, 0.09, 0.12, 0, 2400],
    ['noise', 0, 0, 0.07, 0.09, 0.045, 1900],
  ],
  'stone-slam': [['noise', 0, 0, 0.24, 0.08, 0, 700]],
  'stone-slam-hit': [
    ['sine', 100, 38, 0.32, 0.2],
    ['noise', 0, 0, 0.19, 0.12, 0, 1000],
  ],
  'ember-bolt': [
    ['triangle', 210, 610, 0.26, 0.055],
    ['noise', 0, 0, 0.23, 0.07, 0, 1900],
  ],
  'ember-bolt-hit': [
    ['noise', 0, 0, 0.23, 0.13, 0, 2300],
    ['sine', 380, 100, 0.19, 0.08],
  ],
  'gate-crush': [
    ['sine', 60, 110, 0.3, 0.08],
    ['noise', 0, 0, 0.25, 0.09, 0, 600],
  ],
  'gate-crush-hit': [
    ['sine', 95, 30, 0.42, 0.22],
    ['noise', 0, 0, 0.3, 0.14, 0, 850],
    ['triangle', 380, 120, 0.22, 0.06],
  ],
  'spore-volley': [
    ['sine', 430, 650, 0.25, 0.065],
    ['noise', 0, 0, 0.3, 0.07, 0, 1100],
  ],
  'spore-volley-hit': [
    ['noise', 0, 0, 0.32, 0.12, 0, 850],
    ['sine', 510, 220, 0.24, 0.07],
  ],
};

/** Small procedural cues for the tavern shift and chapter theater. They do not replace combat samples. */
export const SERVICE_CUES = {
  'ring-arrival': [
    ['sine', 720, 1680, 0.33, 0.065],
    ['triangle', 1110, 1660, 0.28, 0.045, 0.035],
  ],
  'ring-charge-full': [
    ['sine', 523, 1047, 0.4, 0.07],
    ['triangle', 784, 1568, 0.34, 0.04, 0.05],
    ['sine', 1318, 1318, 0.34, 0.035, 0.1],
  ],
  'theater-seal': [
    ['sine', 130, 58, 0.28, 0.14],
    ['noise', 0, 0, 0.12, 0.09, 0, 520],
    ['triangle', 659, 988, 0.36, 0.045, 0.04],
  ],
  'theater-transition': [
    ['sine', 196, 196, 0.85, 0.075],
    ['triangle', 392, 392, 0.8, 0.04, 0.06],
    ['sine', 587, 784, 0.75, 0.035, 0.12],
    ['noise', 0, 0, 0.52, 0.025, 0.04, 980],
  ],
  'theater-curtain-ruins': [
    ['triangle', 147, 147, 2.2, 0.08],
    ['sine', 220, 220, 2.0, 0.055, 0.12],
    ['sine', 294, 294, 1.8, 0.045, 0.24],
    ['triangle', 587, 587, 1.6, 0.028, 0.5],
    ['noise', 0, 0, 0.48, 0.024, 0.04, 900],
  ],
  'theater-curtain-forest': [
    ['sine', 175, 175, 2.1, 0.07],
    ['triangle', 262, 262, 1.9, 0.05, 0.14],
    ['sine', 392, 392, 1.7, 0.04, 0.28],
    ['sine', 659, 659, 1.4, 0.024, 0.52],
  ],
  'theater-curtain-frost': [
    ['sine', 220, 220, 2.0, 0.06],
    ['triangle', 494, 494, 1.8, 0.045, 0.12],
    ['sine', 740, 740, 1.6, 0.03, 0.28],
    ['sine', 1175, 1175, 1.4, 0.02, 0.46],
    ['noise', 0, 0, 0.55, 0.018, 0.05, 2400],
  ],
  'theater-curtain-forge': [
    ['triangle', 110, 110, 2.2, 0.085],
    ['sine', 165, 165, 2.0, 0.06, 0.1],
    ['triangle', 330, 330, 1.7, 0.04, 0.26],
    ['sine', 494, 494, 1.4, 0.028, 0.48],
  ],
  'theater-curtain-tide': [
    ['sine', 165, 165, 2.2, 0.07],
    ['sine', 247, 247, 2.0, 0.055, 0.14],
    ['triangle', 370, 370, 1.8, 0.04, 0.3],
    ['sine', 740, 740, 1.5, 0.022, 0.52],
  ],
  'theater-curtain-tavern': [
    ['triangle', 196, 196, 1.9, 0.065],
    ['sine', 294, 294, 1.7, 0.05, 0.12],
    ['sine', 370, 370, 1.5, 0.038, 0.26],
    ['sine', 587, 587, 1.3, 0.024, 0.44],
  ],
  'theater-curtain-epilogue': [
    ['sine', 262, 262, 2.5, 0.055],
    ['sine', 330, 330, 2.4, 0.048, 0.16],
    ['sine', 392, 392, 2.2, 0.042, 0.32],
    ['sine', 494, 494, 2.0, 0.035, 0.48],
    ['triangle', 587, 587, 1.8, 0.026, 0.64],
  ],
  'service-bell': [
    ['sine', 1046, 1046, 0.36, 0.06],
    ['sine', 1568, 1568, 0.3, 0.035, 0.08],
  ],
  'service-chop': [
    ['noise', 0, 0, 0.075, 0.1, 0, 2800],
    ['triangle', 210, 85, 0.11, 0.045],
  ],
  'service-sizzle': [
    ['noise', 0, 0, 0.55, 0.055, 0, 1500],
    ['sine', 95, 62, 0.5, 0.035],
  ],
  'service-pour': [
    ['noise', 0, 0, 0.38, 0.055, 0, 780],
    ['sine', 300, 180, 0.34, 0.03],
  ],
  'service-stir': [
    ['noise', 0, 0, 0.28, 0.035, 0, 520],
    ['sine', 180, 260, 0.26, 0.025],
  ],
  'service-whisk': [
    ['noise', 0, 0, 0.34, 0.045, 0, 2200],
    ['triangle', 620, 940, 0.2, 0.025],
  ],
  'service-knead': [
    ['sine', 82, 46, 0.24, 0.1],
    ['noise', 0, 0, 0.13, 0.04, 0, 420],
  ],
  'service-pipe': [
    ['triangle', 820, 1120, 0.08, 0.04],
    ['noise', 0, 0, 0.1, 0.025, 0, 1800],
  ],
  'service-skim': [['noise', 0, 0, 0.24, 0.045, 0, 920]],
  'service-tray': [['triangle', 290, 520, 0.13, 0.035]],
  'service-cleaning': [['noise', 0, 0, 0.36, 0.045, 0, 1050]],
  'service-done': [
    ['sine', 784, 784, 0.12, 0.045],
    ['sine', 1046, 1046, 0.15, 0.04, 0.065],
    ['sine', 1318, 1318, 0.2, 0.032, 0.13],
  ],
  'service-fail': [['triangle', 190, 105, 0.22, 0.055]],
  'dc-dice-land': [
    ['sine', 165, 58, 0.13, 0.09],
    ['noise', 0, 0, 0.065, 0.045, 0, 1850],
  ],
  'dc-impact-win': [
    ['sine', 155, 48, 0.28, 0.2],
    ['noise', 0, 0, 0.15, 0.065, 0, 1850],
    ['triangle', 392, 784, 0.23, 0.065, 0.025],
    ['sine', 1175, 1175, 0.3, 0.042, 0.085],
  ],
  'dc-impact-loss': [
    ['sine', 148, 39, 0.32, 0.2],
    ['noise', 0, 0, 0.16, 0.07, 0, 1150],
    ['triangle', 294, 98, 0.26, 0.065, 0.03],
    ['sine', 86, 54, 0.2, 0.05, 0.12],
  ],
  'dc-receipt-gain': [
    ['triangle', 587, 587, 0.16, 0.064],
    ['sine', 880, 880, 0.21, 0.052, 0.08],
    ['sine', 1175, 1175, 0.36, 0.045, 0.16],
  ],
  'dc-receipt-loss': [
    ['triangle', 370, 330, 0.15, 0.06],
    ['sine', 196, 146, 0.29, 0.055, 0.07],
  ],
  'service-coin': [
    ['triangle', 880, 1320, 0.1, 0.04],
    ['triangle', 1320, 1320, 0.08, 0.025, 0.055],
  ],
  'service-lost': [
    ['sine', 220, 110, 0.32, 0.045],
    ['triangle', 140, 78, 0.25, 0.04, 0.1],
  ],
};
