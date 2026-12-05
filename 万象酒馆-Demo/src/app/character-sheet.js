import { resourceText } from '../resource-text.js';
import { compileCharacterCombat, restoreGrowth, RARITIES, xpToNext } from '../growth.js';
import { BUFFS } from '../data.js';
import { characterPresentation } from '../ai/character-presentation.js';
import { escapeText } from '../ui.js';
import { html } from '../shared/html.js';
import { portraitUrl } from '../catalog.js';
import { ability } from '../data.js';
import { battleResourceLimits } from '../engine.js';
import { isUniversalSkill } from '../learnable-skills.js';
import { finalPassiveText, finalSkillText } from '../skill-text.js';
import { damageTypeChip, inferDamageType, resolveBasicAttackType } from '../damage-types.js';
import { DC_ATTRIBUTES, attrMod, formatMod, normalizeDcAttrs } from '../dc.js';

const targets = {
  enemy: '一名敌人',
  ally: '一名队友',
  self: '自身',
  allAllies: '全体队友',
  allEnemies: '全体敌人',
  opposite: '正对位敌人',
  lowestEnemy: '生命最低的敌人',
  lowestAlly: '生命比例最低的队友',
};
function effectText(effect) {
  if (effect.type === 'buff') return `${BUFFS[effect.buff].name} +${effect.value}层`;
  if (effect.type === 'cleanse')
    return effect.buffs
      ? `净化：${effect.buffs.map((key) => BUFFS[key].name).join('、')}`
      : '净化所有负面状态';
  if (effect.type === 'mark') return `标记 +${effect.value}层`;
  return `${{ damage: '基础伤害', heal: '治疗', shield: '护盾', selfHeal: '自身治疗', selfMana: '自身回复法力' }[effect.type]} ${effect.value}`;
}
function abilitySheet(skill, design, label, markName, actorDef = null, options = {}) {
  const cost =
    label === '入场技'
      ? '换入前场时自动触发'
      : skill.passive
        ? `被动 · ${skill.location}`
        : `${skill.ap} AP · ${skill.mp} sp${skill.hp ? ` · ${skill.hp} hp` : ''}`;
  const effects = skill.passive
    ? [finalPassiveText(skill, markName)]
    : label === '普攻'
      ? [
          ...(skill.effects || []).map(effectText),
          ...(actorDef?.basicAttackMark && markName
            ? [
                `命中后获得${actorDef.basicAttackMark}层${markName}（最多${actorDef.mechanicMark?.max || 3}层）`,
              ]
            : []),
        ]
      : skill.mechanic ||
          skill.adjacentAllies ||
          skill.consumeMarkCount ||
          skill.basicAttackInjuredMark ||
          skill.effects?.some(
            (effect) =>
              effect.when || effect.perMark || effect.consumeMark || effect.type === 'mark',
          )
        ? [finalSkillText(skill, markName)]
        : (skill.effects || []).map(effectText);
  const motion = escapeText(
    resourceText(design?.description || '这位旅人的档案尚未记载具体动作。'),
  );
  const dmgTypeBadge = damageTypeChip(
    skill.passive
      ? null
      : label === '普攻'
        ? resolveBasicAttackType(actorDef)
        : inferDamageType(skill, actorDef),
    { size: 15 },
  );
  const openAttr = options.defaultOpen ? ' open' : '';
  const abilityAttrs = `class="character-ability" data-character-ability="${escapeText(label)}"${openAttr}`;
  return html`<details ${abilityAttrs}>
    <summary>
      ${dmgTypeBadge}<span class="ability-kind">${label}</span
      ><strong>${escapeText(skill.name)}</strong><small>${escapeText(cost)}</small>
    </summary>
    <div class="ability-content">
      <div class="ability-mechanics">
        <span>${escapeText(skill.passive ? skill.location : targets[skill.target] || '')}</span
        >${effects.map((text) => html`<b>${escapeText(resourceText(text))}</b>`).join('')}
      </div>
      ${skill.passive ? '' : html`<p class="ability-motion">${motion}</p>`}
    </div>
  </details>`;
}

/** Presentation joins compiled values with readable lore; neither layer is modified. */
export function characterSheet(entry, equipment = [], options = {}) {
  const model = characterPresentation(
      typeof entry.display?.worldbook === 'string'
        ? { ...entry, setting: { ...entry.setting, worldbook: entry.display.worldbook } }
        : entry,
    ),
    combat = compileCharacterCombat(entry, equipment);
  const limits = battleResourceLimits(combat);
  const dcAttrs = normalizeDcAttrs(entry.dcAttrs, entry);
  const growth = restoreGrowth(entry.growth, entry.id, entry.combat);
  const isPrep = options.mode === 'preparation';
  const isCreation = options.mode === 'creation';
  const attack = ability(combat.id, 'attack', { [combat.id]: combat });
  const identityBadge =
    entry.presetGender || entry.id === 'character-qingyuan'
      ? '天穹坠光者'
      : entry.source === 'official'
        ? '同行伙伴'
        : '酒馆旅人';

  const nextExp = xpToNext(growth.level);
  const expPercent = Math.min(100, Math.max(0, Math.round((growth.xp / nextExp) * 100)));

  const abilities = html`<section class="character-abilities">
    <h3>
      战斗方式
      <small>${isPrep || isCreation ? '点击战技展开数值、联动与动作' : '展开查看数值与动作'}</small>
    </h3>
    ${abilitySheet(attack, model.attack, '普攻', combat.mechanicMark?.name, combat)}
    ${combat.skills
      .map((skill, index) => {
        const label = isUniversalSkill(skill) ? '特技' : skill.passive ? '被动' : '技能';
        return abilitySheet(skill, model.skills[index], label, combat.mechanicMark?.name, combat);
      })
      .join('')}
    ${
      combat.entrySkill
        ? abilitySheet(
            combat.entrySkill,
            model.entrySkill,
            '入场技',
            combat.mechanicMark?.name,
            combat,
          )
        : ''
    }
  </section>`;

  const biography = html`<div class="character-biography">
    ${model.sections
      .map(
        (section) =>
          html`<section>
            <h3>${section.title}</h3>
            <p>${escapeText(section.text)}</p>
          </section>`,
      )
      .join('')}${
      model.fallback
        ? html`<section>
            <h3>旅人设定</h3>
            <p>${escapeText(model.fallback)}</p>
          </section>`
        : ''
    }
  </div>`;

  const dossierContent =
    isPrep || isCreation
      ? html`${options.equipmentMarkup || ''}${abilities}
          <details class="character-lore-fold">
            <summary class="lore-fold-summary">
              <span class="lore-summary-badge">📜 设定档案</span>
              <strong class="lore-summary-title">角色生平、外貌与世界书设定</strong>
              <span class="lore-summary-hint">点击展开详细设定 ▾</span>
            </summary>
            ${biography}
          </details>`
      : html`${biography}${abilities}`;

  return html`<div class="character-sheet">
    <aside class="character-identity">
      <div class="identity-art">
        <img src="${portraitUrl(combat)}" alt="${escapeText(model.name)}的立绘" /><span
          >${escapeText(identityBadge)}</span
        >
      </div>
      <div class="identity-body">
        <h2>${escapeText(model.name)}</h2>
        <div class="identity-rank-line">
          <span class="identity-level-badge"
            ><small>LV.</small><strong>${combat.level}</strong></span
          >
          <span class="identity-rarity-tag rarity-${growth.rarity}"
            >${RARITIES[growth.rarity].name}</span
          >
        </div>
        <div class="identity-exp-widget" title="经验值：${growth.xp} / ${nextExp} EXP">
          <div class="exp-widget-labels">
            <span class="exp-title">EXP 经验进阶</span>
            <span class="exp-numbers">${growth.xp} / ${nextExp} (${expPercent}%)</span>
          </div>
          <div class="exp-track">
            <div class="exp-fill" style="width: ${expPercent}%"></div>
          </div>
        </div>
        <div class="identity-tags">
          <span>${escapeText(model.gender)}</span><span>${escapeText(model.age)}</span>
          ${model.traits.map((trait) => html`<span title="${escapeText(trait.label)}">${escapeText(trait.value)}</span>`).join('')}
        </div>
        <dl class="identity-stats">
          <div>
            <dt>生命</dt>
            <dd>${limits.hp}</dd>
          </div>
          <div>
            <dt>蓝量</dt>
            <dd>${limits.mp}</dd>
          </div>
          <div>
            <dt>开场护盾</dt>
            <dd>${combat.startingShield || 0}</dd>
          </div>
          <div>
            <dt>攻击力</dt>
            <dd>${combat.attack}</dd>
          </div>
          <div>
            <dt>行动次数</dt>
            <dd>${combat.limit}</dd>
          </div>
        </dl>
        <div class="identity-dc-grid" aria-label="六维属性与检定修正">
          ${DC_ATTRIBUTES.map((attr) => {
            const val = dcAttrs[attr.key];
            const mod = formatMod(attrMod(val));
            return html`<div class="identity-dc-item" title="${attr.desc}">
              <span>${attr.label}</span>
              <strong>${val}</strong>
              <small>${mod}</small>
            </div>`;
          }).join('')}
        </div>
      </div>
    </aside>
    <div class="character-dossier">${dossierContent}</div>
  </div>`;
}
