import { computeMapDc, dcSpecPropertiesSchema, normalizeDcSpec } from '../dc.js';

export const ADVENTURE_NODE_TYPES = Object.freeze(['battle', 'event', 'elite', 'quest', 'boss']);
export const ADVENTURE_NODE_LABELS = Object.freeze([
  '普通战',
  '旅途事件',
  '精英战',
  '自由探索',
  '首领战',
]);
export const STORY_DEFAULT_ACTS = Object.freeze(['story', 'story', 'story']);
const DEFAULT_SCRIPT_ACTS = Object.freeze(['battle', 'choice', 'battle', 'quest', 'boss']);
const VALID_ACT_ALIASES = Object.freeze({
  battle: 'battle',
  normal: 'battle',
  elite: 'battle',
  boss: 'boss',
  choice: 'choice',
  event: 'choice',
  quest: 'quest',
  story: 'story',
});

/** Normalize per-node act blueprint for script generation, schema validation and worldbook triggers. */
export function resolveNodeActs(inputOrNode = null) {
  const exploration = inputOrNode?.exploration || inputOrNode;
  const storyNode = Boolean(
    inputOrNode?.storyNode || exploration?.kind === 'story' || inputOrNode?.kind === 'story',
  );
  const rawActs = Array.isArray(inputOrNode?.acts)
    ? inputOrNode.acts
    : Array.isArray(exploration?.acts)
      ? exploration.acts
      : null;
  if (storyNode) {
    if (rawActs?.length >= 1 && rawActs.length <= 5) {
      return rawActs.map(() => 'story');
    }
    return [...STORY_DEFAULT_ACTS];
  }
  if (rawActs?.length === DEFAULT_SCRIPT_ACTS.length) {
    return rawActs.map((act, index) => VALID_ACT_ALIASES[act] || DEFAULT_SCRIPT_ACTS[index]);
  }
  return [...DEFAULT_SCRIPT_ACTS];
}

export function expeditionActs(expedition) {
  if (expedition?.exploration?.kind === 'story' || Array.isArray(expedition?.exploration?.acts)) {
    return resolveNodeActs(expedition.exploration).map((act) => (act === 'choice' ? 'event' : act));
  }
  return expedition?.adventure ? [...ADVENTURE_NODE_TYPES] : Array(5).fill('battle');
}

export function expeditionNodeType(expedition) {
  return expeditionActs(expedition)[expedition.index] || 'battle';
}
export const CHOICE_TIERS = Object.freeze(['steady', 'standard', 'risky']);
const DEFAULT_CHOICE_TIERS = Object.freeze(['steady', 'standard', 'risky', 'standard']);

function text(value, label, max = 2000) {
  if (typeof value !== 'string' || !value.trim() || value.length > max)
    throw Error(`${label}需要1～${max}字`);
  return value.trim();
}

/** v48 prose overviews remain readable as observations, without inferring solutions. */
export function normalizeSceneOverview(value, fallback = '') {
  if (Array.isArray(value)) {
    if (!value.length || value.length > 12) throw Error('场景观察需要1～12项');
    return value.map((item) => ({
      location: text(item?.location, '观察位置', 40),
      detail: text(item?.detail, '观察内容', 2000),
    }));
  }
  const prose = text(value ?? fallback, '场景概览', 2000);
  const sentences = prose.match(/[^。！？\n]+[。！？]?/gu) || [prose];
  if (sentences.length > 12)
    sentences.splice(11, sentences.length - 11, sentences.slice(11).join(''));
  return sentences.map((detail) => {
    const named = detail.trim().match(/^([^：:]{1,40})[:：]\s*(.+)$/u);
    return { location: named ? named[1] : '周围', detail: named ? named[2] : detail.trim() };
  });
}

function normalizeChoiceActors(choice) {
  const list = [];
  if (Array.isArray(choice?.actors)) {
    for (const entry of choice.actors) {
      if (typeof entry === 'string' && entry.trim() && !list.includes(entry.trim())) {
        list.push(entry.trim().slice(0, 80));
      }
    }
  }
  if (!list.length && typeof choice?.actor === 'string' && choice.actor.trim()) {
    list.push(choice.actor.trim().slice(0, 80));
  }
  return list.slice(0, 2);
}

export function normalizeAdventureDefinition(
  value,
  { map = null, level = null, requireEvent = true, requireQuest = true } = {},
) {
  if (!value || typeof value !== 'object') {
    if (requireEvent || requireQuest) throw Error('五节点剧本缺少冒险事件或任务数据');
    return null;
  }
  const { event, quest } = value;
  if (requireEvent && !event) throw Error('剧本缺少选择事件（event）');
  if (requireQuest && !quest) throw Error('剧本缺少自由探索（quest）');
  const mapOrLevel = map ?? level ?? null;
  let normalizedEvent = null;
  if (event) {
    if (!Array.isArray(event.choices) || event.choices.length < 2 || event.choices.length > 4)
      throw Error('事件需要2～4个选项');
    normalizedEvent = {
      id: 'event-2',
      title: text(event.title, '事件名', 60),
      description: text(event.description, '事件场景', 1000),
      choices: event.choices.map((choice, index) => {
        const dcCheck = normalizeDcSpec(choice.dcCheck || choice) || {
          attr: ['str', 'wis', 'dex', 'cha'][index % 4],
          dc: [8, 9, 10, 8][index % 4],
        };
        if (mapOrLevel != null) {
          dcCheck.dc = computeMapDc(mapOrLevel, index);
        }
        const actors = normalizeChoiceActors(choice);
        const tier = CHOICE_TIERS.includes(choice?.tier)
          ? choice.tier
          : DEFAULT_CHOICE_TIERS[index % DEFAULT_CHOICE_TIERS.length];
        const successText =
          typeof choice?.successText === 'string' && choice.successText.trim()
            ? choice.successText.trim().slice(0, 400)
            : undefined;
        const failText =
          typeof choice?.failText === 'string' && choice.failText.trim()
            ? choice.failText.trim().slice(0, 400)
            : undefined;
        return {
          id: `choice-${index + 1}`,
          label: text(choice.label, '选项', 180),
          detail: text(choice.detail, '选项说明', 500),
          tier,
          ...(successText ? { successText } : {}),
          ...(failText ? { failText } : {}),
          dcCheck,
          ...(actors.length ? { actors } : {}),
        };
      }),
    };
  }
  let normalizedQuest = null;
  if (quest) {
    if (!Array.isArray(quest.goals) || quest.goals.length < 2 || quest.goals.length > 6)
      throw Error('第四节点需要2～6个目标');
    const goals = quest.goals.map((goal, index) => {
      if (typeof goal.required !== 'boolean') throw Error('任务必须标明是否必选');
      const obstacle =
        typeof goal.obstacle === 'string' && goal.obstacle.trim()
          ? goal.obstacle.trim().slice(0, 220)
          : '';
      const hiddenFact =
        typeof goal.hiddenFact === 'string' && goal.hiddenFact.trim()
          ? goal.hiddenFact.trim().slice(0, 220)
          : '';
      return {
        id: `goal-${index + 1}`,
        title: text(goal.objective ?? goal.title, '一句话目标', 180),
        description: text(goal.description ?? goal.objective ?? goal.title, '任务说明', 600),
        required: goal.required,
        ...(obstacle ? { obstacle } : {}),
        ...(hiddenFact ? { hiddenFact } : {}),
      };
    });
    if (!goals.some((goal) => goal.required)) throw Error('第四节点至少有一个必选目标');
    normalizedQuest = {
      title: text(quest.title, '任务场景名', 60),
      description: text(quest.description, '情境与线索', 2000),
      overview: normalizeSceneOverview(quest.overview, quest.description),
      ...(typeof quest.commonState === 'string' && quest.commonState.trim()
        ? { commonState: quest.commonState.trim().slice(0, 1000) }
        : {}),
      goals,
      ...(Array.isArray(quest.dcHints)
        ? {
            dcHints: quest.dcHints
              .slice(0, 6)
              .map((hint, index) => {
                const spec = normalizeDcSpec(hint);
                if (!spec || typeof hint?.action !== 'string' || !hint.action.trim()) return null;
                if (mapOrLevel != null) spec.dc = computeMapDc(mapOrLevel, index);
                return { action: hint.action.trim().slice(0, 120), ...spec };
              })
              .filter(Boolean),
          }
        : {}),
    };
  }
  return {
    ...(normalizedEvent ? { event: normalizedEvent } : {}),
    ...(normalizedQuest ? { quest: normalizedQuest } : {}),
  };
}

/** Generate clean Gal fallback prose when an older save or test fixture omits pre-authored outcomes. */
export function fallbackChoiceOutcomeText(choice, actorName = '同行者', success = true) {
  const label = choice?.label || '眼前的抉择';
  if (success) {
    return (
      choice?.successText ||
      `【旁白】${actorName}看准时机果断出手，顺利完成了「${label}」的应对，沿途隐患随之平息。`
    );
  }
  return (
    choice?.failText ||
    `【旁白】${actorName}尝试「${label}」时意外横生，险些被乱局绊住脚步，众人急忙稳住阵脚。`
  );
}

/** Restore authored choices without retaining obsolete AI-authored mechanical rewards. */
export function savedAdventureInput(definition) {
  if (!definition) return definition;
  return {
    ...definition,
    ...(definition.event
      ? {
          event: {
            ...definition.event,
            choices: definition.event.choices.map((choice) => ({
              label: choice.label,
              detail: choice.detail,
              ...(choice.tier ? { tier: choice.tier } : {}),
              ...(choice.successText ? { successText: choice.successText } : {}),
              ...(choice.failText ? { failText: choice.failText } : {}),
              ...(choice.dcCheck ? { ...choice.dcCheck } : {}),
              ...(choice.actors?.length ? { actors: [...choice.actors] } : {}),
            })),
          },
        }
      : {}),
  };
}

export function adventureDefinitionSchema({
  allowCommonState = false,
  node2Mode = 'new',
  node4Mode = 'new',
  includeEvent = true,
  includeQuest = true,
} = {}) {
  const string = (maxLength) => ({ type: 'string', minLength: 1, maxLength });
  const object = (properties, required = Object.keys(properties)) => ({
    type: 'object',
    properties,
    required,
    additionalProperties: false,
  });
  const dcSpecProps = dcSpecPropertiesSchema();
  const requireCommonState = allowCommonState || node4Mode === 'old';
  const questProps = {
    title: string(60),
    description: string(2000),
    overview: {
      type: 'array',
      minItems: 4,
      maxItems: 4,
      items: object({ location: string(40), detail: string(240) }),
    },
    ...(requireCommonState ? { commonState: string(1000) } : {}),
    goals: {
      type: 'array',
      minItems: 2,
      maxItems: 6,
      items: object(
        {
          objective: string(180),
          required: { type: 'boolean' },
          obstacle: { type: 'string', maxLength: 220 },
          hiddenFact: { type: 'string', maxLength: 220 },
        },
        ['objective', 'required'],
      ),
    },
    dcHints: {
      type: 'array',
      minItems: 0,
      maxItems: 6,
      items: object(
        {
          action: string(120),
          ...dcSpecProps,
        },
        ['action', 'attr', 'dc'],
      ),
    },
  };
  const choiceProps = {
    label: string(180),
    detail: string(500),
    ...(node2Mode === 'old'
      ? {}
      : {
          tier: { type: 'string', enum: [...CHOICE_TIERS] },
          successText: string(360),
          failText: string(360),
        }),
    actors: {
      type: 'array',
      minItems: 1,
      maxItems: 2,
      items: string(80),
    },
    ...dcSpecProps,
  };
  const props = {};
  if (includeEvent) {
    props.event = object({
      title: string(60),
      description: string(1000),
      choices: {
        type: 'array',
        minItems: 2,
        maxItems: 4,
        items: object(choiceProps, ['label', 'detail']),
      },
    });
  }
  if (includeQuest) {
    props.quest = object(
      questProps,
      requireCommonState
        ? ['title', 'description', 'overview', 'commonState', 'goals']
        : ['title', 'description', 'overview', 'goals'],
    );
  }
  return object(props);
}
