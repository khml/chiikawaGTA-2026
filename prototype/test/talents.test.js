import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import * as AREAS from "../src/areas/index.js";
import { Character, GLIDE_SPEED, JUMP_SPEED, RUN_SPEED, WALK_SPEED } from "../src/character.js";
import { jumpSpeedFor, lingering, NEEDS, runSpeedFor, talentOf, tipOf } from "../src/talents.ts";
import { MissionBoard } from "../src/missions.ts";
import { RANKS } from "../src/notice-board.ts";
import { createWorld } from "../src/world.ts";

const NAMES = ["ちいかわ", "ハチワレ", "うさぎ", "モモンガ"];
const [chiikawa, hachiware, usagi, momonga] = NAMES.map(talentOf);
const world = createWorld(Object.values(AREAS));
const missionsOf = (id) => world.areas.find((area) => area.id === id).missions;
const NEW = [["field", "原っぱの草むしり"], ["meadow", "お話会のお知らせ"], ["festival", "ひっかかった風船"], ["beach", "風のわたげ"]];
const away = { x: 999, z: 999, driving: false, height: 0 };
const at = ({ x, z }, more) => ({ x, z, driving: false, height: 0, ...more });

test("4体は、それぞれ違う得意なことを1つずつ持ち、短い言葉で言える", () => {
  const labels = NAMES.map((name) => talentOf(name).label);
  assert.equal(new Set(labels).size, 4);
  for (const label of labels) assert.ok(label && [...label].length <= 8, label);
});

/** 依頼を受けて、始まった盤を返す。 */
function started(id, title, talent) {
  const missions = missionsOf(id);
  const mission = missions.find((m) => m.title === title);
  const board = new MissionBoard(missions);
  board.choose(mission);
  if (mission.from) board.accept(mission.from);
  else {
    board.update(0.1, away);
    assert.equal(board.update(0.1, at(mission.start, { talent })).type, "started");
    return { board, mission };
  }
  assert.equal(board.update(0.1, away).type, "started");
  return { board, mission };
}

test("ちいかわは、草むしりで近くの草をもう1本いっしょに抜く", () => {
  const { board } = started("field", "原っぱの草むしり", chiikawa);
  const [weed] = board.targets;
  const event = board.update(0.1, at(weed, { talent: chiikawa }));
  assert.equal(event.left, 10);
  assert.equal(board.targets.length, 10);
});

test("ほかの3体は、草を1本ずつ抜く", () => {
  for (const talent of [hachiware, usagi, momonga]) {
    const { board } = started("field", "原っぱの草むしり", talent);
    assert.equal(board.update(0.1, at(board.targets[0], { talent })).left, 11);
  }
});

test("草むしり検定には、まとめ抜きが効かない", () => {
  const exam = missionsOf("field").find((m) => m.exam);
  const picked = (talent) => {
    const board = new MissionBoard([exam]);
    board.update(0.1, away);
    board.update(0.1, at(exam.start, { talent }));
    const [weed] = board.targets;
    board.update(0.1, at(weed, { talent }));
    return { left: board.text, count: board.targets.length };
  };
  assert.deepEqual(picked(chiikawa), picked(usagi));
  assert.match(picked(chiikawa).left, new RegExp(`1/${RANKS[0].count}本`));
});

test("ハチワレが住人の依頼を終えると、お礼が1割（端数は切り上げ）増え、知らせに出る", () => {
  const finish = (talent) => {
    const mission = { title: "お使い", from: "bookseller", start: { x: 0, z: 0 }, reward: 255, stages: [{ targets: [{ x: 5, z: 0 }] }] };
    const board = new MissionBoard([{ title: "町の依頼", start: { x: 50, z: 0 }, reward: 1, stages: [] }, mission]);
    board.accept("bookseller");
    board.update(0.1, away);
    return board.update(0.1, at({ x: 5, z: 0 }, { talent }));
  };
  assert.equal(finish(hachiware).earned, 255 + 26);
  assert.match(finish(hachiware).note, /26円増し/);
  assert.equal(finish(usagi).earned, 255);
  assert.equal(finish(usagi).note, undefined);
  assert.equal(tipOf(hachiware, 300), 30);
});

test("住人でない依頼のお礼は、ハチワレでも変わらない", () => {
  const mission = { title: "町の依頼", start: { x: 0, z: 0 }, reward: 200, stages: [{ targets: [{ x: 5, z: 0 }] }] };
  const board = new MissionBoard([mission]);
  board.update(0.1, away);
  board.update(0.1, at(mission.start, { talent: hachiware }));
  assert.equal(board.update(0.1, at({ x: 5, z: 0 }, { talent: hachiware })).earned, 200);
});

/** 骨と動きの名前だけを持つ、面のないキャラ。 */
function bareCharacter() {
  const scene = new THREE.Group();
  for (const name of ["Head", "Tail"]) scene.add(Object.assign(new THREE.Object3D(), { name }));
  const animations = ["Idle", "Walk", "Run"].map((name) => new THREE.AnimationClip(name, 1, []));
  return new Character("試し", { scene, animations }, 0, 0);
}

const FIELD = [{ minX: -100, maxX: 100, minZ: -100, maxZ: 100 }];
const AHEAD = { x: 0, z: 1 };

/** 1回跳んで、着地するまで。glide は、ボタンを押し続けるかどうか。 */
function leap({ jump = JUMP_SPEED, glide = false, dt = 1 / 60 } = {}) {
  const character = bareCharacter();
  character.jump(jump);
  let top = 0;
  let seconds = 0;
  do {
    character.update(dt, AHEAD, WALK_SPEED, [], FIELD, glide);
    top = Math.max(top, character.position.y);
    seconds += dt;
  } while (character.position.y > 0 && seconds < 10);
  return { top, seconds, far: character.position.z, character };
}

test("うさぎは、ほかの3体より高く跳び、少し速く走る", () => {
  const usual = leap().top;
  assert.ok(leap({ jump: jumpSpeedFor(usagi, JUMP_SPEED) }).top > usual * 1.3);
  for (const talent of [chiikawa, hachiware, momonga]) {
    assert.equal(jumpSpeedFor(talent, JUMP_SPEED), JUMP_SPEED);
    assert.equal(runSpeedFor(talent, RUN_SPEED), RUN_SPEED);
  }
  assert.ok(runSpeedFor(usagi, RUN_SPEED) > RUN_SPEED);
  assert.ok(runSpeedFor(usagi, RUN_SPEED) <= RUN_SPEED * 1.1, "集合した仲間が置いていかれない速さ");
});

test("押し続けて滑空すると、長く浮いて、歩きからでも遠くまで進む", () => {
  const usual = leap();
  const glided = leap({ glide: true });
  assert.ok(glided.seconds > usual.seconds * 1.6, `${glided.seconds} / ${usual.seconds}`);
  assert.ok(glided.far > usual.far * 3, `${glided.far} / ${usual.far}`);
  assert.ok(GLIDE_SPEED >= RUN_SPEED);
  assert.ok(Math.abs(glided.top - usual.top) < 0.05, "高さは変わらない");
});

test("高い所から押し続けると、ゆっくり下りる", () => {
  const fall = (glide) => {
    const character = bareCharacter();
    character.position.y = 4;
    let seconds = 0;
    for (; character.position.y > 0; seconds += 1 / 60) character.update(1 / 60, AHEAD, WALK_SPEED, [], FIELD, glide);
    return { seconds, far: character.position.z };
  };
  assert.ok(fall(true).seconds > fall(false).seconds * 3);
  assert.ok(fall(true).far > 10);
});

test("滑空の長さは、時間の刻みによらない", () => {
  assert.ok(Math.abs(leap({ glide: true }).seconds - leap({ glide: true, dt: 1 / 30 }).seconds) < 0.1);
});

test("地面に立っているときは、押し続けても速くならない", () => {
  const character = bareCharacter();
  for (let i = 0; i < 60; i++) character.update(1 / 60, AHEAD, WALK_SPEED, [], FIELD, true);
  assert.ok(character.speed <= WALK_SPEED);
});

test("長く浮けるのは滑空だけで、高い物に届くのは身軽な跳び方だけ", () => {
  const high = leap({ jump: jumpSpeedFor(usagi, JUMP_SPEED) });
  assert.equal(NEEDS.reachUp({ height: high.top }), 0);
  assert.ok(NEEDS.reachUp({ height: leap().top }) > 0);
  assert.equal(NEEDS.float({ air: leap({ glide: true }).seconds }), 0);
  assert.ok(NEEDS.float({ air: high.seconds }) > 0);
});

test("待つ遊びは、得意な子ならすぐ、ほかの子はそばに立ち続けると進み、離れると数え直す", () => {
  const spot = { x: 0, z: 0 };
  const open = () => lingering({ need: NEEDS.talk, text: "知らせよう", short: "知らせる", done: "できた" })([spot, { x: 20, z: 0 }]);
  assert.equal(open().update(1, at(spot, { talent: hachiware })).type, "progress");
  const slow = open();
  assert.equal(slow.update(4, at(spot)), null);
  slow.update(1, away);
  assert.equal(slow.update(4, at(spot)), null, "離れたら数え直し");
  assert.equal(slow.update(1, at(spot)).type, "progress");
});

test("1体につき1つの新しい依頼は、どの子でも時間をかければ終えられる", () => {
  for (const [id, title] of NEW) {
    for (const talent of NAMES.map(talentOf)) {
      const { board, mission } = started(id, title, talent);
      let event;
      for (let n = 0; n < 30 && board.active; n++) event = board.update(6, at(board.targets[0], { talent }));
      assert.equal(event.type, "completed", `${mission.title} ${talent.label}`);
    }
  }
});

/** 得意なことを使ったとき（quick）と使わないときに、印の前で過ごす秒数の合計。 */
function waited(id, title, player) {
  const { board } = started(id, title, player.talent);
  let seconds = 0;
  while (board.active) {
    board.update(0.1, at(board.targets[0], player));
    seconds += 0.1;
  }
  return seconds;
}

test("新しい依頼は、得意な子が得意なことを使うと早く終わる", () => {
  const glide = (talent) => {
    const { board } = started("beach", "風のわたげ", talent);
    let seconds = 0;
    // 印の上で、跳んで落ちるまでを繰り返す
    while (board.active) {
      for (let t = 0; t < 1.3 && board.active; t += 0.1, seconds += 0.1) {
        const height = talent.glide || t < 0.7 ? 0.3 : 0;
        board.update(0.1, at(board.targets[0], { talent, height }));
      }
    }
    return seconds;
  };
  assert.ok(glide(momonga) * 2 < glide(chiikawa));
  assert.ok(waited("meadow", "お話会のお知らせ", { talent: hachiware }) * 4 < waited("meadow", "お話会のお知らせ", { talent: usagi }));
  assert.ok(waited("festival", "ひっかかった風船", { talent: usagi, height: 0.8 }) * 4 < waited("festival", "ひっかかった風船", { talent: chiikawa }));
  assert.ok(waited("field", "原っぱの草むしり", { talent: chiikawa }) * 1.8 < waited("field", "原っぱの草むしり", { talent: momonga }));
});

test("いまある依頼は、4体のどれでも、目的地を回れば終えられる", () => {
  const plain = world.areas.flatMap((area) => area.missions).filter((m) => m.stages.every((s) => !s.play));
  assert.ok(plain.length > 8);
  for (const talent of NAMES.map(talentOf)) {
    for (const mission of plain) {
      // 受け方（住人、夜、順番）は得意なことに関わらないので、光から始まる依頼にそろえる
      const board = new MissionBoard([{ ...mission, from: undefined, night: false, spot: false }]);
      board.update(0.1, away);
      board.update(0.1, at(mission.start, { talent }));
      let event;
      for (const stage of mission.stages) {
        for (const target of stage.targets) {
          if (board.active && board.targets.includes(target)) event = board.update(0.1, at(target, { talent, driving: !stage.onFoot }));
        }
      }
      assert.equal(event.type, "completed", `${mission.title} ${talent.label}`);
    }
  }
});
