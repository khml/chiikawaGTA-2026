import assert from "node:assert/strict";
import { test } from "node:test";
import {
  arrange, blocksView, choicesFor, FLOOR_RADIUS, FURNITURE, PAINTING_WIDTH, plainRoom, restoreRoom, SPOTS, WIDE_SPOTS,
} from "../src/decor.js";
import { BODY_RADIUS } from "../src/movement.js";
import {
  DOOR_WIDTH, ROOM, ROOM_DOOR, ROOM_FURNITURE, SHELF_WIDTH, WALK_RADIUS, WINDOW_ANGLES, WINDOW_WIDTH, ceilingAt, fitCamera,
} from "../src/room.js";
import { WIDE_HOME } from "../src/rooms.js";

const ALL = new Set(FURNITURE.map(({ id }) => id));
const FLOORS = SPOTS.filter(({ fits }) => fits === "floor");
const WALLS = SPOTS.filter(({ fits }) => fits === "wall");
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const turn = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
/** 部屋の中心から見て、幅 width の物が占める角度の半分。 */
const half = (width, radius) => Math.asin(width / 2 / radius);

const FIXED = [
  ["扉", 0, half(DOOR_WIDTH, ROOM.radius)],
  ["棚", Math.PI, half(SHELF_WIDTH, ROOM.radius)],
  ...WINDOW_ANGLES.map((angle) => ["窓", angle, half(WINDOW_WIDTH, ROOM.radius)]),
];
const width = (spot) => (spot.fits === "floor" ? half(FLOOR_RADIUS * 2, gap(spot, { x: 0, z: 0 })) : half(PAINTING_WIDTH, ROOM.radius));

/** 床の家具の置き方すべて。空けておく場所も含む。 */
function* floorLayouts(room = plainRoom(), [spot, ...rest] = FLOORS) {
  if (!spot) return void (yield room);
  yield* floorLayouts(room, rest);
  for (const { id } of choicesFor(spot.id, ALL)) {
    if (!Object.values(room.spots).includes(id)) yield* floorLayouts(arrange(room, spot.id, id), rest);
  }
}

test("置ける所は、真ん中に1つ、床に5つ、壁に2つの、合わせて8か所", () => {
  assert.equal(SPOTS.length, 8);
  assert.equal(new Set(SPOTS.map(({ id }) => id)).size, 8);
  assert.deepEqual([FLOORS.length, WALLS.length], [5, 2]);
  for (const { id } of SPOTS) assert.ok(choicesFor(id, ALL).length > 0, id);
});

test("お店で買える家具は8点で、値段は100円から1500円。ほかに、お礼でもらう物が4点ある", () => {
  const prices = FURNITURE.filter(({ price }) => price).map(({ price }) => price);
  assert.deepEqual([prices.length, Math.min(...prices), Math.max(...prices)], [8, 100, 1500]);
  assert.equal(FURNITURE.length, 12);
});

test("どの組み合わせで床に置いても、部屋の歩ける所のどこからでも扉に着ける", () => {
  const STEP = 0.15;
  const cells = [];
  for (let x = -WALK_RADIUS; x <= WALK_RADIUS; x += STEP) {
    for (let z = -WALK_RADIUS; z <= WALK_RADIUS; z += STEP) {
      if (Math.hypot(x, z) > WALK_RADIUS || ROOM_FURNITURE.some((o) => gap(o, { x, z }) < o.r + BODY_RADIUS)) continue;
      cells.push({ x, z });
    }
  }
  const near = cells.map((a) => cells.flatMap((b, i) => (a !== b && gap(a, b) < STEP * 1.1 ? [i] : [])));
  const start = cells.reduce((best, c, i) => (gap(c, ROOM_DOOR) < gap(cells[best], ROOM_DOOR) ? i : best), 0);
  let layouts = 0;
  for (const room of floorLayouts()) {
    layouts++;
    const placed = SPOTS.filter(({ id, fits }) => fits === "floor" && room.spots[id]);
    const free = cells.map((c) => placed.every((spot) => gap(spot, c) >= FLOOR_RADIUS + BODY_RADIUS));
    const seen = new Set([start]);
    for (const i of seen) for (const j of near[i]) if (free[j]) seen.add(j);
    assert.equal(seen.size, cells.length, JSON.stringify(room.spots));
  }
  assert.equal(layouts, 19081);
});

test("床の家具は、歩く人の体が届かない所で、壁の内側に収まる", () => {
  for (const spot of FLOORS) {
    const out = gap(spot, { x: 0, z: 0 });
    assert.ok(out - FLOOR_RADIUS >= WALK_RADIUS + BODY_RADIUS, spot.id);
    assert.ok(out + FLOOR_RADIUS <= ROOM.radius, spot.id);
    for (const o of ROOM_FURNITURE) assert.ok(gap(spot, o) >= FLOOR_RADIUS + o.r, `${spot.id} ${o.kind}`);
  }
});

test("飾る場所は、扉、棚、窓とも、ほかの飾る場所とも重ならない", () => {
  const around = [...FLOORS, ...WALLS];
  around.forEach((spot, i) => {
    for (const [name, angle, size] of FIXED) assert.ok(turn(spot.angle, angle) >= size + width(spot), `${spot.id} ${name}`);
    for (const other of around.slice(i + 1)) {
      assert.ok(turn(spot.angle, other.angle) >= width(spot) + width(other), `${spot.id} ${other.id}`);
    }
  });
});

test("同じ家具を別の場所へ置くと、元の場所からは外れる", () => {
  const moved = arrange(arrange(plainRoom(), "left", "vase"), "right", "vase");
  assert.deepEqual(moved.spots, { right: "vase" });
});

test("置いてある場所に別の家具を選ぶと入れ替わり、なしを選ぶと外れる", () => {
  const placed = arrange(arrange(plainRoom(), "left", "vase"), "left", "lamp");
  assert.deepEqual(placed.spots, { left: "lamp" });
  assert.deepEqual(arrange(placed, "left", null).spots, {});
});

test("選べるのは、持っていて、その場所に合う物だけ", () => {
  const owned = new Set(["vase", "rug", "cave", "ribbon"]);
  assert.deepEqual(choicesFor("left", owned).map(({ id }) => id), ["vase"]);
  assert.deepEqual(choicesFor("center", owned).map(({ id }) => id), ["rug"]);
  assert.deepEqual(choicesFor("wall-left", owned), []);
});

test("記録がない、または壊れているときは、何も置いていない部屋になる", () => {
  for (const saved of [undefined, null, 3, "x", [], {}, { spots: null }, { spots: "x", theme: 4 }]) {
    assert.deepEqual(restoreRoom(saved, ALL), plainRoom(), JSON.stringify(saved));
  }
});

test("記録のうち、知らない品、持っていない品、合わない場所、2つ目の同じ品は置かない", () => {
  const saved = {
    spots: { left: "vase", right: "vase", front: "bookshelf", "back-left": "rug", center: "sofa", nowhere: "lamp" }, theme: "matsuri",
  };
  assert.deepEqual(restoreRoom(saved, new Set(["vase", "rug", "lamp"])), { spots: { left: "vase" }, theme: null });
});

test("カメラとキャラの間にある背の高い家具は隠し、上から見るときと、キャラの向こうの家具は隠さない", () => {
  const spot = SPOTS.find(({ id }) => id === "left");
  const beyond = (k, y) => ({ x: spot.x * k, y, z: spot.z * k });
  const focus = { x: 0, y: 0.75, z: 0 };
  assert.ok(blocksView(spot, "bookshelf", beyond(1.05, 1.2), focus));
  assert.ok(blocksView(spot, "bookshelf", beyond(1, 1), focus));
  assert.ok(!blocksView(spot, "bookshelf", beyond(1.05, 3.5), focus));
  assert.ok(!blocksView(spot, "bookshelf", beyond(-1, 1.2), focus));
});

test("広げたおうちは、前からある飾る場所を変えずに、床と壁の場所が2つずつ増える", () => {
  assert.deepEqual(WIDE_SPOTS.slice(0, SPOTS.length).map(({ id, fits }) => [id, fits]), SPOTS.map(({ id, fits }) => [id, fits]));
  const added = WIDE_SPOTS.slice(SPOTS.length).map(({ fits }) => fits).sort();
  assert.deepEqual(added, ["floor", "floor", "wall", "wall"]);
  assert.equal(new Set(WIDE_SPOTS.map(({ id }) => id)).size, WIDE_SPOTS.length);
});

test("広げたおうちの床の物は、歩ける丸の外で壁の内側に離して置かれる", () => {
  const { radius, walkRadius } = WIDE_HOME.size;
  const floors = WIDE_SPOTS.filter(({ fits }) => fits === "floor");
  floors.forEach((a, i) => {
    const out = Math.hypot(a.x, a.z);
    assert.ok(out - FLOOR_RADIUS > walkRadius + BODY_RADIUS && out + FLOOR_RADIUS < radius + 0.01, a.id);
    for (const b of floors.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > FLOOR_RADIUS * 2, `${a.id} ${b.id}`);
    assert.ok(Math.hypot(a.x, a.z - walkRadius) > 1.5, `${a.id} 扉の前`);
  });
});

test("広げたおうちの壁の物は、窓と奥の棚と、ほかの壁の物に重ならない", () => {
  const { radius } = WIDE_HOME.size;
  const half = (width) => Math.atan2(width / 2, radius);
  const apart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const walls = WIDE_SPOTS.filter(({ fits }) => fits === "wall");
  walls.forEach((spot, i) => {
    for (const angle of WINDOW_ANGLES) assert.ok(apart(spot.angle, angle) > half(PAINTING_WIDTH) + half(WINDOW_WIDTH), spot.id);
    assert.ok(apart(spot.angle, Math.PI) > half(PAINTING_WIDTH) + half(SHELF_WIDTH), spot.id);
    for (const other of walls.slice(i + 1)) assert.ok(apart(spot.angle, other.angle) > half(PAINTING_WIDTH) * 2, spot.id);
  });
});

test("広げたおうちでも、カメラは壁と天井の内側に収まり、歩ける丸のどこでも近寄りすぎない", () => {
  const { radius, walkRadius } = WIDE_HOME.size;
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
    for (const r of [0, walkRadius / 2, walkRadius]) {
      const target = { x: Math.sin(a) * r, y: 0.75, z: Math.cos(a) * r };
      for (let yaw = 0; yaw < Math.PI * 2; yaw += Math.PI / 8) {
        const { pitch, distance } = fitCamera(target, yaw, 0.32, 5.8, WIDE_HOME);
        const flat = Math.cos(pitch) * distance;
        const out = Math.hypot(target.x + Math.sin(yaw) * flat, target.z + Math.cos(yaw) * flat);
        assert.ok(out < radius && target.y + Math.sin(pitch) * distance < ceilingAt(out, WIDE_HOME));
        assert.ok(distance >= 2, `${distance}`);
      }
    }
  }
});

test("広げて増えた場所に置いた家具は、記録から戻しても残る", () => {
  const room = arrange(plainRoom(), "wide-front-left", "vase");
  assert.equal(restoreRoom(room, new Set(["vase"])).spots["wide-front-left"], "vase");
  assert.deepEqual(choicesFor("wide-front-left", new Set(["vase"])).map(({ id }) => id), ["vase"]);
});
