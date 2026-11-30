import { DEFINITIONS } from '../data.js';
import { currentEncounterSpec } from '../expedition.js';
import { portraitUrl } from '../portraits.js';
import { shortCharacterName } from '../ui.js';
import { query as $, sleep } from './dom.js';

/** Non-blocking battle barks shown in #battle-bark-banner at key combat beats. */
export function createBattleBarks(context) {
  const { session } = context;
  let token = 0;
  let shownBattleKey = '';
  let enragedShownKey = '';

  function banner() {
    return $('#battle-bark-banner');
  }

  function battleKey() {
    const expedition = session.journey.expedition;
    const state = session.battle.state;
    if (!expedition || !state) return '';
    const overland = expedition.overlandBattle?.overland;
    return `${expedition.id || 'run'}:${overland?.run || ''}:${overland?.leg || ''}:${expedition.index ?? ''}:${state.encounter ?? 0}`;
  }

  function clear() {
    token++;
    const element = banner();
    if (!element) return;
    element.classList.remove('is-entering', 'is-leaving');
    delete element.dataset.versus;
    element.hidden = true;
    element.replaceChildren();
  }

  function createPortraitSide(className, portrait, name) {
    const side = document.createElement('span');
    side.className = `bark-vs-side ${className}`;
    if (portrait) {
      const img = document.createElement('img');
      img.src = portrait;
      img.alt = '';
      img.addEventListener('error', () => img.remove());
      side.append(img);
    }
    const label = document.createElement('span');
    label.textContent = name || '';
    side.append(label);
    return side;
  }

  async function runSequence(items, holdMs = 2600) {
    const valid = (items || []).filter(
      (item) => item && typeof item.text === 'string' && item.text.trim(),
    );
    const element = banner();
    if (!valid.length || !element || session.runtime.disposed) return;
    const myToken = ++token;
    const speed = Math.max(0.5, session.battle.speed || 1);

    for (const item of valid) {
      if (myToken !== token || session.runtime.disposed) return;
      element.replaceChildren();
      if (item.versus) {
        element.dataset.versus = 'true';
        const strip = document.createElement('div');
        strip.className = 'battle-bark-versus';
        const mark = document.createElement('em');
        mark.className = 'bark-vs-mark';
        mark.textContent = 'VS';
        strip.append(
          createPortraitSide('is-boss', item.versus.bossPortrait, item.versus.bossName),
          mark,
          createPortraitSide('is-party', item.versus.partyPortrait, item.versus.partyName),
        );
        element.append(strip);
      } else {
        delete element.dataset.versus;
      }

      const body = document.createElement('div');
      body.className = 'battle-bark-body';
      if (item.speaker) {
        const speaker = document.createElement('span');
        speaker.className = 'battle-bark-speaker';
        speaker.textContent = item.speaker;
        body.append(speaker);
      }
      const line = document.createElement('p');
      line.className = 'battle-bark-text';
      line.textContent = item.text.trim();
      body.append(line);
      if (item.stepLabel) {
        const step = document.createElement('small');
        step.className = 'battle-bark-step';
        step.textContent = item.stepLabel;
        body.append(step);
      }
      element.append(body);
      element.dataset.tone = item.tone || 'boss';
      element.classList.remove('is-leaving');
      element.classList.add('is-entering');
      element.hidden = false;

      await sleep(Math.round(holdMs / speed));
      if (myToken !== token || session.runtime.disposed) return;
      element.classList.remove('is-entering');
      element.classList.add('is-leaving');
      await sleep(260);
    }

    if (myToken === token) clear();
  }

  function bossDef(actorId) {
    const defs = { ...DEFINITIONS, ...(session.battle.state?.enemyDefinitions || {}) };
    if (actorId && defs[actorId]) return defs[actorId];
    const enemyIds = session.battle.state?.enemyIds || [];
    const bossId =
      enemyIds.find((id) => defs[id]?.boss || defs[id]?.overlord) ||
      (typeof currentEncounterSpec(session.journey.expedition, session.battle.state?.encounter ?? 0)
        ?.boss === 'string'
        ? currentEncounterSpec(session.journey.expedition, session.battle.state?.encounter ?? 0)
            .boss
        : null) ||
      enemyIds[0];
    return (bossId && defs[bossId]) || null;
  }

  function bossName(actorId) {
    return (
      bossDef(actorId)?.name ||
      currentEncounterSpec(session.journey.expedition, session.battle.state?.encounter ?? 0)
        ?.name ||
      '强敌'
    );
  }

  function bossPortrait(actorId) {
    const def = bossDef(actorId);
    return def ? portraitUrl(def) : '';
  }

  function leaderDef() {
    const expedition = session.journey.expedition;
    const id = session.ai.library.campaign?.protagonistId || expedition?.partyIds?.find(Boolean);
    const defs = session.battle.state?.heroDefinitions || {};
    if (id && defs[id]) return defs[id];
    const member = id && session.ai.library?.characters?.find((item) => item.id === id);
    if (member) {
      return {
        ...member.combat,
        name: member.setting?.name || member.combat?.name,
      };
    }
    return Object.values(defs)[0] || null;
  }

  function leaderName() {
    return shortCharacterName(leaderDef()?.name || '同行者');
  }

  function leaderPortrait() {
    const def = leaderDef();
    return def ? portraitUrl(def) : '';
  }

  function roundOneStart() {
    if (context.overlordBattle?.isOverlordBattle?.()) return;
    const key = battleKey();
    if (!key || shownBattleKey === key) return;
    const expedition = session.journey.expedition;
    const spec = currentEncounterSpec(expedition, session.battle.state?.encounter ?? 0);
    if (expedition?.overlandBattle?.battleLines?.intro) {
      shownBattleKey = key;
      void runSequence([
        {
          speaker: bossName(),
          text: expedition.overlandBattle.battleLines.intro,
          tone: 'boss',
        },
      ]);
      return;
    }
    const lines = session.ai.activeScript?.battleLines;
    if (!spec?.boss || !lines) return;
    shownBattleKey = key;
    const vsBossName = bossName();
    const versus = {
      bossPortrait: bossPortrait(),
      partyPortrait: leaderPortrait(),
      bossName: vsBossName,
      partyName: leaderName(),
    };
    const introText =
      lines.bossIntro || (!lines.bossDeclaration ? '到此为止了，先过我这一关。' : '');
    const sequence = [
      ...(introText
        ? [
            {
              speaker: vsBossName,
              text: introText,
              tone: 'boss',
              stepLabel: 'I · 现身',
              versus,
            },
          ]
        : []),
      ...(lines.partyReply
        ? [
            {
              speaker: leaderName(),
              text: lines.partyReply,
              tone: 'party',
              stepLabel: 'II · 迎击',
              versus,
            },
          ]
        : []),
      ...(lines.bossDeclaration
        ? [
            {
              speaker: vsBossName,
              text: lines.bossDeclaration,
              tone: 'enraged',
              stepLabel: 'III · 交锋',
              versus,
            },
          ]
        : []),
    ];
    void runSequence(sequence, 2700);
  }

  function bossEnraged(actorId) {
    if (context.overlordBattle?.isOverlordBattle?.()) return;
    const key = battleKey();
    const lines = session.ai.activeScript?.battleLines;
    if (!key || enragedShownKey === key || !lines?.bossEnraged) return;
    enragedShownKey = key;
    void runSequence(
      [{ speaker: bossName(actorId), text: lines.bossEnraged, tone: 'enraged' }],
      2800,
    );
  }

  function nearDeath(member) {
    const lines = Array.isArray(member.setting?.nearDeathLines)
      ? member.setting.nearDeathLines
      : [];
    const line = lines[Math.floor(Math.random() * lines.length)] || '我还不能倒下……';
    const speaker = member.setting?.name || member.combat?.name || member.id;
    void runSequence([{ speaker, text: line, tone: 'party' }], 1800);
  }

  async function battleWon() {
    if (context.overlordBattle?.isOverlordBattle?.()) {
      await context.overlordBattle.onVictory();
      return;
    }
    const expedition = session.journey.expedition;
    if (expedition?.overlandBattle?.battleLines?.defeat) {
      await runSequence(
        [
          {
            speaker: '战局落定',
            text: expedition.overlandBattle.battleLines.defeat,
            tone: 'party',
          },
        ],
        1400,
      );
      return;
    }
    const spec = currentEncounterSpec(expedition, session.battle.state?.encounter ?? 0);
    const lines = session.ai.activeScript?.battleLines;
    if (spec?.boss && lines?.bossDefeat) {
      await runSequence([{ speaker: bossName(), text: lines.bossDefeat, tone: 'boss' }], 1500);
    }
  }

  return {
    show: runSequence,
    roundOneStart,
    bossEnraged,
    battleWon,
    nearDeath,
    clear,
    dispose: clear,
  };
}
