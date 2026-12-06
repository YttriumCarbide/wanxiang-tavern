import { storeBondStory } from './bond-stories.js';
import { deliverJourneyEquipment, instantiateEquipmentFromDescriptor } from './equipment.js';
import { normalizeInvitationTopics } from './invitation.js';
import { dungeonMemoryText, memoryHash } from './memory.js';

const nameKey = (name) =>
  String(name || '')
    .normalize('NFKC')
    .trim()
    .toLowerCase();

function storeSummary(record, text, original) {
  if (record && text?.trim())
    record.summary = { text: text.trim(), sourceHash: memoryHash(original) };
}

/** A preview of victory is not a claim. Apply it only when the original run is settled. */
export function applyDungeonVariables(library, job, result) {
  const { runId, scriptId, title, map, level, npcPlaceholders, seen, won } = job;
  const record = library.history.find((entry) => entry.runId === runId);
  const victory = won && record?.complete;
  const knownNames = new Set([
    ...library.characters.map((entry) => nameKey(entry.setting.name)),
    ...(library.refinedNpcs || []).map(nameKey),
  ]);
  for (const npc of result.npcs) {
    const name = nameKey(npc.name);
    const placeholder = npcPlaceholders.find((entry) => nameKey(entry.name) === name);
    if (!placeholder || knownNames.has(name) || (!victory && !seen.includes(placeholder.encounter)))
      continue;
    const source = { runId, scriptId, title, map, encounter: placeholder.encounter };
    const existing = library.archives.npcs.find((entry) => nameKey(entry.name) === name);
    if (existing?.sources.some((entry) => entry.runId === runId)) continue;
    const content = `外貌：${npc.appearance}\n经历：${npc.history}`;
    if (existing) {
      if (!existing.content.includes(content)) existing.content += `\n\n【${title}】\n${content}`;
      existing.sources.push(source);
    } else {
      library.archives.npcs.push({
        id: `npc-${runId}-${npcPlaceholders.indexOf(placeholder)}`,
        name: npc.name.trim(),
        content,
        keywords: [npc.name.trim()],
        sources: [source],
      });
    }
  }
  storeBondStory(library, result.bond);
  if (!victory) return [];
  storeSummary(record, result.summary, dungeonMemoryText(record));
  if (result.nextHook?.trim()) {
    record.nextHook = { ...record.nextHook, setting: result.nextHook.trim() };
    const route = library.exploration[map];
    const visit = route?.history.find((entry) => entry.runId === runId);
    if (visit) {
      visit.unresolvedHook = record.nextHook;
      if (route.history.at(-1) === visit) {
        for (const node of route.frontier) node.continuation = record.nextHook.setting;
      }
    }
  }
  for (const [index, descriptor] of result.equipment.entries()) {
    const id = `variable-${runId}-${index}`;
    if (library.equipment.catalog.some((entry) => entry.id === id)) continue;
    const { template } = instantiateEquipmentFromDescriptor(
      {
        ...descriptor,
        id,
        level,
        source: { runId, scriptId, sourceName: title, title, map },
      },
      { visitId: runId },
    );
    library.equipment.catalog.push(template);
  }
  return deliverJourneyEquipment(library);
}

export function applyInvitationVariables(library, id, result) {
  const record = library.invitationHistory.find((entry) => entry.id === id);
  if (!record) return false;
  const topics = normalizeInvitationTopics(result.topics);
  storeSummary(record, result.summary, record.text);
  // A slow earlier request must not replace topics for a more recent meeting.
  if (library.invitationHistory.findLast((entry) => entry.member === record.member) === record) {
    (library.daily.memory.invitationTopics ||= {})[record.member] = topics;
  }
  storeBondStory(library, result.bond);
  return true;
}
