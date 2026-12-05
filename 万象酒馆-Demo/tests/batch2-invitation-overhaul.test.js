import test from 'node:test';
import assert from 'node:assert/strict';
import {
  invitationPlayMode,
  isInvitationModeLocked,
  restoreGenerationOptions,
} from '../src/generation-options.js';
import { invitationAdvance, invitationTrust, normalizeInvitationPlan } from '../src/invitation.js';
import { fullInvitation } from './fixtures/invitation.js';

test('invitation generation options restore play mode and detect locks', () => {
  assert.equal(restoreGenerationOptions({ invitationPlayMode: 'old' }).invitationPlayMode, 'old');
  assert.equal(invitationPlayMode({ invitationPlayMode: 'old' }), 'old');
  assert.equal(invitationPlayMode({}), 'new');
  assert.equal(
    isInvitationModeLocked({ ai: { library: { daily: { active: { kind: 'invitation' } } } } }),
    true,
  );
  assert.equal(
    isInvitationModeLocked({
      ai: { library: { daily: { memory: { invitationReservation: {} } } } },
    }),
    true,
  );
  assert.equal(isInvitationModeLocked({}), false);
});

test('invitation plans require three stages and preserve rich divergent choices', () => {
  assert.throws(
    () => normalizeInvitationPlan({ ...fullInvitation, stages: fullInvitation.stages.slice(0, 2) }),
    /固定需要 3 幕/,
  );
  const raw = structuredClone(fullInvitation);
  raw.stages[0].choices = [
    {
      id: 'one',
      label: '尝试',
      stance: '温和',
      effectHint: '获得线索',
      outcome: '成功结果',
      reward: { trust: 2, gold: 3, clue: '旧琴谱' },
    },
    { label: '拒绝', stance: '坚定', outcomeFail: '失败结果', reward: { trust: 1 } },
    { label: '另选', effectHint: '不同方向', reward: {} },
  ];
  const stage = normalizeInvitationPlan(raw).stages[0];
  assert.equal(stage.choiceEntries.length, 3);
  assert.equal(stage.choiceEntries[0].stance, '温和');
  assert.equal(stage.choiceEntries[0].reward.clue, '旧琴谱');
  assert.equal(stage.choiceEntries[1].id, 'choice-2');
  const run = {
    plan: normalizeInvitationPlan(fullInvitation),
    index: 0,
    turns: [{ stageId: 'stage-1' }],
    playMode: 'new',
  };
  assert.equal(invitationAdvance(run), true);
  assert.equal(invitationTrust({ turns: [], choiceBonusTrust: 4 }), 4);
});
