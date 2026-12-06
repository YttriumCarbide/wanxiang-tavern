import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { armDialogExitProbe, assertDialogExited } from './dialog-motion.mjs';

/**
 * Real engine Overlord moves drive the actual battle view / playback / overlord
 * battle modules. No fabricated events, no controller edits. The fixture exposes
 * only window.overlordVfxFixture.
 */
export async function overlordVfxChecks({ browser, baseURL, output }) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 836 } });
  const errors = [];
  page.on('pageerror', (failure) => errors.push(failure.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && /WebGL|Shader|GL_INVALID|GLTFLoader/.test(message.text()))
      errors.push(message.text());
  });

  async function waitForPlayback() {
    await page.waitForFunction(() => window.overlordVfxFixture.playbackDone, null, {
      timeout: 20000,
    });
    const failure = await page.evaluate(() => window.overlordVfxFixture.playbackError);
    assert.equal(failure, null, `Playback failed: ${failure}`);
  }

  async function assertBadgeGeometry(badgeSelector, labelSelector) {
    const geometry = await page.evaluate(
      ({ badgeSelector, labelSelector }) => {
        const badge = document.querySelector(badgeSelector);
        if (!badge) return { missing: true };
        const badgeRect = badge.getBoundingClientRect();
        const badgeStyle = getComputedStyle(badge);
        const label = badge.querySelector(labelSelector);
        if (!label) return { missingLabel: true };
        const labelRect = label.getBoundingClientRect();
        const labelStyle = getComputedStyle(label);
        const container = badge.closest('[data-unit], [data-rear]');
        const containerRect = container ? container.getBoundingClientRect() : null;
        return {
          missing: false,
          badgeVisible: badge.offsetParent !== null && badgeStyle.visibility !== 'hidden',
          badgeHeight: badgeRect.height,
          labelHeight: labelRect.height,
          labelWhiteSpace: labelStyle.whiteSpace,
          badgeLeft: badgeRect.left,
          badgeRight: badgeRect.right,
          containerLeft: containerRect ? containerRect.left : null,
          containerRight: containerRect ? containerRect.right : null,
        };
      },
      { badgeSelector, labelSelector },
    );
    assert(!geometry.missing, `Badge ${badgeSelector} must be present`);
    assert(!geometry.missingLabel, `Badge ${badgeSelector} must contain ${labelSelector}`);
    assert(geometry.badgeVisible, `Badge ${badgeSelector} must be visible`);
    assert(
      geometry.badgeHeight <= 30,
      `Badge ${badgeSelector} height ${geometry.badgeHeight}px must be <= 30px`,
    );
    assert(
      geometry.labelHeight > 0 && geometry.labelHeight <= 20,
      `Badge ${badgeSelector} label height ${geometry.labelHeight}px must be nonzero and <= 20px`,
    );
    assert.equal(
      geometry.labelWhiteSpace,
      'nowrap',
      `Badge ${badgeSelector} label must use white-space: nowrap`,
    );
    if (geometry.containerLeft !== null) {
      const tolerance = 2;
      assert(
        geometry.badgeLeft >= geometry.containerLeft - tolerance &&
          geometry.badgeRight <= geometry.containerRight + tolerance,
        `Badge ${badgeSelector} (${geometry.badgeLeft}–${geometry.badgeRight}) exceeds card (${geometry.containerLeft}–${geometry.containerRight})`,
      );
    }
  }

  let checking = 'fixture setup';
  try {
    const markup = (await readFile(new URL('../../index.html', import.meta.url), 'utf8')).replace(
      '<script type="module" src="./src/app.js"></script>',
      '',
    );
    await page.route('**/__overlord-vfx', (route) =>
      route.fulfill({ contentType: 'text/html', body: markup }),
    );
    await page.goto(new URL('__overlord-vfx', baseURL).href);

    await page.evaluate(async () => {
      const [
        { createBattleView },
        { createSession },
        { createRoster },
        { createTimeline },
        { createOverlordBattle },
        { createPlayback },
        { encounterSpec },
        engine,
      ] = await Promise.all([
        import('/src/scene.js'),
        import('/src/app/session.js'),
        import('/src/app/roster.js'),
        import('/src/app/timeline.js'),
        import('/src/app/overlord-battle.js'),
        import('/src/app/playback.js'),
        import('/src/data.js'),
        import('/src/engine.js'),
      ]);
      const { newEncounter, preview, advance, enemyTimeline, makeAction } = engine;

      document.body.classList.add('in-battle');
      document.querySelector('#battle').hidden = false;
      document.querySelector('#inn').hidden = true;
      document.querySelector('#scene-loading').hidden = true;
      const stage = document.querySelector('#stage');

      const session = createSession();
      session.runtime.mode = 'battle';
      session.journey.expedition = { id: 'animation-fixture', partyIds: [] };
      session.battle.speed = 1;

      const seen = [];
      let view = null;
      let ctx = null;
      let originalPlayEvent = null;

      function buildContext() {
        const localCtx = {
          session,
          storage: localStorage,
          viewport: { compactHUD: () => false, compactLandscape: () => false, canPlan: () => true },
          audio: { play() {}, combat() {} },
          selection: { clearSelection() {} },
          generation: { save() {}, recordRound() {} },
          planning: {
            actionLabel: () => 'Fixture cut',
            recompute() {
              session.battle.forecast = preview(session.battle.state, session.battle.plan);
            },
          },
          renderer: {
            render() {
              localCtx.timeline.renderTimeline();
              view.setSpeed(session.battle.speed);
              view.draw(
                session.battle.display || session.battle.state,
                session.battle.forecast,
                null,
                null,
                session.battle.playing,
              );
              localCtx.overlordBattle.sync();
            },
          },
        };
        localCtx.roster = createRoster(localCtx);
        localCtx.timeline = createTimeline(localCtx);
        localCtx.overlordBattle = createOverlordBattle(localCtx);
        localCtx.playback = createPlayback(localCtx);
        return localCtx;
      }

      function captureDom() {
        const fx = [...document.querySelectorAll('[data-overlord-effect]')].map((el) => ({
          fx: el.dataset.overlordEffect,
          unitId: el.dataset.unitId,
          role: el.dataset.effectRole,
          destinationId: el.dataset.destinationId,
          opacity: Number(getComputedStyle(el).opacity),
        }));
        const badge = document.querySelector('.overlord-darkscale-badge');
        const iron = badge ? Number(badge.dataset.iron) : null;
        const cards = [...document.querySelectorAll('[data-unit]')]
          .filter((el) => el.offsetParent !== null)
          .map((el) => el.dataset.unit);
        return { fx, iron, cards };
      }

      function wrapPlayEvent() {
        originalPlayEvent = view.playEvent;
        view.playEvent = (event, before) => {
          const duration = originalPlayEvent(event, before);
          const dom = captureDom();
          seen.push({
            type: event.type,
            statusTriggers: (event.statusTriggers || []).map((signal) => ({
              type: signal.type,
              id: signal.id,
              actor: signal.actor,
              target: signal.target,
              targets: signal.targets,
            })),
            at: event.at,
            actor: event.actor,
            target: event.target,
            ...(event.actor === 'reliclightClock' && event.type === 'enemy'
              ? {
                  clip: event.clip,
                  playingClip: view.overlordStatus().mounted.find(({ id }) => id === event.actor)
                    ?.playingClip,
                }
              : {}),
            heroHpBefore: Object.fromEntries(
              before.formation.filter(Boolean).map((id) => [id, before.units[id].hp]),
            ),
            heroHpAfter: Object.fromEntries(
              event.after.formation.filter(Boolean).map((id) => [id, event.after.units[id].hp]),
            ),
            fx: dom.fx,
            iron: dom.iron,
            cards: dom.cards,
          });
          return duration;
        };
      }

      async function mount(id, encounter = { ...encounterSpec(4, id), level: 10 }, heroes = {}) {
        if (view) {
          ctx.overlordBattle.reset();
          ctx.overlordBattle.dispose();
          view.dispose();
          view = null;
        }
        seen.length = 0;
        const initial = newEncounter(encounter, null, 4, heroes);
        const state = advance(preview(initial, []));
        ensureHeroesSurvive(state);
        session.battle.state = state;
        session.battle.plan = [];
        session.battle.playing = false;
        view = await createBattleView(stage, () => {}, {
          map: state.map,
          enemyIds: [id],
          heroDefinitions: state.heroDefinitions,
          formation: state.formation,
          weather: 'clear',
        });
        session.runtime.view = view;
        ctx = buildContext();
        ctx.planning.recompute();
        ctx.renderer.render();
        view.snapFormationOnNextDraw();
        await view.whenSettled();
        wrapPlayEvent();
        return state;
      }

      function ensureHeroesSurvive(state) {
        for (const hero of state.formation.filter(Boolean)) {
          const unit = state.units[hero];
          if (unit) {
            unit.hp = Math.max(unit.hp, 400);
            unit.maxHp = Math.max(unit.maxHp, 400);
          }
        }
      }

      function start() {
        this.playbackDone = false;
        this.playbackError = null;
        const run = ctx.playback.commit();
        void Promise.resolve(run)
          .catch((failure) => {
            this.playbackError = failure.stack || failure.message;
          })
          .finally(() => {
            this.playbackDone = true;
          });
      }

      window.overlordVfxFixture = {
        seen,
        playbackDone: true,
        playbackError: null,
        async load(id, encounter, heroes) {
          const state = await mount(id, encounter, heroes);
          ensureHeroesSurvive(state);
          ctx.renderer.render();
          await view.whenSettled();
          return { id, round: state.round };
        },
        start,
        openTutorialAfterObservedEvent() {
          const event = seen.find(
            (entry) => entry.type === 'enemy' && entry.actor === 'banditSyndicateKing',
          );
          if (!event) throw Error('The real boss playback has not produced a tutorial trigger');
          session.journey.expedition.id = 'dialog-motion-fixture';
          session.ai.library.seenOverlordTutorials = [];
          return ctx.overlordBattle.checkMechanicTutorial(
            { events: [event] },
            session.battle.state,
          );
        },
        dispose() {
          if (view) {
            ctx.overlordBattle.reset();
            ctx.overlordBattle.dispose();
            view.dispose();
            view = null;
          }
          seen.length = 0;
        },
        // Expose engine helpers for the test to drive real authored moves.
        engine: { newEncounter, encounterSpec, preview, advance, enemyTimeline, makeAction },
        session,
        get view() {
          return view;
        },
        get ctx() {
          return ctx;
        },
      };
    });

    checking = 'Patroller wide stance';
    const stanceWidth = await page.evaluate(async () => {
      const fixture = window.overlordVfxFixture;
      await fixture.load('reliclightPatroller');
      const figure = fixture.view.scene.getObjectByName('Overlord_Figure_reliclightPatroller');
      const left = figure.getObjectByName('Leg_2_Foot');
      const right = figure.getObjectByName('Leg_3_Foot');
      return (
        right.getWorldPosition(right.position.clone()).x -
        left.getWorldPosition(left.position.clone()).x
      );
    });
    assert(stanceWidth > 5, `Expected a wide battle stance, measured ${stanceWidth}`);
    await page.screenshot({ path: path.join(output, 'patroller-stance.png') });

    checking = 'Patroller leg separation';
    const fallingLeg = await page.evaluate(() => {
      const fixture = window.overlordVfxFixture;
      const { preview, makeAction, enemyTimeline } = fixture.engine;
      const state = structuredClone(fixture.session.battle.state);
      const id = 'reliclightPatroller';
      state.units[id].patrollerLegWear = state.units[id].maxHp;
      const slot = enemyTimeline(state).findIndex((unit) => unit === null);
      const result = preview(state, [makeAction(state, 'aegis', 'bastion', id, slot)]);
      const index = result.events.findIndex((event) => event.patrollerLegBreak);
      if (index < 0) throw Error('Expected a weakness hit to break a leg');
      const event = result.events[index];
      fixture.view.draw(event.after, result, null, null, true);
      fixture.view.playEvent(event, result.events[index - 1]?.after || state);
      const name = `Patroller_Falling_Leg_${event.patrollerLegBreak.legIndex}`;
      const part = fixture.view.scene.getObjectByName(name);
      return { name, visible: part?.visible };
    });
    assert.equal(fallingLeg.visible, true);
    await page.waitForFunction(
      (name) => !window.overlordVfxFixture.view.scene.getObjectByName(name),
      fallingLeg.name,
    );

    checking = 'Patroller optic lock and laser';
    await page.evaluate(() => {
      const fixture = window.overlordVfxFixture;
      const id = 'reliclightPatroller';
      let state = fixture.session.battle.state;
      for (let round = 0; round < 4; round++) {
        const result = fixture.engine.preview(state, []);
        const index = result.events.findIndex(
          (event) => event.actor === id && event.clip === 'Special_Attack' && event.targets.length,
        );
        if (index >= 0) {
          const event = result.events[index];
          fixture.view.draw(event.after, result, null, null, true);
          fixture.view.playEvent(event, result.events[index - 1]?.after || state);
          return;
        }
        state = fixture.engine.advance(result);
      }
      throw Error('The engine did not produce a Patroller laser event');
    });
    await page.waitForFunction(() => {
      const sightline = document.querySelector('.patroller-sightline');
      return sightline && Number(getComputedStyle(sightline).opacity) > 0.35;
    });
    await page.waitForFunction(() => {
      const beam = document.querySelector('.patroller-laser');
      return beam && Number(getComputedStyle(beam).opacity) > 0.65 && beam.offsetWidth > 80;
    });
    await page.screenshot({ path: path.join(output, 'patroller-laser.png') });
    await page.locator('.patroller-laser').waitFor({ state: 'detached' });

    checking = 'Patroller full-screen stampede charge and top return';
    const stampedeHome = await page.evaluate(async () => {
      const fixture = window.overlordVfxFixture;
      const id = 'reliclightPatroller';
      await fixture.load(id);
      let state = fixture.session.battle.state;
      for (let round = 0; round < 4; round++) {
        const result = fixture.engine.preview(state, []);
        const index = result.events.findIndex(
          (event) =>
            event.actor === id && event.clip === 'Patroller_Stampede' && event.targets.length,
        );
        if (index >= 0) {
          const fig = fixture.view.scene.getObjectByName('Overlord_Figure_reliclightPatroller');
          if (!fig) throw Error('Missing Overlord_Figure_reliclightPatroller');
          fixture.view.scene.updateMatrixWorld(true);
          const home = fig.getWorldPosition(fig.position.clone());
          const event = result.events[index];
          fixture.view.draw(event.after, result, null, null, true);
          fixture.view.playEvent(event, result.events[index - 1]?.after || state);
          return { x: home.x, y: home.y, z: home.z };
        }
        state = fixture.engine.advance(result);
      }
      throw Error('The engine did not produce a Patroller_Stampede event');
    });
    await page.waitForFunction(() => {
      const fig = window.overlordVfxFixture.view.scene.getObjectByName(
        'Overlord_Figure_reliclightPatroller',
      );
      if (!fig) return false;
      window.overlordVfxFixture.view.scene.updateMatrixWorld(true);
      const pos = fig.getWorldPosition(fig.position.clone());
      return pos.z > 2.4 && pos.z < 7.5;
    });
    await page.screenshot({ path: path.join(output, 'patroller-stampede.png') });
    await page.waitForFunction(() => {
      const fig = window.overlordVfxFixture.view.scene.getObjectByName(
        'Overlord_Figure_reliclightPatroller',
      );
      window.overlordVfxFixture.view.scene.updateMatrixWorld(true);
      return fig.getWorldPosition(fig.position.clone()).z > 10.5;
    });
    await page.waitForFunction(() => {
      const fig = window.overlordVfxFixture.view.scene.getObjectByName(
        'Overlord_Figure_reliclightPatroller',
      );
      window.overlordVfxFixture.view.scene.updateMatrixWorld(true);
      const pos = fig.getWorldPosition(fig.position.clone());
      return pos.z < -8.0 && Math.abs(pos.x) < 0.25;
    });
    await page.waitForFunction(
      (homeZ) => {
        const fixture = window.overlordVfxFixture;
        const status = fixture.view
          .overlordStatus()
          .mounted.find(({ id }) => id === 'reliclightPatroller');
        const fig = fixture.view.scene.getObjectByName('Overlord_Figure_reliclightPatroller');
        fixture.view.scene.updateMatrixWorld(true);
        const pos = fig.getWorldPosition(fig.position.clone());
        return (
          status?.playingClip === 'Idle' && Math.abs(pos.z - homeZ) < 0.2 && Math.abs(pos.x) < 0.15
        );
      },
      stampedeHome.z,
      { timeout: 15000 },
    );

    checking = 'Reliclight protagonist self-shield and enemy absorption';
    const shieldAnchors = await page.evaluate(async () => {
      const { buildPresetProtagonist } = await import('/src/content/protagonist.js');
      const fixture = window.overlordVfxFixture;
      const { engine } = fixture;
      const hero = { ...buildPresetProtagonist().combat, id: 'aegis' };
      const enemy = 'reliclightClock';
      await fixture.load(enemy, engine.encounterSpec(4, enemy), { [hero.id]: hero });
      const before = fixture.session.battle.state;
      before.units[enemy].block = 40;
      const start = engine.enemyTimeline(before).indexOf(null);
      const action = engine.makeAction(before, hero.id, 'generated-1', null, start);
      const result = engine.preview(before, [action]);
      const event = result.events.find(
        ({ actor, skill }) => actor === hero.id && skill === 'generated-1',
      );
      if (!event) throw Error('The engine did not execute 悬灯照隙');
      fixture.view.draw(event.after, result, null, null, true);
      fixture.view.playEvent(event, before);
      const stage = document.querySelector('#stage');
      const layer = stage.querySelector('.battle-effects');
      const bounds = stage.getBoundingClientRect();
      const center = (id) => {
        const rect = stage.querySelector(`[data-unit="${id}"]`).getBoundingClientRect();
        const style = document.createElement('i').style;
        style.left = `${rect.x - bounds.x + rect.width / 2}px`;
        style.top = `${rect.y - bounds.y + rect.height / 2}px`;
        return [parseFloat(style.left), parseFloat(style.top)];
      };
      const points = (selector) =>
        [...layer.querySelectorAll(selector)].map((element) => [
          parseFloat(element.style.left),
          parseFloat(element.style.top),
        ]);
      return {
        hero: center(hero.id),
        enemy: center(enemy),
        gain: points('[data-effect="shield-gain"]'),
        absorb: points('.shield-absorption'),
        gainAmount: event.after.units[hero.id].block - before.units[hero.id].block,
        enemyLoss: before.units[enemy].block - event.after.units[enemy].block,
      };
    });
    assert(shieldAnchors.gainAmount > 0 && shieldAnchors.enemyLoss > 0);
    assert.deepEqual(shieldAnchors.gain, [shieldAnchors.hero]);
    assert.deepEqual(shieldAnchors.absorb, [shieldAnchors.enemy]);
    await page.evaluate(() => window.overlordVfxFixture.dispose());

    checking = 'Reliclight Clock belfry entrance and anchored attacks';
    const clock = await page.evaluate(async () => {
      const { newExploration, explorationSpec, quickTestOverlordFrontier } =
        await import('/src/exploration.js');
      const map = 'clocktower-gallery';
      const [route] = quickTestOverlordFrontier(newExploration(9001)[map], map, {
        developerMode: true,
        quickTestOverlords: true,
      });
      const encounter = explorationSpec(route, 4);
      const fixture = window.overlordVfxFixture;
      await fixture.load('reliclightClock', encounter);
      const state = fixture.session.battle.state;
      const { events } = fixture.engine.preview(state, []);
      const roundEnd = events.findIndex(({ type, actor }) => type === 'emblem' && actor == null);
      if (roundEnd < 0) throw Error('Missing actorless round-end emblem event');
      fixture.view.playEvent(events[roundEnd], events[roundEnd - 1]?.after || state);
      const roundEndEffects = fixture.view.vfxStatus().activeEffects;
      const getClock = () =>
        fixture.view.overlordStatus().mounted.find(({ id }) => id === 'reliclightClock');
      const entrance = fixture.ctx.overlordBattle.entrance();
      const entranceClip = getClock()?.playingClip;
      await entrance;
      const { worldY } = getClock();
      const vault = fixture.view.scene.getObjectByName('Ceiling_Vault_Pivot');
      const { x, z } = vault.getWorldPosition(vault.position.clone());
      const initialBiome = document.querySelector('#stage')?.dataset.biome;
      const initialArt = fixture.view.artStatus();
      window.__clockSanctumObservation = {
        swappedDuringPlayback: false,
        hadShockwaveAtSwap: false,
        hadFlashAtSwap: false,
        swapBiome: null,
      };
      const stageEl = document.querySelector('#stage');
      const biomeObserver = new MutationObserver(() => {
        if (stageEl.dataset.biome === 'clocktower-radiant') {
          window.__clockSanctumObservation = {
            swappedDuringPlayback: !fixture.playbackDone,
            hadShockwaveAtSwap: Boolean(document.querySelector('.clock-sanctum-shockwave')),
            hadFlashAtSwap: Boolean(document.querySelector('.clock-sanctum-flash')),
            swapBiome: stageEl.dataset.biome,
          };
          biomeObserver.disconnect();
        }
      });
      biomeObserver.observe(stageEl, { attributes: true, attributeFilter: ['data-biome'] });
      fixture.start();
      return {
        map: encounter.map,
        initialBiome,
        initialMechanisms: initialArt.mechanisms,
        entranceClip,
        worldY,
        x,
        z,
        roundEndEffects,
      };
    });
    assert.equal(clock.map, 'clocktower-gallery');
    assert(['clocktower-belfry', 'clocktower-gallery'].includes(clock.initialBiome));
    assert.deepEqual(clock.roundEndEffects, [], 'An actorless emblem event has no visual target');
    assert.equal(clock.entranceClip, 'Special_Action');
    assert(clock.worldY > 0, 'The bell must hang above the slot');
    await page.waitForFunction(
      () =>
        document.querySelector('#stage')?.dataset.biome === 'clocktower-radiant' &&
        window.__clockSanctumObservation?.swappedDuringPlayback === true,
      null,
      { timeout: 15000 },
    );
    await page.screenshot({ path: path.join(output, 'reliclight-clock-shockwave.png') });
    await page.waitForFunction(() => {
      const fixture = window.overlordVfxFixture;
      const clock = fixture.view
        .overlordStatus()
        .mounted.find(({ id }) => id === 'reliclightClock');
      const bell = fixture.view.scene.getObjectByName('Bell_Body_Pivot');
      const wave = fixture.view.scene.getObjectByName('Chime_Wave_FX');
      return (
        clock?.playingClip === 'Normal_Attack' &&
        wave.scale.x > 0.26 &&
        Math.abs(bell.rotation.z) > 0.13
      );
    });
    const vault = await page.evaluate(() => {
      const pivot = window.overlordVfxFixture.view.scene.getObjectByName('Ceiling_Vault_Pivot');
      const { x, z } = pivot.getWorldPosition(pivot.position.clone());
      return { x, z, obs: window.__clockSanctumObservation };
    });
    assert(
      Math.hypot(vault.x - clock.x, vault.z - clock.z) < 0.001,
      'The vault stays anchored while the bell swings',
    );
    assert.equal(
      vault.obs.swappedDuringPlayback,
      true,
      'Scene must switch during the attack, not at round end',
    );
    assert.equal(
      vault.obs.hadShockwaveAtSwap,
      true,
      'Shockwave must be active at the instant of scene swap',
    );
    assert.equal(
      vault.obs.hadFlashAtSwap,
      true,
      'Radiant flash must be active at the instant of scene swap',
    );
    await page.screenshot({ path: path.join(output, 'reliclight-clock-belfry.png') });
    await waitForPlayback();
    const afterClockTransform = await page.evaluate(() => ({
      biome: document.querySelector('#stage')?.dataset.biome,
      art: window.overlordVfxFixture.view.artStatus(),
      awakened: Boolean(window.overlordVfxFixture.session.battle.state.reliclightSanctumAwakened),
    }));
    assert.equal(afterClockTransform.biome, 'clocktower-radiant');
    assert.equal(afterClockTransform.art.biome, 'clocktower-radiant');
    const radiantClocktowerMechanisms = [
      'Motion_Clocktower_Gear_A',
      'Motion_Clocktower_Gear_B',
      'Motion_Clocktower_Pendulum',
      'Motion_Clocktower_Bench_Gear',
      'Motion_Clocktower_Bench_Gear_B',
      'Motion_Clocktower_West_Halo',
      'Motion_Belfry_Astrolabe',
      'Motion_Belfry_Great_Bell',
      'Motion_Belfry_Carillon_Halo',
      'Motion_Carillon_Pipe_0',
      'Motion_Carillon_Pipe_1',
      'Motion_Carillon_Pipe_2',
      'Motion_Carillon_Pipe_3',
      'Motion_Carillon_Pipe_4',
      'Motion_Carillon_Pipe_5',
      'Motion_Belfry_Weight_L',
      'Motion_Belfry_Weight_R',
      'Motion_Dial_Minute_Hand',
      'Motion_Dial_Hour_Hand',
    ];
    assert(
      radiantClocktowerMechanisms.every((name) =>
        afterClockTransform.art.mechanisms.includes(name),
      ),
      'The radiant clocktower must retain its animated clockwork, carillon, and dial mechanisms',
    );
    assert.equal(afterClockTransform.awakened, true);
    const clockMoves = await page.evaluate(() =>
      window.overlordVfxFixture.seen
        .filter(({ actor, type }) => actor === 'reliclightClock' && type === 'enemy')
        .map(({ clip, playingClip }) => [clip, playingClip]),
    );
    assert.deepEqual(clockMoves, [
      ['Normal_Attack', 'Normal_Attack'],
      ['Special_Attack', 'Special_Attack'],
    ]);
    await page.evaluate(() => window.overlordVfxFixture.dispose());

    // ---------------------------------------------------------------------
    // 1. Bandit Syndicate King — black-market hidden weapon lock
    // ---------------------------------------------------------------------
    checking = 'bandit hidden weapon lock';
    await page.evaluate(() => window.overlordVfxFixture.load('banditSyndicateKing'));
    const weapon = await page.evaluate(() => {
      const fixture = window.overlordVfxFixture;
      const state = fixture.session.battle.state;
      const hidden = state.activeHiddenWeapons || {};
      const weapon = hidden.banditSyndicateKing;
      const id = weapon?.id;
      if (!id) throw Error('Boss must expose an active hidden weapon');
      return id;
    });
    await page
      .locator(`.overlord-weapon-pill[data-weapon="${weapon}"]`)
      .waitFor({ state: 'visible', timeout: 10000 });
    await assertBadgeGeometry(
      `.overlord-weapon-pill[data-weapon="${weapon}"]`,
      '.overlord-weapon-pill-name',
    );
    await page.evaluate(() => {
      window.overlordVfxFixture.session.battle.speed = 2;
      window.overlordVfxFixture.start();
    });
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-overlord-effect="hiddenWeaponLock"]');
        return el && Number(getComputedStyle(el).opacity) > 0.18;
      },
      null,
      { timeout: 20000 },
    );
    await page.screenshot({ path: path.join(output, 'black-crow-lock.png') });
    await waitForPlayback();
    const banditSeen = await page.evaluate(() => window.overlordVfxFixture.seen);
    const lockIndex = banditSeen.findIndex((entry) =>
      entry.fx.some((item) => item.fx === 'hiddenWeaponLock'),
    );
    const firstAttack = banditSeen.findIndex(
      (entry) => entry.actor === 'banditSyndicateKing' && entry.type === 'enemy',
    );
    assert(lockIndex >= 0, 'hiddenWeaponLock must be observed in a real playEvent');
    assert.equal(banditSeen[lockIndex].at, 0, 'hiddenWeaponLock must use the opening time slot');
    assert.deepEqual(
      banditSeen[lockIndex].heroHpAfter,
      banditSeen[lockIndex].heroHpBefore,
      'The lock beat must finish before enemy damage changes hero HP',
    );
    assert(
      banditSeen[lockIndex].fx.some(
        (item) => item.unitId === 'banditSyndicateKing' && item.role === 'mark',
      ),
      'Lock cue must anchor to the boss card',
    );
    assert(firstAttack >= 0, 'The real Black Crow round must contain a boss attack');
    assert(lockIndex < firstAttack, 'hiddenWeaponLock must precede the first bandit attack');
    assert(banditSeen.some((entry) => entry.type === 'hiddenWeaponLock'));

    checking = 'overlord tutorial exit and reduced motion';
    assert.equal(
      await page.evaluate(() => window.overlordVfxFixture.openTutorialAfterObservedEvent()),
      true,
    );
    const tutorial = page.locator('#overlord-tutorial-dialog');
    await tutorial.waitFor({ state: 'visible' });
    assert((await tutorial.locator('#overlord-tutorial-title').innerText()).length > 0);
    await page.waitForFunction(
      () =>
        Number(getComputedStyle(document.querySelector('#overlord-tutorial-dialog')).opacity) >=
        0.999,
    );
    const tutorialExit = await armDialogExitProbe(tutorial);
    await page.locator('#overlord-tutorial-close').click();
    await assertDialogExited(tutorial, '#overlord-tutorial-dialog', { animated: tutorialExit });

    assert.equal(
      await page.evaluate(() => window.overlordVfxFixture.openTutorialAfterObservedEvent()),
      true,
    );
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(
      await tutorial.evaluate((element) => getComputedStyle(element).animationName),
      'none',
    );
    await page.keyboard.press('Escape');
    await assertDialogExited(tutorial, '#overlord-tutorial-dialog');
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // ---------------------------------------------------------------------
    // 2. Darkscale Warlord — graystone-quarry tactical rounds
    // ---------------------------------------------------------------------
    checking = 'warlord round one (slash then rally)';
    await page.evaluate(() => window.overlordVfxFixture.load('darkscaleWarlord'));
    await assertBadgeGeometry('.overlord-darkscale-badge', ':scope > span:last-child');
    await page.evaluate(() => {
      const fixture = window.overlordVfxFixture;
      const state = fixture.session.battle.state;
      if (state.round !== 1 || state.phase !== 'plan')
        throw Error(`Expected round 1 plan state, got ${state.phase}/${state.round}`);
      fixture.session.battle.speed = 2;
      fixture.ctx.planning.recompute();
      fixture.ctx.renderer.render();
    });
    await page.evaluate(() => window.overlordVfxFixture.start());
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-overlord-effect="warlordRally"]');
        return el && Number(getComputedStyle(el).opacity) > 0.18;
      },
      null,
      { timeout: 20000 },
    );
    await page.screenshot({ path: path.join(output, 'warlord-rally.png') });
    await waitForPlayback();
    const summoned = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('[data-unit^="riftDarkDust:"]')];
      return cards.map((el) => ({
        id: el.dataset.unit,
        visible: el.offsetParent !== null,
        alive: !el.classList.contains('is-dead'),
      }));
    });
    assert.equal(summoned.length, 2, 'Rally must summon two riftDarkDust units');
    assert(
      summoned.every((unit) => unit.visible && unit.alive),
      'Summoned riftDarkDust must be mounted, alive and visible',
    );
    const rallySeen = await page.evaluate(() => window.overlordVfxFixture.seen);
    const rallyEntry = rallySeen.find((entry) =>
      entry.fx.some((item) => item.fx === 'warlordRally'),
    );
    assert(rallyEntry, 'warlordRally must be observed');
    assert(
      rallyEntry.fx.some((item) => item.unitId === 'darkscaleWarlord' && item.role === 'origin'),
      'Rally cue must originate from the commander',
    );
    assert.equal(
      rallyEntry.fx.filter((item) => item.role === 'target').length,
      2,
      'Rally cues must mark each summoned minion',
    );
    assert(
      rallySeen.some((entry) => entry.fx.some((item) => item.fx === 'eclipsescaleGrow')),
      'eclipsescaleGrow must be observed during round one',
    );

    checking = 'warlord round two (rally then consume)';
    await page.evaluate(() => {
      const fixture = window.overlordVfxFixture;
      const state = fixture.session.battle.state;
      if (state.round !== 2) throw Error(`Expected round 2, got ${state.round}`);
      fixture.ctx.planning.recompute();
      fixture.ctx.renderer.render();
    });
    await page.evaluate(() => window.overlordVfxFixture.start());
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-overlord-effect="warlordConsume"]');
        return el && Number(getComputedStyle(el).opacity) > 0.18;
      },
      null,
      { timeout: 20000 },
    );
    await page.screenshot({ path: path.join(output, 'warlord-consume.png') });
    await waitForPlayback();
    const afterConsume = await page.evaluate(() => {
      const fixture = window.overlordVfxFixture;
      const remaining = document.querySelectorAll('[data-unit^="riftDarkDust:"]').length;
      const death = fixture.view.deathStatus();
      const bossBadge = document.querySelector('.overlord-darkscale-badge');
      return {
        remaining,
        deathActive: death.active,
        deathCount: death.count ?? death.completed ?? 0,
        bossBadge: Boolean(bossBadge),
      };
    });
    assert.equal(afterConsume.remaining, 0, 'Consume must remove both summoned units');
    assert.equal(afterConsume.deathActive, 0, 'Consume must not trigger death effects');
    assert.equal(afterConsume.deathCount, 0, 'Consume must not register death effects');
    assert(afterConsume.bossBadge, 'Darkscale boss badge must be present');
    const consumeSeen = await page.evaluate(() => window.overlordVfxFixture.seen);
    const consumeEntry = consumeSeen.find((entry) =>
      entry.fx.some((item) => item.fx === 'warlordConsume'),
    );
    assert(consumeEntry, 'warlordConsume must be observed');
    const consumeTrails = consumeEntry.fx.filter((item) => item.role === 'transfer');
    assert.equal(consumeTrails.length, 2, 'Consume must animate both minion-to-boss transfers');
    const rallyTargets = new Set(
      (rallyEntry.statusTriggers || []).flatMap((signal) => signal.targets || []),
    );
    assert(
      consumeTrails.every(
        (item) => item.destinationId === 'darkscaleWarlord' && rallyTargets.has(item.unitId),
      ),
      'Transfer trails must lead from the rallied minions to the boss',
    );
    const consumeTargets = new Set(
      (consumeEntry.statusTriggers || []).flatMap((signal) => signal.targets || []),
    );
    assert(
      [...consumeTargets].some((target) => rallyTargets.has(target)),
      'Consume must target a unit that Rally summoned (causal connection)',
    );

    // ---------------------------------------------------------------------
    // 2b. True engine debuff-only action: iron 2 -> 0 via authoritative events
    // ---------------------------------------------------------------------
    checking = 'warlord iron shed via debuff-only action';
    const shed = await page.evaluate(() => {
      const fixture = window.overlordVfxFixture;
      const { enemyTimeline } = fixture.engine;
      const state = structuredClone(fixture.session.battle.state);
      if (state.round !== 3 || state.phase !== 'plan')
        throw Error(`Expected round 3 plan state, got ${state.phase}/${state.round}`);
      const boss = state.units.darkscaleWarlord;
      boss.buffs.iron = 2;
      const hero = state.formation.find(Boolean);
      const base = structuredClone(fixture.ctx.roster.get(hero));
      base.skills.push({
        id: 'fixture-shed',
        name: 'Fixture shed',
        ap: 1,
        mp: 0,
        target: 'enemy',
        effects: [
          { type: 'buff', buff: 'vulnerable', value: 1 },
          { type: 'buff', buff: 'weak', value: 1 },
        ],
      });
      state.heroDefinitions[hero] = base;
      const slot = enemyTimeline(state).findIndex((actor) => actor === null);
      const action = fixture.engine.makeAction(
        state,
        hero,
        'fixture-shed',
        'darkscaleWarlord',
        slot,
      );
      fixture.session.battle.state = state;
      fixture.session.battle.plan = [action];
      fixture.ctx.planning.recompute();
      fixture.ctx.renderer.render();
      return { ironBefore: boss.buffs.iron };
    });
    assert.equal(shed.ironBefore, 2);
    await page.evaluate(() => window.overlordVfxFixture.start());
    await waitForPlayback();
    const ironAfter = await page.evaluate(() => {
      const state = window.overlordVfxFixture.session.battle.state;
      return state.units.darkscaleWarlord.buffs.iron || 0;
    });
    assert.equal(ironAfter, 0, 'Iron must shed to zero through authoritative events');

    checking = 'hidden attack target does not anchor at stage origin';
    const hiddenTarget = await page.evaluate(() => {
      const fixture = window.overlordVfxFixture;
      const { enemyTimeline, makeAction, preview } = fixture.engine;
      const before = structuredClone(fixture.session.battle.state);
      const actor = before.formation.find(Boolean);
      const target = 'darkscaleWarlord';
      const slot = enemyTimeline(before).findIndex((id) => id === null);
      const action = makeAction(before, actor, 'attack', target, slot);
      const event = preview(before, [action]).events.find((item) => item.type === 'hero');
      const card = document.querySelector(`[data-unit="${target}"]`);
      if (!card || !event) throw Error('Expected a visible Warlord target and a real attack event');
      card.hidden = true;
      fixture.view.playEvent(event, before);
      return [...document.querySelectorAll('.battle-effects > *')].map((element) => ({
        left: element.style.left,
        top: element.style.top,
        effect: element.dataset.effect || element.dataset.overlordEffect || element.className,
      }));
    });
    assert(
      hiddenTarget.every((effect) => effect.left !== '0px' || effect.top !== '0px'),
      `Hidden targets must not place effects at the battle layer origin: ${JSON.stringify(hiddenTarget)}`,
    );

    checking = 'warlord dispose cleanup';
    await page.evaluate(() => window.overlordVfxFixture.dispose());
    assert.equal(await page.locator('[data-overlord-effect]').count(), 0);

    // ---------------------------------------------------------------------
    // 3. Reduced motion — informational lock cue still appears
    // ---------------------------------------------------------------------
    checking = 'reduced motion lock cue';
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 844, height: 390 });
    await page.evaluate(() => window.overlordVfxFixture.load('banditSyndicateKing'));
    await page.evaluate(() => {
      window.overlordVfxFixture.session.battle.speed = 2;
      window.overlordVfxFixture.start();
    });
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-overlord-effect="hiddenWeaponLock"]');
        return el && Number(getComputedStyle(el).opacity) > 0.18;
      },
      null,
      { timeout: 20000 },
    );
    await assertBadgeGeometry('.overlord-weapon-pill', '.overlord-weapon-pill-name');
    await page.screenshot({ path: path.join(output, 'reduced-motion-black-crow-lock.png') });
    await waitForPlayback();
    await page.evaluate(() => window.overlordVfxFixture.load('darkscaleWarlord'));
    await assertBadgeGeometry('.overlord-darkscale-badge', ':scope > span:last-child');
    await page.screenshot({ path: path.join(output, 'compact-warlord-badge.png') });
    await page.evaluate(() => window.overlordVfxFixture.dispose());

    assert.deepEqual(errors, []);
    return {
      realEngineEvents: true,
      hiddenWeaponLockBeforeAttack: true,
      warlordSummonConsume: true,
      ironShedToZero: true,
      disposeCleanup: true,
      reliclightClockBelfryPlayback: true,
      patrollerLaserPlayback: true,
      patrollerStampedePlayback: true,
      protagonistShieldAnchors: true,
      reducedMotionLockCue: true,
      errors,
    };
  } catch (failure) {
    throw new Error(`Overlord VFX ${checking}: ${failure.stack || failure.message}`, {
      cause: failure,
    });
  } finally {
    await page.evaluate(() => window.overlordVfxFixture?.dispose()).catch(() => {});
    await page.close();
  }
}
