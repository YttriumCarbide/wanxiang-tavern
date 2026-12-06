import { officialCharacter } from './ai/library.js';
import { HEROES } from './data.js';

const PANDORA_ID = 'official-pandora';

export function recordSettlement(library, id) {
  library.progression ||= { settlements: [], pandoraJoined: false, swapLesson: 'none' };
  if (typeof id !== 'string' || !id) throw Error('副本结算标识无效');
  if (!library.progression.settlements.includes(id)) library.progression.settlements.push(id);
}
export function pandoraEligible(library) {
  return (
    !library.progression?.pandoraJoined &&
    library.progression?.settlements.length >= 2 &&
    !library.characters.some((member) => member.id === 'official-pandora')
  );
}
export function joinPandora(library) {
  if (!pandoraEligible(library)) return false;
  if (library.characters.length >= 100) throw Error('角色池已满，请先整理角色再迎接潘多拉');
  library.characters.push(officialCharacter('pandora'));
  const empty = library.party.indexOf(null);
  if (empty >= 0) library.party[empty] = 'official-pandora';
  library.progression.pandoraJoined = true;
  library.progression.swapLesson = 'pending';
  library.progression.entryLesson = 'pending';
  library.prepared = null;
  return true;
}
export function performedFrontRearSwap(state, result) {
  return result.events.some((event, index) => {
    if (event.type !== 'swap') return false;
    const before = index ? result.events[index - 1].after : state;
    return (
      before.formation.indexOf(event.actor) >= 3 &&
      event.after.formation.indexOf(event.actor) >= 0 &&
      event.after.formation.indexOf(event.actor) < 3
    );
  });
}

function entryLessonPending(library, node) {
  return (
    node?.map === 'mill' &&
    node.nodeId === 'mill-3-loft' &&
    !node.replay &&
    ['pending', 'ready'].includes(library.progression?.entryLesson)
  );
}

export function prepareEntryLesson(library, node) {
  if (!entryLessonPending(library, node)) return;
  const index = library.party.indexOf(PANDORA_ID);
  if (index >= 3) return;
  const emptyRear = library.party.indexOf(null, 3);
  if (index >= 0) {
    const rear = emptyRear >= 0 ? emptyRear : 3;
    [library.party[index], library.party[rear]] = [library.party[rear], library.party[index]];
  } else if (emptyRear >= 0 && library.characters.some(({ id }) => id === PANDORA_ID)) {
    library.party[emptyRear] = PANDORA_ID;
  }
}

export function entryLessonActor(library, expedition) {
  if (
    expedition?.index !== 0 ||
    expedition.ambushBattle ||
    expedition.developerEncounter ||
    !entryLessonPending(library, expedition.exploration)
  )
    return null;
  const slot = expedition.partyIds?.indexOf(PANDORA_ID);
  return slot >= 3 ? HEROES[slot]?.id || null : null;
}

export function performedRetreat(state, result) {
  return result.events.some((event, index) => {
    if (event.type !== 'swap') return false;
    const before = index ? result.events[index - 1].after : state;
    return before.formation.slice(0, 3).some((id) => id && event.after.formation.indexOf(id) >= 3);
  });
}
