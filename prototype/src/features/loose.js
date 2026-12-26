// 物理エンジンで動く物と、車の傾きと横転。置き場所と重さは loose.js、動きは physics.ts と car-body.ts、形は props/loose.js。
import { CarBody } from "../car-body.ts";
import { Herd } from "../herd.js";
import { LooseThings, looseIn, rampHeight, rampsIn } from "../loose.ts";
import { DEBRIS_LIMITS } from "../props/debris.js";
import { ChipPool, createWreckage } from "../wreckage.js";
import { BODY_RADIUS } from "../movement.ts";
import { loadPhysics, Physics } from "../physics.ts";
import { BRIDGE_TERRAIN } from "../river.ts";
import { TICK_SECONDS } from "../ticks.ts";
import { createLooseLooks, placeRamp } from "../props/loose.js";

const PERSON_MASS = 32;
// 物に押し返されてこれだけずれたら、車を止める。これより小さいずれは、次の刻みで追いつく
const BLOCKED_METERS = 0.02;
const BLOCKED_KEEP = 0.85; // 60分の1秒あたり
// これより弱い当たりでは、車体を揺らさない
const JOLT_FROM = 1.5;
// 当たりがこれだけ途切れたら、次は別の当たりとして揺らす
const JOLT_APART_SECONDS = 0.3;
const RIGHT_REACH = 2.2;
// 小さな物なので、これより遠いと見分けられない
const SEEN_METERS = 32;
const RIGHT_LABEL = "車を起こす";

export async function create(town) {
  await loadPhysics();
  const physics = new Physics(town.bounds);
  const things = new LooseThings(physics, town.areas.flatMap(looseIn));
  const look = createLooseLooks(town.scene);
  for (const thing of things.list) thing.object = look(thing.kind);
  const herd = new Herd(things.list.map(({ object }) => object));
  town.scene.add(herd.object);
  town.propBreak.toss = createWreckage(physics);
  town.debris.moveWith("chunk", new ChipPool(physics, DEBRIS_LIMITS.chunk));
  for (const area of town.areas) if (area.heightAt) physics.addTerrain(area);
  if (town.world.river) physics.addTerrain(BRIDGE_TERRAIN);
  const ramps = town.areas.flatMap(rampsIn);
  for (const ramp of ramps) {
    physics.addRamp(ramp);
    placeRamp(town.scene, ramp);
  }
  const ground = town.areas.flatMap(({ obstacles }) => obstacles);
  let walls = ground;
  /** 遊びが建てる物は途中で増える。毎刻み並べ直すと重いので、数が変わったときだけにする。 */
  function wallsNow() {
    const { solids } = town;
    if (walls.length !== ground.length + solids.length) walls = [...ground, ...solids];
    return walls;
  }

  const bodies = new Map();
  /** 借りた町の車は途中で加わり、返すと外れる。 */
  function matchCars() {
    for (const car of town.cars) if (!bodies.has(car)) bodies.set(car, new CarBody(physics, car.state));
    for (const [car, body] of bodies) {
      if (town.cars.includes(car)) continue;
      body.remove();
      bodies.delete(car);
      car.tumbling = false;
      car.shift.set(0, 0, 0);
      car.tilt.identity();
    }
  }

  /** いま続いている当たりで、もう揺らした強さと、そのあとの時間。 */
  const jolted = { speed: 0, since: Infinity, car: null };

  /** こすれて数コマ続く当たりを毎コマ足すと、軽く触れただけで横転するので、強くなった分だけを返す。 */
  function freshPart(car, speed) {
    if (jolted.car !== car || jolted.since > JOLT_APART_SECONDS) Object.assign(jolted, { car, speed: 0 });
    const fresh = speed - jolted.speed;
    jolted.since = 0;
    jolted.speed = Math.max(jolted.speed, speed);
    return Math.max(0, fresh);
  }

  function joltCars(dt) {
    const { driving } = town;
    jolted.since += dt;
    if (!driving) return;
    for (const { target, impact, direction, broke } of driving.state.hits ?? []) {
      if (broke || impact < JOLT_FROM) continue;
      // 大通りの速さのまま反動にすると、柱に当たるたびに横転して、転がる車体が柱にめり込む
      const speed = freshPart(driving, impact / driving.overspeed);
      if (!speed) continue;
      // 町の車は種類を持たないので、いつもの車の重さにする。壁に当たった反動も、同じ式で自分の重さだけが効く
      const ratio = driving.traits.weight / (target.owner?.traits?.weight ?? 1);
      bodies.get(driving).jolt(direction, speed / ratio);
      bodies.get(target.owner)?.jolt({ x: -direction.x, z: -direction.z }, speed * ratio);
    }
  }

  /** 物理が決めた姿を、車へ返す。 */
  function takePose(car, body, dt) {
    const { x, z, heading, shift, tilt } = body.pose;
    if (body.tumbling) Object.assign(car.state, { x, z, heading, speed: 0 });
    else if (Math.hypot(x - car.state.x, z - car.state.z) > BLOCKED_METERS) {
      Object.assign(car.state, { x, z, speed: car.state.speed * BLOCKED_KEEP ** (dt / TICK_SECONDS) });
    }
    car.tumbling = body.tumbling;
    Object.assign(car.shift, shift);
    car.tilt.copy(tilt);
    car.place();
  }

  function show() {
    for (const { body, object, at } of things.list) {
      if (!body.isSleeping()) {
        object.position.copy(at);
        object.quaternion.copy(body.rotation());
      }
      const { x, z } = town.leader.position;
      object.visible = Math.hypot(object.position.x - x, object.position.z - z) < SEEN_METERS;
    }
  }
  show();

  const drivenBody = () => (town.driving ? bodies.get(town.driving) : null);
  const liftUp = (body) => ({ label: RIGHT_LABEL, use: () => body.right() });

  return {
    id: "loose",
    list: things.list,
    physics,
    bodies,
    ramps,
    /** 1刻みの計算にかかった時間（ミリ秒）。 */
    cost: 0,
    herd,
    moving: things.list.map(({ object }) => object),
    get busy() {
      const body = drivenBody();
      return body?.stuck ? liftUp(body) : null;
    },
    /** 降りている間に、倒れたままの車のそばで起こせる。 */
    target({ x, z, indoors }) {
      if (indoors) return null;
      const near = [...bodies].filter(([, body]) => body.stuck)
        .map(([car, body]) => ({ gap: Math.max(0, car.distanceTo({ x, z })), ...liftUp(body) }))
        .filter(({ gap }) => gap < RIGHT_REACH);
      return near.sort((a, b) => a.gap - b.gap)[0] ?? null;
    },
    step(dt, { indoors, paused }) {
      if (indoors || paused || !dt) return;
      const began = performance.now();
      physics.seconds = dt;
      const walkers = town.characters.filter((c) => !c.riding && c.object.visible);
      physics.setWalls(town.destruction.standing(wallsNow()));
      physics.movePeople(walkers.map((c) => ({ key: c.name, ...c.position, r: BODY_RADIUS, mass: PERSON_MASS })));
      physics.moveMovers(town.movers());
      matchCars();
      joltCars(dt);
      physics.step((part, first) => {
        for (const [car, body] of bodies) first ? body.follow(car.state, dt, part) : body.keepOn(part);
      });
      for (const [car, body] of bodies) {
        if (body.resting) continue;
        body.settle(dt);
        takePose(car, body, dt);
      }
      // 乗った人は先に動かしてあるので、車の姿が決まってから座り直さないと、1コマ遅れて見える
      const { driving } = town;
      town.seated.forEach((c, i) => c.ride(0, driving.seat(i), driving.state.heading, driving.tilt));
      for (const c of walkers) {
        const back = physics.heldBack(c.name);
        if (back) Object.assign(c.position, back);
        c.ground = rampHeight(ramps, c.position);
      }
      things.update(dt, town.leader.position);
      show();
      this.cost = performance.now() - began;
    },
  };
}
