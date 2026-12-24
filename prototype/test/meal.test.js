import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import * as AREAS from "../src/areas/index.js";
import { weeding } from "../src/areas/field/weeding.ts";
import { Character, RUN_SPEED } from "../src/character.js";
import {
  BOOST_SPEED, DISHES, Eating, EATING_SECONDS, Effect, EXTRA_REACH, HIGH_JUMP, MEAL_SECONDS,
  mealRefusal, mealSpotAt, mealSpotsIn,
} from "../src/meal.ts";
import { MissionBoard } from "../src/missions.ts";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { Shop, SNACK_SECONDS } from "../src/shop.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld(Object.values(AREAS));
const spots = world.areas.flatMap(mealSpotsIn);
const shopWith = (money) => new Shop({ money }, 4);
const gapTo = (p, o) => ("r" in o ? Math.hypot(p.x - o.x, p.z - o.z) - o.r : Math.hypot(
  Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)));

test("ラーメンは80円、持ち寄りごはんは60円、屋台の3品は40円、里の石がまで焼く3品は0円で、効き目が決まっている", () => {
  assert.deepEqual(Object.fromEntries(Object.entries(DISHES).map(([id, { price, effect }]) => [id, [price, effect]])), {
    ramen: [80, "speed"], potluck: [60, "reach"], candy: [40, "jump"], apple: [40, "jump"], crepe: [40, "jump"],
    petalbread: [0, "reach"], teacookie: [0, "speed"], flowercake: [0, "jump"],
  });
});

test("食べると1人分の代金が減り、90秒の効き目がつく", () => {
  const shop = shopWith(100);
  assert.equal(shop.dine("candy"), true);
  assert.equal(shop.wallet.money, 60);
  assert.deepEqual([shop.effect.kind, shop.effect.left], ["jump", MEAL_SECONDS]);
});

test("お金が足りないと、払わず、前の効き目も変わらない", () => {
  const shop = shopWith(90);
  shop.dine("candy");
  assert.equal(shop.dine("potluck"), false);
  assert.equal(shop.wallet.money, 50);
  assert.equal(shop.effect.kind, "jump");
});

test("効き目は1つだけで、別の物を食べると、プリンも食事も残り時間ごと入れ替わる", () => {
  const shop = shopWith(1000);
  shop.dine("potluck");
  shop.update(30);
  shop.choose("pudding", 0);
  assert.deepEqual([shop.effect.kind, shop.effect.left, shop.effect.reach], ["speed", SNACK_SECONDS, 0]);
  shop.dine("apple");
  assert.deepEqual([shop.effect.kind, shop.effect.left, shop.effect.speed], ["jump", MEAL_SECONDS, 1]);
  shop.dine("ramen");
  assert.deepEqual([shop.effect.speed, shop.effect.jumpSpeed], [BOOST_SPEED, undefined]);
});

test("残り時間は減っていき、なくなると効き目が消える", () => {
  const effect = new Effect();
  effect.take("reach", MEAL_SECONDS);
  effect.update(MEAL_SECONDS - 1);
  assert.deepEqual([effect.left, effect.reach, effect.label], [1, EXTRA_REACH, "よく拾える"]);
  effect.update(2);
  assert.deepEqual([effect.left, effect.kind, effect.reach, effect.label], [0, null, 0, ""]);
});

test("食べ終えるまで3秒かかり、途中でやめると食べたことにならない", () => {
  const eating = new Eating();
  eating.start("ramen");
  assert.equal(eating.update(EATING_SECONDS - 0.1), null);
  assert.equal(eating.update(0.2), "ramen");
  assert.equal(eating.active, false);
  eating.start("ramen");
  eating.cancel();
  assert.equal(eating.update(EATING_SECONDS), null);
});

test("依頼、運転、演奏、写真、お店などの画面、おうち、水の中、転んでいる間は、食べ始められない", () => {
  assert.equal(mealRefusal({}), null);
  for (const key of ["driving", "mission", "concert", "photo", "panel", "indoors", "inWater", "tumbling"]) {
    assert.ok(mealRefusal({ [key]: true }), key);
  }
});

test("食卓と3つの屋台の前に、立って食べられる場所がある", () => {
  assert.deepEqual(spots.map(({ dish }) => dish).sort(), ["apple", "candy", "crepe", "potluck"]);
  const obstacles = world.areas.flatMap((area) => area.obstacles);
  for (const spot of spots) {
    for (const o of obstacles) assert.ok(gapTo(spot, o) > BODY_RADIUS, JSON.stringify({ spot, o }));
    assert.equal(mealSpotAt(spots, spot).dish, spot.dish);
  }
  assert.equal(mealSpotAt(spots, { x: 0, z: 0 }), undefined);
});

test("食卓で食べる場所は、食いしん坊に話しかけられる距離の外にある", () => {
  const meadow = world.areas.find(({ id }) => id === "meadow");
  const gourmet = meadow.residents.find(({ who }) => who === "gourmet");
  const spot = spots.find(({ dish }) => dish === "potluck");
  assert.ok(Math.hypot(spot.x - gourmet.x, spot.z - gourmet.z) > gourmet.reach);
});

/** 骨と動きの名前だけを持つ、面のないキャラ。 */
function bareCharacter() {
  const scene = new THREE.Group();
  for (const name of ["Head", "Tail"]) scene.add(Object.assign(new THREE.Object3D(), { name }));
  const animations = ["Idle", "Walk", "Run"].map((name) => new THREE.AnimationClip(name, 1, []));
  return new Character("試し", { scene, animations }, 0, 0);
}

/** from から direction へ、跳び続けながら走る。どこまで高く跳んだかと、通った位置を返す。 */
function bound(from, direction, speed) {
  const character = bareCharacter();
  character.position.set(from.x, 0, from.z);
  const path = [];
  let top = 0;
  for (let i = 0; i < 240; i++) {
    character.jump(speed);
    character.update(1 / 60, direction, RUN_SPEED * BOOST_SPEED, world.areas.flatMap((area) => area.obstacles), world.bounds);
    top = Math.max(top, character.position.y);
    path.push({ x: character.position.x, z: character.position.z });
  }
  return { path, top };
}

test("高く跳ぶ効き目では、ふだんの2倍より高く跳ぶ", () => {
  const still = { x: 0, z: 0 };
  assert.ok(bound(still, still, HIGH_JUMP).top > bound(still, still, undefined).top * 2);
});

test("高く跳びながら走っても、エリアの端、囲い、家の中へは入れない", () => {
  const obstacles = world.areas.flatMap((area) => area.obstacles);
  const inside = (p) => {
    const kept = resolvePosition(p, [], world.bounds);
    return Math.hypot(kept.x - p.x, kept.z - p.z) < 1e-6;
  };
  for (const area of world.areas) {
    const starts = [area.doorstep, ...area.landmarks.filter(({ kind }) => /house|home|hut/.test(kind))
      .map(({ x, z, r }) => ({ x, z: z + r + 1.5 }))].filter(Boolean);
    for (const start of starts) {
      for (let i = 0; i < 8; i++) {
        const direction = { x: Math.sin((i * Math.PI) / 4), z: Math.cos((i * Math.PI) / 4) };
        for (const p of bound(resolvePosition(start, obstacles, world.bounds), direction, HIGH_JUMP).path) {
          assert.ok(inside(p), `${area.name} 端の外 ${JSON.stringify(p)}`);
          const hit = obstacles.find((o) => gapTo(p, o) < BODY_RADIUS * 0.5);
          assert.ok(!hit, `${area.name} ${JSON.stringify({ p, hit })}`);
        }
      }
    }
  }
});

const pickup = {
  title: "拾う", start: { x: 0, z: 0 }, reward: 10,
  stages: [{ text: "拾う", onFoot: true, radius: 0.9, targets: [{ x: 10, z: 0 }] }],
};

test("拾える範囲の効き目があると、依頼の物と草むしり検定の草に、少し遠くから届く", () => {
  const near = (gap, reach) => {
    const board = new MissionBoard([pickup]);
    board.update(0.1, { x: 5, z: 0 });
    board.update(0.1, { x: 0, z: 0 });
    return board.update(0.1, { x: 10 - gap, z: 0, reach })?.type;
  };
  assert.equal(near(1.2, 0), undefined);
  assert.equal(near(1.2, EXTRA_REACH), "completed");
  const grass = Array.from({ length: 14 }, (_, i) => ({ x: i * 10, z: 0 }));
  assert.equal(weeding(grass).update(0.1, { x: 1, z: 0 }), null);
  assert.equal(weeding(grass).update(0.1, { x: 1, z: 0, reach: EXTRA_REACH }).type, "progress");
});
