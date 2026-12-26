import assert from "node:assert/strict";
import { test } from "node:test";
import { keepOutOf, makeClear } from "../src/clearing.ts";
import { meadow as area } from "../src/areas/meadow/index.js";
import { resolvePosition } from "../src/movement.ts";
import { Pastime, Stroll } from "../src/party.ts";
import { doorsOf } from "../src/rooms.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld([area]);
const [meadow] = world.areas;
const { obstacles } = meadow;
const areas = [{ ...meadow, residents: meadow.local.residents, meals: meadow.local.meals }];
const isClear = makeClear({ world, obstacles, keepOut: keepOutOf({ areas, doors: doorsOf(world.areas), cars: [] }) });
const canWalk = (from, to) => world.canWalk(from, to, obstacles);
const DT = 1 / 30;

function seeded(seed) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

/** 3体を、歩き回りと2人の過ごし方で minutes 分動かす。 */
function live(seed, minutes) {
  const random = seeded(seed);
  const pastime = new Pastime(random);
  const mood = { rest: 3, run: 0.5, hop: 0.2 };
  const friends = [[-10, 8], [-12, 8], [-9, 6]].map(([x, z], id) => ({ id, x, z, stroll: new Stroll(mood, random), arrived: false }));
  const log = { sits: 0, chases: 0, stopsOnBadSpot: [], sitStarts: [], released: 0 };
  const posed = new Set();
  let kind = null;
  for (let step = 0; step < minutes * 60 / DT; step++) {
    const moves = pastime.update(DT, friends, { isClear, canWalk });
    const now = pastime.now?.kind ?? null;
    if (now && !kind) log[now === "sit" ? "sits" : "chases"]++;
    if (!now && kind) log.released++;
    kind = now;
    for (const f of friends) {
      const move = moves.get(f.id) ?? f.stroll.update(DT, f, (from, to) => isClear(to) && canWalk(from, to), isClear);
      const speed = move.run ? 2.4 : 0.9;
      const moving = Math.hypot(move.direction.x, move.direction.z) > 0;
      Object.assign(f, resolvePosition({ x: f.x + move.direction.x * speed * DT, z: f.z + move.direction.z * speed * DT }, obstacles, 30));
      if (move.pose === "sit") {
        if (!isClear(f)) log.stopsOnBadSpot.push(`座る ${f.x.toFixed(1)},${f.z.toFixed(1)}`);
        if (!posed.has(f.id)) log.sitStarts.push(step);
        posed.add(f.id);
      } else posed.delete(f.id);
      // 歩き回りは、1度目の行き先に着いた後だけ見る。最初の立ち位置は、ここでは決めていない
      f.arrived ||= moving;
      // 行き先に着いて次を選ぶ一瞬は、立ち止まったうちに入れない
      f.stopped = !moving && f.arrived && !isClear(f) ? (f.stopped ?? 0) + 1 : 0;
      if (f.stopped === Math.round(0.5 / DT)) log.stopsOnBadSpot.push(`止まる ${f.x.toFixed(1)},${f.z.toFixed(1)}`);
    }
  }
  return log;
}

test("解散した仲間は、ときどき2人で座ったり追いかけっこをしたりして、また歩き回る", () => {
  const logs = [1, 7, 42].map((seed) => live(seed, 8));
  const sum = (key) => logs.reduce((total, log) => total + log[key], 0);
  assert.ok(sum("sits") > 0 && sum("chases") > 0, `座る${sum("sits")} 追う${sum("chases")}`);
  assert.ok(sum("released") >= sum("sits") + sum("chases") - logs.length);
});

test("2人は、同じコマに座り始めない", () => {
  for (const seed of [1, 7, 42]) {
    const { sitStarts } = live(seed, 8);
    assert.equal(new Set(sitStarts).size, sitStarts.length);
  }
});

test("仲間は、道の上、車の通り道、依頼の印、扉の前で立ち止まらない", () => {
  for (const seed of [1, 7, 42, 99]) assert.deepEqual(live(seed, 8).stopsOnBadSpot.slice(0, 5), []);
});

test("相手が呼ばれたり交代したりしたら、すぐやめる", () => {
  const pastime = new Pastime(() => 0.1);
  const pair = [{ id: 0, x: -10, z: 8 }, { id: 1, x: -11, z: 8 }];
  for (let i = 0; i < 2000 && !pastime.now; i++) pastime.update(DT, pair, { isClear: () => true, canWalk: () => true });
  assert.ok(pastime.now);
  assert.equal(pastime.update(DT, pair.slice(0, 1), { isClear: () => true, canWalk: () => true }).size, 0);
  assert.equal(pastime.now, null);
});

test("過ごす場所が見つからなくても、1コマで調べる点は100か所ほどで打ち切り、次に探すまで3秒空ける", () => {
  const friends = [{ id: 0, x: 0, z: 0 }, { id: 1, x: 2, z: 0 }];
  // 1人目の場所が、無い、すぐ見つかる、最後に見つかる。2人目の場所は、どこにも無い
  for (const free of [null, 1, 49]) {
    let asked = 0;
    const places = { isClear: () => ++asked === free, canWalk: () => true };
    const pastime = new Pastime(seeded(3));
    pastime.wait = 0;
    pastime.update(DT, friends, places);
    assert.equal(pastime.now, null);
    assert.ok(asked > 0 && asked <= 100, `${asked}か所`);
    const searched = asked;
    for (let t = DT; t < 2.9; t += DT) pastime.update(DT, friends, places);
    assert.equal(asked, searched);
  }
});
