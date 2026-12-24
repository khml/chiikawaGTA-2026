import assert from "node:assert/strict";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { distanceToLine, ROAD_WIDTH } from "../src/layout.ts";
import { ceilingAt, fitCamera, resolveInRoom } from "../src/room.ts";
import { doorsOf, exitOf, HOME, outsideSpot, restingPose, ROOMS, roomOf, ROUND_SIZE } from "../src/rooms.ts";
import { VILLAGER_RADIUS } from "../src/villagers.ts";
import { createWorld } from "../src/world.ts";

const { areas, bounds } = createWorld(Object.values(AREAS));
const meadow = areas.find(({ id }) => id === "meadow");
const obstacles = areas.flatMap((area) => area.obstacles);
const DOORS = doorsOf(areas);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const DEGREES = Array.from({ length: 24 }, (_, i) => (i * Math.PI) / 12);

function walk(room, from, to) {
  const steps = Math.ceil(gap(from, to) / 0.1);
  let p = from;
  for (let i = 0; i < steps; i++) {
    p = resolveInRoom({ x: p.x + (to.x - from.x) / steps, z: p.z + (to.z - from.z) / steps }, room);
  }
  return p;
}

test("入れる部屋は、おうち、4体の部屋、本屋、商店街の4軒、水車小屋の11で、扉が1つずつある", () => {
  assert.deepEqual(ROOMS.map(({ id }) => id), ["home", "chiikawa", "hachiware", "usagi", "momonga", "bookshop", "clothesShop", "furnitureShop", "bakery", "toyShop", "mill"]);
  assert.deepEqual(DOORS.map(({ room }) => room.id).sort(), ROOMS.map(({ id }) => id).sort());
  assert.deepEqual(ROOMS.filter(({ owner }) => owner !== null).map(({ owner }) => owner), [0, 1, 2, 3]);
});

test("丸いおうちの寸法と、飾る場所は、これまでと変わらない", () => {
  assert.deepEqual(HOME.size, { radius: 4.6, walkRadius: 3, wallHeight: 3, height: 5 });
  assert.equal(HOME.size, ROUND_SIZE);
  const at = Object.fromEntries(HOME.decorSpots.map(({ id, x, z }) => [id, [x.toFixed(2), z.toFixed(2)]]));
  assert.deepEqual(at["back-left"], ["-2.54", "-3.03"]);
  assert.deepEqual(at["wall-right"], ["1.55", "-4.27"]);
});

test("どの扉の前にも立てて、町の物に押し出されない", () => {
  for (const door of DOORS) {
    assert.ok(gap(resolvePosition(door, obstacles, bounds), door) < 0.01, door.room.id);
  }
});

test("扉どうしは離れていて、行動ボタンの行き先が入れ替わらない", () => {
  DOORS.forEach((a, i) => DOORS.slice(i + 1).forEach((b) => assert.ok(gap(a, b) > 2.2, `${a.room.id} ${b.room.id}`)));
});

test("外へ出た4人は、どの扉でも町の物にめり込まない", () => {
  for (const door of DOORS) {
    for (let i = 0; i < 4; i++) {
      const p = outsideSpot(door, i, obstacles, bounds);
      for (const o of obstacles.filter((o) => "r" in o)) assert.ok(gap(p, o) >= o.r, `${door.room.id} ${i}`);
    }
  }
});

test("本屋は、道、住人の散歩道、依頼の場所、本屋の住人と話す場所をふさがない", () => {
  const shop = meadow.landmarks.find(({ kind }) => kind === "bookshop");
  assert.ok(meadow.distanceToRoad(shop) - ROAD_WIDTH / 2 > shop.r);
  for (const { points } of meadow.circuits) assert.ok(distanceToLine(shop, points) > shop.r + VILLAGER_RADIUS);
  const door = DOORS.find(({ room }) => room.id === "bookshop");
  const spots = meadow.missions.flatMap(({ start, stages }) => [start, ...stages.flatMap(({ targets }) => targets)]);
  for (const spot of spots) assert.ok(gap(spot, shop) > shop.r + 0.9 && gap(spot, door) > 1.5, `${spot.x},${spot.z}`);
  const bookseller = meadow.residents.find(({ who }) => who === "bookseller");
  const seller = { x: bookseller.x + meadow.center.x, z: bookseller.z + meadow.center.z };
  assert.ok(gap(seller, door) > bookseller.reach + 0.4);
  assert.ok(gap(seller, shop) < 6, "持ち場の近くにある");
});

test("どの部屋も、立ち位置は家具にも互いにも重ならず、扉の前へ歩いて着ける", () => {
  for (const room of ROOMS) {
    assert.equal(room.standing.length, 4, room.id);
    room.standing.forEach((spot, i) => {
      assert.ok(gap(resolveInRoom(spot, room), spot) < 1e-6, `${room.id} ${i}`);
      room.standing.slice(i + 1).forEach((other) => assert.ok(gap(spot, other) >= BODY_RADIUS * 2, room.id));
    });
    assert.ok(gap(walk(room, room.standing[0], exitOf(room)), exitOf(room)) < 0.05, room.id);
  }
});

test("どの部屋でも、家具にはまらず、歩ける丸から出ない", () => {
  for (const room of ROOMS) {
    for (const item of room.furniture) {
      for (const from of room.standing) {
        assert.ok(gap(walk(room, from, item), item) >= item.r + BODY_RADIUS - 0.01, `${room.id} ${item.kind}`);
      }
    }
    for (const a of DEGREES) {
      const p = walk(room, room.standing[0], { x: Math.sin(a) * 9, z: Math.cos(a) * 9 });
      assert.ok(Math.hypot(p.x, p.z) <= room.size.walkRadius + 1e-6, room.id);
    }
  }
});

test("寸法を広げた部屋では、歩ける丸とカメラの引ける範囲も広がる", () => {
  const wide = { ...HOME, size: { radius: 7, walkRadius: 5, wallHeight: 3, height: 6 } };
  const p = resolveInRoom({ x: 9, z: 0 }, wide);
  assert.ok(Math.abs(p.x - 5) < 1e-6);
  const view = fitCamera({ x: 0, y: 0.8, z: 0 }, 0, 0.3, 6, wide);
  assert.equal(view.distance, 6);
  assert.ok(ceilingAt(5, wide) > ceilingAt(5, { size: { ...wide.size, radius: 5.1 } }));
});

test("持ち主のくつろぐ場所は、家具にも、入った人の立ち位置にも、奥へ歩く筋にも重ならない", () => {
  for (const room of ROOMS.filter(({ owner }) => owner !== null)) {
    assert.ok(gap(resolveInRoom(room.rest, room), room.rest) < 1e-6, room.id);
    for (const spot of room.standing) assert.ok(gap(spot, room.rest) >= BODY_RADIUS * 2, room.id);
    assert.ok(Math.abs(room.rest.x) >= BODY_RADIUS * 2, room.id);
  }
});

test("待っている持ち主は座っていて、ときどきうとうとする", () => {
  assert.equal(restingPose(0, true), "sit");
  assert.equal(restingPose(11, true), "doze");
  assert.equal(restingPose(15, true), "sit");
});

test("操作している持ち主は、しばらく立ち止まると座り、動いている間は立っている", () => {
  assert.equal(restingPose(0, false), null);
  assert.equal(restingPose(1, false), null);
  assert.equal(restingPose(3, false), "sit");
  assert.equal(restingPose(11, false), "doze");
});

test("本を読めるのは本屋の奥で、入った所からは届かない", () => {
  const room = roomOf("bookshop");
  const { shelf } = room;
  assert.ok(gap(walk(room, room.standing[0], shelf), shelf) < shelf.reach);
  for (const spot of room.standing) assert.ok(gap(spot, shelf) > shelf.reach);
  assert.equal(room.decorable, false);
});
