import { dungeonLoot } from './archives.js';
import { ITEMS } from './content/items.js';
import { INGREDIENTS } from './content/dining.js';
import { findGemById, gemBonusText } from './content/gems.js';
import { findDecorationById, socketSlotGlyph } from './content/decorations.js';
import { findEquipmentSkill } from './content/equipment-skills.js';
import { EMBLEMS } from './emblems.js';
import { equipmentInstanceView, resolveEquipmentTemplate } from './equipment.js';
import { equipmentDescription, finalPassiveText, finalSkillText } from './skill-text.js';

export function recordExpeditionHarvest(expedition, claimId, rewards = {}) {
  if (!expedition || typeof claimId !== 'string' || !claimId) return;
  expedition.harvest ||= {
    claimed: [],
    totals: {
      gold: 0,
      ether: 0,
      summonContracts: 0,
      equipmentVouchers: 0,
      items: {},
      ingredients: {},
    },
    gems: [],
    decorations: [],
    emblemIds: [],
    equipmentIds: [],
  };
  const harvest = expedition.harvest;
  if (harvest.claimed.includes(claimId)) return;
  harvest.claimed.push(claimId);
  for (const key of ['gold', 'ether', 'summonContracts', 'equipmentVouchers'])
    harvest.totals[key] += rewards[key] || 0;
  for (const [id, count] of Object.entries(rewards.items || {}))
    if (ITEMS[id]) harvest.totals.items[id] = (harvest.totals.items[id] || 0) + count;
  for (const [id, count] of Object.entries(rewards.ingredients || {}))
    if (INGREDIENTS[id])
      harvest.totals.ingredients[id] = (harvest.totals.ingredients[id] || 0) + count;
  harvest.gems.push(...(rewards.gems || []));
  harvest.decorations.push(...(rewards.decorations || []));
  harvest.emblemIds.push(...(rewards.emblemIds || []).filter((id) => typeof id === 'string'));
  harvest.equipmentIds.push(...(rewards.equipmentIds || []).filter((id) => typeof id === 'string'));
}

export function buildExpeditionHarvest(library, expedition, runId, extraEther = 0) {
  const harvest = expedition.harvest || {
    totals: {},
    gems: [],
    decorations: [],
    emblemIds: [],
    equipmentIds: [],
  };
  const totals = harvest.totals || {};
  const loot = dungeonLoot(library, runId);
  const owned = library.equipment?.owned || [];
  const equipmentIds = new Set(harvest.equipmentIds || []);
  const matchedInstances = [
    ...owned.filter((item) => equipmentIds.has(item.id)),
    ...owned.filter((item) => runId && item.source?.runId === runId && !equipmentIds.has(item.id)),
  ];
  const equipment = matchedInstances.map((instance) => {
    const template = resolveEquipmentTemplate(library, instance.templateId || instance.id);
    const view = equipmentInstanceView(template, instance) || instance;
    return {
      id: instance.id,
      name: view.name,
      categoryLabel: view.categoryLabel || view.category || '装备',
      qualityLabel: view.qualityLabel || view.quality || '普通',
      quality: view.quality || 'common',
      level: view.level || 1,
      description: equipmentDescription(view),
    };
  });
  const gems = (harvest.gems || [])
    .map(({ gemId, instanceId }) => {
      const gem = findGemById(gemId);
      return gem
        ? {
            gemId,
            instanceId,
            name: gem.name,
            rarity: gem.rarity,
            description: gemBonusText(gem.dcBonus),
          }
        : null;
    })
    .filter(Boolean);
  const decorations = (harvest.decorations || [])
    .map(({ decorationId, instanceId }) => {
      const deco = findDecorationById(decorationId);
      if (!deco) return null;
      const skill = findEquipmentSkill(deco.skillId);
      return {
        decorationId,
        instanceId,
        name: deco.name,
        rarity: deco.rarity,
        slotGlyph: socketSlotGlyph(deco.slotSize || 1),
        skillName: deco.skillName || skill?.name || '',
        description:
          (skill && (finalPassiveText(skill) || finalSkillText(skill))) || deco.summary || '',
      };
    })
    .filter(Boolean);
  return {
    totals: { ...totals, ether: (totals.ether || 0) + (extraEther > 0 ? extraEther : 0) },
    gems,
    decorations,
    equipment,
    emblems: (harvest.emblemIds || []).map((id) => ({
      id,
      name: EMBLEMS[id]?.emblem?.name || id,
      summary: EMBLEMS[id]?.skill?.text || '',
    })),
    treasures: loot.map((item) => ({
      name: item.name,
      description: item.description,
      value: item.value,
    })),
    items: Object.entries(totals.items || {})
      .filter(([id]) => ITEMS[id])
      .map(([id, count]) => ({
        id,
        name: ITEMS[id].name,
        count,
        description: ITEMS[id].description || ITEMS[id].text || '',
      })),
    ingredients: Object.entries(totals.ingredients || {})
      .filter(([id]) => INGREDIENTS[id])
      .map(([id, count]) => ({
        id,
        name: INGREDIENTS[id].name,
        count,
        description: INGREDIENTS[id].note || INGREDIENTS[id].description || '',
      })),
  };
}
