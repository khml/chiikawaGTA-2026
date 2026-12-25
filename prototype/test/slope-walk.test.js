import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import * as THREE from "three";
import { TOP } from "../src/areas/_slope/hills.ts";
import { slope } from "../src/areas/_slope/area.ts";
import { meadow } from "../src/areas/meadow/area.ts";
import { Character, RUN_SPEED, WALK_SPEED } from "../src/character.js";
import { Flight } from "../src/flying.ts";
import { groundAt, useGround } from "../src/terrain.ts";
import { TICK_SECONDS } from "../src/ticks.ts";
import { createWorld } from "../src/world.ts";

const world = createWorld([meadow, slope]);
const { center } = world.areas[1];
before(() => useGround(world.heightAt));
after(() => useGround(null));

/** モデルを読まずに、動きだけを持つキャラ。 */
function character(x, z) {
  const scene = new THREE.Group();
  for (const name of ["Head", "Tail"]) scene.add(Object.assign(new THREE.Object3D(), { name }));
  const animations = ["Idle", "Walk", "Run"].map((name) => new THREE.AnimationClip(name, 1, []));
  return new Character("ちいかわ", { scene, animations }, center.x + x, center.z + z);
}
const NORTH = { x: 0, z: -1 };
const SOUTH = { x: 0, z: 1 };
const STILL = { x: 0, z: 0 };
const gap = ({ position: { x, y, z } }) => y - groundAt(x, z);

function walk(c, direction, speed, seconds, each = () => {}) {
  for (let i = 0; i < seconds / TICK_SECONDS; i++) {
    c.update(TICK_SECONDS, direction, speed, [], world.bounds);
    each(c);
  }
  return c;
}

describe("坂を歩くキャラ", () => {
  it("歩いても走っても、足を地面に付けたまま急な坂を上り下りする", () => {
    for (const speed of [WALK_SPEED, RUN_SPEED * 1.3]) {
      for (const [z, direction] of [[6, NORTH], [-8, SOUTH]]) {
        const gaps = [];
        const c = walk(character(20, z), direction, speed, 5, (c) => gaps.push(Math.abs(gap(c))));
        assert.ok(Math.max(...gaps) < 1e-6, `${speed} ${z}: ${Math.max(...gaps)}`);
        assert.ok(c.grounded && Math.abs(c.position.z - center.z - z) > 3);
      }
    }
  });

  it("崖は上れず、手前で止まる", () => {
    const c = walk(character(0, 2), NORTH, RUN_SPEED, 4);
    assert.ok(c.position.y < 0.05 && c.position.z > center.z - 2.1, `${c.position.y} ${c.position.z - center.z}`);
  });

  it("跳びながらでも、崖は上れない", () => {
    const c = walk(character(0, 2), NORTH, RUN_SPEED, 6, (c) => c.jump());
    assert.ok(c.position.z > center.z - 2.2, `${c.position.z - center.z}`);
  });

  it("崖から足を出すと落ち、下に着いてまた跳べる", () => {
    let fell = false;
    const c = walk(character(0, -5), SOUTH, RUN_SPEED, 4, (c) => (fell ||= gap(c) > 1));
    assert.ok(fell && c.grounded && c.position.y < 0.05, `${c.position.y}`);
  });

  it("坂の上でも跳んで着地する", () => {
    const c = character(20, -1);
    c.jump();
    let highest = 0;
    walk(c, STILL, 0, 1, (c) => (highest = Math.max(highest, gap(c))));
    assert.ok(highest > 0.4 && Math.abs(gap(c)) < 1e-6, `${highest} ${gap(c)}`);
  });

  it("坂の下の高さで置き直されても、地面の上に立つ", () => {
    const c = character(0, 20);
    c.position.set(center.x, 0, center.z - 15);
    walk(c, STILL, 0, TICK_SECONDS);
    assert.ok(Math.abs(c.position.y - TOP) < 1e-6, `${c.position.y}`);
  });

  it("飛ぶ高さは足元の地面から数え、下りると地面に立つ", () => {
    const c = character(20, -1);
    const flight = new Flight();
    flight.start(c);
    const free = { obstacles: [], others: [], bounds: world.bounds };
    for (let i = 0; i < 90; i++) {
      walk(c, NORTH, 2, TICK_SECONDS);
      flight.update(TICK_SECONDS, { lift: true, allowed: true, ...free });
    }
    assert.ok(gap(c) > 1.5 && c.position.y > TOP, `${gap(c)}`);
    for (let i = 0; i < 600 && flight.flyer; i++) flight.update(TICK_SECONDS, { lift: false, allowed: true, ...free });
    assert.ok(!c.flying && Math.abs(gap(c)) < 1e-6, `${gap(c)}`);
  });
});

describe("平らな地面を歩くキャラ", () => {
  it("高さの計算を通しても、動きは通さないときと同じ", () => {
    const play = () => {
      const c = character(0, 0);
      c.position.set(0, 0, 0);
      const trail = [];
      for (let i = 0; i < 400; i++) {
        if (i === 100 || i === 130) c.jump();
        if (i === 250) c.tumble(1);
        c.update(TICK_SECONDS, { x: Math.sin(i / 50), z: Math.cos(i / 50) }, RUN_SPEED, [], world.bounds, i > 110);
        trail.push([c.position.x, c.position.y, c.position.z]);
      }
      return trail;
    };
    useGround(null);
    const plain = play();
    useGround(() => 0);
    const measured = play();
    useGround(world.heightAt);
    assert.deepEqual(measured, plain);
  });
});
