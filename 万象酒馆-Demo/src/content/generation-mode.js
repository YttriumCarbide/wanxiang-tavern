import { ENCOUNTER_COUNT } from './journey-rules.js';
import { resolveNodeActs } from '../adventure/definition.js';
/** Local story used when the player disables dungeon AI in game settings. */
export function combatTestScript(map = 'ruins') {
  return {
    schemaVersion: 3,
    testScript: true,
    story: Array(ENCOUNTER_COUNT).fill('◇ ── □ ── ◇\n［战斗测试占位剧本］'),
    data: {
      title: '战斗测试',
      testScript: true,
      synopsis: '本地占位文本，不请求剧本 API。',
      setting: '战斗测试期间，剧本暂用相同的占位符。',
      tags: [],
      npcs: [],
      nextHook: { setting: '◇ ── □ ── ◇', map, artNodes: [] },
    },
  };
}

/** Developer skip keeps all five node types (plus custom/whole story beats) playable without calling a model. */
export function adventureTestScript(map = 'ruins', { acts = null, storyNode = false } = {}) {
  const resolvedActs = resolveNodeActs({ acts, storyNode });
  const hasCustomActs = storyNode || Array.isArray(acts);
  const storySegments = [
    '【旁白】石阶一路向下延伸，潮冷的风顺着砖缝往外渗。【对白:伊蒂丝】前面看着有点不对劲，先小心摸过去看看；真要动起手来，我顶在前面。',
    '【旁白】绕过塌了一半的拱门，墙根处意外留着块干爽落脚地。【对白:伊蒂丝】正好趁这阵安静清点一下沿途收集的情报与各方动向。',
    '【对白:伊蒂丝】前边拐角的人影与局势渐渐明朗。稳住阵脚，先把眼前的波折应付过去。',
    '【旁白】廊道走到尽头分作数处，各路势力留下的印记或深或浅地叠在石壁上。【对白:伊蒂丝】这些线索指向同一个真相，拿个主意吧，我们听你的。',
    '【旁白】穿过最后一道高门，深处的喧嚣与压迫感扑面而来。【对白:伊蒂丝】局势已经摆在眼前，该做个了断了。',
  ];
  const needEvent = !storyNode && resolvedActs.includes('choice');
  const needQuest = !storyNode && resolvedActs.includes('quest');
  const needBattle = !storyNode && resolvedActs.some((act) => act === 'battle' || act === 'boss');
  return {
    schemaVersion: hasCustomActs ? 6 : 5,
    testScript: true,
    ...(storyNode ? { storyNode: true } : {}),
    ...(hasCustomActs ? { acts: [...resolvedActs] } : {}),
    story: resolvedActs.map((_, index) => storySegments[index % storySegments.length]),
    data: {
      title: storyNode ? '故事章节测试' : '旅途测试',
      ...(hasCustomActs
        ? {}
        : {
            testScript: true,
            tags: [],
            items: [],
            nextHook: { setting: '' },
          }),
      npcs: [],
      prologue:
        '黎明尚沉在云层之外，风沿着长廊幽幽穿行。众人在微光中聚拢，翻阅手头刚汇合的风声与线索。',
      ...(needBattle
        ? {
            battleLines: {
              bossIntro: '擅闯回廊的来客，先过我这一关。',
              partyReply: '小心它的重击，盯紧破绽一起压过去！',
              bossEnraged: '残存的魔力正在暴走——全员注意防御！',
              bossDefeat: '石壁崩裂的回响归于死寂……终于结束了。',
            },
          }
        : {}),
      epilogueGal:
        '【旁白】喧嚣缓缓落定，原本紧绷的气氛终于恢复平静。【对白:伊蒂丝】大家都还好吗？我们把刚才的线索收好，准备下一步动向。',
      epilogueProse: '风吹散了衣襟上的微尘，众人的脚步重新踏上石径，将这段见闻铭记在手记之中。',
      ...(needEvent || needQuest
        ? {
            adventure: {
              ...(needEvent
                ? {
                    event: {
                      title: '旅途片刻',
                      description: '在短暂的安静里，决定怎样度过这段同行的时光。',
                      choices: [
                        {
                          label: '整理沿途物资',
                          detail: '和同行者分享发现，收好能使用的东西。',
                          ...(hasCustomActs
                            ? {
                                tier: 'steady',
                                successText: '【旁白】众人顺利整理妥当了手头的物资。',
                                failText: '【旁白】翻检时险些碰倒木架，所幸稳住了东西。',
                              }
                            : {}),
                        },
                        {
                          label: '一起检查药箱',
                          detail: '和同行者核对补给，讨论后面的安排。',
                          ...(hasCustomActs
                            ? {
                                tier: 'standard',
                                successText: '【旁白】大家清点了药瓶数量，明确了接应顺序。',
                                failText: '【旁白】药瓶滚落了一地，众人匆忙捡回。',
                              }
                            : {}),
                        },
                      ],
                    },
                  }
                : {}),
              ...(needQuest
                ? {
                    quest: {
                      title: '前路的线索',
                      overview: [
                        { location: '岔路旁', detail: '一座废弃岗亭，门槛留着新旧交错的脚印。' },
                        { location: '墙边', detail: '几块写满地名的木牌靠在一起。' },
                        { location: '树林里', detail: '偶尔传来人们的交谈声。' },
                        { location: '路面', detail: '几道车辙从碎石间穿过，深浅不一。' },
                      ],
                      description:
                        '走过回廊后，队伍在一处分岔口停了下来。同行者暂时收起武器，把沿途的发现放在一起商量。',
                      goals: [
                        { objective: '找到继续前进的路', required: true },
                        { objective: '了解这里曾发生的事', required: false },
                      ],
                    },
                  }
                : {}),
            },
          }
        : {}),
    },
    map,
  };
}
