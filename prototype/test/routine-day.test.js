import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { fight } from "../e2e/hunter.mjs";

/** 画面の部品の代わり。看板の絵と、話の画面のボタンを押せるだけの物。 */
class Element {
  children = [];
  listeners = {};
  style = {};
  dataset = {};
  hidden = false;
  classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
  getContext = () => new Proxy({}, { get: (_, name) => (name === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
  get childElementCount() { return this.children.length; }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  remove() {}
  focus() {}
  blur() {}
  setAttribute() {}
  addEventListener(type, use) { this.listeners[type] = use; }
  find(match) {
    if (match(this)) return this;
    for (const child of this.children) {
      const found = child instanceof Element && child.find(match);
      if (found) return found;
    }
    return null;
  }
}
const page = () => Object.assign(new Element(), {
  head: new Element(), body: new Element(), left: new Element(), activeElement: null,
  createElement: () => new Element(), getElementById() { return this.left; },
});
globalThis.document = /** @type {any} */ (page());
globalThis.addEventListener = () => {};

const AREAS = await import("../src/areas/index.js");
const { AreaView } = await import("../src/area-view.js");
const { DayClock } = await import("../src/daytime.ts");
const { Destruction } = await import("../src/destruction.ts");
const { Features } = await import("../src/features.ts");
const routineFeature = await import("../src/features/routine.js");
const storiesFeature = await import("../src/features/stories.js");
const { MissionBoard } = await import("../src/missions.ts");
const { resolvePosition } = await import("../src/movement.ts");
const { Later } = await import("../src/piecemeal.ts");
const { slotSeconds, SLOTS } = await import("../src/routine.ts");
const { Shop } = await import("../src/shop.ts");
const { FINALE, KEYS, needOf, OWNERS, SHOP, STEPS, TALK_REACH, TALK_SPOTS } = await import("../src/stories.ts");
const { NAMES } = await import("../src/story-text.ts");
const { useGround } = await import("../src/terrain.ts");
const { Surroundings } = await import("../src/town/surroundings.ts");
const { VILLAGER_LOOKS, villagerLooks } = await import("../src/villagers.ts");
const { createWorld } = await import("../src/world.ts");
const { MAX_SPEED } = await import("../src/vehicle.ts");

const DT = 1 / 30;
/** 時間帯に入ってすぐ（住人が移っている最中）と、終わりの間際（着いたあと）。 */
const moments = ({ slot, start }) => [start + 5, start + slotSeconds(slot) - 2];

function figure() {
  const scene = new THREE.Group();
  for (const name of ["Head", "Tail", "Body", "ArmL", "ArmR", "LegL", "LegR"]) scene.add(Object.assign(new THREE.Bone(), { name }));
  return { gltf: { scene, animations: ["Idle", "Walk", "Run"].map((name) => new THREE.AnimationClip(name, 1, [])) } };
}

/** ゲームと同じ住人、予定、続きのある話を組んだ町。景色は作らない。 */
function townWith(saved) {
  globalThis.document = /** @type {any} */ (page());
  const world = createWorld(Object.values(AREAS));
  useGround(world.heightAt);
  const scene = new THREE.Scene();
  const villagerModels = VILLAGER_LOOKS.map(figure);
  const looks = villagerLooks(world.areas);
  const views = world.areas.map((area, i) => new AreaView(area, villagerModels, looks[i], scene));
  const memory = new Map(Object.entries(saved).map(([name, value]) => [`chiikawa-town:${name}`, JSON.stringify(value)]));
  const storage = { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  const wallet = { money: 1000, done: {}, rank: 0 };
  const boards = world.areas.map((area) => new MissionBoard(area.missions, wallet));
  const position = new THREE.Vector3();
  const leader = { name: "ちい", position, object: { position, visible: true } };
  const features = new Features();
  const around = new Surroundings({
    world, views, sea: null, boards, characters: [leader], destruction: new Destruction(), features, lending: { circles: [] }, hud: { announce() {} },
  });
  const options = {
    world, scene, views, villagerModels, boards, features, around, storage, wallet, leader,
    areas: world.areas, clock: new DayClock(), later: new Later(), shop: new Shop(wallet, 4), album: { list: [{}] }, minimap: {},
    view: { yaw: 0, pitch: 0, distance: 4 }, camera: new THREE.PerspectiveCamera(), audio: null,
    driving: null, concert: null, occupied: false, together: true, indoors: { active: false },
    notice: { addRows() {}, hide() {} }, addMenu() {}, save() {}, say() {},
    get near() { return around.near; },
    get here() { return around.area; },
    get board() { return around.board; },
    get night() { return this.clock.night; },
    obstacles: () => around.obstacles(), movers: () => around.movers(),
  };
  const stories = storiesFeature.create(options);
  features.add(stories);
  const routine = routineFeature.create(options);
  features.add(routine);

  // 住人の吹き出しが消えないと、住人は立ち止まったままになる
  const step = () => {
    features.step(DT, { indoors: false, paused: false });
    for (const { villagers } of around.near) villagers.update(DT, around.movers(), [], position);
  };
  const goTo = (p) => {
    position.set(p.x, 0, p.z);
    around.visit(position);
    step();
  };
  /** target() から reach の内で、物にめり込まずに立てる所。台をまたいでいる相手のそばには立てないので、その間は待つ。 */
  const beside = (target, reach) => {
    for (let seconds = 0; seconds < 10; seconds += DT) {
      const p = spotBy(target(), reach);
      if (p) return p;
      step();
    }
    assert.fail(`(${target().x.toFixed(1)}, ${target().z.toFixed(1)})のそばに、10秒待っても立てる所がない`);
  };
  const spotBy = (target, reach) => {
    for (const far of [reach * 0.9, reach * 0.6, reach * 0.3]) {
      for (let k = 0; k < 16; k++) {
        const p = { x: target.x + Math.sin((k * Math.PI) / 8) * far, z: target.z + Math.cos((k * Math.PI) / 8) * far };
        const free = resolvePosition(p, around.obstacles(), world.bounds);
        if (Math.hypot(free.x - p.x, free.z - p.z) < 0.01) return p;
      }
    }
    return null;
  };
  const areaOf = (id) => world.areas.find((area) => area.id === id);
  const viewOf = (who) => views.find(({ villagers }) => villagers.list.some((v) => v.who === who && v.post));
  const villagerOf = (who) => viewOf(who).villagers.list.find((v) => v.who === who && v.post);
  /** 出かけているなら呼び戻し、眠っているなら呼び鈴を鳴らす。 */
  const press = (at, label) => {
    goTo(beside(() => at, 1.5));
    const action = features.target({ x: position.x, z: position.z, indoors: false });
    assert.ok(action?.label.includes(label), `「${label}」が出ない: ${action?.label}`);
    action.use();
    step();
  };
  const wake = (who) => {
    if (villagerOf(who).asleep) press(villagerOf(who), "呼び鈴");
    assert.ok(!villagerOf(who).asleep, `${who}が起きない`);
  };
  /** 住人のそばへ行き、相手がこちらを向いて話せるようにする。 */
  const meet = (who, home) => {
    goTo(beside(() => areaOf(home).center, 8));
    if (viewOf(who).area.id !== home) press({ x: TALK_SPOTS[who].x + areaOf(home).center.x, z: TALK_SPOTS[who].z + areaOf(home).center.z }, "を呼ぶ");
    wake(who);
    const v = villagerOf(who);
    goTo(beside(() => v, v.reach));
    assert.ok(v.talking, `${who}に話しかけられない`);
  };
  // getter（今いる所、夜かどうか）は展開すると作った時の値で固まるので、options に足して返す
  return Object.assign(options, { stories: stories.stories, routine, storiesFeature: stories, position, step, goTo, beside, press, wake, meet, areaOf, villagerOf, viewOf });
}

/** 依頼を、行き先へ順に行き、遊びのある段階はその遊びで進めて、終わるまで続ける。 */
function complete(board) {
  let event = null;
  for (let i = 0; board.active && i < 4000; i++) {
    const { play } = board;
    const [target] = board.targets;
    const chimera = play?.foes?.find(({ look }) => look === "chimera");
    if (chimera) {
      // 後ろを車で追い、疲れて止まったら降りてつつく
      const me = { x: chimera.x, z: chimera.z - 5 };
      for (let t = 0; t < 200 && chimera.state !== "tired"; t += DT) {
        const far = Math.hypot(chimera.x - me.x, chimera.z - me.z);
        const move = Math.min(Math.max(0, far - 5), MAX_SPEED * 0.8 * DT) / (far || 1);
        me.x += (chimera.x - me.x) * move;
        me.z += (chimera.z - me.z) * move;
        event = board.update(DT, { ...me, driving: true }) ?? event;
      }
      for (let t = 0; t < 20 && board.active; t += DT) {
        play.action?.use();
        event = board.update(DT, { x: chimera.x + 1.8, z: chimera.z }) ?? event;
      }
    } else if (play?.foes) {
      event = fight(board, { x: play.targets[0].x, z: play.targets[0].z + 4 }).event;
    } else {
      event = board.update(0.5, { x: target.x, z: target.z, driving: !board.stage.onFoot }) ?? event;
    }
  }
  return event;
}

const HOMES = { cook: "forest", gourmet: "meadow", bookseller: "meadow", explorer: "field" };
const ALL_TOLD = { done: Object.fromEntries(KEYS.map((who) => [who, STEPS[who].length])) };

/** 町の予定が変わる状況。noons は、店番と探検の地区を替える、昼を迎えた回数。 */
const SITUATIONS = [
  { name: "話を聞く前", saved: {} },
  ...OWNERS.map((keeper, noons) => ({ name: `話を聞き終え、${keeper}が店番の日`, saved: { stories: ALL_TOLD, routine: { noons } } })),
];

for (const { name, saved } of SITUATIONS) {
  test(`${name}は、朝昼夕夜のどの時間でも、住人の依頼をすべて受けて、終えられる`, () => {
    const town = townWith(saved);
    const failed = [];
    let finished = 0;
    for (const slot of SLOTS) {
      for (const time of moments(slot)) {
        town.clock.set(time);
        town.step();
        for (const who of OWNERS) {
          const home = HOMES[who];
          const index = town.areas.findIndex(({ id }) => id === home);
          for (const mission of town.areas[index].missions.filter(({ from }) => from === who)) {
            const label = `${slot.name}${Math.round(time)}秒 ${mission.title}`;
            const board = new MissionBoard(town.areas[index].missions, town.wallet);
            town.boards[index] = board;
            town.wallet.done = mission.unlock ? { [mission.unlock.title]: mission.unlock.times } : {};
            board.setNight(town.night >= 0.5);
            try {
              town.clock.set(time);
              town.step();
              board.choose(mission);
              town.meet(who, home);
              assert.ok(town.board === board, "持ち場のエリアの依頼を受けられる所にいない");
              assert.equal(board.questOf(who)?.title, mission.title, "別の依頼が出る");
              board.accept(who);
              assert.equal(board.update(DT, town.position)?.type, "started", "始まらない");
              // 受けたあとは、相手がその場で待つ
              town.step();
              const before = town.wallet.money;
              const event = complete(board);
              assert.equal(event?.type, "completed", `終わらない: ${JSON.stringify(event)}`);
              assert.ok(town.wallet.money > before, "報酬が増えない");
              finished++;
            } catch (error) {
              failed.push(`${label}: ${error.message}`);
              board.cancel();
            }
          }
        }
      }
    }
    assert.deepEqual(failed, []);
    const count = town.areas.flatMap(({ missions }) => missions).filter(({ from }) => OWNERS.includes(from)).length;
    assert.equal(finished, count * SLOTS.length * 2);
  });
}

/** 町の人の行動ボタンから「おはなし」を開き、kind のボタンを押して、会話を最後まで読む。 */
function talk(town, who, kind) {
  town.goTo(town.beside(() => town.areaOf(TALK_SPOTS[who].area).center, 8));
  town.wake(who);
  const { area, x, z } = TALK_SPOTS[who];
  // 出かけている間は、立て札の場所が住人に付いて行く
  const sign = () => town.routine.signOf(who) ?? { x: town.areaOf(area).center.x + x, z: town.areaOf(area).center.z + z };
  town.goTo(town.beside(sign, TALK_REACH));
  const action = town.storiesFeature.target({ x: town.position.x, z: town.position.z, indoors: false });
  assert.equal(action?.label, `${NAMES[who]}とおはなし`);
  action.use();
  const press = (story) => document.body.find((item) => item.dataset.story === story)?.listeners.click();
  assert.ok(document.body.find((item) => item.dataset.story === kind), `${NAMES[who]}の画面に ${kind} がない`);
  press(kind);
  for (let i = 0; town.storiesFeature.open; i++) {
    assert.ok(i < 40, "会話が終わらない");
    press("next");
  }
}

for (const slot of SLOTS) {
  test(`${slot.name}のうちに町にいれば、続きのある話を、住人への話しかけも含めて最後まで聞ける`, () => {
    const points = Object.fromEntries(OWNERS.map((who) => [who, 999]));
    const town = townWith({ stories: { friendship: { points } } });
    const { stories } = town;
    const [early, late] = moments(slot);
    const talked = new Set();
    /** 朝と決まっている声かけは、朝にする。ほかは、試している時間帯のまま。 */
    const at = (time) => {
      town.clock.set(time);
      town.step();
    };
    at(early);
    for (let round = 0; KEYS.some((who) => stories.status(who) !== "complete") && round < 200; round++) {
      at(round % 2 ? early : late);
      const active = KEYS.find((who) => stories.progress(who));
      if (!active) {
        const next = OWNERS.find((who) => stories.status(who) === "ready");
        if (next) talk(town, next, "begin");
        else town.step();
        continue;
      }
      const step = stories.step(active);
      if (step.type === "talk") {
        talk(town, step.to, "report");
        talked.add(step.to);
      } else if (step.type === "invite") {
        if (step.when === "morning") at(SLOTS[0].start + 5);
        const spot = step.spots.find(({ key }) => !stories.progress(active).got.includes(key));
        talk(town, spot.key, "invite");
        talked.add(spot.key);
      } else if (!step.spots) stories.advance(active);
      // 場所へ行く段階は、住人の居場所に関わらないので、済んだことにする
      else for (const { key } of step.spots.slice(0, needOf(step))) stories.mark(active, key);
    }
    assert.deepEqual(KEYS.filter((who) => stories.status(who) !== "complete"), [], `${FINALE}と${SHOP}を含む話が残る`);
    assert.deepEqual([...talked].sort(), [...OWNERS].sort());
  });
}
