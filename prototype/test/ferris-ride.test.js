import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { ferris, festival } from "../src/areas/festival/area.ts";
import { ferrisWheel, WHEEL_SPEED } from "../src/areas/festival/view.js";
import { rideWheel } from "../src/features/ferris-ride.js";
import { square } from "../src/movement.ts";
import { WORKS } from "../src/town-works.ts";

const at = WORKS.find(({ id }) => id === "wheel").at;
const STATION = { x: at.x, z: at.z };
const TURN_SECONDS = (Math.PI * 2) / WHEEL_SPEED;

function character() {
  const object = new THREE.Object3D();
  return {
    object, position: object.position, riding: false,
    startRiding() { this.riding = true; },
    ride(dt, seat) { this.position.copy(seat); },
    getOff({ x, z }) {
      this.riding = false;
      this.position.set(x, 0, z);
    },
  };
}

function setup({ together = true, playing = false } = {}) {
  const wheel = ferrisWheel(new THREE.Group());
  const view = { area: { id: "festival", center: { x: 0, z: 0 } }, time: 0, detail: { userData: { wheel } } };
  const characters = [character(), character(), character(), character()];
  const obstacles = festival.solids.concat({ ...STATION, r: 0.75 });
  const town = {
    characters, leader: characters[0], together, views: [view], view: { target: null }, say() {},
    features: { get: (id) => (id === "friends" ? { playing } : undefined) },
    bounds: [square(festival.half)], obstacles: () => obstacles, movers: () => [], cars: [], crew: { strolls: [] },
  };
  const ride = rideWheel(town, STATION);
  const step = (seconds) => {
    for (let time = 0; time < seconds; time += 0.1) {
      view.time += 0.1;
      wheel.turn(view.time);
      ride.step(0.1);
    }
  };
  return { town, ride, characters, wheel, step };
}

const cabinOf = (wheel, c) => wheel.cabins.findIndex((cabin) => Math.hypot(cabin.position.z - c.position.z) < 0.7
  && Math.abs(cabin.position.y - 1.3 - c.position.y) < 0.05);

test("仲間と乗ると、となりあう2台のゴンドラに2人ずつ、並んで座る", () => {
  const { characters, wheel, step } = setup();
  step(5);
  const cabins = characters.map((c) => cabinOf(wheel, c));
  assert.equal(cabins[0], cabins[1]);
  assert.equal(cabins[2], cabins[3]);
  assert.ok([1, ferris.gondolas - 1].includes(Math.abs(cabins[0] - cabins[2])), `${cabins}`);
  assert.ok(characters.every((c) => c.riding));
  assert.ok(characters[0].position.distanceTo(characters[1].position) > 0.6);
});

test("乗っているゴンドラは屋根の無いかごに替わり、仲間の姿が隠れない。降りると戻る", () => {
  const { ride, characters, wheel, step } = setup();
  step(1);
  const used = [...new Set(characters.map((c) => cabinOf(wheel, c)))];
  assert.deepEqual(wheel.cabins.map(({ visible }) => visible), wheel.cabins.map((_, i) => !used.includes(i)));
  assert.ok(characters.every((c) => c.object.visible));
  ride.leave();
  assert.ok(wheel.cabins.every(({ visible }) => visible));
});

test("集合していなければ、操作中の子だけが1台に乗る", () => {
  const { characters, wheel } = setup({ together: false });
  assert.deepEqual(characters.map((c) => c.riding), [true, false, false, false]);
  assert.equal(wheel.cabins.filter(({ visible }) => !visible).length, 1);
});

test("ほかの遊びの最中は乗れない", () => {
  const { ride, characters } = setup({ playing: true });
  assert.equal(ride, null);
  assert.ok(characters.every((c) => !c.riding));
});

test("1周すると終わる", () => {
  const { ride, step } = setup();
  step(TURN_SECONDS - 1);
  assert.ok(!ride.over());
  step(2);
  assert.ok(ride.over());
});

test("降りると、全員が乗り場の近くの、物にも仲間にも重ならない所に立つ", () => {
  const { town, ride, characters, step } = setup();
  step(10);
  ride.leave();
  characters.forEach((c, i) => {
    assert.ok(!c.riding && c.position.y === 0);
    assert.ok(Math.hypot(c.position.x - STATION.x, c.position.z - STATION.z) < 3, JSON.stringify(c.position));
    for (const o of town.obstacles()) assert.ok(Math.hypot(c.position.x - o.x, c.position.z - o.z) >= o.r, JSON.stringify(o));
    for (const other of characters.slice(i + 1)) assert.ok(c.position.distanceTo(other.position) > 0.6);
  });
});

test("乗っている間に開き直すと、乗り場から始まる", () => {
  assert.deepEqual(setup().ride.ground, STATION);
});
