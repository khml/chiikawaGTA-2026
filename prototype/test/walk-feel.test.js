import assert from "node:assert/strict";
import { test } from "node:test";
import { inputDirection } from "../src/movement.ts";
import { createWalking } from "../src/town/on-foot.js";
import { draggedOrigin, stickVector } from "../src/touch.js";
import { Dash, DASH, FULL_TILT, paceOf, REST_SECONDS, trail, Trailing } from "../src/walk-feel.ts";

const DT = 1 / 60;
const [WALK, RUN] = [0.9, 2.4];
const NORTH = { x: 0, z: -1 };

/** スティックを倒したまま seconds 秒歩いたあとの、視点の向きの変化。 */
function turned(stick, seconds, sinceDrag = 10) {
  const view = { yaw: 0.4, sinceDrag };
  for (let t = 0; t < seconds; t += DT) trail(view, inputDirection({ stick }, view.yaw), DT);
  return view.yaw - 0.4;
}

test("スティックを横や斜めへ倒して歩くと、視点が進む側へ回る", () => {
  assert.ok(turned({ x: 1, y: 0 }, 1) < -0.4);
  assert.ok(turned({ x: -1, y: 0 }, 1) > 0.4);
  assert.ok(turned({ x: 0.7, y: -0.7 }, 1) < -0.4);
});

test("まっすぐ前へ歩く間は、指が少し揺れても視点が動かない", () => {
  for (const x of [-0.1, 0, 0.1]) assert.ok(Math.abs(turned({ x, y: -1 }, 3)) < 1e-9);
});

test("手前へ倒して引き返すときは、視点が急に回らない", () => {
  assert.ok(Math.abs(turned({ x: 0, y: 1 }, 3)) < 1e-9);
  assert.ok(Math.abs(turned({ x: 0.2, y: 1 }, 1)) < 0.05);
});

test("止まっている間と、手で視点を動かした直後は、視点が回らない", () => {
  assert.equal(turned({ x: 0, y: 0 }, 2), 0);
  assert.equal(turned({ x: 1, y: 0 }, REST_SECONDS - 0.1, 0), 0);
  assert.ok(turned({ x: 1, y: 0 }, REST_SECONDS + 1, 0) < -0.3);
});

test("視点が付いてくる動きは切れて、次に開いたときも切れたまま", () => {
  let kept = null;
  const drawer = { read: () => kept, write: (value) => { kept = value; return true; } };
  const trailing = new Trailing(drawer);
  assert.equal(trailing.on, true);
  trailing.toggle();
  assert.equal(new Trailing(drawer).on, false);
});

test("倒すほど速くなり、少し倒すとゆっくり歩き、大きく倒すと走る", () => {
  let before = paceOf({ x: 0, y: -0.18 }, WALK, RUN);
  for (let tilt = 0.18; tilt <= 1; tilt += 0.01) {
    const pace = paceOf({ x: 0, y: -tilt }, WALK, RUN);
    assert.ok(pace >= before && pace - before < 0.1, `傾き${tilt.toFixed(2)}で${before}から${pace}へ変わる`);
    before = pace;
  }
  assert.ok(paceOf({ x: 0.2, y: 0 }, WALK, RUN) < WALK * 0.7);
  assert.equal(paceOf({ x: 0.5, y: 0 }, WALK, RUN), WALK);
  assert.equal(paceOf({ x: 0, y: FULL_TILT }, WALK, RUN), RUN);
});

/** seconds 秒走らせたあとの倍率。 */
function dashed(dash, seconds, { running = true, way = NORTH, progress = 1 } = {}) {
  let rate = 1;
  for (let t = 0; t < seconds; t += DT) rate = dash.update(DT, running, way, progress);
  return rate;
}

test("走り続けると少しずつ速くなり、上限で止まる", () => {
  const dash = new Dash();
  assert.equal(dashed(dash, 0.7), 1);
  const middle = dashed(dash, 1);
  assert.ok(middle > 1 && middle < DASH);
  assert.equal(dashed(dash, 5), DASH);
});

test("止まる、歩く、急に曲がる、壁に当たると、元の速さに戻る", () => {
  for (const change of [{ way: { x: 0, z: 0 } }, { running: false }, { way: { x: 1, z: 0 } }, { progress: 0.1 }]) {
    const dash = new Dash();
    dashed(dash, 5);
    assert.equal(dashed(dash, DT, change), 1, JSON.stringify(change));
  }
});

test("なだらかに曲がる道なりでは、速さを保つ", () => {
  const dash = new Dash();
  dashed(dash, 5);
  for (let t = 0; t < 3; t += DT) assert.equal(dash.update(DT, true, { x: Math.sin(t * 0.6), z: -Math.cos(t * 0.6) }, 1), DASH);
});

test("指が輪の外へ出ると中心が付いてきて、少し戻すだけで反対を向く", () => {
  const origin = draggedOrigin({ x: 100, y: 100 }, { x: 300, y: 100 }, 50);
  assert.deepEqual(origin, { x: 250, y: 100 });
  assert.equal(stickVector(300 - origin.x, 0, 50).x, 1);
  assert.ok(stickVector(230 - origin.x, 0, 50).x < 0);
});

test("指が輪の中にある間は、中心が動かない", () => {
  const origin = { x: 100, y: 100 };
  assert.equal(draggedOrigin(origin, { x: 140, y: 120 }, 50), origin);
  assert.equal(draggedOrigin(origin, { x: 100, y: 100 }, 50), origin);
});

/** 平らな広場を、操作中のキャラと3人の仲間が seconds 秒動く。 */
function outing(held, seconds, { trailing = { on: true }, companions = 3 } = {}) {
  const walker = (x, z) => ({
    name: "chiikawa", position: { x, y: 0, z }, object: { rotation: { y: Math.PI } }, speed: 0,
    update(dt, direction, speed) {
      this.speed = direction.x || direction.z ? speed : 0;
      this.position.x += direction.x * speed * dt;
      this.position.z += direction.z * speed * dt;
      if (this.speed) this.object.rotation.y = Math.atan2(direction.x, direction.z);
    },
  });
  const leader = walker(0, 0);
  const crew = {
    characters: [], bounds: [{ minX: -1e3, maxX: 1e3, minZ: -1e3, maxZ: 1e3 }], leader, companions: Array.from({ length: companions }, (_, i) => walker(i - 1, 1.5)),
    together: companions > 0, carCircles: [], othersOf: () => [],
  };
  const around = { sea: {}, world: {}, movers: () => [], wallsFor: () => [], obstaclesNear: () => [] };
  const view = { yaw: 0, sinceDrag: 10, distance: 5 };
  const { stepOnFoot } = createWalking({ crew, around, screens: {}, features: { get: () => undefined }, flight: {}, shop: { effect: { speed: 1 } }, view, held, canFly: () => false, trailing });
  for (let t = 0; t < seconds; t += DT) stepOnFoot(DT);
  return { leader, view, companions: crew.companions };
}

test("走り続けて速くなるのは、キーでもスティックでも同じ", () => {
  const key = outing({ forward: true, run: true }, 6, { companions: 0 }).leader;
  const stick = outing({ stick: { x: 0, y: -1 } }, 6, { companions: 0 }).leader;
  assert.ok(Math.abs(key.speed - RUN * DASH) < 1e-9);
  assert.equal(stick.speed, key.speed);
});

test("長く走っても、集合した仲間は置いていかれない", () => {
  const { leader, companions } = outing({ forward: true, run: true }, 20);
  for (const c of companions) assert.ok(Math.hypot(c.position.x - leader.position.x, c.position.z - leader.position.z) < 3.5);
});

test("視点が付いてくるのはスティックで歩くときだけで、キーで歩くときと、切っているときは変わらない", () => {
  const side = { stick: { x: 1, y: 0 } };
  assert.notEqual(outing(side, 2).view.yaw, 0);
  assert.equal(outing(side, 2, { trailing: { on: false } }).view.yaw, 0);
  assert.equal(outing({ right: true, run: true }, 2).view.yaw, 0);
});
