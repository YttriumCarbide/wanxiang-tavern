import { HEROES } from './data.js';
import { addPairAffection } from './relationships.js';

/** Called only for direct attack damage; poison, bleed and generated procs never enter here. */
export function recordCooperationHit(state, actor, enemy, damage) {
  if (damage <= 0 || state.units[actor]?.side !== 'hero' || state.units[enemy]?.side !== 'enemy')
    return;
  const history = ((state.cooperationHits ||= {})[enemy] ||= []);
  history.push(actor);
  if (history.length > 2) history.shift();
  if (state.units[enemy].hp > 0 || history.length !== 2 || history[0] === actor) return;
  const positions = history.map((id) => state.formation.indexOf(id));
  if (
    positions.some((position) => position < 0) ||
    Math.floor(positions[0] / 3) !== Math.floor(positions[1] / 3) ||
    Math.abs(positions[0] - positions[1]) !== 1
  )
    return;
  (state.cooperations ||= []).push({ enemy, actors: [...history] });
}

/** Award only accepted combat results, once per encounter, independently of tavern chat limits. */
export function claimCooperationAffection(library, expedition, result) {
  const encounter = result.final.encounter || 0;
  const claims = (library.rewardClaims ||= []);
  const ids = expedition.partyIds || library.party;
  const awarded = [];
  const seen = new Set();
  for (const cooperation of result.final.cooperations || []) {
    const actors = [...new Set(cooperation.actors || [])];
    if (actors.length !== 2 || seen.has([...actors].sort().join('::'))) continue;
    seen.add([...actors].sort().join('::'));
    const members = actors.map((slot) => {
      const index = HEROES.findIndex((hero) => hero.id === slot);
      return index >= 0 ? library.characters.find((entry) => entry.id === ids[index]) : null;
    });
    if (members.some((member) => !member)) continue;
    const key = [...members.map((member) => member.id)].sort().join('::');
    const claim = [expedition.id, 'cooperation', encounter, key].join(':');
    if (claims.includes(claim)) continue;
    const change = addPairAffection(library, members[0].id, members[1].id, 2);
    if (!change?.delta) continue;
    claims.push(claim);
    awarded.push({
      ids: members.map((member) => member.id),
      names: members.map((member) => member.setting.name),
      delta: change.delta,
    });
  }
  return awarded;
}
