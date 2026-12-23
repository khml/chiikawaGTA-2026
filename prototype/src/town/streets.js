// 操作していない車と住人、車の貸し借りと傷み、壊れた物。買い物やお手伝いの間は、まとめて止まる。
import { createDamageSounds } from "../impact-sounds.ts";
import { sightOf } from "../sight.ts";
import { poseOf, slide } from "../shove.ts";

/**
 * @param {{
 *   crew: import("./crew.js").Crew, around: import("./surroundings.js").Surroundings, spare: import("../car.js").Car,
 *   lending: import("../borrow.ts").Lending, borrowView: import("../borrow-view.js").BorrowView,
 *   destruction: import("../destruction.ts").Destruction, debris: import("../props/debris.js").Debris,
 *   plantBreak: import("../props/plant-break.js").PlantBreak, propBreak: import("../props/prop-break.js").PropBreak,
 *   damageLooks: import("../props/car-damage.js").DamageLook[], shop: import("../shop.ts").Shop,
 *   clock: import("../daytime.ts").DayClock, camera: any, listener: import("../sounds.ts").Listener,
 * }} parts damageLooks は cars と同じ順で、最後が spare の分
 */
export function createStreets({ crew, around, spare, lending, borrowView, destruction, debris, plantBreak, propBreak, damageLooks, shop, clock, camera, listener }) {
  const { cars, bounds } = crew;
  const hearDamage = createDamageSounds((name, at) => listener.emit(name, { at }));

  function stepShoved(dt) {
    const owners = [...crew.parked, ...around.near.flatMap(({ traffic }) => traffic.cars)];
    if (!owners.some((owner) => poseOf(owner).push)) return;
    slide(owners, dt, [...around.obstacles(), ...(crew.driving?.circles ?? [])], bounds);
    crew.parked.forEach((car) => car.place());
  }

  function stepTraffic(dt) {
    const { board } = around;
    // 代わった車の住人は車道を歩くことがあるので、町の車に避けさせる
    const people = [...crew.walkers, ...lending.circles, ...around.features.vehicles];
    const { position } = crew.leader;
    const town = { walls: around.obstacles(), bounds, debris, seen: sightOf(camera), scary: board.play?.foes ?? [], quiet: board.active ? board.mission.clears : undefined };
    for (const view of around.near) view.update(dt, people, cars, position, crew.driving ? null : position, town);
  }

  function stepLending(dt) {
    const { position } = crew.leader;
    const { driving } = crew;
    lending.update(dt, { player: driving?.state ?? position, driving: driving === spare, visitor: driving ? null : position, seen: sightOf(camera), vehicles: around.features.vehicles });
    borrowView.update(dt, lending.loan, clock.night);
  }

  function stepDestruction(dt) {
    if (!destruction.hasBroken) return;
    destruction.update(dt, crew.leader.position, [...crew.walkers, ...crew.carCircles,
      ...around.views.flatMap(({ traffic, villagers }) => [...traffic.circles, ...villagers.passingCircles]), ...lending.circles]);
  }

  function stepDamage(dt) {
    cars.forEach((car, i) => {
      car.damage.update(dt);
      hearDamage(car.damage, car.state);
      damageLooks[i].update(dt, car.damage, car, debris, crew.leader.position);
    });
    // 町の車は見えない所へ移すときにも直るので、直った音は鳴らさない
    for (const { traffic } of around.near) for (const car of traffic.cars) hearDamage(car.damage, car, false);
  }

  return function stepStreets(dt) {
    stepShoved(dt);
    stepTraffic(dt);
    stepLending(dt);
    shop.update(dt);
    stepDestruction(dt);
    stepDamage(dt);
    plantBreak.update(dt);
    propBreak.update(dt);
    debris.update(dt);
  };
}
