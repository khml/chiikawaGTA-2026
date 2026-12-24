import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { GARAGE } from "../src/features/garage.js";
import { distanceToLine, ROAD_WIDTH } from "../src/layout.ts";
import { LOOSE_KINDS, LOOSE_PLACES, LooseThings, looseIn, RAMP_PLACES, RAMP_RUN, SET_RADIUS } from "../src/loose.ts";
import { loadPhysics, Physics } from "../src/physics.ts";
import { missionSpots } from "../src/scenery.ts";
import { TICK_SECONDS } from "../src/ticks.ts";
import { RESTORE_SECONDS } from "../src/tuning.ts";
import { createWorld } from "../src/world.ts";

const BOUNDS = [{ minX: -20, maxX: 20, minZ: -20, maxZ: 20 }];
const FAR = { x: 100, z: 100 };
before(loadPhysics);

const put = (physics, kind, x = 0, z = 0, y) => {
  const { half, r } = LOOSE_KINDS[kind];
  return physics.addLoose(LOOSE_KINDS[kind], { x, y: y ?? (Array.isArray(half) ? half[1] : half ?? r), z });
};
const run = (physics, seconds, each = () => {}) => {
  for (let i = 0; i < seconds / TICK_SECONDS; i++) {
    each(i);
    physics.step();
  }
};
/** main.js と同じく、歩いた分から押し戻された所へ直しながら、+Z へ歩く。 */
function walk(physics, seconds, speed = 3, from = -1.5) {
  const me = { key: "me", x: 0, y: 0, z: from, r: 0.36, mass: 32 };
  for (let i = 0; i < seconds / TICK_SECONDS; i++) {
    me.z += speed * TICK_SECONDS;
    physics.movePeople([me]);
    physics.step();
    Object.assign(me, physics.heldBack("me"));
  }
  return me;
}

describe("人が押す物", () => {
  const pushed = (kind) => {
    const physics = new Physics(BOUNDS);
    const body = put(physics, kind);
    const me = walk(physics, 2);
    return { me, moved: body.translation().z };
  };

  it("何もない所では、押し戻されない", () => {
    const me = walk(new Physics(BOUNDS), 1);
    assert.ok(Math.abs(me.z - 1.5) < 0.06, `${me.z}`);
  });

  it("軽い物ほど遠くまで動く", () => {
    const [ball, crate, bale] = ["ball", "crate", "bale"].map((kind) => pushed(kind).moved);
    assert.ok(ball > crate && crate > bale + 0.5, `${[ball, crate, bale]}`);
    assert.ok(bale > 0.1, `${bale}`);
  });

  it("壁に挟まって動かない物は、少し押し続けると、またいで通れる", () => {
    const physics = new Physics(BOUNDS);
    physics.setWalls([{ minX: -1, maxX: 1, minZ: 0.75, maxZ: 0.8 }]);
    const barrel = put(physics, "barrel", 0, 0.3);
    const me = { key: "a", x: 0, y: 0, z: -1.2, r: 0.36, mass: 32 };
    const at = [];
    run(physics, 3, () => {
      if (at.length) Object.assign(me, physics.heldBack("a"));
      me.z += 2.4 * TICK_SECONDS;
      physics.movePeople([me]);
      at.push(me.z);
    });
    assert.ok(at[60] < 0.2, `すぐには通れない ${at[60]}`);
    assert.ok(me.z > 1.5, `${me.z}`);
    assert.ok(Math.abs(barrel.translation().z - 0.3) < 0.4);
  });

  it("立っている人は、ほかの人が物を押し付けてきても動かない", () => {
    const physics = new Physics(BOUNDS);
    put(physics, "ball", 0, -1);
    const still = { key: "still", x: 0, y: 0, z: 0, r: 0.36, mass: 32 };
    const pusher = { ...still, key: "pusher", z: -2.5 };
    let nearest = Infinity;
    run(physics, 2, (i) => {
      if (i) for (const c of [still, pusher]) Object.assign(c, physics.heldBack(c.key));
      pusher.z += 2.4 * TICK_SECONDS;
      physics.movePeople([still, pusher]);
      nearest = Math.min(nearest, still.z - pusher.z);
    });
    assert.ok(nearest < 1.45, `挟まれていない ${nearest}`);
    assert.deepEqual([still.x, still.z], [0, 0]);
  });

  it("重い物を押す間は、歩くのが遅くなる", () => {
    const [crate, bale] = ["crate", "bale"].map((kind) => pushed(kind).me.z);
    assert.ok(bale < crate - 0.5, `${[crate, bale]}`);
  });
});

describe("積んだ物", () => {
  const stacked = () => {
    const physics = new Physics(BOUNDS);
    const things = new LooseThings(physics, looseIn({ id: "meadow", center: { x: 0, z: 0 } }).filter(({ kind }) => kind === "crate")
      .map((p) => ({ ...p, x: p.x - 11, z: p.z + 9 })));
    return { physics, things };
  };
  const top = ({ list }) => Math.max(...list.map(({ body }) => body.translation().y));

  it("触らなければ、崩れない", () => {
    const { physics, things } = stacked();
    const before = top(things);
    run(physics, 5);
    assert.ok(Math.abs(top(things) - before) < 0.05);
  });

  it("車が突っ込むと崩れる", () => {
    const { physics, things } = stacked();
    run(physics, 1.5, (i) => physics.moveMovers([{ x: 0, z: -5 + i * 8 * TICK_SECONDS, r: 0.85 }]));
    run(physics, 2);
    assert.ok(top(things) < 1.1, `${top(things)}`);
  });

  it("散らかしたまま離れると、しばらくして元の山に戻る", () => {
    const { physics, things } = stacked();
    things.list[5].body.setTranslation({ x: 6, y: 0.4, z: 6 }, true);
    things.update(RESTORE_SECONDS, { x: 0, z: 0 });
    things.update(1, { x: 0, z: 0 });
    assert.equal(things.list[5].body.translation().x, 6);
    things.update(1, FAR);
    assert.ok(Math.abs(things.list[5].body.translation().x - things.list[5].home.x) < 1e-3);
    run(physics, 3);
    assert.ok(top(things) > 1.4);
  });

  it("囲いを越えた物は、元の場所へ消えずに、その場で内側へ跳ね返る", () => {
    const { things } = stacked();
    const [{ body }] = things.list;
    const edge = BOUNDS[0].maxX;
    body.setTranslation({ x: edge + 0.2, y: 0.4, z: 0 }, true);
    body.setLinvel({ x: 9, y: 0, z: 2 }, true);
    things.update(TICK_SECONDS, { x: 0, z: 0 });
    const [at, v] = [body.translation(), body.linvel()];
    assert.ok(at.x < edge && at.x > edge - 1, `${at.x}`);
    assert.ok(v.x < -1 && Math.abs(v.z - 2) < 1e-3, JSON.stringify(v));
  });

  it("地面の下へ落ちた物は、すぐに元の場所へ戻る", () => {
    const { things } = stacked();
    const [{ body, home }] = things.list;
    body.setTranslation({ x: 3, y: -2, z: 0 }, true);
    things.update(TICK_SECONDS, { x: 0, z: 0 });
    assert.ok(Math.abs(body.translation().x - home.x) < 1e-3);
  });
});

describe("町の壁", () => {
  it("車に押された物も、壁を抜けない", () => {
    const physics = new Physics(BOUNDS);
    physics.setWalls([{ minX: -5, maxX: 5, minZ: 3, maxZ: 4 }]);
    const ball = put(physics, "ball");
    run(physics, 1, (i) => physics.moveMovers([{ x: 0, z: Math.min(1.6, -4 + i * 11 * TICK_SECONDS), r: 0.85 }]));
    run(physics, 3);
    assert.ok(ball.translation().z < 3, `${ball.translation().z}`);
  });

  it("壊れて外れた物は、通り抜けられる", () => {
    const physics = new Physics(BOUNDS);
    const tree = { x: 0, z: 2, r: 1 };
    physics.setWalls([tree]);
    physics.setWalls([]);
    const ball = put(physics, "ball");
    ball.setLinvel({ x: 0, y: 0, z: 9 }, true);
    run(physics, 1);
    assert.ok(ball.translation().z > 2.5, `${ball.translation().z}`);
  });
});

const gapTo = (o, p) => ("r" in o ? Math.hypot(o.x - p.x, o.z - p.z) - o.r
  : Math.hypot(Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)));

describe("置き場所", () => {
  const { areas } = createWorld(Object.values(AREAS));
  for (const area of areas.filter(({ id }) => LOOSE_PLACES[id])) {
    for (const { set, x, z } of LOOSE_PLACES[area.id]) {
      it(`${area.name}の${set}は、道、建物、依頼の場所をふさがない`, () => {
        const p = { x: x + area.center.x, z: z + area.center.z };
        const reach = set === "ball" ? 0.4 : SET_RADIUS;
        const garage = area.id === "meadow" ? [GARAGE, ...GARAGE.solids].map((o) => ({ kind: "ガレージ", x: o.x, z: o.z, r: o.r ?? 2 })) : [];
        for (const o of [...area.obstacles, ...garage]) {
          const gap = gapTo(o, p);
          assert.ok(gap > reach, `${o.kind} まで ${gap}`);
        }
        for (const { points } of area.roads) assert.ok(distanceToLine(p, points) > ROAD_WIDTH / 2 + reach);
        for (const spot of missionSpots(area.missions)) assert.ok(Math.hypot(spot.x - p.x, spot.z - p.z) > reach + 0.8);
      });
    }
  }

  for (const area of areas.filter(({ id }) => RAMP_PLACES[id])) {
    it(`${area.name}の坂は、道の外にあり、助走と着地の場所が空いている`, () => {
      const loose = looseIn(area).map((thing) => ({ ...thing, r: 0.6 }));
      for (const { x, z, heading } of RAMP_PLACES[area.id]) {
        const center = { x: x + area.center.x, z: z + area.center.z };
        for (const { points } of area.roads) assert.ok(distanceToLine(center, points) > ROAD_WIDTH / 2 + 1);
        for (let d = -RAMP_RUN.length; d <= RAMP_RUN.length; d += 0.5) {
          const p = { x: center.x + Math.sin(heading) * d, z: center.z + Math.cos(heading) * d };
          for (const o of [...area.obstacles, ...loose]) assert.ok(gapTo(o, p) > RAMP_RUN.half, `${o.kind} まで ${gapTo(o, p)}`);
        }
      }
    });
  }

  it("どの物も、置き場所の中心の近くに収まる", () => {
    for (const { id } of areas.filter((a) => LOOSE_PLACES[a.id])) {
      for (const { x, z } of looseIn({ id, center: { x: 0, z: 0 } })) {
        assert.ok(LOOSE_PLACES[id].some((p) => Math.hypot(p.x - x, p.z - z) < SET_RADIUS));
      }
    }
  });
});
