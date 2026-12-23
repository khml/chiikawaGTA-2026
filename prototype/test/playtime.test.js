import assert from "node:assert/strict";
import { test } from "node:test";
import { localIn, pointIn } from "../src/clearing.js";
import { createMatch, GAMES, PLAY_STYLES, playRefusal } from "../src/playtime.js";

const DT = 1 / 60;
const friends = ["ハチワレ", "うさぎ", "モモンガ"];
const fieldOf = (id) => ({ x: 0, z: 0, dir: { x: 0, z: 1 }, ...GAMES.find((g) => g.id === id).shapes[0] });

function seeded(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

/** 当たり判定を省いて1回遊び切る。steer は操作中のキャラの行き先を返す。 */
function play(id, steer, { seed = 1, speed = 2.4 } = {}) {
  const field = fieldOf(id);
  const match = createMatch(id, { field, friends, random: seeded(seed) });
  let player = { ...match.setup.player };
  const positions = match.setup.friends.map((p) => ({ ...p }));
  const log = { seconds: 0, said: [], started: friends.map(() => null), stopped: [], far: 0, maxSpeed: 0 };
  let out;
  do {
    const goal = steer(player, positions, log);
    if (goal) {
      const d = Math.hypot(goal.x - player.x, goal.z - player.z);
      const step = Math.min(d, speed * DT);
      if (d > 0) player = { x: player.x + ((goal.x - player.x) / d) * step, z: player.z + ((goal.z - player.z) / d) * step };
    }
    out = match.update(DT, player, positions);
    log.seconds += DT;
    if (out.playerTo) player = { ...out.playerTo };
    out.moves.forEach((move, i) => {
      if (move.speed > 0 && log.started[i] === null) log.started[i] = log.seconds;
      log.maxSpeed = Math.max(log.maxSpeed, move.speed);
      positions[i].x += move.direction.x * move.speed * DT;
      positions[i].z += move.direction.z * move.speed * DT;
      if (out.places?.[i]) positions[i] = { ...out.places[i] };
      const at = localIn(field, positions[i]);
      log.far = Math.max(log.far, Math.abs(at.along) - field.length / 2, Math.abs(at.across) - field.half);
    });
    if (out.say) log.said.push(out.say);
  } while (!out.done && log.seconds < 200);
  return { ...log, ending: out.ending, status: out.status, field };
}

const chase = (player, positions) => positions.reduce((a, b) =>
  (Math.hypot(a.x - player.x, a.z - player.z) < Math.hypot(b.x - player.x, b.z - player.z) ? a : b));
const still = () => null;
/** 合図のたびに、向こうの端まで走る。 */
const race = (player, positions, log) => {
  const heats = log.said.filter((s) => s === "どん！").length;
  if (!heats || !log.said.slice(log.said.lastIndexOf("どん！") + 1).every((s) => !s.includes("いちばん"))) return null;
  const field = fieldOf("race");
  return pointIn(field, (heats % 2 ? 1 : -1) * (field.length / 2), -1.4);
};

test("どの遊びも、上手でも何もしなくても、60〜120秒で楽しい言葉とともに終わる", () => {
  const busy = { tag: chase, daruma: () => pointIn(fieldOf("daruma"), 4, 0), race };
  for (const { id } of GAMES) {
    for (const steer of [busy[id], still]) {
      const log = play(id, steer);
      assert.ok(log.seconds >= 60 && log.seconds <= 120, `${id} ${log.seconds}`);
      assert.ok(log.ending && !/負け|失敗|残念/.test(log.ending), `${id} ${log.ending}`);
    }
  }
});

test("仲間は一人ずつ違う時刻に動き出し、速さも性格で違う", () => {
  assert.equal(new Set(Object.values(PLAY_STYLES).map((s) => s.lag)).size, 4);
  assert.equal(new Set(Object.values(PLAY_STYLES).map((s) => s.speed)).size, 4);
  for (const { id } of GAMES) {
    for (const seed of [1, 9, 123]) {
      const starts = play(id, still, { seed }).started.filter((t) => t !== null).sort((a, b) => a - b);
      starts.slice(1).forEach((t, i) => assert.ok(t - starts[i] > 0.05, `${id} ${starts}`));
    }
  }
});

test("仲間は、走る操作中のキャラより遅く、遊び場から大きくはみ出さない", () => {
  for (const { id } of GAMES) {
    const log = play(id, id === "tag" ? chase : still);
    assert.ok(log.maxSpeed < 2.4, `${id} ${log.maxSpeed}`);
    assert.ok(log.far < 0.8, `${id} ${log.far}`);
  }
});

test("おにごっこは、追いかけると何度もタッチできる", () => {
  const log = play("tag", chase);
  assert.ok(log.said.filter((s) => s.includes("タッチ")).length >= 3, log.ending);
});

test("だるまさんがころんだは、振り向いた時に動くと出発へもどり、止まっていれば呼ぶ子にタッチできる", () => {
  const goal = () => pointIn(fieldOf("daruma"), 4, 0);
  assert.ok(play("daruma", goal).said.some((s) => s.startsWith("ころんじゃった")));
  let watching = false;
  const careful = (player, positions, log) => {
    const last = log.said.findLast((s) => s === "ころんだ！" || s === "だるまさんが…" || s.startsWith("タッチ"));
    watching = last === "ころんだ！";
    return watching ? null : goal();
  };
  const log = play("daruma", careful);
  assert.ok(log.said.some((s) => s.startsWith("タッチ！")));
  assert.ok(!log.said.some((s) => s.startsWith("ころんじゃった")));
});

test("かけっこは、何本も走り、速く走れば一番になれる", () => {
  const log = play("race", race);
  assert.ok(log.said.filter((s) => s === "どん！").length >= 4);
  assert.ok(log.said.includes("いちばん！ やったね"), log.said.join());
});

test("乗車中、部屋の中、依頼や検定の途中、海の中、飛行中は、理由を出して始めない", () => {
  assert.equal(playRefusal({}), null);
  for (const key of ["driving", "indoors", "mission", "concert", "flying", "wet", "busy"]) {
    assert.ok(playRefusal({ [key]: true }).length > 0, key);
  }
});
