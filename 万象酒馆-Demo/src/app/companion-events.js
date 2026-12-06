import { entryLessonActor, pandoraEligible, joinPandora } from '../companion-events.js';
import { tutorialTasks } from '../tutorial-progress.js';
import { createDialogue } from './dialogue.js';
import { portraitUrl } from '../portraits.js';

export function createCompanionEvents(context) {
  const { session, events } = context;
  const dialogue = createDialogue(events, 'companion-dialogue', context.gal);
  const reminder = document.createElement('aside');
  reminder.id = 'formation-lesson';
  reminder.hidden = true;
  reminder.setAttribute('role', 'status');
  document.body.append(reminder);
  let showing = false;
  function returned() {
    context.emblems?.returned();
    if (showing || session.runtime.mode !== 'inn' || !pandoraEligible(session.ai.library)) return;
    showing = true;
    dialogue.show(
      [
        {
          speaker: '旁白',
          text: '第二次远行归来，推开星灯街角的小木门时，酒馆暖灯还亮着，门槛边却多了一个人。紫发少女侧卧在门边，黑白紫相间的裙角压在身下，双手紧紧环着一只戴小王冠的玩偶。她睡得很沉，额发遮住了半张脸，呼吸轻得让人忍不住停下脚步。',
        },
        {
          speaker: '长景月汐',
          text: '“这里怎么躺着一个人？”月汐先蹲下去，将落在少女脸旁的裙带拨开。“喂，醒醒。地板可比床硬多了。”她稍微提高了声音，少女却没有反应，只有怀里的玩偶被抱得更紧。',
        },
        {
          speaker: '伊蒂丝',
          text: '伊蒂丝将围巾的一端垫到少女头下，指尖浮起一小点温和的星光。“呼吸很稳，也没有受伤。可她似乎没有听见我们。”她轻轻碰了碰少女的肩，等了片刻，金色的眼睛里多了些思索。“你过来看看吧，她身上隐约有和你相似的微光。”',
        },
        {
          speaker: '旁白',
          text: '主角在两人让出的空处蹲下，扶住少女的肩，轻轻摸了摸她的额头。就在接触的一刻，少女睫毛颤了一下。她蜷起的手慢慢松开，先看见眼前的人，随即惊得坐起身。玩偶从膝上滑下，她连忙抱回来，一只眼睛里亮起金色星芒，另一只眼中的细小表盘终于开始转动。',
        },
      ],
      () => {
        dialogue.show(
          [
            {
              speaker: '潘多拉',
              portrait: './assets/portraits/pandora.png',
              text: '“主、主人……”她迟疑地叫出这个称呼，双手抱着玩偶，不敢抬头。“对不起，潘多拉没有想挡住门。我一路跟着那股很暖的微光走过来，好不容易到了门口，可是……太累了，就睡着了。”',
            },
            {
              speaker: '长景月汐',
              text: '“叫了半天都没反应，你可把我们吓了一跳。”月汐坐在她身旁，把掉在地上的小王冠扶正。“你从星钟城外一路找过来的？怎么一眼就认出这儿了？”',
            },
            {
              speaker: '潘多拉',
              portrait: './assets/portraits/pandora.png',
              text: '“是眼睛里的表盘指的方向……”潘多拉低头看着玩偶。“我从记事起就一个人抱着小熊在各处城郊漂泊。大家总说我的眼睛很怪，我又什么都做不好，想得太多，走得又慢。可是前几天，表盘忽然指向了星钟城这边的微光。”她的手指捏住裙边。“走了好久好久，我终于找到这里了。”',
            },
            {
              speaker: '伊蒂丝',
              text: '伊蒂丝把一杯温水放到她手边，没有催她继续。“所以你一路循着光找来星灯街，把最后一点力气也用光了。别怕，这里平日安静得很，不会有人赶你走。”她在少女面前蹲下，视线与她齐平。“潘多拉，不必把所有事一口气说完。先暖一暖手。”',
            },
            {
              speaker: '潘多拉',
              portrait: './assets/portraits/pandora.png',
              text: '“靠近您的时候，表盘就安稳地转起来了。”她抬起脸，眼中的刻度映着暖灯。“我一直觉得自己只是多余的孤儿，怕认错人、怕添麻烦……”她轻轻碰了碰主角刚才扶过她的手，终于没有再躲开。“可现在我确定了，这股让我安心的光，就是您。”',
            },
            {
              speaker: '长景月汐',
              text: '月汐把自己的椅子往桌边一拉，拍了拍旁边的位置。“找到落脚处就好办了。来，别在门口坐着。会不会冒险可以慢慢学，我刚到星钟城的时候也是人生地不熟。”她晃了晃手中的白玉月饰。“而且这里有人一起吃饭，可比一个人赶路有意思多了。”',
            },
            {
              speaker: '潘多拉',
              portrait: './assets/portraits/pandora.png',
              text: '“我能看到一些……别人没注意的细小东西。战斗的时候，小熊也可以保护大家。”潘多拉把玩偶举起一点，又很快放下。“主人，如果您不嫌弃，下一次请让我一起去。潘多拉会努力的。不是因为别无去处……我是真的想留在这里帮您。”',
            },
            {
              speaker: '伊蒂丝',
              text: '“那就在桌边多留一个位置。”伊蒂丝笑着把温水再往她手边推近些。“有空看看街角的星灯，有事我们一起出发。谁也不是一开始就知道所有方向的。”她看向月汐，又望向主角，指尖的星光慢慢收拢。“今晚先把这里当作归途吧。”',
            },
            {
              speaker: '潘多拉',
              portrait: './assets/portraits/pandora.png',
              text: '潘多拉终于双手捧起杯子。她看看桌边的另外两人，再看看主角，眼中的表盘安稳地走过一格。“嗯……谢谢。”玩偶的小王冠贴着她的脸，她小声对它说：“小熊，我们有可以等人回来的地方了。”',
            },
          ],
          () => {
            showing = false;
            try {
              if (joinPandora(session.ai.library)) {
                context.generation.save();
                context.shell.renderParty();
                void context.generation.syncCharacters();
                context.shell.toast('潘多拉加入酒馆。磨坊二楼首战会练习她的入场技。');
                context.emblems?.returned();
                void context.daily?.rescued();
              }
            } catch (failure) {
              context.shell.toast(failure.message);
            }
          },
        );
      },
      true,
    );
  }
  const lessonActor = () => entryLessonActor(session.ai.library, session.journey.expedition);
  const usedEntry = (result, actor) =>
    result.events.some((event) => event.type === 'entrySkill' && event.actor === actor);
  function showEntryReminder(state, opening = state.phase === 'opening') {
    const actor = lessonActor();
    reminder.hidden = !actor || !state.formation.slice(3).includes(actor);
    if (reminder.hidden) return;
    if (!state.units[actor]?.entryReady) {
      reminder.textContent = '让潘多拉在后场待满一个正式回合，再换她上场发动入场技。';
    } else if (opening) {
      reminder.textContent = '潘多拉的入场技已就绪。先确认先手准备，进入正式回合后再换她上场。';
    } else if (state.units.millShellBeetle?.hp > 0) {
      reminder.textContent =
        '点选后场的潘多拉，把她换到大壳甲虫正对的前场位置。把换人排在甲虫行动前并结算，入场技会自动发动。';
    } else {
      reminder.textContent = '点选后场的潘多拉，再点一个前场位置并确认结算，发动一次入场技。';
    }
  }
  function battleStarted() {
    const state = session.battle.state;
    if (['opening', 'plan'].includes(state.phase)) showEntryReminder(state);
    const campaign = session.ai.library.campaign;
    if (!reminder.hidden && campaign) tutorialTasks(campaign).rearSwapTip = true;
  }
  function beforeCommit() {
    const actor = lessonActor();
    const { state, forecast } = session.battle;
    if (!actor || !state.units[actor]?.entryReady || !state.formation.slice(3).includes(actor))
      return true;
    const queued = usedEntry(forecast, actor);
    if (state.phase === 'opening') {
      if (!queued) return true;
      context.shell.toast('先结束先手准备，等大壳甲虫的行动出现后再让潘多拉换入。');
      return false;
    }
    if (queued) return true;
    context.shell.toast('先将入场技就绪的潘多拉换入前场，再确认结算。');
    return false;
  }
  function accepted(result) {
    const actor = lessonActor();
    if (!actor) return;
    if (usedEntry(result, actor)) {
      session.ai.library.progression.entryLesson = 'done';
      session.ai.library.progression.swapLesson = 'done';
      reminder.hidden = true;
      context.generation.save();
    } else if (result.outcome) {
      reminder.hidden = true;
    } else {
      showEntryReminder(result.final, false);
    }
  }
  function arrival(entry, lines) {
    const player = session.ai.library.characters.find(
      (member) => member.id === session.ai.library.campaign?.protagonistId,
    );
    const content = lines || [
      { speaker: 'character', text: `我是${entry.setting.name}。这里就是万象酒馆吗？` },
      { speaker: 'player', text: '欢迎来到酒馆，先坐下来歇歇吧。' },
      { speaker: 'character', text: '好。关于这里的故事，我很想听听。' },
    ];
    dialogue.show(
      content.map((line) => ({
        speaker: line.speaker === 'player' ? player?.setting.name || '主人' : entry.setting.name,
        portrait: portraitUrl(
          line.speaker === 'player' ? player?.combat || entry.combat : entry.combat,
        ),
        text: line.text,
      })),
      null,
    );
  }
  return {
    returned,
    battleStarted,
    beforeCommit,
    accepted,
    arrival,
    leave() {
      reminder.hidden = true;
    },
    dispose() {
      dialogue.dispose();
      reminder.remove();
    },
  };
}
