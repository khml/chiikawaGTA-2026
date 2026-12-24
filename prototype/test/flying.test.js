import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import {
  FLY_HEIGHT, FLY_SECONDS, Flight, flightWalls, landingSpot, mayFly, overhead, REST_SECONDS,
} from "../src/flying.ts";
import { resolvePosition } from "../src/movement.ts";
import { createSea } from "../src/sea.ts";
import { createWorld } from "../src/world.ts";

const BOUNDS = [{ minX: -20, maxX: 20, minZ: -20, maxZ: 20 }];
const STEP = 1 / 60;

const characterAt = (x, z, y = 0.5) => ({ position: { x, y, z }, verticalSpeed: 1, tumbling: 0 });
const calm = { obstacles: [], others: [], bounds: BOUNDS };

/** seconds だけ飛ばし、高さの移り変わりを返す。 */
function run(flight, seconds, { lift = false, allowed = true, ...world } = {}) {
  const heights = [];
  const { flyer } = flight;
  for (let t = 0; t < seconds; t += STEP) {
    flight.update(STEP, { ...calm, ...world, lift, allowed });
    heights.push(flyer?.position.y ?? 0);
  }
  return heights;
}

function flying(character = characterAt(0, 0)) {
  const flight = new Flight();
  assert.ok(flight.start(character));
  return { flight, character };
}

test("ボタンを押している間は4mまで上がり、離すとゆっくり下りて着く", () => {
  const { flight, character } = flying();
  const up = run(flight, 3, { lift: true });
  assert.equal(Math.max(...up), FLY_HEIGHT);
  const down = run(flight, 1);
  assert.ok(down.at(-1) < FLY_HEIGHT && down.at(-1) > 2, `${down.at(-1)}`);
  run(flight, 7);
  assert.equal(flight.flyer, null);
  assert.equal(character.position.y, 0);
  assert.equal(character.flying, false);
});

test("押し続けても、8秒以内に地面へ下りる", () => {
  const { flight } = flying();
  const heights = run(flight, FLY_SECONDS + 0.1, { lift: true });
  assert.equal(heights.at(-1), 0);
  assert.equal(flight.flyer, null);
});

test("下りたあとは10秒たつまで飛び直せない", () => {
  const { flight, character } = flying();
  run(flight, 2);
  assert.equal(flight.flyer, null);
  run(flight, REST_SECONDS - 2);
  assert.equal(flight.start(character), false);
  run(flight, 3);
  assert.ok(flight.start(character));
});

test("飛んでいる間は残り時間を、下りたあとは使えるようになるまでの時間を出す", () => {
  const flight = new Flight();
  assert.equal(flight.label, "");
  flight.start(characterAt(0, 0));
  assert.equal(flight.label, "空を飛ぶ 残り8秒");
  run(flight, 1.5, { lift: true });
  assert.equal(flight.label, "空を飛ぶ 残り7秒");
  run(flight, FLY_SECONDS);
  assert.match(flight.label, /^プロペラ休み \d+秒$/);
  run(flight, REST_SECONDS);
  assert.equal(flight.label, "");
});

test("途中で使えない場面になると、押していても下りて、また使えるようになっても上がらない", () => {
  const { flight, character } = flying();
  run(flight, 1, { lift: true });
  const top = character.position.y;
  run(flight, 0.2, { lift: true, allowed: false });
  assert.ok(character.position.y < top);
  run(flight, 2, { lift: true });
  assert.equal(flight.flyer, null);
  assert.equal(character.position.y, 0);
});

test("持っていて、外を歩いているときだけ飛べる。水の中、役目のある間、配達とレースでは飛べない", () => {
  const walking = { owned: true, driving: false, indoors: false, wet: false, action: null, stage: null };
  assert.ok(mayFly(walking));
  assert.ok(mayFly({ ...walking, stage: { onFoot: true } }));
  for (const blocked of [{ owned: false }, { driving: true }, { indoors: true }, { wet: true }, { action: { label: "つつく" } },
    { stage: { carry: true } }, { stage: { noFly: true } }]) {
    assert.equal(mayFly({ ...walking, ...blocked }), false, JSON.stringify(blocked));
  }
});

test("配達、車のレース、肝だめしの段階は、すべて飛べない", () => {
  const stages = createWorld(Object.values(AREAS)).areas.flatMap((area) => area.missions)
    .flatMap(({ title, stages }) => stages.map((stage) => ({ title, ...stage })));
  const forbidden = stages.filter((stage) => !mayFly({ owned: true, stage }));
  assert.ok(forbidden.some(({ title }) => title === "旗めぐりレース"));
  assert.ok(forbidden.some(({ title }) => title === "お祭りの差し入れ"));
  assert.ok(forbidden.some(({ title }) => title === "夜の森の肝だめし"));
  assert.ok(stages.filter(({ carry }) => carry).every((stage) => forbidden.includes(stage)));
});

test("下に物があると、近くの空いた所へ横に動いてから下りる", () => {
  const tree = { x: 0, z: 0, r: 0.5, kind: "tree" };
  const { flight, character } = flying(characterAt(0, 0));
  run(flight, 5, { obstacles: [tree] });
  assert.equal(flight.flyer, null);
  const gap = Math.hypot(character.position.x, character.position.z);
  assert.ok(gap > 0.85 && gap < 1.5, `${gap}`);
});

test("下りる所は、越えられない壁の向こう側を選ばない", () => {
  const wall = { minX: 0.4, maxX: 0.8, minZ: -20, maxZ: 20 };
  const rock = { x: -0.5, z: 0, r: 0.8, kind: "rock" };
  const spot = landingSpot({ x: 0, z: 0 }, { obstacles: [wall, rock], walls: [wall], bounds: BOUNDS, fallback: null });
  assert.ok(spot.x < 0.4, JSON.stringify(spot));
});

test("打ち切られると、空いた所の真上へ移って飛ぶのをやめ、休みに入る", () => {
  const rock = { x: 0, z: 0, r: 0.5, kind: "rock" };
  const { flight, character } = flying(characterAt(0, 0, 4));
  flight.drop({ ...calm, obstacles: [rock] });
  assert.ok(Math.hypot(character.position.x, character.position.z) > 0.85);
  assert.equal(character.position.y, 4);
  assert.equal(character.flying, false);
  assert.equal(flight.rest, REST_SECONDS);
});

test("高く飛んでいるキャラは、地上の相手の邪魔にならない", () => {
  assert.equal(overhead({ flying: true, position: { y: 3 } }), true);
  assert.equal(overhead({ flying: true, position: { y: 0.6 } }), false);
  assert.equal(overhead({ position: { y: 3 } }), false);
});

test("家、海の壁、エリアを囲む茂み、種類の分からない物は越えられず、木と低い物は越えられる", () => {
  const solid = [{ kind: "hedge" }, {}, { water: "shore" }, { water: "deep" }, { kind: "house" }];
  assert.deepEqual(flightWalls([...solid, { kind: "tree" }, { kind: "bush" }, { kind: "cart" }]), solid);
});

const CELL = 0.25;

/** walls をよけて、start から歩くか飛んで行ける所すべて。 */
function reachable(start, walls, bounds) {
  const buckets = new Map();
  for (const o of walls) {
    const [minX, maxX, minZ, maxZ] = "r" in o ? [o.x - o.r, o.x + o.r, o.z - o.r, o.z + o.r] : [o.minX, o.maxX, o.minZ, o.maxZ];
    for (let i = Math.floor((minX - 1) / 4); i <= (maxX + 1) / 4; i++) {
      for (let k = Math.floor((minZ - 1) / 4); k <= (maxZ + 1) / 4; k++) {
        if (!buckets.has(`${i},${k}`)) buckets.set(`${i},${k}`, []);
        buckets.get(`${i},${k}`).push(o);
      }
    }
  }
  const open = (p) => {
    const q = resolvePosition(p, buckets.get(`${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`) ?? [], bounds);
    return Math.hypot(q.x - p.x, q.z - p.z) < 0.01;
  };
  const first = [Math.round(start.x / CELL), Math.round(start.z / CELL)];
  const seen = new Map([[first.join(), { x: first[0] * CELL, z: first[1] * CELL }]]);
  const queue = [first];
  while (queue.length) {
    const [i, k] = queue.pop();
    for (const [ni, nk] of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]]) {
      const key = `${ni},${nk}`;
      const p = { x: ni * CELL, z: nk * CELL };
      if (seen.has(key) || !open(p)) continue;
      seen.set(key, p);
      queue.push([ni, nk]);
    }
  }
  return [...seen.values()];
}

test("実際の町のどこまで飛んでも、エリアの外、海の上、物の中には下りない", () => {
  const world = createWorld(Object.values(AREAS));
  const { areas, bounds } = world;
  const sea = createSea(areas);
  const obstacles = areas.flatMap((area) => area.obstacles);
  const walls = flightWalls(obstacles);
  const meadow = areas.find((area) => !area.side);
  const cells = reachable(meadow.roads[0].points[0], walls, bounds);
  for (const area of areas) {
    assert.ok(cells.some((p) => Math.hypot(p.x - area.center.x, p.z - area.center.z) < 20), `${area.name}へ飛んで行ける`);
  }
  const passages = bounds.slice(areas.length);
  const insideHedge = (p) => areas.some(({ center, half }) => ((p.x - center.x) / (half - 1.8)) ** 4 + ((p.z - center.z) / (half - 1.8)) ** 4 < 1)
    || passages.some((b) => p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ)
    // 船着き場への口のように、エリアがわざと空けた所
    || world.landings.some(({ from }) => Math.hypot(from.x - p.x, from.z - p.z) < 5)
    || areas.some(({ center, local }) => (local.openings ?? []).some((o) => Math.hypot(center.x + o.x - p.x, center.z + o.z - p.z) < o.r));
  assert.equal(cells.find((p) => !insideHedge(p)), undefined, "囲いの外へは出ない");
  assert.equal(cells.find((p) => sea.depthAt(p) > 0), undefined, "海の上へは出ない");

  const walkable = new Set(reachable(meadow.roads[0].points[0], obstacles, bounds).map((p) => `${p.x},${p.z}`));
  const onFoot = (p) => [-2, -1, 0, 1, 2].some((i) => [-2, -1, 0, 1, 2].some((k) =>
    walkable.has(`${(Math.round(p.x / CELL) + i) * CELL},${(Math.round(p.z / CELL) + k) * CELL}`)));
  let moved = 0;
  // 全部の点を調べると長いので間引く。刻みは、いちばん小さい物（半径0.16）の周りにも点が落ちる細かさにする
  for (const p of cells.filter((_, i) => i % 23 === 0)) {
    const spot = landingSpot(p, { obstacles, walls, bounds, fallback: null });
    assert.ok(spot, `下りる所がある ${JSON.stringify(p)}`);
    const q = resolvePosition(spot, obstacles, bounds);
    assert.ok(Math.hypot(q.x - spot.x, q.z - spot.z) < 0.02, `物の中に下りない ${JSON.stringify({ p, spot })}`);
    assert.equal(sea.depthAt(spot), 0, `水の中に下りない ${JSON.stringify(spot)}`);
    assert.ok(insideHedge(spot), `囲いの外に下りない ${JSON.stringify(spot)}`);
    assert.ok(onFoot(spot), `下りた所から歩いて町へ戻れる ${JSON.stringify({ p, spot })}`);
    if (spot.x !== p.x || spot.z !== p.z) moved++;
  }
  assert.ok(moved > 0, "物の上からの着地も調べている");
});
