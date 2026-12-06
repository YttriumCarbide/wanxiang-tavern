import { quickTestOverlordsEnabled } from '../generation-options.js';
import { createDialogue } from './dialogue.js';
import { createPlayModePrompt } from './play-mode-prompt.js';
import {
  EDITH_LESSONS,
  FIRST_RECRUIT_DIALOGUE,
  OPTIONAL_GUIDES,
  PLACE_TUTORIALS,
  PREP_CHECKLIST_ITEMS,
  PROLOGUE_INTERLUDE,
  PROLOGUE_OPENING,
  PROLOGUE_THEATER,
  PROLOGUE_VICTORY,
  REAR_SWAP_TIP,
} from '../content/edith-guide.js';
import { DECORATION_POOL } from '../content/decorations.js';
import { EQUIPMENT_SKILL_LIST } from '../content/equipment-skills.js';
import { grantEquipment } from '../equipment.js';
import { equipmentDescription } from '../skill-text.js';
import { PROLOGUE_GOLD_REWARD } from '../content/prologue.js';
import { rpBackground } from '../content/rp-backgrounds.js';
import { diningState } from '../dining.js';
import {
  DEFAULT_PROTAGONIST_NAME,
  PRESET_PROTAGONISTS,
  buildPresetProtagonist,
} from '../content/protagonist.js';
import { newCampaign, learning, guiding } from '../campaign.js';
import { html } from '../shared/html.js';
import { createDialogExit } from '../shared/dialog-exit.js';
import { characterSheet } from './character-sheet.js';
import { query as $ } from './dom.js';
import { tutorialTasks, prologueCommitIssue, recordTutorialResult } from '../tutorial-progress.js';
import { generationEnabled } from '../generation-options.js';
import {
  DC_ATTRIBUTES,
  DC_ATTR_BUDGET,
  DC_ATTR_MAX,
  DC_ATTR_MIN,
  DC_PROTAGONIST_PRESETS,
  attrMod,
  formatMod,
  normalizeDcAttrs,
} from '../dc.js';

const STARTER_GEAR_IDS = ['tutorial-starter-gear-1', 'tutorial-starter-gear-2'];
const FIRST_RECRUIT_ID = 'official-aegis';

/** Creation is transactional: the active save changes only after a reviewed AI result. */
export function createOnboarding(context) {
  const storage = context.storage || localStorage;
  const { session, events } = context;
  const playModePrompt = createPlayModePrompt(events);
  const fields = [
    ['name', '姓名', 'input', 30],
    ['gender', '性别', 'input', 30],
    ['age', '年龄', 'input'],
    ['identity', '种族与身份', 'input', 200],
    ['appearance', '外貌与衣着', 'textarea', 1200],
    ['personality', '性格与习惯', 'textarea', 1200],
    ['history', '经历与来历', 'textarea', 1500],
    ['attack', '普通攻击：名字与动作', 'textarea', 800],
    ['skill1', '一技能：名字、动作与效果', 'textarea', 1000],
    ['skill2', '二技能：名字、动作与效果', 'textarea', 1000],
    ['notes', '其他设定与补充', 'textarea', 1000],
  ];
  const GENDER_PRESETS = ['男', '女', '中性', '无性别', '双性', '由AI决定'];
  const PERSONALITY_PRESETS = [
    '冷静果决',
    '毒舌护短',
    '温柔治愈',
    '玩世不恭',
    '好奇探索',
    '偏执求知',
    '孤高剑意',
    '幽默话痨',
  ];
  const SKILL_STYLE_OPTIONS = [
    '均衡泛用（由AI发挥）',
    '爆发强攻',
    '破盾削韧',
    '守护护盾',
    '治疗辅助',
    '异常状态 / 减益',
    '反击反制',
    '法力循环 / 续航',
    '机动换位 / 控速',
  ];
  const renderField = ([key, label, tag, max]) => {
    const slotNum = key.at(-1);
    return html`<label
      class="creation-field ${tag === 'input' ? 'short' : ''} ${key === 'gender' || key === 'personality' ? 'has-chips' : ''}"
      data-field-key="${key}"
      ><span>${label}</span>${
        key === 'skill1' || key === 'skill2'
          ? html`<div class="creation-skill-controls">
              <select
                name="skillType${slotNum}"
                aria-label="${key === 'skill1' ? '一技能' : '二技能'}类型"
              >
                <option value="主动">主动技能</option>
                <option value="被动">被动技能</option>
              </select>
              <select
                name="skillStyle${slotNum}"
                aria-label="${key === 'skill1' ? '一技能' : '二技能'}风格"
              >
                ${SKILL_STYLE_OPTIONS.map((style) => html`<option value="${style}">${style}</option>`).join('')}
              </select>
            </div>`
          : ''
      }${
        tag === 'input'
          ? html`<input
              name="${key}"
              ${key === 'age' ? '' : html`maxlength="${max}"`}
              ${key === 'name' ? 'required autocomplete="off"' : 'autocomplete="off"'}
              placeholder="${key === 'gender' ? '可点选预设或自由输入…' : ''}"
            />`
          : html`<textarea name="${key}" maxlength="${max}" rows="3"></textarea>`
      }${
        key === 'gender'
          ? html`<div class="creation-chip-row" data-chip-group="gender">
              ${GENDER_PRESETS.map(
                (choice) =>
                  html`<button
                    type="button"
                    class="creation-chip"
                    data-gender-preset="${choice}"
                    aria-pressed="false"
                  >
                    ${choice}
                  </button>`,
              ).join('')}
            </div>`
          : key === 'personality'
            ? html`<div class="creation-chip-row" data-chip-group="personality">
                ${PERSONALITY_PRESETS.map(
                  (trait) =>
                    html`<button
                      type="button"
                      class="creation-chip"
                      data-personality-preset="${trait}"
                      aria-pressed="false"
                    >
                      + ${trait}
                    </button>`,
                ).join('')}
              </div>`
            : ''
      }</label
    >`;
  };
  const fieldSections = [
    ['01 · 基础档案', 'CORE DOSSIER', ['name', 'age', 'identity', 'gender']],
    ['02 · 人物风貌', 'PERSONA & LORE', ['appearance', 'personality', 'history']],
    ['03 · 战斗构筑', 'COMBAT ARTS', ['attack', 'skill1', 'skill2', 'notes']],
  ];
  const emptyReviewMarkup = html`<div class="creation-empty">
    <span>◇</span>
    <h2>尚未定稿的旅人</h2>
    <p>生成后在这里检查主角的设定与技能，确认后才会开启新存档。</p>
  </div>`;
  const presetCardsMarkup = Object.values(PRESET_PROTAGONISTS)
    .map(
      (preset) =>
        html`<button
          type="button"
          class="creation-preset-card"
          data-preset-gender="${preset.key}"
          aria-pressed="${preset.key === 'male'}"
        >
          <div class="creation-preset-portrait">
            <img src="${preset.portraitSrc}" alt="${preset.label}" />
          </div>
          <div class="creation-preset-meta">
            <div class="creation-preset-head">
              <strong>${preset.label}</strong>
              <span class="creation-preset-role">${preset.title}</span>
            </div>
            <div class="creation-preset-tags">
              <span>剑 · 普攻</span>
              <span>光 · 战技</span>
              <span>奇兵 · 固定削韧</span>
            </div>
            <p>${preset.summary}</p>
          </div>
        </button>`,
    )
    .join('');
  const dialog = document.createElement('dialog');
  dialog.id = 'new-game';
  const creationMotion = createDialogExit(dialog, {
    skip: () => document.documentElement.hasAttribute('data-android-web-view'),
  });
  dialog.setAttribute('aria-labelledby', 'new-game-title');
  dialog.innerHTML = html`<header class="creation-heading">
      <div class="creation-heading-copy">
        <small>AELTRA / A NEW JOURNEY</small>
        <h1 id="new-game-title">选择你的主角</h1>
        <p>优先选择预设男／女主角起名开局，或切换至自定义入口由 AI 生成专属主角。</p>
      </div>
      <div class="creation-heading-actions">
        <div class="creation-toolbar">
          <div class="creation-mode-tabs" role="tablist" aria-label="主角创建方式">
            <button
              type="button"
              role="tab"
              class="creation-mode-tab"
              data-creation-tab="preset"
              aria-selected="true"
            >
              预设主角
            </button>
            <button
              type="button"
              role="tab"
              class="creation-mode-tab"
              data-creation-tab="custom"
              aria-selected="false"
            >
              自定义主角
            </button>
          </div>
          <button id="creation-api" type="button">配置 API</button>
          <button id="creation-load" type="button">读取存档</button>
          <span class="creation-party-note">主角固定出战 · 最多五名同伴</span>
        </div>
        <button id="creation-close" type="button" aria-label="返回当前冒险">×</button>
      </div>
    </header>
    <div class="creation-workspace">
      <section id="creation-preset-pane" class="creation-preset-pane" aria-label="预设主角选择">
        <div class="creation-pane-head">
          <small>STEP 01 · 预设主角</small>
          <span
            >选择男／女主角形象并确认姓名（默认「${DEFAULT_PROTAGONIST_NAME}」，可清空修改）</span
          >
        </div>
        <div class="creation-preset-body">
          <div class="creation-preset-grid" role="radiogroup" aria-label="预设主角性别">
            ${presetCardsMarkup}
          </div>
          <p class="creation-preset-description"></p>
          <label class="creation-preset-name-field">
            <span>主角姓名 <em>默认「${DEFAULT_PROTAGONIST_NAME}」· 可取消重写</em></span>
            <div class="creation-preset-name-wrap">
              <input
                id="creation-preset-name"
                type="text"
                maxlength="30"
                autocomplete="off"
                placeholder="请输入主角姓名…"
                value="${DEFAULT_PROTAGONIST_NAME}"
                required
              />
              <button
                id="creation-preset-name-clear"
                type="button"
                class="creation-preset-name-clear"
                aria-label="清空默认姓名"
              >
                清空
              </button>
            </div>
          </label>
          <p class="creation-preset-note">
            天穹坠光者预设主角无需调用角色 API
            即可直接开局；若想完全自创背景与招式，可点击右上角「自定义主角」。
          </p>
        </div>
      </section>
      <form id="creation-form" hidden>
        <div class="creation-pane-head">
          <small>STEP 01 · 主角创作</small>
          <span>填写设定并由 AI 润色补全</span>
        </div>
        <div class="creation-fields">
          ${fieldSections
            .map(
              ([title, sub, keys]) =>
                html`<section class="creation-section">
                  <header class="creation-section-head">
                    <small>${sub}</small>
                    <h3>${title}</h3>
                  </header>
                  <div class="creation-section-grid">
                    ${keys
                      .map((k) => fields.find(([key]) => key === k))
                      .filter(Boolean)
                      .map(renderField)
                      .join('')}
                  </div>
                </section>`,
            )
            .join('')}
        </div>
        <div class="creation-pane-foot">
          <p class="creation-hint">
            姓名必填，其余可以留给 AI 补全。可自由搭配性格标签与技能风格，无需填写 JSON。
          </p>
          <div class="creation-form-actions">
            <button id="creation-generate" class="primary" type="submit">润色设定并生成主角</button>
            <button id="creation-cancel" type="button" hidden>取消生成</button>
          </div>
        </div>
      </form>
      <section class="creation-preview">
        <div class="creation-pane-head">
          <small>STEP 02 · 属性与定稿</small>
          <span>核对档案与战技，按需展开调整六维点数</span>
        </div>
        <div class="creation-preview-body">
          <details
            id="creation-dc-allocator"
            class="creation-dc-allocator"
            aria-label="六维属性分配"
          >
            <summary class="creation-dc-summary">
              <div class="creation-dc-summary-main">
                <span class="creation-dc-title">六维属性加点（${DC_ATTR_MIN}~${DC_ATTR_MAX}）</span>
                <span id="creation-dc-brief" class="creation-dc-brief"></span>
              </div>
              <div class="creation-dc-summary-side">
                <strong id="creation-dc-budget">剩余 0 点 / 共 ${DC_ATTR_BUDGET}</strong>
                <span class="creation-dc-toggle" aria-hidden="true"></span>
              </div>
            </summary>
            <div class="creation-dc-panel">
              <div class="creation-dc-presets">
                ${DC_PROTAGONIST_PRESETS.map(
                  (preset) =>
                    html`<button type="button" data-dc-preset="${preset.id}">
                      ${preset.name}
                    </button>`,
                ).join('')}
              </div>
              <div class="creation-dc-grid" id="creation-dc-grid"></div>
            </div>
          </details>
          <div id="creation-review">${emptyReviewMarkup}</div>
        </div>
        <div class="creation-pane-foot">
          <p id="creation-status" role="status">接口已就绪，可以填写主角设定。</p>
          <button id="creation-start" class="primary" disabled>以此身份开始</button>
        </div>
      </section>
    </div>`;
  document.body.append(dialog);
  const guide = document.createElement('aside');
  guide.id = 'tutorial-guide';
  guide.hidden = true;
  guide.setAttribute('aria-live', 'polite');
  guide.innerHTML =
    '<small id="tutorial-count"></small><h3 id="tutorial-title"></h3><p id="tutorial-text"></p><button id="tutorial-action" type="button"></button><div id="tutorial-options" hidden></div><button id="tutorial-skip" type="button" hidden></button>';
  const optionalButtons = $('#tutorial-options', guide) || guide.querySelector('#tutorial-options');
  const skipButton = guide.querySelector('#tutorial-skip');
  optionalButtons.innerHTML = Object.entries(OPTIONAL_GUIDES)
    .map(
      ([key, { label }]) =>
        html`<button type="button" data-optional-guide="${key}">${label}</button>`,
    )
    .join('');
  document.body.append(guide);
  let reviewed = null;
  let customReviewed = null;
  let dcAttrs = { ...DC_PROTAGONIST_PRESETS[0].attrs };
  let creationTab = 'preset';
  let presetGender = 'male';
  let presetName = DEFAULT_PROTAGONIST_NAME;
  let pending = false;
  let awaitingPlayMode = false;
  let focus = null;
  const remainingDcPoints = () =>
    DC_ATTR_BUDGET - DC_ATTRIBUTES.reduce((sum, attr) => sum + (dcAttrs[attr.key] || 0), 0);
  const canStart = () => {
    if (pending || remainingDcPoints() !== 0) return false;
    if (creationTab === 'preset') return presetName.trim().length > 0 && Boolean(reviewed);
    return Boolean(reviewed);
  };
  function updateCreationStatus() {
    const remaining = remainingDcPoints();
    if (creationTab === 'preset') {
      if (!presetName.trim()) {
        $('#creation-status').textContent =
          `请输入主角姓名（默认为「${DEFAULT_PROTAGONIST_NAME}」，可自由修改），配齐六维点数后即可开局。`;
      } else if (remaining !== 0) {
        $('#creation-status').textContent = `请先将六维属性配齐 ${DC_ATTR_BUDGET} 点再开局。`;
      } else {
        $('#creation-status').textContent =
          '预设主角已就绪，可直接点击「以此身份开始」，也可修改姓名或切换至「自定义主角」。';
      }
      return;
    }
    const apiEnabled = generationEnabled(session.ai.generationOptions, 'protagonistApi');
    if (!apiEnabled) {
      $('#creation-status').textContent =
        '当前开发者设置已禁用主角 AI 生成；可切回「预设主角」直接开局，或在设置中重新开启。';
    } else if (!reviewed) {
      $('#creation-status').textContent = '填写左侧设定并生成主角，或切回「预设主角」直接开局。';
    } else if (remaining !== 0) {
      $('#creation-status').textContent = `请先将六维属性配齐 ${DC_ATTR_BUDGET} 点再开局。`;
    } else {
      $('#creation-status').textContent =
        '主角已生成。检查设定与技能后确认，也可以修改左侧设定或上方属性点。';
    }
  }
  function renderDcAllocator() {
    const remaining = remainingDcPoints();
    const allocator = $('#creation-dc-allocator');
    if (remaining !== 0 && allocator) allocator.open = true;
    const brief = $('#creation-dc-brief');
    if (brief) {
      brief.textContent = DC_ATTRIBUTES.map(
        (attr) => `${attr.label.slice(0, 1)}${dcAttrs[attr.key]}`,
      ).join(' · ');
    }
    $('#creation-dc-budget').textContent =
      remaining === 0
        ? `已配齐 ${DC_ATTR_BUDGET} 点`
        : remaining > 0
          ? `剩余 ${remaining} 点可分配（共 ${DC_ATTR_BUDGET}）`
          : `超出 ${Math.abs(remaining)} 点（需减至共 ${DC_ATTR_BUDGET}）`;
    $('#creation-dc-budget').classList.toggle('is-incomplete', remaining !== 0);
    $('#creation-dc-grid').innerHTML = DC_ATTRIBUTES.map((attr) => {
      const value = dcAttrs[attr.key];
      const mod = formatMod(attrMod(value));
      return html`<div class="creation-dc-cell" title="${attr.desc}">
        <span class="dc-cell-name">${attr.label} <small>${attr.short}</small></span>
        <div class="dc-cell-ctrl">
          <button
            type="button"
            data-dc-step="${attr.key}:-1"
            aria-label="减少${attr.label}"
            ${value <= DC_ATTR_MIN ? 'disabled' : ''}
          >
            -
          </button>
          <strong>${value}<em>(${mod})</em></strong>
          <button
            type="button"
            data-dc-step="${attr.key}:1"
            aria-label="增加${attr.label}"
            ${value >= DC_ATTR_MAX || remaining <= 0 ? 'disabled' : ''}
          >
            +
          </button>
        </div>
      </div>`;
    }).join('');
    if (reviewed) {
      reviewed.dcAttrs = { ...dcAttrs };
      if (remaining === 0)
        $('#creation-review').innerHTML = characterSheet(reviewed, [], { mode: 'creation' });
    }
    $('#creation-start').disabled = !canStart();
    updateCreationStatus();
  }
  renderDcAllocator();
  const state = () => {
    const campaign = session.ai.library.campaign;
    if (!campaign) return campaign;
    const tasks = tutorialTasks(campaign);
    if (
      [
        'condenser',
        'welcome',
        'summon',
        'journal',
        'portal',
        'vending-intro',
        'buy-ingredients',
        'dining-lesson',
        'prep-lesson',
      ].includes(campaign.tutorial)
    ) {
      tasks.prologueDone = true;
      campaign.tutorial = campaign.firstRecruit ? 'complete' : 'outing-door';
    }
    if (
      campaign.firstRecruit &&
      ['table', 'invite', 'shop', 'equipment-exchange', 'depart-again'].includes(campaign.tutorial)
    ) {
      campaign.tutorial = 'complete';
      campaign.tableTalkCompleted = true;
      campaign.optionalGuides ||= { open: true, chat: false, service: false, workshop: false };
    }
    return campaign;
  };
  const inPrologue = () =>
    session.runtime.mode === 'battle' && Boolean(session.journey.expedition?.prologueBattle);
  const inFirstMillRun = () => {
    const campaign = state();
    const exp = session.journey.expedition;
    return (
      session.runtime.mode === 'battle' &&
      Boolean(campaign && !campaign.completed) &&
      !exp?.prologueBattle &&
      !exp?.overlandBattle &&
      !exp?.developerEncounter &&
      (exp?.exploration?.map === 'mill' ||
        exp?.exploration?.map === 'ruins' ||
        exp?.exploration?.tutorial) &&
      (exp?.exploration?.sequence ?? 0) === 0
    );
  };
  function ensureMillManaPotion(syncBattle = false) {
    const campaign = state();
    if (!campaign) return;
    const inventory = session.ai.library.inventory;
    inventory.items ||= {};
    inventory.items['mana-potion'] = Math.max(1, inventory.items['mana-potion'] || 0);
    inventory.bagUnlocked = true;
    tutorialTasks(campaign)['mana-potion-granted'] = true;
    if (syncBattle && session.battle.state) {
      session.battle.state.items ||= {};
      session.battle.state.items['mana-potion'] = Math.max(
        inventory.items['mana-potion'],
        session.battle.state.items['mana-potion'] || 0,
      );
      context.planning.recompute();
      context.renderer?.render?.({ animate: false });
      context.backpack.render();
      context.battleReading?.render?.();
    }
    context.generation.save();
  }
  function playPlaceGuide(key, onComplete) {
    const campaign = state();
    const lines = PLACE_TUTORIALS[key];
    if (!campaign || !lines || dialogue.open) return false;
    const tasks = tutorialTasks(campaign);
    const seen = (tasks.placeGuides ||= {});
    if (seen[key]) return false;
    seen[key] = true;
    if (campaign.optionalGuides && Object.hasOwn(campaign.optionalGuides, key)) {
      campaign.optionalGuides[key] = true;
    }
    context.generation.save();
    dialogue.show(
      lines,
      () => {
        refresh();
        onComplete?.();
      },
      { title: '伊蒂丝的简短指引' },
    );
    return true;
  }
  function grantStarterGearAndJewel() {
    const library = session.ai.library;
    const equipment = (library.equipment ||= {
      catalog: [],
      hidden: [],
      owned: [],
      decorations: [],
      shopOrder: [],
    });
    const templateId = 'tutorial-worn-charm';
    const lv1Deco = DECORATION_POOL.find((deco) => deco.slotSize === 1) || DECORATION_POOL[0];
    if (!equipment.catalog.some((item) => item.id === templateId)) {
      const skill = EQUIPMENT_SKILL_LIST.find((entry) => entry.id === lv1Deco.skillId);
      const template = {
        id: templateId,
        name: '磨损护身符',
        flavor: '伊蒂丝从柜台暗格里翻出的旧护身符，略微磨损却仍能聚拢星辉。',
        price: 4,
        value: 4,
        category: 'pendant',
        level: 1,
        quality: 'common',
        seed: 101,
        stats: { hp: 6, mp: 2 },
        rules: [],
        skillGrants: skill ? [{ skillId: skill.id, points: 1 }] : [],
        sockets: [1],
        statRanges: { hp: [5, 7], mp: [1, 3] },
        statBasis: { level: 1, stats: { hp: 6, mp: 2 }, statRanges: { hp: [5, 7], mp: [1, 3] } },
        rollPercent: 100,
      };
      template.description = equipmentDescription(template);
      equipment.catalog.push(template);
    }
    for (const id of STARTER_GEAR_IDS) {
      if (!equipment.owned.some((item) => item.id === id))
        grantEquipment(library, templateId, id, { level: 1, quality: 'common', seed: 101 });
    }
    if (!equipment.decorations.some((item) => item.id === 'tutorial-starter-deco-1'))
      equipment.decorations.push({ id: 'tutorial-starter-deco-1', decorationId: lv1Deco.id });
    tutorialTasks(state()).starterGearGranted = true;
  }
  function prepProgress() {
    const library = session.ai.library;
    const protagonist =
      library.characters.find((character) => character.id === library.protagonistId) ||
      library.characters[0];
    const edith =
      library.characters.find((character) => character.id === 'edith') || library.characters[1];
    const socketed = (library.equipment?.owned || []).some((item) =>
      item.socketedDecorationIds?.some(Boolean),
    );
    return {
      equippedBoth: Boolean(
        protagonist?.equipment?.some(Boolean) && edith?.equipment?.some(Boolean),
      ),
      socketed,
      viewedSkill: Boolean(tutorialTasks(state()).prepSkillTab),
    };
  }
  function checklistStates() {
    const campaign = state();
    const tasks = tutorialTasks(campaign);
    const p = prepProgress();
    const dining = diningState(session.ai.library);
    return {
      dining: Boolean(tasks.prepMealDone || dining.eatenCycle > 0),
      prep: Boolean(p.equippedBoth && p.socketed && p.viewedSkill),
      potion: Boolean(tasks.prepPotionDone),
    };
  }
  function skipPrologue() {
    const campaign = state();
    if (!campaign) return;
    const tasks = tutorialTasks(campaign);
    if (!tasks.prologueRewarded) {
      session.ai.library.inventory.gold =
        (session.ai.library.inventory.gold || 0) + PROLOGUE_GOLD_REWARD;
      tasks.prologueRewarded = true;
    }
    tasks.prologueDone = true;
    grantStarterGearAndJewel();
    const dining = diningState(session.ai.library);
    if (dining.tutorial === 'ready') dining.tutorial = 'buy';
    campaign.tutorial = 'outing-door';
    context.generation.save();
    dialogue.close();
    if (inPrologue()) context.journey?.returnInn?.();
    else refresh();
    context.shell.toast('已跳过序章，直接回到万象酒馆。');
  }
  function prepUpdated() {
    const campaign = state();
    if (!campaign || campaign.tutorial === 'complete') return;
    context.generation.save();
    refresh();
  }
  function recruitPreparationStep() {
    const { campaign, characters } = session.ai.library;
    const step = campaign?.tasks?.recruitPreparation;
    if (
      campaign?.firstRecruit &&
      (step === 'combat' || step === 'story') &&
      characters.some(({ id }) => id === FIRST_RECRUIT_ID)
    )
      return step;
    return null;
  }
  function renderRecruitPreparation(mode, storyIds, storyLocked) {
    const panel = $('#party-panel');
    const hint = $('#prepare-recruit-guide');
    panel
      .querySelector('.recruit-preparation-focus')
      ?.classList.remove('recruit-preparation-focus', 'tutorial-focus');
    const step = recruitPreparationStep();
    hint.hidden = !step || session.ai.formationLocked || storyLocked;
    if (hint.hidden) return;

    let target;
    let instruction;
    if (mode !== step) {
      target = `[data-prepare-roster-mode="${step}"]`;
      instruction =
        step === 'combat'
          ? '切换到「参战角色」，这里决定谁上场战斗。'
          : '切换到「故事角色」，这里决定谁会在剧本里出场。';
    } else if (step === 'combat') {
      target = `[data-prepare-hero="${FIRST_RECRUIT_ID}"]`;
      instruction = session.ai.library.party.includes(FIRST_RECRUIT_ID)
        ? '在「参战角色」中点选月汐，确认她在出战阵容里。拖动角色可以调整站位。'
        : '将待命区的月汐拖到出战位，再点选她。';
    } else if (storyIds.includes(FIRST_RECRUIT_ID)) {
      target = `[data-story-inspect="${FIRST_RECRUIT_ID}"]`;
      instruction = '在剧情主角团里点选月汐，确认她会在下一段故事中出场。';
    } else {
      target = `[data-story-add="${FIRST_RECRUIT_ID}"]:enabled`;
      instruction =
        storyIds.length < 6
          ? '点击月汐卡片上的「入团」，让她参加下一段故事。'
          : '剧情主角团已满。先移出一位成员，再点击月汐卡片上的「入团」。';
    }
    if (hint.textContent !== instruction) hint.textContent = instruction;
    panel.querySelector(target)?.classList.add('recruit-preparation-focus', 'tutorial-focus');
  }
  function recruitPreparationSelected(mode, id) {
    if (
      id !== FIRST_RECRUIT_ID ||
      mode !== recruitPreparationStep() ||
      session.ai.formationLocked ||
      session.ai.departureParty ||
      session.ai.backgroundScriptReservation?.status === 'pending'
    )
      return false;
    const library = session.ai.library;
    const tasks = tutorialTasks(library.campaign);
    if (mode === 'combat') {
      if (!library.party.includes(id)) return false;
      tasks.recruitPreparation = 'story';
    } else {
      const cast = library.storyParty?.length ? library.storyParty : library.party.filter(Boolean);
      if (!cast.includes(id)) return false;
      library.storyParty = [...cast];
      session.ai.storyCastIds = [...cast];
      delete tasks.recruitPreparation;
    }
    context.generation.save();
    return true;
  }
  function highlight(selector) {
    focus?.classList.remove('tutorial-focus');
    focus = selector ? document.querySelector(selector) : null;
    focus?.classList.add('tutorial-focus');
  }
  function ensurePrologueSlowPotion(syncBattle = false) {
    const campaign = state();
    if (!campaign) return;
    const inventory = session.ai.library.inventory;
    inventory.items ||= {};
    inventory.items['slow-potion'] = Math.max(2, inventory.items['slow-potion'] || 0);
    inventory.bagUnlocked = true;
    tutorialTasks(campaign)['slow-potion-granted'] = true;
    if (syncBattle && session.battle.state) {
      session.battle.state.items ||= {};
      session.battle.state.items['slow-potion'] = Math.max(
        inventory.items['slow-potion'],
        session.battle.state.items['slow-potion'] || 0,
      );
      context.planning.recompute();
      context.renderer?.render?.({ animate: false });
      context.backpack.render();
      context.battleReading?.render?.();
    }
    context.generation.save();
  }
  function advance(step) {
    if (!guiding(session.ai.library)) return;
    state().tutorial = step;
    context.generation.save();
    refresh();
  }
  const dialogue = createDialogue(events, 'guide-dialogue', context.gal);
  let shown = null;
  function refresh() {
    if (
      session.runtime.mode === 'event' ||
      awaitingPlayMode ||
      document.querySelector('#play-mode-setup[open]')
    ) {
      guide.hidden = true;
      highlight(null);
      return;
    }
    const campaign = state();
    const active = guiding(session.ai.library) && !session.runtime.needsStart && !dialog.open;
    guide.hidden = true;
    delete guide.dataset.optional;
    delete guide.dataset.checklist;
    optionalButtons.hidden = true;
    skipButton.hidden = true;
    highlight(null);
    if (!active) {
      shown = null;
      const options = campaign?.optionalGuides;
      if (
        campaign?.tutorial === 'complete' &&
        session.runtime.mode === 'inn' &&
        options?.open &&
        !session.runtime.needsStart &&
        !dialog.open
      ) {
        if (dialogue.open) return;
        guide.dataset.optional = 'true';
        guide.dataset.step = 'optional-guides';
        $('#tutorial-count').textContent = '酒馆后续指引（不阻塞出发）';
        $('#tutorial-title').textContent = '可选功能引导';
        $('#tutorial-text').textContent =
          '以下系统随时可用，可按兴趣点听说明，或直接点击关闭隐藏卡片。';
        $('#tutorial-action').hidden = true;
        optionalButtons.innerHTML = Object.entries(OPTIONAL_GUIDES)
          .map(
            ([key, { label }]) =>
              html`<button type="button" data-optional-guide="${key}">
                ${options[key] ? '✓ ' : ''}${label}
              </button>`,
          )
          .join('');
        optionalButtons.hidden = false;
        skipButton.textContent = '关闭引导';
        skipButton.hidden = false;
        guide.hidden = false;
      } else {
        dialogue.close();
      }
      return;
    }
    if (
      session.runtime.mode === 'battle' &&
      !inPrologue() &&
      !inFirstMillRun() &&
      !['ether', 'reward'].includes(campaign.tutorial)
    ) {
      shown = null;
      return;
    }
    if (session.runtime.mode === 'inn' && campaign.tutorial === 'reward') {
      campaign.tutorial = 'summon-return';
      context.generation.save();
    }
    if (
      session.runtime.mode === 'inn' &&
      ![
        'arrival',
        'prologue-outro',
        'city-market',
        'outing-door',
        'map-mill',
        'map-ruins',
        'mill-arrived',
        'ruins-arrived',
        'ether',
        'summon-return',
        'summon-guide',
        'recruit-dialogue',
      ].includes(campaign.tutorial)
    ) {
      campaign.tutorial = tutorialTasks(campaign).prologueDone ? 'outing-door' : 'arrival';
      context.generation.save();
    }
    const step = campaign.tutorial;
    if (step === 'prologue-outro') return;
    if (step === 'arrival') {
      if (awaitingPlayMode || shown === step) return;
      if (tutorialTasks(campaign).prologueDone) {
        advance('outing-door');
        return;
      }
      shown = step;
      void (async () => {
        await context.chapterTheater?.play?.({
          mode: 'intro',
          act: 0,
          map: 'wilderness',
          heading: PROLOGUE_THEATER.heading,
          prose: PROLOGUE_THEATER.prose,
        });
        if (session.runtime.disposed || state()?.tutorial !== 'arrival') return;
        let launched = false;
        const launchStage0 = () => {
          if (launched) return;
          launched = true;
          state().tutorial = 'extra';
          context.generation.save();
          void context.journey?.startPrologueBattle?.(0);
        };
        dialogue.show(PROLOGUE_OPENING, launchStage0, {
          opening: true,
          title: '白光之后 · 晴风旷野',
          backdrop: {
            image: rpBackground('wilderness', 1),
            scale: 1.06,
            blur: 1,
            bri: 0.78,
            sat: 1.04,
            mood: 'warm',
            cinemaBars: true,
          },
          skipExitAnimation: true,
          beforeExit: async () => {
            launchStage0();
            await new Promise((resolve) => requestAnimationFrame(resolve));
          },
        });
      })();
      return;
    }
    if (step === 'recruit-dialogue') {
      if (shown === step) return;
      shown = step;
      dialogue.show(FIRST_RECRUIT_DIALOGUE, () => {
        campaign.tutorial = 'complete';
        campaign.tableTalkCompleted = true;
        tutorialTasks(campaign).recruitPreparation = 'combat';
        campaign.optionalGuides = { open: true, chat: false, service: false, workshop: false };
        context.generation.save();
        refresh();
        context.shell.toast('长景月汐已加入队伍！副本之门已解锁，右侧可选引导随时可查看或关闭。');
      });
      return;
    }
    if (step === 'ether') {
      if (shown === step) return;
      shown = step;
      const finishEther = () => {
        if (state()?.tutorial === 'ether') {
          state().tutorial = 'reward';
          context.generation.save();
        }
        if (document.querySelector('#result')?.open) {
          guide.hidden = true;
          highlight('#result-back');
        } else {
          refresh();
        }
      };
      dialogue.show(EDITH_LESSONS.ether.lines, finishEther, { title: '绿蕨磨坊 · 收获结算' });
      return;
    }
    if (step === 'reward' && document.querySelector('#result')?.open) {
      guide.hidden = true;
      highlight('#result-back');
      return;
    }
    const content = EDITH_LESSONS[step];
    if (!content) return;
    guide.dataset.step = step;
    $('#tutorial-count').textContent = inPrologue() ? '序章实战指引' : '伊蒂丝的小提醒';
    $('#tutorial-title').textContent = content.title;
    const tutorialText = $('#tutorial-text');
    tutorialText.textContent = '';
    tutorialText.style.whiteSpace = '';
    if (step === 'outing-door') {
      if (!tutorialTasks(campaign).starterGearGranted) {
        grantStarterGearAndJewel();
        context.generation.save();
      }
      if (!tutorialTasks(campaign).prepChecklistHidden) {
        const done = checklistStates();
        guide.dataset.checklist = 'true';
        tutorialText.textContent = '以下备战均可自由点选，也可直接推门出发前往绿蕨磨坊：';
        optionalButtons.innerHTML = Object.entries(PREP_CHECKLIST_ITEMS)
          .map(
            ([key, { label }]) =>
              html`<button type="button" data-prep-item="${key}">
                ${done[key] ? '✓' : '○'} ${label}
              </button>`,
          )
          .join('');
        optionalButtons.hidden = false;
        skipButton.textContent = '收起备战清单';
        skipButton.hidden = false;
      }
    } else if (step === 'city-market') {
      tutorialText.textContent = '买齐乡村面包与奶酪即可回万象酒馆。';
      skipButton.textContent = '跳过买菜，直接回酒馆';
      skipButton.hidden = false;
    } else if (inPrologue()) {
      skipButton.textContent = '跳过序章';
      skipButton.hidden = false;
    }
    $('#tutorial-action').textContent = content.action || '再听一遍';
    $('#tutorial-action').hidden = false;
    function readyForAction() {
      if (step === 'slow') {
        ensurePrologueSlowPotion(true);
      }
      guide.hidden = false;
      highlight(content.focus);
    }
    if (shown === step) {
      if (!dialogue.open) readyForAction();
      return;
    }
    shown = step;
    dialogue.show(content.lines, readyForAction);
  }
  function open() {
    if (session.battle.playing) return;
    if (session.runtime.needsStart && !context.firstRun?.completed) return context.firstRun.open();
    if (session.runtime.mode === 'battle') context.journey.returnInn();
    $('#creation-close').hidden = !!session.runtime.needsStart;
    if (!presetName.trim()) {
      presetName = DEFAULT_PROTAGONIST_NAME;
      const input = $('#creation-preset-name');
      if (input) input.value = DEFAULT_PROTAGONIST_NAME;
    }
    generationModeChanged();
    creationMotion.show();
    refresh();
  }
  function syncPresetProtagonist() {
    for (const card of dialog.querySelectorAll('[data-preset-gender]')) {
      card.setAttribute('aria-pressed', String(card.dataset.presetGender === presetGender));
    }
    dialog.querySelector('.creation-preset-description').textContent =
      PRESET_PROTAGONISTS[presetGender].summary;
    const clearBtn = $('#creation-preset-name-clear');
    if (clearBtn) clearBtn.hidden = presetName.length === 0;
    const hero = buildPresetProtagonist({
      gender: presetGender,
      name: presetName.trim() || '未命名旅人',
      dcAttrs,
    });
    reviewed = hero;
    $('#creation-review').innerHTML = characterSheet(hero, [], { mode: 'creation' });
    renderDcAllocator();
  }
  function setCreationTab(nextTab) {
    creationTab = nextTab === 'custom' ? 'custom' : 'preset';
    dialog.dataset.creationMode = creationTab;
    const isPreset = creationTab === 'preset';
    const apiEnabled = generationEnabled(session.ai.generationOptions, 'protagonistApi');
    for (const tab of dialog.querySelectorAll('[data-creation-tab]')) {
      tab.setAttribute('aria-selected', String(tab.dataset.creationTab === creationTab));
    }
    $('#creation-preset-pane').hidden = !isPreset;
    $('#creation-form').hidden = isPreset;
    $('.creation-workspace').classList.remove('local-protagonist');
    $('#creation-generate').disabled = !apiEnabled || pending;
    $('#new-game-title').textContent = isPreset ? '选择你的主角' : '自定义主角';
    $('.creation-heading p').textContent = isPreset
      ? '优先选择预设男／女主角起名开局，或切换至自定义入口由 AI 生成专属主角。'
      : '写下你是谁。角色 API 会保留你的设想，补全设定与战斗技能。';
    if (isPreset) {
      syncPresetProtagonist();
    } else {
      reviewed = customReviewed;
      $('#creation-review').innerHTML = reviewed
        ? characterSheet(reviewed, [], { mode: 'creation' })
        : emptyReviewMarkup;
      renderDcAllocator();
    }
  }
  function generationModeChanged() {
    setCreationTab(creationTab);
  }
  function review(entry) {
    entry.dcAttrs =
      remainingDcPoints() === 0 ? { ...dcAttrs } : normalizeDcAttrs(entry.dcAttrs, entry);
    dcAttrs = { ...entry.dcAttrs };
    customReviewed = entry;
    reviewed = entry;
    $('#creation-review').innerHTML = characterSheet(entry, [], { mode: 'creation' });
    renderDcAllocator();
  }
  async function ready() {
    if (creationTab === 'preset') return true;
    if (!generationEnabled(session.ai.generationOptions, 'protagonistApi')) return true;
    return context.generation.ensureReady('character');
  }
  events.on(dialog, 'click', (event) => {
    const tabBtn = event.target.closest('[data-creation-tab]');
    if (tabBtn && !pending) {
      setCreationTab(tabBtn.dataset.creationTab);
      return;
    }
    const genderCard = event.target.closest('[data-preset-gender]');
    if (genderCard && !pending) {
      presetGender = genderCard.dataset.presetGender === 'female' ? 'female' : 'male';
      if (creationTab !== 'preset') setCreationTab('preset');
      else syncPresetProtagonist();
    }
  });
  events.on($('#creation-preset-name'), 'input', (event) => {
    presetName = String(event.target.value || '');
    if (creationTab === 'preset') syncPresetProtagonist();
  });
  events.on($('#creation-preset-name-clear'), 'click', () => {
    presetName = '';
    const input = $('#creation-preset-name');
    if (input) {
      input.value = '';
      input.focus();
    }
    if (creationTab === 'preset') syncPresetProtagonist();
  });
  events.on($('#creation-dc-allocator'), 'click', (event) => {
    const presetBtn = event.target.closest('[data-dc-preset]');
    if (presetBtn) {
      const preset = DC_PROTAGONIST_PRESETS.find((item) => item.id === presetBtn.dataset.dcPreset);
      if (preset) {
        dcAttrs = { ...preset.attrs };
        renderDcAllocator();
      }
      return;
    }
    const stepBtn = event.target.closest('[data-dc-step]');
    if (!stepBtn) return;
    const [key, deltaRaw] = stepBtn.dataset.dcStep.split(':');
    const delta = Number(deltaRaw);
    if (!Object.hasOwn(dcAttrs, key) || !Number.isInteger(delta)) return;
    if (delta > 0 && remainingDcPoints() <= 0) return;
    const next = dcAttrs[key] + delta;
    if (next < DC_ATTR_MIN || next > DC_ATTR_MAX) return;
    dcAttrs[key] = next;
    renderDcAllocator();
  });
  const creationForm = $('#creation-form');
  const genderInput = creationForm.elements.namedItem('gender');
  const personalityInput = creationForm.elements.namedItem('personality');
  function syncPresetChips() {
    const genderVal = String(genderInput?.value || '').trim();
    for (const btn of creationForm.querySelectorAll('[data-gender-preset]')) {
      const choice = btn.dataset.genderPreset;
      const active = choice === '由AI决定' ? genderVal === '' : genderVal === choice;
      btn.setAttribute('aria-pressed', String(active));
    }
    const tokens = String(personalityInput?.value || '')
      .split(/[、,，\s]+/u)
      .map((item) => item.trim())
      .filter(Boolean);
    for (const btn of creationForm.querySelectorAll('[data-personality-preset]')) {
      const active = tokens.includes(btn.dataset.personalityPreset);
      btn.setAttribute('aria-pressed', String(active));
    }
  }
  syncPresetChips();
  events.on(creationForm, 'click', (event) => {
    const genderBtn = event.target.closest('[data-gender-preset]');
    if (genderBtn && genderInput) {
      const choice = genderBtn.dataset.genderPreset;
      genderInput.value = choice === '由AI决定' ? '' : choice;
      syncPresetChips();
      return;
    }
    const traitBtn = event.target.closest('[data-personality-preset]');
    if (traitBtn && personalityInput) {
      const trait = traitBtn.dataset.personalityPreset;
      const tokens = String(personalityInput.value || '')
        .split(/[、,，\n]+/u)
        .map((item) => item.trim())
        .filter(Boolean);
      const next = tokens.includes(trait)
        ? tokens.filter((item) => item !== trait)
        : [...tokens, trait];
      personalityInput.value = next.join('、');
      syncPresetChips();
    }
  });
  events.on(creationForm, 'input', (event) => {
    if (event.target === genderInput || event.target === personalityInput) syncPresetChips();
  });
  events.on($('#creation-form'), 'submit', async (event) => {
    event.preventDefault();
    if (pending || !$('#creation-form').reportValidity()) return;
    if (!$('#creation-form').elements.namedItem('name').value.trim()) {
      $('#creation-status').textContent = '请填写主角姓名。';
      return;
    }
    if (remainingDcPoints() !== 0) {
      $('#creation-status').textContent = `请先将六维属性配齐 ${DC_ATTR_BUDGET} 点再生成。`;
      return;
    }
    pending = true;
    $('#creation-generate').disabled = true;
    $('#creation-start').disabled = true;
    try {
      if (!(await ready()) || session.runtime.disposed) return;
      const values = new FormData($('#creation-form'));
      const attrSummary = DC_ATTRIBUTES.map((a) => `${a.label}${dcAttrs[a.key]}`).join(' / ');
      const brief =
        `六维属性偏好：${attrSummary}。\n` +
        `技能槽一：${values.get('skillType1')} · 风格：${values.get('skillStyle1') || '均衡泛用（由AI发挥）'}；` +
        `技能槽二：${values.get('skillType2')} · 风格：${values.get('skillStyle2') || '均衡泛用（由AI发挥）'}。共两个技能，普通攻击独立。\n` +
        fields
          .map(([key, label]) => `${label}：${String(values.get(key) || '').trim() || '由AI补全'}`)
          .join('\n');
      $('#creation-status').textContent =
        '正在生成你的完整设定与技能，请稍候；失败时可查看原始回复并本地修正。';
      $('#creation-cancel').hidden = false;
      const entry = await context.generation.generateProtagonist(brief, dcAttrs);
      if (!session.runtime.disposed) review(entry);
    } catch (failure) {
      if (!session.runtime.disposed)
        $('#creation-status').textContent = `生成未完成：${failure.message}。当前存档没有改变。`;
    } finally {
      pending = false;
      if (!session.runtime.disposed) {
        $('#creation-cancel').hidden = true;
        $('#creation-generate').disabled = !generationEnabled(
          session.ai.generationOptions,
          'protagonistApi',
        );
        $('#creation-start').disabled = !canStart();
        updateCreationStatus();
      }
    }
  });
  events.on($('#creation-start'), 'click', async () => {
    if (!canStart()) return;
    if (creationTab === 'preset') {
      const cleanName = presetName.trim();
      if (!cleanName) return;
      reviewed = buildPresetProtagonist({ gender: presetGender, name: cleanName, dcAttrs });
    }
    pending = true;
    try {
      if (!(await ready()) || session.runtime.disposed) return;
      session.runtime.needsStart = false;
      storage.removeItem('wanxiang.creation-pending.v1');
      session.ai.preparationSlot = 0;
      session.ai.preparationCharacter = reviewed.id;
      const campaign = newCampaign(reviewed);
      // Preserve both waiting-game saves across the newly created campaign.
      // Carry that progress into the newly created campaign instead of resetting it.
      campaign.workshop = session.ai.library.workshop;
      campaign.arcade = session.ai.library.arcade;
      awaitingPlayMode = true;
      context.generation.replaceLibrary(campaign);
      creationMotion.close();
      context.journey.returnInn();
      context.saves.createNewSave();
      const chosenModes = await playModePrompt.open(session.ai.generationOptions);
      if (session.runtime.disposed) return;
      for (const [key, val] of Object.entries(chosenModes || {})) {
        context.generation.setOption?.(key, val);
      }
      awaitingPlayMode = false;
      refresh();
      context.ledger?.sync();
      void context.generation.reserveFirstDungeon?.();
    } catch (failure) {
      if (!session.runtime.disposed) $('#creation-status').textContent = failure.message;
    } finally {
      awaitingPlayMode = false;
      pending = false;
    }
  });
  events.on($('#creation-api'), 'click', () => context.generation.open('', 'character'));
  events.on($('#creation-cancel'), 'click', () => context.generation.cancel());
  events.on($('#creation-load'), 'click', () => context.saves.open());
  events.on($('#creation-close'), 'click', () => {
    if (!pending) creationMotion.close();
  });
  events.on(dialog, 'cancel', (event) => {
    event.preventDefault();
    if (!session.runtime.needsStart && !pending) creationMotion.close();
  });
  events.on(dialog, 'close', refresh);
  events.on(optionalButtons, 'click', (event) => {
    const prepBtn = event.target.closest('[data-prep-item]');
    if (prepBtn) {
      const { prepItem } = prepBtn.dataset;
      if (prepItem === 'dining') context.dining?.open?.();
      else if (prepItem === 'prep') $('#party-toggle')?.click();
      else if (prepItem === 'potion') context.shop?.open?.({ vendingMachine: true });
      return;
    }
    const button = event.target.closest('[data-optional-guide]');
    if (!button) return;
    const key = button.dataset.optionalGuide;
    dialogue.show(OPTIONAL_GUIDES[key].lines, () => {
      state().optionalGuides[key] = true;
      context.generation.save();
      refresh();
    });
    refresh();
  });
  events.on(skipButton, 'click', () => {
    if (guide.dataset.optional === 'true') {
      state().optionalGuides.open = false;
      context.generation.save();
      refresh();
    } else if (guide.dataset.step === 'city-market') {
      state().tutorial = 'outing-door';
      context.generation.save();
      context.daily?.goHome?.();
      refresh();
    } else if (guide.dataset.step === 'outing-door') {
      tutorialTasks(state()).prepChecklistHidden = true;
      context.generation.save();
      refresh();
    } else if (inPrologue()) {
      skipPrologue();
    }
  });
  events.on($('#tutorial-action'), 'click', () => {
    const { step } = guide.dataset;
    if (step === 'ether') return advance('reward');
    if (step === 'city-market')
      return context.shop?.open?.({ cityId: 'starbell', returnToKitchen: true });
    if (['outing-door', 'map-mill', 'map-ruins'].includes(step)) {
      const target = $('#inn-frame iframe')?.contentWindow;
      if (target?.location.pathname.includes('street'))
        target.postMessage({ type: 'daily-open-atlas', preview: false }, location.origin);
      else if (context.daily?.openAtlas) context.daily.openAtlas();
      else {
        const preview = target?.assetPreview;
        if (preview) preview.moveTo('streetDoor');
        else context.shell.toast('场景正在载入，请稍候');
      }
      return;
    }
    if (step === 'summon-return') {
      const preview = $('#inn-frame iframe')?.contentWindow?.assetPreview;
      if (preview) preview.moveTo('summon');
      else context.shell.toast('酒馆正在载入，请稍候');
    } else {
      shown = null;
      refresh();
    }
  });
  events.on(document, 'click', (event) => {
    if (
      !learning(session.ai.library) ||
      session.runtime.mode !== 'battle' ||
      event.target.closest('#guide-dialogue')
    )
      return;
    const step = state().tutorial;
    if (step === 'extra' && session.selection.selectedCell === 0) advance('opening-action');
    if (step === 'timeline' && session.selection.inspectedEnemy) {
      const tasks = tutorialTasks(state());
      tasks.intent = true;
      tasks.journal = true;
      advance('swap');
    }
  });
  events.on($('#story-feed'), 'close', () => {
    if (learning(session.ai.library) && state().tutorial === 'swap') refresh();
  });
  events.on(document, 'gal-finished', (event) => {
    if (
      event.detail.owner === 'script' &&
      event.detail.completed &&
      learning(session.ai.library) &&
      state().tutorial === 'swap'
    )
      refresh();
  });
  return {
    generationModeChanged,
    open,
    review,
    refresh,
    init() {
      if (session.runtime.needsStart) open();
      else refresh();
    },
    resumed() {
      context.firstRun?.resumed();
      session.runtime.needsStart = false;
      storage.removeItem('wanxiang.creation-pending.v1');
      creationMotion.clear();
      dialog.close();
      refresh();
      context.ledger?.sync();
    },
    allowPortal(kind) {
      if (kind === 'script' && quickTestOverlordsEnabled(session.ai.generationOptions)) return true;
      const unlocked = session.ai.library.unlockedDungeons || [];
      const millOrLegacyUnlocked = unlocked.includes('mill') || unlocked.includes('ruins');
      if (
        kind === 'script' &&
        !state()?.completed &&
        learning(session.ai.library) &&
        !millOrLegacyUnlocked
      ) {
        context.shell.toast(
          '先从酒馆正门走出星钟城，亲脚前往近处的绿蕨磨坊记下坐标，再使用副本之门。',
        );
        return false;
      }
      if (
        kind === 'script' &&
        state()?.completed &&
        !state().firstRecruit &&
        guiding(session.ai.library)
      ) {
        context.shell.toast('先完成以太结算并在召唤之门迎接第一位同伴。');
        return false;
      }
      return true;
    },
    streetEntered() {
      if (!learning(session.ai.library) || state()?.completed) return;
      if (state()?.tutorial === 'outing-door') {
        state().tutorial = 'map-mill';
        context.generation.save();
        refresh();
      }
    },
    tavernEntered() {
      if (!learning(session.ai.library) || state()?.completed) return;
      if (['map-mill', 'map-ruins'].includes(state()?.tutorial)) {
        state().tutorial = 'outing-door';
        context.generation.save();
        refresh();
      }
    },
    ruinsReached() {
      if (!learning(session.ai.library) || state()?.completed) return;
      if (['outing-door', 'map-mill', 'map-ruins'].includes(state()?.tutorial)) {
        state().tutorial = 'mill-arrived';
        context.generation.save();
        refresh();
      }
    },
    summonCompanion() {
      if (!state() || state().firstRecruit) return false;
      if (!state().completed) {
        context.shell.toast('先完成绿蕨磨坊探索，取得召唤契约后再来。');
        return true;
      }
      if (dialogue.open) return true;
      const entry = context.generation.recruitFirstCompanion();
      if (entry) {
        context.audio.play('gate');
        shown = null;
        refresh();
      }
      return true;
    },
    summonVisible(visible) {
      if (visible && state()?.tutorial === 'summon-return') advance('summon-guide');
    },
    actionQueued() {
      if (!inPrologue()) return;
      if (
        state().tutorial === 'swap' &&
        session.battle.forecast.valid &&
        session.battle.forecast.events.some((event, index, events) => {
          if (event.type !== 'swap' || event.targets.some(Boolean)) return false;
          const before = index ? events[index - 1].after : session.battle.state;
          const vacated = before.formation.indexOf(event.actor);
          return (
            vacated >= 0 &&
            vacated < 3 &&
            events
              .slice(index + 1)
              .some(
                (later) =>
                  later.type === 'enemy' &&
                  later.targets.length === 0 &&
                  !later.after.formation[vacated],
              )
          );
        })
      )
        advance('swap-confirm');
      else if (
        state().tutorial === 'slow' &&
        session.battle.plan.some(
          (action) => action.kind === 'item' && action.item === 'slow-potion',
        )
      )
        advance('slow-confirm');
      if (
        ['extra', 'opening-action'].includes(state().tutorial) &&
        session.battle.state.phase === 'opening'
      )
        advance('opening-confirm');
    },
    beforeCommit() {
      if (!inPrologue()) return true;
      const issue = prologueCommitIssue(
        state(),
        session.journey.expedition.prologueBattle.stage,
        session.battle.state,
        session.battle.forecast,
      );
      if (issue) {
        context.shell.toast(issue);
        return false;
      }
      if (
        ['extra', 'opening-action', 'opening-confirm'].includes(state().tutorial) &&
        session.battle.state.phase === 'opening' &&
        !session.battle.plan.length
      ) {
        context.shell.toast('先在◇格编排一次1 AP行动，再确认结算');
        return false;
      }
      return true;
    },
    intentViewed() {
      if (!inPrologue()) return;
      tutorialTasks(state()).intent = true;
      if (state().tutorial === 'crossfire') {
        tutorialTasks(state()).crossfire = true;
        advance('slow');
      } else if (state().tutorial === 'timeline') {
        tutorialTasks(state()).journal = true;
        advance('swap');
      }
      context.generation.save();
    },
    roundFinished(opening, result) {
      if (inFirstMillRun()) {
        const campaign = state();
        const tasks = tutorialTasks(campaign);
        recordTutorialResult(campaign, opening, result);
        if (
          session.battle.state.encounter === 4 &&
          !tasks.millArmourLesson &&
          result.events.some(
            (event, idx) =>
              event.type === 'enemy' &&
              event.actor === 'millVoleAlpha' &&
              event.after.units.millVoleAlpha?.block >
                (idx ? result.events[idx - 1].after.units.millVoleAlpha?.block || 0 : 0),
          )
        ) {
          tasks.millArmourLesson = true;
          context.generation.save();
          dialogue.show(EDITH_LESSONS['mill-boss-armour'].lines, () => refresh(), {
            title: '磨坊首领 · 护盾化解',
          });
        }
        return;
      }
      if (!inPrologue()) return;
      recordTutorialResult(state(), opening, result);
      if (!opening && state().tutorial === 'swap-confirm') advance('dodge-done');
      if (state().tutorial === 'slow-confirm' && tutorialTasks(state()).slow) advance('slow-done');
      const tasks = tutorialTasks(state());
      if (
        session.journey.expedition.prologueBattle.stage === 1 &&
        session.battle.state.phase === 'plan' &&
        !tasks.breakLesson &&
        result.events.some((event) =>
          event.statusTriggers?.some((trigger) => trigger.type === 'break'),
        )
      ) {
        tasks.breakLesson = true;
        advance('boss-break');
      }
      if (opening && ['extra', 'opening-action', 'opening-confirm'].includes(state().tutorial))
        advance('timeline');
    },
    battleStarted() {
      if (inPrologue()) {
        const { stage } = session.journey.expedition.prologueBattle;
        advance(stage === 0 ? 'extra' : 'crossfire');
        return;
      }
      if (inFirstMillRun()) {
        const enc = session.battle.state.encounter;
        const tasks = tutorialTasks(state());
        const stepByEncounter = {
          0: 'mill-carryover',
          1: 'mill-vulnerable',
          2: 'mill-elite',
          3: 'mill-synergy',
          4: 'mill-boss-mana',
        };
        const stepKey = stepByEncounter[enc];
        if (enc === 4) ensureMillManaPotion(true);
        if (stepKey && !tasks[`mill-step-${enc}`]) {
          tasks[`mill-step-${enc}`] = true;
          state().tutorial = stepKey;
          context.generation.save();
          if (enc === 4) {
            // Let the newly awakened corridor ring scene trigger right after Edith's brief mana-potion tip
            shown = stepKey;
            dialogue.show(
              EDITH_LESSONS[stepKey].lines,
              () => {
                guide.hidden = true;
                context.emblems?.check?.();
              },
              { title: EDITH_LESSONS[stepKey].title },
            );
            return;
          }
          shown = stepKey;
          dialogue.show(EDITH_LESSONS[stepKey].lines, () => refresh(), {
            title: EDITH_LESSONS[stepKey].title,
          });
          return;
        }
      }
      refresh();
      context.emblems?.check?.();
      const campaign = state();
      if (
        campaign &&
        session.battle.state.formation.slice(3).some(Boolean) &&
        !tutorialTasks(campaign).rearSwapTip
      ) {
        tutorialTasks(campaign).rearSwapTip = true;
        context.generation.save();
        dialogue.show(REAR_SWAP_TIP);
      }
    },
    prologueStageWon(stage) {
      if (stage !== 0) return Promise.resolve();
      ensurePrologueSlowPotion(false);
      return new Promise((resolve) => {
        let launched = false;
        const launchStage1 = () => {
          if (launched) return;
          launched = true;
          void context.journey?.startPrologueBattle?.(1);
          resolve();
        };
        dialogue.show(PROLOGUE_INTERLUDE, launchStage1, {
          title: '晴风旷野 · 余波再临',
          backdrop: {
            image: rpBackground('wilderness', 2),
            scale: 1.06,
            blur: 1,
            bri: 0.8,
            sat: 1.04,
            mood: 'warm',
            cinemaBars: true,
          },
          skipExitAnimation: true,
          beforeExit: async () => {
            launchStage1();
            await new Promise((resolve) => requestAnimationFrame(resolve));
          },
        });
      });
    },
    prologueCompleted() {
      const campaign = state();
      if (!campaign) return Promise.resolve();
      tutorialTasks(campaign).prologueDone = true;
      grantStarterGearAndJewel();
      diningState(session.ai.library).tutorial = 'buy';
      campaign.tutorial = 'city-market';
      context.generation.save();
      context.daily?.enterCityMarket?.();
      shown = 'city-market';
      return new Promise((resolve) => {
        dialogue.show(
          PROLOGUE_VICTORY,
          () => {
            shown = null;
            refresh();
            resolve();
          },
          {
            title: '晴风旷野 · 入城之路',
            backdrop: {
              image: rpBackground('wilderness', 2),
              scale: 1.05,
              blur: 1,
              bri: 0.82,
              sat: 1.05,
              mood: 'warm',
            },
          },
        );
      });
    },
    skipPrologue,
    battleWon(complete) {
      if (!learning(session.ai.library) || !complete) return;
      state().completed = true;
      state().tutorial = 'ether';
      shown = null;
      context.generation.save();
      refresh();
    },
    placeOpened(key, onComplete) {
      return playPlaceGuide(key, onComplete);
    },
    chatOpened() {
      playPlaceGuide('chat');
    },
    chatFinished() {},
    purchased() {
      if (!state()) return;
      tutorialTasks(state()).prepPotionDone = true;
      context.generation.save();
      refresh();
    },
    equipmentExchangeOpened() {
      return false;
    },
    equipmentExchangeLearned() {},
    preparationOpened() {
      playPlaceGuide('prep');
    },
    recruitPreparationPending: () => Boolean(recruitPreparationStep()),
    renderRecruitPreparation,
    recruitPreparationSelected,
    vendingOpened() {
      playPlaceGuide('potion');
    },
    vendingClosed() {},
    ingredientBought() {
      if (state()?.tutorial !== 'city-market') return;
      const dining = diningState(session.ai.library);
      const inv = dining.inventory;
      if ((inv.bread || 0) >= 1 && (inv.cheese || 0) >= 1) {
        dining.tutorial = 'cook';
        state().tutorial = 'outing-door';
        context.generation.save();
        context.shop?.close?.();
        context.daily?.goHome?.();
        refresh();
        context.shell.toast('食材已买齐！回到万象酒馆后可共餐、整备或直接出发。');
      }
    },
    mealCompleted() {
      if (!state()) return;
      diningState(session.ai.library).tutorial = 'done';
      tutorialTasks(state()).prepMealDone = true;
      context.generation.save();
      refresh();
    },
    prepUpdated,
    prepTabViewed(tab) {
      if (tab === 'skill' && state()) {
        tutorialTasks(state()).prepSkillTab = true;
        context.generation.save();
        refresh();
      }
    },
    tripStarted() {
      if (state()?.optionalGuides?.open) {
        state().optionalGuides.open = false;
        context.generation.save();
        refresh();
      }
    },
    allowReturn() {
      if (
        quickTestOverlordsEnabled(session.ai.generationOptions) ||
        session.journey.expedition?.exploration?.quickTestBoss
      )
        return true;
      if (state()?.tutorial === 'ether') {
        const galStage = document.querySelector('#gal-stage');
        const galVisible = Boolean(galStage && !galStage.hidden);
        if (dialogue.open && (!context.gal?.enabled || galVisible)) return false;
        state().tutorial = 'reward';
        context.generation.save();
        return true;
      }
      return true;
    },
    isDialogueOpen() {
      return !!dialogue.open;
    },
    dispose() {
      playModePrompt.dispose();
      creationMotion.clear();
      highlight(null);
      dialog.remove();
      guide.remove();
      dialogue.dispose();
    },
  };
}
