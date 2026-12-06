import test from 'node:test';
import assert from 'node:assert/strict';
import { newCampaign } from '../src/campaign.js';
import { defaultProtagonist } from '../src/content/protagonist.js';
import { bondStoryDialogues } from '../src/bond-stories.js';

test('bond dialogue resolves tagged speakers and strips internal tags', () => {
  const library = newCampaign(defaultProtagonist());
  const protagonistId = library.campaign.protagonistId;
  const protagonist = library.characters.find(({ id }) => id === protagonistId);
  const companion = library.characters.find(({ id }) => id === 'official-edith');
  const members = new Map([
    [protagonist.id, protagonist],
    [companion.id, companion],
  ]);
  const story = {
    pair: [protagonistId, companion.id],
    lines: [
      `【对白：${companion.id}】先由同伴开口。`,
      '【对白：user】主角随后回应。',
      `【对白：${protagonistId}】再次准确映射主角。`,
    ],
  };

  assert.deepEqual(bondStoryDialogues(story, members, protagonistId), [
    { speaker: companion.setting.name, text: '先由同伴开口。' },
    { speaker: protagonist.setting.name, text: '主角随后回应。' },
    { speaker: protagonist.setting.name, text: '再次准确映射主角。' },
  ]);
});

test('legacy bond dialogue without tags still alternates its pair', () => {
  const library = newCampaign(defaultProtagonist());
  const protagonistId = library.campaign.protagonistId;
  const protagonist = library.characters.find(({ id }) => id === protagonistId);
  const companion = library.characters.find(({ id }) => id === 'official-edith');
  const members = new Map([
    [protagonist.id, protagonist],
    [companion.id, companion],
  ]);
  const story = { pair: [protagonistId, companion.id], lines: ['第一句。', '第二句。'] };

  assert.deepEqual(bondStoryDialogues(story, members, protagonistId), [
    { speaker: protagonist.setting.name, text: '第一句。' },
    { speaker: companion.setting.name, text: '第二句。' },
  ]);
});
