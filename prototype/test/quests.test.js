import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { MissionBoard } from "../src/missions.js";
import { BODY_RADIUS, resolvePosition } from "../src/movement.js";
import { CAR_RADIUS } from "../src/vehicle.js";
import { RESIDENT_VOICES } from "../src/voices.js";
import { residentsIn } from "../src/villagers.js";
import { createWorld } from "../src/world.js";

const registered = Object.values(AREAS);
const hub = registered.find((area) => !area.side);
const worlds = [["全エリア", registered], ...registered.filter((area) => area !== hub)
  .map((out) => [`${out.name}なし`, registered.filter((area) => area !== out)]),
  // 食いしん坊が回る2つのエリアが両方無いときは、中心のエリアで受け取る
  ["海辺とお祭り広場なし", registered.filter((area) => !["beach", "festival"].includes(area.id))]];
const questsOf = (world) => world.areas.flatMap((area) => area.missions.filter((m) => m.from).map((mission) => ({ area, mission })));
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const onFoot = ({ x, z }) => ({ x, z, driving: false });
const nowhere = onFoot({ x: 999, z: 999 });

/** 住人の前の光から受けて、targets を order の順に回る。 */
function play(area, mission, order = (list) => list) {
  const board = new MissionBoard(area.missions);
  // その住人の依頼が順番の後ろなら、前の依頼が終わった所から始める
  const mine = area.missions.filter((m) => m.from === mission.from);
  for (const earlier of mine.slice(0, mine.indexOf(mission))) finish(board, earlier, order);
  return finish(board, mission, order);
}

function finish(board, mission, order) {
  board.update(0.1, nowhere);
  assert.equal(board.update(0.1, onFoot(mission.start)).title, mission.title);
  let event;
  for (const stage of mission.stages) {
    for (const target of order(stage.targets)) event = board.update(0.1, onFoot(target));
  }
  assert.equal(event.type, "completed", mission.title);
  return { board, event };
}

const permutations = (list) => (list.length < 2 ? [list]
  : list.flatMap((head, i) => permutations(list.filter((_, k) => k !== i)).map((rest) => [head, ...rest])));

test("4人それぞれに依頼があり、料理番は2つの出前を渡す", () => {
  const given = questsOf(createWorld(registered)).map(({ mission }) => `${mission.from}:${mission.title}`);
  assert.deepEqual(given.sort(), [
    "bookseller:迷子の本さがし", "cook:森からの遠い出前", "cook:森のラーメン出前",
    "explorer:5つのエリアの旗めぐり", "gourmet:おいしい物の届け物",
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
  const { area, mission } = questsOf(createWorld(registered)).find(({ mission: m }) => m.from === "explorer");
  const [{ targets }] = mission.stages;
  assert.equal(targets.length, registered.length);
  const orders = permutations(targets);
  assert.equal(orders.length, 120);
  for (const order of orders) assert.equal(play(area, mission, () => order).event.earned, mission.reward);
  const board = new MissionBoard(area.missions);
  board.update(0.1, nowhere);
  board.update(0.1, onFoot(mission.start));
  assert.equal(board.update(100000, nowhere), null);
  assert.ok(board.active);
});

test("住人の依頼は、エリアの依頼の順番を進めず、いつでも受けられる", () => {
  const meadow = createWorld(registered).areas.find((area) => area.id === "meadow");
  const board = new MissionBoard(meadow.missions);
  const first = board.mission.title;
  assert.equal(board.targets[0], meadow.missions[0].start);
  for (const mission of meadow.missions.filter((m) => m.from)) {
    assert.ok(board.targets.includes(mission.start), mission.title);
    finish(board, mission, (list) => list);
    assert.equal(board.mission.title, first);
  }
});

test("始めと終わりの知らせに、依頼した住人が付く", () => {
  for (const { area, mission } of questsOf(createWorld(registered))) {
    const board = new MissionBoard(area.missions.filter((m) => !m.from || m.title === mission.title));
    board.update(0.1, nowhere);
    assert.equal(board.update(0.1, onFoot(mission.start)).from, mission.from);
    let event;
    for (const stage of mission.stages) for (const t of stage.targets) event = board.update(0.1, onFoot(t));
    assert.equal(event.from, mission.from);
    const { name, ask, thanks } = RESIDENT_VOICES[mission.from];
    assert.ok(name && ask && thanks && ask !== thanks);
  }
});

test("時間制限のある住人の依頼は、2周目より後の一番きつい時間でも、車で道なりに3割以上余る", () => {
  for (const { mission } of questsOf(createWorld(registered)).filter(({ mission: m }) => m.seconds)) {
    let here = mission.start;
    let seconds = 0;
    for (const stage of mission.stages) {
      const left = [...stage.targets];
      while (left.length) {
        const cost = (t) => Math.abs(t.x - here.x) + Math.abs(t.z - here.z);
        left.sort((a, b) => cost(a) - cost(b));
        seconds += cost(left[0]) / (stage.onFoot && cost(left[0]) < 15 ? 1.5 : 4);
        here = left.shift();
      }
    }
    assert.ok(seconds < mission.seconds * 0.7 * 0.7, `${mission.title}: ${seconds.toFixed(1)}/${mission.seconds}`);
  }
});
