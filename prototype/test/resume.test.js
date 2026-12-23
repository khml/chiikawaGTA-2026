import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { openDrawer } from "../src/drawer.js";
import { MissionBoard } from "../src/missions.ts";
import { markOf, missionsOf, restorable, RunLog, takeUp, Tracker } from "../src/resume.ts";
import { openSave, packSave, readRecords } from "../src/save-file.js";
import { createWorld } from "../src/world.js";

const world = createWorld(Object.values(AREAS));
const away = { x: 500, z: 500, driving: false };

function memory() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

/** 開いているページ1つ分。保存場所とお財布だけが、開き直しをまたぐ。 */
function open(storage, wallet, title = "貝ひろい") {
  const at = world.areas.findIndex((area) => area.missions.some((m) => m.title === title));
  const board = new MissionBoard(world.areas[at].missions, wallet);
  const log = new RunLog(openDrawer(storage, "resume"));
  let n = 0;
  const tracker = new Tracker(log, () => `run${++n}-${Math.random()}`);
  const area = world.areas[at].id;
  const mission = missionsOf(board).find((m) => m.title === title);
  const place = () => ({ x: mission.start.x, z: mission.start.z, who: 0, together: false, car: null });
  const page = {
    board, log, tracker, mission,
    keep() {
      tracker.sync(board);
      tracker.write(area, place());
    },
    start() {
      // 順番や解放の条件を飛ばして、この依頼を受けた状態にする
      board.requested = mission;
      assert.equal(board.update(0.1, away).type, "started");
      page.keep();
    },
    carryOn() {
      const run = log.read();
      const found = run && restorable(board, run, world.bounds);
      if (!found) return false;
      takeUp(board, found, run);
      tracker.adopt(board, run);
      return true;
    },
    pick(target = board.targets[0]) {
      const event = board.update(0.1, { ...target, driving: false });
      tracker.sync(board);
      if (tracker.current) page.keep();
      return event;
    },
    finish() {
      let event;
      while (board.active) event = page.pick();
      return event;
    },
  };
  return page;
}

test("開き直すと、段階、集めた数、残り時間を引き継いで最後まで終えられる", () => {
  const [storage, wallet] = [memory(), { money: 0 }];
  const first = open(storage, wallet);
  first.start();
  first.pick();
  first.board.update(20, away);
  first.keep();

  const second = open(storage, wallet);
  assert.ok(second.carryOn());
  assert.equal(second.board.remaining.length, first.board.remaining.length);
  assert.equal(second.board.timeLeft, first.board.timeLeft);
  assert.equal(second.finish().type, "completed");
  assert.ok(wallet.money > 0);
  assert.equal(second.log.read(), null);
});

test("届ける段階の途中からは、その段階の残りの届け先だけが残る", () => {
  const [storage, wallet] = [memory(), { money: 0 }];
  const first = open(storage, wallet, "うきわのお届け");
  first.start();
  first.pick();
  first.pick();

  const second = open(storage, wallet, "うきわのお届け");
  assert.ok(second.carryOn());
  assert.equal(second.board.stageIndex, 1);
  assert.deepEqual(second.board.targets, first.board.targets);
  assert.equal(second.finish().type, "completed");
});

test("開き直しを繰り返しても、残り時間は増えない", () => {
  const [storage, wallet] = [memory(), { money: 0 }];
  const first = open(storage, wallet);
  first.start();
  let left = first.board.timeLeft;
  for (let i = 0; i < 5; i++) {
    const page = open(storage, wallet);
    assert.ok(page.carryOn());
    assert.ok(page.board.timeLeft <= left);
    page.board.update(3, away);
    page.keep();
    left = page.board.timeLeft;
  }
  assert.ok(left <= first.mission.seconds - 15);
});

test("2つのタブで同じ依頼を続けても、残り時間の多いほうで書き戻されない", () => {
  const [storage, wallet] = [memory(), { money: 0 }];
  open(storage, wallet).start();
  const [a, b] = [open(storage, wallet), open(storage, wallet)];
  a.carryOn();
  b.carryOn();
  a.board.update(30, away);
  a.keep();
  b.keep();
  assert.equal(a.log.read().timeLeft, a.board.timeLeft);
});

for (const [how, settle] of [
  ["終えた", (page) => page.finish()],
  ["時間切れになった", (page) => page.board.update(1000, away)],
  ["やめた", (page) => page.board.cancel()],
]) {
  test(`依頼を${how}ら記録は消え、古いタブも書き戻せないので、報酬を2回受け取れない`, () => {
    const [storage, wallet] = [memory(), { money: 0 }];
    open(storage, wallet).start();
    const stale = open(storage, wallet);
    stale.carryOn();
    const page = open(storage, wallet);
    page.carryOn();
    settle(page);
    page.tracker.sync(page.board);
    assert.equal(page.log.read(), null);
    stale.keep();
    assert.equal(open(storage, wallet).carryOn(), false);
  });
}

test("終えた回数が記録より増えていれば、片付け損ねた記録でも続けない", () => {
  const [storage, wallet] = [memory(), { money: 0 }];
  open(storage, wallet).start();
  wallet.done = { 貝ひろい: 1 };
  assert.equal(open(storage, wallet).carryOn(), false);
});

test("play を持つ依頼は、いまの段階の始めから、残り時間はそのままで再開する", () => {
  const [storage, wallet] = [memory(), { money: 0 }];
  const first = open(storage, wallet, "貝もぐり");
  first.start();
  const [bubble] = first.board.targets;
  first.board.update(0.1, { ...bubble, driving: false });
  first.board.play.action.use();
  first.board.update(2, { ...bubble, driving: false });
  first.keep();
  assert.equal(first.board.targets.length, 7);

  const second = open(storage, wallet, "貝もぐり");
  assert.ok(second.carryOn());
  assert.equal(second.board.targets.length, 8);
  assert.equal(second.board.timeLeft, first.board.timeLeft);
});

test("時間を戻してやり直した依頼は、戻ったあとの残り時間を残す", () => {
  const [storage, wallet] = [memory(), { money: 0 }];
  const page = open(storage, wallet, "キメラを追え");
  page.start();
  page.board.finishStage();
  page.board.update(100, { ...world.areas[0].center, driving: false });
  page.keep();
  page.board.update(1000, { ...world.areas[0].center, driving: false });
  page.keep();
  assert.equal(page.log.read().timeLeft, page.board.seconds);
});

test("町にあるどの依頼も、受けた直後の記録から再開できる", () => {
  for (const area of world.areas) {
    for (const { title } of missionsOf(new MissionBoard(area.missions))) {
      const [storage, wallet] = [memory(), { money: 0 }];
      open(storage, wallet, title).start();
      const next = open(storage, wallet, title);
      assert.ok(next.carryOn(), title);
      assert.equal(next.board.mission.title, title);
    }
  }
});

test("壊れた記録や、なくなった依頼、中身の変わった依頼の記録は、続けない", () => {
  const storage = memory();
  const wallet = { money: 0 };
  open(storage, wallet).start();
  const run = open(storage, wallet).log.read();
  const broken = [
    "{", "null", "[]", JSON.stringify({ run: 1 }),
    ...[
      { title: "なくなった依頼" }, { mark: "old" }, { stage: 9 }, { stage: -1 }, { left: [99] }, { left: [] }, { left: [0, 0] },
      { timeLeft: -1 }, { timeLeft: null }, { x: null }, { x: 9999 }, { who: 7 }, { car: {} },
    ].map((change) => JSON.stringify({ run: { ...run, ...change }, ended: [] })),
  ];
  for (const text of broken) {
    storage.setItem("chiikawa-town:resume", text);
    const page = open(storage, wallet);
    assert.equal(page.carryOn(), false, text);
    page.start();
    assert.ok(page.log.read(), text);
  }
});

test("目標の場所が変わると、依頼の中身の控えが変わる", () => {
  const { mission } = open(memory(), { money: 0 });
  const [stage] = mission.stages;
  const moved = { ...mission, stages: [{ ...stage, targets: stage.targets.map(({ x, z }) => ({ x: x + 1, z })) }] };
  assert.notEqual(markOf(moved), markOf(mission));
});

test("途中の依頼の記録は、セーブの書き出しと読み込みで壊れない", () => {
  const storage = memory();
  open(storage, { money: 0 }).start();
  const { records } = openSave(packSave(readRecords(storage)));
  assert.equal(records["chiikawa-town:resume"], storage.getItem("chiikawa-town:resume"));
});
