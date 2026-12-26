import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { MissionBoard } from "../src/missions.ts";
import { fight } from "../e2e/hunter.mjs";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { CAR_RADIUS } from "../src/vehicle.ts";
import { RESIDENT_VOICES, retryHint } from "../src/voices.ts";
import { residentsIn, TALK_DISTANCE } from "../src/villagers.ts";
import { createWorld } from "../src/world.ts";

const registered = Object.values(AREAS);
const hub = registered.find((area) => !area.side);
const worlds = [["全エリア", registered], ...registered.filter((area) => area !== hub)
  .map((out) => [`${out.name}なし`, registered.filter((area) => area !== out)]),
  // 食いしん坊が回る2つのエリアが両方無いときは、中心のエリアで受け取る
  ["海辺とお祭り広場なし", registered.filter((area) => !["beach", "festival"].includes(area.id))]];
/** はじめから受けられる住人の依頼。条件を満たすと出る依頼は boss.test.js で確かめる。 */
const questsOf = (world) => world.areas.flatMap((area) => area.missions.filter((m) => m.from && !m.unlock).map((mission) => ({ area, mission })));
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const onFoot = ({ x, z }) => ({ x, z, driving: false });
const nowhere = onFoot({ x: 999, z: 999 });

/** 住人から依頼を受ける。 */
function accept(board, from) {
  board.accept(from);
  return board.update(0.1, nowhere);
}

/** 舟で目印を順に回る。進み方にかかる時間は village-life.test.js で確かめる。 */
function sail(board) {
  let event;
  for (let i = 0; i < 10 && board.active; i++) event = board.update(0.1, { ...onFoot(board.targets[0]), aboard: true });
  return event;
}

/** 住人から受けて、targets を order の順に回る。 */
function play(area, mission, order = (list) => list) {
  const board = new MissionBoard(area.missions);
  if (mission.nightOnly) board.setNight(true);
  // その住人の依頼が順番の後ろなら、その番から始める
  const offer = board.offers.get(mission.from);
  offer.turn = offer.list.indexOf(mission);
  return finish(board, mission, order);
}

function finish(board, mission, order) {
  assert.equal(accept(board, mission.from).title, mission.title);
  return finishStages(board, mission, order);
}

function finishStages(board, mission, order = (list) => list) {
  let event;
  for (const stage of mission.stages) {
    if (board.play?.foes) event = fight(board, onFoot(mission.start)).event;
    // 印の前で待つ遊びは、得意でない子でも足りる時間だけ立つ
    else if (stage.afloat) event = sail(board);
    else if (stage.play) for (const target of order(stage.targets)) event = board.update(10, onFoot(target));
    else for (const target of order(stage.targets)) event = board.update(0.1, onFoot(target));
  }
  assert.equal(event.type, "completed", mission.title);
  return { board, event };
}

const permutations = (list) => (list.length < 2 ? [list]
  : list.flatMap((head, i) => permutations(list.filter((_, k) => k !== i)).map((rest) => [head, ...rest])));

test("持ち場の住人それぞれに依頼があり、料理番と探検家と本屋と鐘守りは、はじめから2つを渡す", () => {
  const given = questsOf(createWorld(registered)).map(({ mission }) => `${mission.from}:${mission.title}`);
  assert.deepEqual(given.sort(), [
    "bellkeeper:山の風鈴", "bellkeeper:鐘守りの山だより", "bookseller:お話会のお知らせ", "bookseller:迷子の本さがし", "cook:森からの遠い出前", "cook:森のラーメン出前",
    "explorer:5つのエリアの旗めぐり", "explorer:怖いやつの討伐",
    "farmer:畑のお手伝い", "gourmet:おいしい物の届け物", "grower:夜の星さがし", "grower:花の種まき", "hutkeeper:迷子の羊さがし", "hutkeeper:頂上への荷物運び", "innkeeper:飛んだまくらカバー",
    "miller:水車の歯車さがし", "miller:粉ぶくろの川の便", "shipwright:夜の川の見回り", "shipwright:流された帽子",
  ]);
});

test("依頼の開始の光は、その住人の4m以内にある", () => {
  for (const { area, mission } of questsOf(createWorld(registered))) {
    const resident = residentsIn(area).find((r) => r.who === mission.from);
    assert.ok(gap(mission.start, resident) <= 4, `${mission.title} ${gap(mission.start, resident)}`);
  }
});

for (const [name, areas] of worlds) {
  test(`${name}：どの住人の依頼も、行ける場所だけを回って終えられる`, () => {
    const world = createWorld(areas);
    const obstacles = world.areas.flatMap((area) => area.obstacles);
    for (const { area, mission } of questsOf(world)) {
      const spots = [[mission.start, BODY_RADIUS], ...mission.stages.flatMap((s) => s.targets.map((t) => [t, s.onFoot ? BODY_RADIUS : CAR_RADIUS]))];
      for (const [spot, radius] of spots) {
        const free = resolvePosition(spot, obstacles, world.bounds, radius);
        assert.ok(gap(free, spot) < 1e-9, `${mission.title} ${JSON.stringify(spot)}`);
      }
      play(area, mission);
    }
  });
}

test("旗めぐりは、5つの旗をどの順に回っても終えられ、時間制限がない", () => {
  const { area, mission } = questsOf(createWorld(registered)).find(({ mission: m }) => m.title.includes("旗めぐり"));
  const [{ targets }] = mission.stages;
  // 先につないだ山は、回る先に足さない
  assert.equal(targets.length, registered.filter(({ beyond }) => !beyond).length);
  const orders = permutations(targets);
  assert.equal(orders.length, 120);
  for (const order of orders) assert.equal(play(area, mission, () => order).event.earned, mission.reward);
  const board = new MissionBoard([area.missions[0], mission]);
  accept(board, mission.from);
  assert.equal(board.update(100000, nowhere), null);
  assert.ok(board.active);
});

test("住人の依頼は、エリアの依頼の順番を進めず、いつでも受けられる", () => {
  const meadow = createWorld(registered).areas.find((area) => area.id === "meadow");
  const board = new MissionBoard(meadow.missions);
  const first = board.mission.title;
  assert.equal(board.targets[0], meadow.missions[0].start);
  for (const mission of meadow.missions.filter((m) => m.from && !m.unlock)) {
    assert.ok(board.targets.includes(mission.start), mission.title);
    finish(board, mission, (list) => list);
    assert.equal(board.mission.title, first);
  }
});

test("始めと終わりの知らせに、依頼した住人が付く", () => {
  for (const { area, mission } of questsOf(createWorld(registered))) {
    const board = new MissionBoard(area.missions.filter((m) => !m.from || m.title === mission.title));
    if (mission.nightOnly) board.setNight(true);
    assert.equal(accept(board, mission.from).from, mission.from);
    const { event } = finishStages(board, mission);
    assert.equal(event.from, mission.from);
    const { name, ask, thanks } = RESIDENT_VOICES[mission.from];
    assert.ok(name && ask && thanks && ask !== thanks);
  }
});

test("時間制限のある住人の依頼は、直線の縦横の距離で見積もると、一番きつい時間にも3割以上余る", () => {
  for (const { mission } of questsOf(createWorld(registered)).filter(({ mission: m }) => m.seconds)) {
    let here = mission.start;
    let seconds = 0;
    for (const stage of mission.stages) {
      const left = [...stage.targets];
      while (left.length) {
        const cost = (t) => Math.abs(t.x - here.x) + Math.abs(t.z - here.z);
        left.sort((a, b) => cost(a) - cost(b));
        // 秒速4mの車、1.5mの徒歩で見積もる。歩く段階でも、遠くへは車で近くまで行ける
        seconds += cost(left[0]) / (stage.onFoot && cost(left[0]) < 15 ? 1.5 : 4);
        here = left.shift();
      }
    }
    assert.ok(seconds < mission.seconds * 0.7 * 0.7, `${mission.title}: ${seconds.toFixed(1)}/${mission.seconds}`);
  }
});

const boardOf = (id, areas = registered) => new MissionBoard(createWorld(areas).areas.find((area) => area.id === id).missions);

test("住人の依頼は、開始の光に入るだけでは始まらない", () => {
  for (const { area, mission } of questsOf(createWorld(registered))) {
    const board = new MissionBoard(area.missions);
    board.update(0.1, nowhere);
    assert.equal(board.update(0.1, onFoot(mission.start)), null, mission.title);
    assert.ok(!board.active);
  }
});

test("依頼の開始の光は、その住人と話せる距離の中にある", () => {
  for (const { area, mission } of questsOf(createWorld(registered))) {
    const resident = residentsIn(area).find((r) => r.who === mission.from);
    assert.ok(gap(mission.start, resident) < (resident.reach ?? TALK_DISTANCE), mission.title);
  }
});

test("起動した場所では、どの住人にも話しかけておらず、おにぎり配達を案内する", () => {
  const meadow = createWorld(registered).areas.find((area) => area.id === hub.id);
  for (const resident of residentsIn(meadow)) assert.ok(gap(resident, { x: 0, z: 0 }) > (resident.reach ?? TALK_DISTANCE) + 1, resident.who);
  assert.equal(boardOf(hub.id).guide(undefined).title, "おにぎり配達");
});

test("住人の依頼の案内は、その住人と話せる間だけ出て、ふだんはエリアの依頼を案内する", () => {
  const field = boardOf("field");
  assert.equal(field.guide(undefined).from, undefined);
  assert.equal(field.guide("explorer").from, "explorer");
  const beach = boardOf("beach");
  beach.setNight(true);
  assert.equal(beach.guide(undefined).title, beach.nightMission.title);
});

test("依頼をやめると報酬なしで待機に戻り、同じ依頼を受け直せる", () => {
  const board = boardOf("field");
  accept(board, "explorer");
  const { title } = board.mission;
  assert.equal(board.cancel().title, title);
  assert.ok(!board.active);
  assert.equal(board.money, 0);
  assert.equal(board.stage, null);
  assert.equal(board.timeLeft, 0);
  assert.deepEqual(board.targets, [board.mission, ...board.quests].map(({ start }) => start));
  assert.equal(accept(board, "explorer").title, title);
});

test("エリアの依頼もやめられ、開始の光を一度出るまで始まらない", () => {
  const board = boardOf(hub.id);
  const { start, title } = board.mission;
  board.update(0.1, nowhere);
  board.update(0.1, onFoot(start));
  board.cancel();
  assert.equal(board.update(0.1, onFoot(start)), null);
  board.update(0.1, nowhere);
  assert.equal(board.update(0.1, onFoot(start)).title, title);
});

test("依頼を受けている間は、ほかの依頼に切り替わらない", () => {
  const board = boardOf(hub.id);
  accept(board, "bookseller");
  const { title } = board.mission;
  board.accept("gourmet");
  board.update(0.1, onFoot(board.missions[0].start));
  assert.equal(board.mission.title, title);
});

test("料理番の依頼は、時間切れでは入れ替わらず、成功すると2つが交互になる", () => {
  const forest = createWorld(registered).areas.find((area) => area.id === "forest");
  const board = new MissionBoard(forest.missions);
  const first = accept(board, "cook").title;
  assert.equal(board.update(1000, nowhere).type, "failed");
  assert.equal(board.questOf("cook").title, first);
  const given = [0, 1, 2].map(() => finish(board, board.questOf("cook"), (list) => list).event.title);
  assert.equal(new Set(given.slice(0, 2)).size, 2);
  assert.equal(given[2], given[0]);
});

test("大きな森の制限時間は、前からある3つの依頼を合わせて1周するごとに縮む", () => {
  const forest = createWorld(registered).areas.find((area) => area.id === "forest");
  const board = new MissionBoard(forest.missions);
  const full = board.seconds;
  const seek = () => {
    board.update(1, nowhere);
    board.update(1, onFoot(board.mission.start));
    while (board.active) board.update(1, onFoot(board.targets[0]));
  };
  seek();
  finish(board, board.questOf("cook"), (list) => list);
  assert.equal(board.seconds, full);
  seek();
  assert.ok(board.seconds < full);
});

test("住人の依頼の段階には、10文字以内の短い案内がある", () => {
  for (const { mission } of questsOf(createWorld(registered))) {
    for (const { short } of mission.stages) assert.ok(short && [...short].length <= 10, `${mission.title} ${short}`);
  }
});

test("回る先のエリアを外すと、依頼の文と名前も回る先に合わせて変わる", () => {
  const without = (id) => createWorld(registered.filter((area) => area.id !== id)).areas
    .flatMap((area) => area.missions.filter((m) => m.from));
  const food = without("beach").find((m) => m.from === "gourmet").stages[0].text;
  assert.ok(!food.includes(AREAS.beach.name) && food.includes(AREAS.festival.name), food);
  assert.ok(without("beach").find((m) => m.title.includes("旗めぐり")).title.startsWith("4つ"));
});

test("住人の依頼が時間切れになると、光でなく住人に話しかけるよう知らせる", () => {
  const board = boardOf("forest");
  accept(board, "cook");
  const { type, from } = board.update(1000, nowhere);
  assert.deepEqual([type, from], ["failed", "cook"]);
  assert.ok(retryHint(from).includes(`${RESIDENT_VOICES.cook.name}に話しかけて`));
  assert.ok(retryHint(undefined).includes("黄色い光"));
});
