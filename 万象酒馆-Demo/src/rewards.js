import { ITEMS, restoreBag } from './content/items.js';
import { grantGem } from './equipment.js';
import { findGemById } from './content/gems.js';
import { findDecorationById } from './content/decorations.js';
import { grantDecoration } from './equipment.js';

export function battleCurrency(boss = false) {
  const gold = boss ? 100 : 20;
  return { gold, ether: gold };
}

export function restoreInventory(value) {
  const count = value?.summonContracts;
  const vouchers = value?.equipmentVouchers;
  return {
    bagUnlocked: value?.bagUnlocked === true,
    items: restoreBag(value?.items),
    summonContracts: Number.isSafeInteger(count) && count >= 0 ? Math.min(count, 999999) : 0,
    equipmentVouchers:
      Number.isSafeInteger(vouchers) && vouchers >= 0 ? Math.min(vouchers, 999999) : 0,
    gold:
      Number.isSafeInteger(value?.gold) && value.gold >= 0 ? Math.min(value.gold, 999999999) : 0,
    ether:
      Number.isSafeInteger(value?.ether) && value.ether >= 0 ? Math.min(value.ether, 999999999) : 0,
  };
}

/** Victory is confirmed by the encounter engine; claiming the same result cannot mint items twice. */
export function claimBattleRewards(library, claimId, rewards) {
  if (typeof claimId !== 'string' || !claimId) throw Error('奖励结算标识无效');
  library.inventory ||= restoreInventory();
  library.rewardClaims ||= [];
  if (library.rewardClaims.includes(claimId)) return false;
  const count = rewards.summonContracts;
  const gold = rewards.gold ?? 0;
  const ether = rewards.ether ?? 0;
  const equipmentVouchers = rewards.equipmentVouchers ?? 0;
  if (
    !Number.isSafeInteger(count) ||
    count < 0 ||
    !Number.isSafeInteger(gold) ||
    gold < 0 ||
    !Number.isSafeInteger(ether) ||
    ether < 0 ||
    !Number.isSafeInteger(equipmentVouchers) ||
    equipmentVouchers < 0
  )
    throw Error('奖励数量无效');
  const items = rewards.items ?? {};
  if (
    !items ||
    typeof items !== 'object' ||
    Array.isArray(items) ||
    Object.entries(items).some(
      ([id, value]) => !ITEMS[id] || !Number.isSafeInteger(value) || value < 0,
    )
  )
    throw Error('道具奖励无效');
  const gems = Array.isArray(rewards.gems) ? rewards.gems : [];
  if (
    gems.some(
      (entry) =>
        !entry ||
        typeof entry.gemId !== 'string' ||
        !findGemById(entry.gemId) ||
        typeof entry.instanceId !== 'string' ||
        !entry.instanceId,
    )
  )
    throw Error('宝石奖励无效');
  const decorations = Array.isArray(rewards.decorations) ? rewards.decorations : [];
  if (
    decorations.some(
      (entry) =>
        !entry ||
        typeof entry.decorationId !== 'string' ||
        !findDecorationById(entry.decorationId) ||
        typeof entry.instanceId !== 'string' ||
        !entry.instanceId,
    )
  )
    throw Error('宝珠奖励无效');
  const decorationIds = new Set(decorations.map((entry) => entry.instanceId));
  if (decorationIds.size !== decorations.length) throw Error('宝珠奖励标识重复');
  const currentDecorations = library.equipment?.decorations || [];
  if (
    decorations.some((entry) =>
      currentDecorations.some((owned) => owned.id === entry.instanceId),
    ) ||
    currentDecorations.length + decorations.length > 2000
  )
    throw Error('宝珠背包已满或奖励标识重复');
  library.inventory.summonContracts = Math.min(999999, library.inventory.summonContracts + count);
  library.inventory.gold = Math.min(999999999, (library.inventory.gold || 0) + gold);
  library.inventory.ether = Math.min(999999999, (library.inventory.ether || 0) + ether);
  library.inventory.equipmentVouchers = Math.min(
    999999,
    (library.inventory.equipmentVouchers || 0) + equipmentVouchers,
  );
  if (Object.keys(items).length) {
    library.inventory.items = restoreBag(library.inventory.items);
    for (const [id, value] of Object.entries(items))
      library.inventory.items[id] = Math.min(9999, library.inventory.items[id] + value);
    library.inventory.bagUnlocked = true;
  }
  for (const entry of gems) {
    if (!library.equipment?.owned?.some((item) => item.id === entry.instanceId)) {
      grantGem(library, entry.gemId, entry.instanceId);
    }
  }
  for (const entry of decorations) grantDecoration(library, entry.decorationId, entry.instanceId);
  library.rewardClaims.push(claimId);
  library.rewardClaims = library.rewardClaims.slice(-2000);
  return true;
}
