import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { boardingSpot, DECK_RADIUS, START_SECONDS } from "../src/areas/festival/carousel.ts";
import { create as createBgm } from "../src/features/bgm.ts";
import { create } from "../src/features/carousel.js";
import { square } from "../src/movement.ts";

const PLACE = { x: 100, z: 40, face: 1 };
const stand = boardingSpot(PLACE, PLACE.face);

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

function setup({ together = true } = {}) {
  const characters = [character(), character(), character()];
  characters.forEach((c) => c.position.set(stand.x, 0, stand.z));
  const wallet = { money: 500 };
  const town = {
    scene: new THREE.Scene(), characters, leader: characters[0], together, wallet, driving: null, occupied: false,
    audio: { on: true, time: null, open: () => null }, features: { get: () => undefined },
    view: { pitch: 0.3, distance: 8, target: null }, say() {}, bounds: [square(60, PLACE)],
    obstacles: () => [{ x: PLACE.x, z: PLACE.z, r: DECK_RADIUS + 0.2 }], movers: () => [], cars: [],
    crew: { strolls: [] },
  };
  const feature = create(town, PLACE);
  const step = (seconds) => {
    for (let time = 0; time < seconds; time += 1 / 30) feature.step(1 / 30, { indoors: false, paused: false });
  };
  const board = () => feature.target({ ...stand, indoors: false })?.use();
  return { town, feature, characters, wallet, step, board };
}

const onGround = (c) => !c.riding && Math.hypot(c.position.x - stand.x, c.position.z - stand.z) < 3
  && Math.hypot(c.position.x - PLACE.x, c.position.z - PLACE.z) > DECK_RADIUS;

test("乗り場でだけ乗れて、お金はかからない", () => {
  const { feature, board, wallet } = setup();
  assert.equal(feature.target({ x: stand.x + 5, z: stand.z, indoors: false }), null);
  board();
  assert.ok(feature.riding);
  assert.equal(wallet.money, 500);
});

test("操作中の子と集合している仲間が、別々の席に乗る", () => {
  const { characters, board, step } = setup();
  board();
  step(START_SECONDS);
  characters.forEach((c, i) => {
    assert.ok(c.riding);
    for (const other of characters.slice(i + 1)) assert.ok(c.position.distanceTo(other.position) > 1.5);
  });
});

test("集合していなければ、操作中の子だけが乗る", () => {
  const { characters, board } = setup({ together: false });
  board();
  assert.deepEqual(characters.map((c) => c.riding), [true, false, false]);
});

test("回り終えると、全員が乗り場の近くへ降りる", () => {
  const { feature, characters, board, step } = setup();
  board();
  step(60);
  assert.ok(!feature.riding && feature.busy === null);
  for (const c of characters) assert.ok(onGround(c), JSON.stringify(c.position));
});

test("途中で降りるを押すと、止まってから、乗り場の近くへ降りる", () => {
  const { feature, characters, board, step } = setup();
  board();
  step(10);
  feature.busy.use();
  assert.ok(feature.riding);
  step(2);
  assert.ok(!feature.riding);
  for (const c of characters) assert.ok(onGround(c));
});

test("乗っている間に開き直すと、乗り場から始まる", () => {
  const { feature, board } = setup();
  assert.equal(feature.ground, null);
  board();
  assert.deepEqual(feature.ground, stand);
});

const ignore = () => {};
const param = () => ({ value: 0, cancelScheduledValues: ignore, setValueAtTime: ignore, linearRampToValueAtTime: ignore, exponentialRampToValueAtTime: ignore });
const part = () => ({ gain: param(), frequency: param(), connect: (next) => next, disconnect: ignore, addEventListener: ignore, start: ignore, stop: ignore });
const context = { currentTime: 0, createGain: part, createOscillator: part };

test("回転木馬の曲が聞こえる間は町の曲を止め、聞こえなくなると町の曲に戻る", () => {
  const carousel = { sounding: false };
  const bgm = createBgm({
    storage: null, addMenu: () => ({}), addKey: ignore, say: ignore, concert: false, night: 0, here: { id: "festival" }, board: {},
    audio: { on: true, time: 0, open: () => ({ context, out: part() }) },
    features: { get: (id) => (id === "carousel" ? carousel : undefined) },
  });
  const listen = (sounding) => {
    carousel.sounding = sounding;
    bgm.step(0.1, { indoors: false });
    return bgm.player.current;
  };
  assert.equal(listen(false), "festival-day");
  assert.equal(listen(true), null);
  assert.equal(listen(false), "festival-day");
});
