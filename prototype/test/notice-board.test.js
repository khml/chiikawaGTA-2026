import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { RUN_SPEED } from "../src/character.js";
import { spots } from "../src/areas/field/area.ts";
import { weeding } from "../src/areas/field/weeding.ts";
import { MissionBoard } from "../src/missions.ts";
import { countDone, gradeOf, KITCHEN_TITLE, noticeList, passExam, RANKS, reasonOf, restoreRecord } from "../src/notice-board.ts";
import { Shop } from "../src/shop.ts";
import { createWorld } from "../src/world.ts";

const open = (definitions = Object.values(AREAS), wallet = { money: 0, done: {}, rank: 0 }) => {
  const { areas } = createWorld(definitions);
  const boards = areas.map((area) => new MissionBoard(area.missions, wallet));
  return { areas, boards, wallet, list: () => noticeList(areas, boards) };
};
const titles = ({ list }) => list().map(({ title }) => title);
const find = (world, title) => world.list().find((entry) => entry.title === title);
const away = { x: 500, z: 500, driving: false };

/** 依頼を始めて、遊びを飛ばして終える。 */
function finish(board, mission) {
  board.choose(mission);
  if (mission.from) board.accept(mission.from);
  else if (mission.spot) board.begin();
  else {
    board.update(0, away);
    board.update(0, { ...mission.start, driving: false });
  }
  if (!board.active) board.update(0, away);
  while (board.active) board.finishStage();
}

test("定義にあるすべての依頼と、ラーメン屋のお手伝いが、一覧に出る", () => {
  const world = open();
  const listed = titles(world);
  const defined = Object.values(AREAS).flatMap(({ missions = [], quests = [], errand }) =>
    [...missions, ...quests, ...(errand ? [errand] : [])].map(({ title }) => title.replace("{count}", "5")));
  // いくつものエリアを使う依頼は、エリアの定義の一覧に無い
  const made = ["キメラを追え", "水車の歯車さがし", "粉ぶくろの川の便", "流された帽子", "夜の川の見回り", "畑のお手伝い", KITCHEN_TITLE];
  for (const title of [...defined, ...made]) assert.ok(listed.includes(title), title);
  assert.equal(listed.length, defined.length + made.length);
  assert.equal(new Set(world.list().map(({ key }) => key)).size, listed.length);
});

test("どのエリアを1つ外しても、残った依頼だけで一覧ができる", () => {
  for (const removed of Object.values(AREAS).filter(({ side }) => side)) {
    const world = open(Object.values(AREAS).filter((area) => area !== removed));
    assert.ok(world.list().every(({ area, start }) => area !== removed.name && Number.isFinite(start.x + start.z)), removed.id);
    for (const { title } of removed.missions) assert.ok(!titles(world).includes(title), title);
  }
});

test("依頼を1つ外すと、その依頼だけが一覧から消える", () => {
  const all = titles(open());
  for (const area of Object.values(AREAS)) {
    for (const mission of area.missions) {
      const without = { ...area, missions: area.missions.filter((m) => m !== mission) };
      // 料理番の依頼がすべて無くなると、お手伝いを頼む相手もいなくなる
      const listed = titles(open(Object.values(AREAS).map((a) => (a === area ? without : a))));
      assert.ok(!listed.includes(mission.title), mission.title);
      assert.ok(all.filter((t) => t !== mission.title && t !== "キメラを追え").every((t) => listed.includes(t)), mission.title);
    }
  }
});

test("夜だけの依頼は、昼は理由を示し、暗くなると受けられる", () => {
  const world = open();
  const night = () => world.list().filter(({ mission }) => mission?.night);
  assert.ok(night().length >= 2);
  for (const { board, mission } of night()) assert.match(reasonOf(board, mission), /夜だけ/);
  world.boards.forEach((board) => board.setNight(true));
  for (const { board, mission } of night()) assert.equal(reasonOf(board, mission), null);
});

test("何回か終えると受けられる依頼は、あと何が要るかを示し、開き直す前の回数も数える", () => {
  const locked = open();
  const boss = find(locked, "キメラを追え");
  assert.match(reasonOf(boss.board, boss.mission), /怖いやつの討伐.*3回.*いま0回/);
  const reopened = open(undefined, { money: 0, done: { 怖いやつの討伐: 3 }, rank: 0 });
  const unlocked = find(reopened, "キメラを追え");
  assert.equal(reasonOf(unlocked.board, unlocked.mission), null);
});

test("順番や住人の今の頼みごとと違う依頼も、掲示板で選ぶと次に始められ、その場では始まらない", () => {
  const world = open();
  for (const title of ["お花のお届け", "草むしり", "干し草はこび"]) {
    const { board, mission } = find(world, title);
    board.update(0, away);
    board.choose(mission);
    assert.equal(board.mission, mission, title);
    assert.equal(board.active, false);
    assert.equal(board.update(0, { ...mission.start, driving: false }), null, title);
    board.update(0, away);
    assert.equal(board.update(0, { ...mission.start, driving: false }).title, title);
    board.cancel();
  }
  const flags = find(world, "5つのエリアの旗めぐり");
  flags.board.choose(flags.mission);
  assert.equal(flags.board.questOf("explorer"), flags.mission);
});

test("終えた回数は、一覧に出る", () => {
  const world = open();
  const { board, mission } = find(world, "お花のお届け");
  finish(board, mission);
  finish(board, mission);
  assert.equal(find(world, "お花のお届け").times, 2);
  countDone(world.wallet, KITCHEN_TITLE);
  assert.equal(find(world, KITCHEN_TITLE).times, 1);
});

test("級は5級から1級の順で、抜く数、時間、祝い金が増える", () => {
  assert.deepEqual(RANKS.map(({ name }) => name), ["5級", "4級", "3級", "2級", "1級"]);
  assert.deepEqual(RANKS.map(({ cheer }) => cheer), [100, 200, 300, 400, 500]);
  RANKS.slice(1).forEach((grade, i) => assert.ok(grade.count > RANKS[i].count && grade.seconds > RANKS[i].seconds, grade.name));
  assert.ok(RANKS.at(-1).count <= spots.length);
});

test("どの級も、走り続ければ3割以上の時間が余る", () => {
  for (const grade of RANKS) {
    let at = { x: 0, z: 12 };
    let walked = 0;
    const play = weeding(spots, { rank: 4, exam: RANKS.indexOf(grade) });
    for (let i = 0; i < grade.count; i++) {
      const gap = (w) => Math.hypot(w.x - at.x, w.z - at.z);
      const [weed] = [...play.targets].sort((a, b) => gap(a) - gap(b));
      walked += gap(weed);
      at = { x: weed.x, z: weed.z, driving: false };
      play.update(1, at);
    }
    assert.ok((walked / RUN_SPEED) * 1.3 <= grade.seconds, `${grade.name} ${walked / RUN_SPEED}秒`);
  }
});

test("合格すると次の級になり、祝い金は級ごとに1度だけ入る", () => {
  const wallet = { money: 0, rank: 0 };
  RANKS.forEach((grade, i) => {
    assert.equal(gradeOf(wallet), grade);
    assert.equal(passExam(wallet, grade), grade.cheer);
    for (let again = 0; again <= i; again++) {
      wallet.exam = again;
      assert.equal(gradeOf(wallet), RANKS[again]);
      assert.equal(passExam(wallet, gradeOf(wallet)), 0);
    }
  });
  assert.equal(wallet.rank, 5);
  assert.equal(gradeOf(wallet), RANKS[4]);
});

test("まだ受けられない級は、選んでも次の級になる", () => {
  assert.equal(gradeOf({ rank: 1, exam: 4 }), RANKS[1]);
});

test("終えた回数と級は、お金と一緒に保存され、開き直しても残る", () => {
  const data = new Map();
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  new Shop({ money: 70, done: { お花のお届け: 2 }, rank: 3 }, 4, storage).save();
  const wallet = { money: 0, done: {}, rank: 0 };
  new Shop(wallet, 4, storage);
  assert.deepEqual(wallet, { money: 70, done: { お花のお届け: 2 }, rank: 3 });
});

test("前の版の記録からも始められ、壊れた値は無視する", () => {
  const old = { money: 640, owned: [], enabled: [], hats: [] };
  const wallet = { money: 0, done: {}, rank: 0 };
  new Shop(wallet, 4, { getItem: () => JSON.stringify(old), setItem() {} });
  assert.deepEqual(wallet, { money: 640, done: {}, rank: 0 });
  assert.deepEqual(restoreRecord({ done: { a: 1, b: -1, c: "2", d: 1.5 }, rank: 9 }), { done: { a: 1 }, rank: 0 });
  for (const broken of [null, { done: [1], rank: "2" }, { done: "x", rank: -1 }]) {
    assert.deepEqual(restoreRecord(broken), { done: {}, rank: 0 });
  }
});
