export const GENERATION_OPTIONS_KEY = 'wanxiang.generation-options.v1';

export const normalizePlayMode = (value) => (value === 'old' ? 'old' : 'new');

export function restoreGenerationOptions(value) {
  const skipAiGeneration = skippingAi(value);
  const quickTestOverlords =
    typeof value?.quickTestOverlords === 'boolean'
      ? value.quickTestOverlords
      : value?.quickTest === true || value?.quickTestApep === true;
  return {
    skipAiGeneration,
    protagonistApi: !skipAiGeneration,
    scriptApi: !skipAiGeneration,
    developerMode: value?.developerMode === true,
    allowRetreat: value?.allowRetreat === true,
    editArchives: value?.editArchives === true,
    unlockAllCodex: value?.unlockAllCodex === true,
    quickTestOverlords,
    quickTest: quickTestOverlords,
    quickTestApep: quickTestOverlords,
    node2PlayMode: normalizePlayMode(value?.node2PlayMode),
    node4PlayMode: normalizePlayMode(value?.node4PlayMode),
    invitationPlayMode: normalizePlayMode(value?.invitationPlayMode),
  };
}

export function node2PlayMode(options) {
  return normalizePlayMode(options?.node2PlayMode);
}

export function node4PlayMode(options) {
  return normalizePlayMode(options?.node4PlayMode);
}

export function invitationPlayMode(options) {
  return normalizePlayMode(options?.invitationPlayMode);
}

export function isInvitationModeLocked(session) {
  return (
    session?.ai?.library?.daily?.active?.kind === 'invitation' ||
    Boolean(session?.ai?.library?.daily?.memory?.invitationReservation)
  );
}

/** Node 2/4 play style cannot change once a script is generating, prepared, or active. */
export function isNodeModeLocked(session) {
  return (
    session?.runtime?.mode !== 'inn' ||
    Boolean(session?.journey?.expedition) ||
    Boolean(session?.ai?.activeScript) ||
    Boolean(session?.ai?.library?.prepared) ||
    session?.ai?.backgroundScriptReservation?.status === 'pending'
  );
}

/** Only an explicit developer override may bypass a real generation request. */
export function skippingAi(options) {
  if (options?.developerMode !== true) return false;
  if (typeof options.skipAiGeneration === 'boolean') return options.skipAiGeneration;
  return options.protagonistApi === false || options.scriptApi === false;
}

export function generationEnabled(options) {
  return !skippingAi(options);
}

export const developerOption = (options, key) =>
  options.developerMode === true && options[key] === true;

export function quickTestOverlordsEnabled(options) {
  if (options?.developerMode !== true) return false;
  return typeof options.quickTestOverlords === 'boolean'
    ? options.quickTestOverlords
    : options.quickTest === true || options.quickTestApep === true;
}
