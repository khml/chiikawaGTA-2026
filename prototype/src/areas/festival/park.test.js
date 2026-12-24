import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { distanceToLine, outward, PARKING_OFFSET, PASSAGE_ROAD_HALF, ROAD_WIDTH } from "../../layout.ts";
import { missionSpots } from "../../scenery.ts";
import { carCircles } from "../../vehicle.ts";
import { VILLAGER_RADIUS } from "../../villagers.ts";
import { festival, ferris, poles } from "./area.ts";
import { SOLID_RADIUS, boardingSpot } from "./carousel.ts";
import { buildPark } from "./park-view.js";
import { CAROUSEL, JUNCTIONS, LAMPS, PARK_HALF, parkingOf, parkNetwork, PROMENADE, RESTS, WALKS } from "./park.ts";
import { POOL, STALL, STAND } from "./seasons.ts";

const net = parkNetwork(festival);
const added = [{ name: "回転木馬", x: CAROUSEL.x, z: CAROUSEL.z, r: SOLID_RADIUS },
  ...LAMPS.map((p, i) => ({ name: `明かり${i}`, ...p })), ...RESTS.map((p, i) => ({ name: `休む所${i}`, ...p }))];
const parking = parkingOf(net);
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) - (a.r ?? 0) - (b.r ?? 0);
/** 囲いの茂みの内側の端。 */
const INSIDE = PARK_HALF - 4;
const reach = ({ x, z }) => (x ** 4 + z ** 4) ** 0.25;

test("足す物は、90m四方の茂みの内側に収まる", () => {
  for (const o of added) assert.ok(reach(o) + o.r < INSIDE, o.name);
  for (const p of [...PROMENADE.points, ...parking, ...WALKS.flatMap((w) => w.points)]) assert.ok(reach(p) < INSIDE, JSON.stringify(p));
  for (const { points } of net.roads) for (const p of points) assert.ok(reach(p) + ROAD_WIDTH / 2 < INSIDE + 0.5, JSON.stringify(p));
});

test("足す固い物は、道をふさがない", () => {
  for (const o of added) assert.ok(net.roadGap(o) > o.r + 0.3, o.name);
});

test("足す固い物は、互いに、また駐車場所に重ならない", () => {
  added.forEach((a, i) => {
    for (const b of added.slice(i + 1)) assert.ok(gap(a, b) > 1, `${a.name} ${b.name}`);
    for (const car of parking.flatMap(carCircles)) assert.ok(gap(a, car) > 0.3, a.name);
  });
});

test("足す物は、いまある置物、依頼の場所、屋台の前、旗の柱、季節の会場をふさがない", () => {
  const kept = [...festival.landmarks, ...poles.map((p) => ({ ...p, r: 0.16 })), { x: ferris.x, z: ferris.z, r: ferris.radius },
    ...missionSpots(festival.missions), ...festival.meals, ...festival.parking, festival.doorstep, festival.errand.start,
    { ...STALL }, { ...STAND, r: 1 }, { ...POOL }];
  for (const a of added) for (const b of kept) assert.ok(gap(a, b) > 0.8, `${a.name} ${JSON.stringify(b)}`);
});

test("西の、草原への通路はふさがない", () => {
  assert.equal(festival.side, "east");
  const { x, z } = outward("east", -30);
  assert.ok(x < 0);
  for (const o of added.filter(({ x }) => x < -21)) assert.ok(Math.abs(o.z - z) > PASSAGE_ROAD_HALF + o.r + 1, o.name);
  for (const { points } of WALKS) for (const p of points) if (p.x < -21) assert.ok(Math.abs(p.z - z) > PASSAGE_ROAD_HALF);
});

test("住人の散歩道は、いまある置物にも、足す固い物にもふさがれない", () => {
  for (const { points } of [...festival.circuits, ...WALKS]) {
    for (const o of [...added, ...festival.landmarks]) assert.ok(distanceToLine(o, points) > o.r + VILLAGER_RADIUS, JSON.stringify(o));
  }
});

test("足す道は行き止まりがなく、駐車場所は道ばたにある", () => {
  for (const id of [...Object.keys(JUNCTIONS), "northeast", "southeast"]) {
    assert.ok(net.roads.filter((road) => road.from === id || road.to === id).length >= 2, id);
  }
  for (const spot of parking) assert.ok(Math.abs(net.distanceToRoad(spot) - PARKING_OFFSET) < 0.2);
});

test("回転木馬の乗り場は、道の外の、何もない所にある", () => {
  const stand = boardingSpot(CAROUSEL, CAROUSEL.face);
  assert.ok(net.roadGap(stand) > 0.5);
  for (const o of [...added.slice(1), ...festival.landmarks]) assert.ok(gap(o, stand) > 0.6, JSON.stringify(o));
});

test("外側は、どこに立っても14m以内に何かがある", () => {
  const things = [...added, ...festival.landmarks];
  for (let x = -INSIDE; x <= INSIDE; x += 2) {
    for (let z = -INSIDE; z <= INSIDE; z += 2) {
      if (Math.max(Math.abs(x), Math.abs(z)) < 30 || reach({ x, z }) > INSIDE) continue;
      const nearest = Math.min(...things.map((o) => gap(o, { x, z })));
      assert.ok(nearest <= 14, `(${x}, ${z}) ${nearest.toFixed(1)}m`);
    }
  }
});

test("通りの明かりは、遊歩道のどこからも9m以内にある", () => {
  for (let i = 1; i < PROMENADE.points.length; i++) {
    const [a, b] = [PROMENADE.points[i - 1], PROMENADE.points[i]];
    for (let t = 0; t <= 1; t += 0.1) {
      const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      assert.ok(Math.min(...LAMPS.map((l) => gap(l, p))) < 9, JSON.stringify(p));
    }
  }
});

test("通りの明かりは光源を増やさず、夜だけ光る素材で見せる", () => {
  const scene = new THREE.Scene();
  buildPark(scene);
  const materials = [];
  scene.traverse((o) => {
    assert.ok(!(o instanceof THREE.Light));
    if (o instanceof THREE.Mesh) materials.push(o.material);
  });
  assert.equal(materials.filter((m) => m.userData.glow).length, 2);
  assert.ok(materials.filter((m) => m.userData.glow).every((m) => !m.visible));
});
