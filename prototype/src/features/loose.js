// 押す、積む、崩すができる物。置き場所と重さは loose.js、動きは physics.js、形は props/loose.js。
import { BODY_RADIUS } from "../movement.js";
import { LooseThings, looseIn } from "../loose.js";
import { loadPhysics, Physics } from "../physics.js";
import { createLooseLooks } from "../props/loose.js";

const PERSON_MASS = 32;

export async function create(town) {
  await loadPhysics();
  const physics = new Physics(town.bounds);
  const things = new LooseThings(physics, town.areas.flatMap(looseIn));
  const look = createLooseLooks(town.scene);
  for (const thing of things.list) thing.object = look(thing.kind);
  const ground = town.areas.flatMap(({ obstacles }) => obstacles);
  let walls = ground;
  /** 遊びが建てる物は途中で増える。毎刻み並べ直すと重いので、数が変わったときだけにする。 */
  function wallsNow() {
    const { solids } = town;
    if (walls.length !== ground.length + solids.length) walls = [...ground, ...solids];
    return walls;
  }

  function show() {
    for (const { body, object } of things.list) {
      object.position.copy(body.translation());
      object.quaternion.copy(body.rotation());
    }
  }
  show();

  return {
    id: "loose",
    list: things.list,
    physics,
    /** 1刻みの計算にかかった時間（ミリ秒）。 */
    cost: 0,
    moving: things.list.map(({ object }) => object),
    step(dt, { indoors, paused }) {
      if (indoors || paused || !dt) return;
      const began = performance.now();
      const walkers = town.characters.filter((c) => !c.riding && c.object.visible);
      physics.setWalls(town.destruction.standing(wallsNow()));
      physics.movePeople(walkers.map((c) => ({ key: c.name, ...c.position, r: BODY_RADIUS, mass: PERSON_MASS })));
      physics.moveMovers([...town.cars.flatMap((car) => car.circles), ...town.movers()]);
      physics.step();
      for (const c of walkers) {
        const back = physics.heldBack(c.name);
        if (back) Object.assign(c.position, back);
      }
      things.update(dt, town.leader.position);
      show();
      this.cost = performance.now() - began;
    },
  };
}
