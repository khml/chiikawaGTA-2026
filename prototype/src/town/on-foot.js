// 歩く、泳ぐ、飛ぶ。操作中のキャラ、付いてくる仲間、好きに過ごす仲間を動かす。
import { DODGE_JUMP, RUN_SPEED, WALK_SPEED } from "../character.js";
import { flightWalls, FLY_SPEED, overhead } from "../flying.ts";
import { followDirection, followSlots } from "../follow.js";
import { inputDirection } from "../movement.ts";
import { chooseOrder, circleOf } from "../party.ts";
import { createPropeller } from "../props/propeller.js";
import { openWater } from "../sea.ts";
import { groundAt } from "../terrain.ts";
import { runSpeedFor, talentOf } from "../talents.ts";
import { passable, threatsTo } from "../villagers.ts";
import { Dash, paceOf, trail } from "../walk-feel.ts";

/**
 * @param {{
 *   crew: import("./crew.js").Crew, around: import("./surroundings.ts").Surroundings, screens: import("./screens.ts").Screens,
 *   features: import("../features.ts").Features, flight: import("../flying.ts").Flight, shop: import("../shop.ts").Shop,
 *   view: import("./build.js").View, held: any, canFly: () => boolean, trailing: import("../walk-feel.ts").Trailing,
 * }} parts
 */
export function createWalking({ crew, around, screens, features, flight, shop, view, held, canFly, trailing }) {
  const { characters, bounds } = crew;
  const { sea, world } = around;
  const propellers = characters.map((c) => createPropeller(c.head, c.headFromModel));
  let order;
  const dash = new Dash();
  // 前の刻みで、望んだ速さに対してどれだけ進めたか。壁に向かって走り続けても、速くしないため
  let progress = 1;

  function stepOnFoot(dt, input = held) {
    const boost = shop.effect.speed;
    const { leader, companions } = crew;
    const run = runSpeedFor(talentOf(leader.name), RUN_SPEED);
    const pace = input.stick ? paceOf(input.stick, WALK_SPEED, run) : input.run ? run : WALK_SPEED;
    const onLand = !(leader === flight.flyer || leader.swimming || leader.riding);
    const way = inputDirection(input, view.yaw);
    const rush = dash.update(dt, onLand && pace === run, way, progress);
    if (input.stick && onLand && trailing.on) trail(view, way, dt);
    const from = { x: leader.position.x, z: leader.position.z };
    const others = [...crew.carCircles, ...around.movers()];
    const aloft = leader === flight.flyer;
    const solid = [...around.wallsFor(leader), ...others];
    const behind = followSlots(leader, solid, bounds);
    const slots = (crew.together && features.get("field-play")?.gather(companions, behind)) || behind;
    if (crew.together) order = chooseOrder(companions.map((f) => f.position), slots, order);
    const slotOf = new Map(companions.map((f, i) => [f, slots[order[i]]]));
    for (const character of [leader, ...companions]) {
      // 舟は町の範囲の外も通るので、乗っている子に歩ける範囲を当てると岸へ引き戻される
      if (character.riding) continue;
      const flown = aloft && character === leader;
      const talent = talentOf(character.name);
      const glide = character === leader && !flown && Boolean(talent.glide && (input.jump || input.brake));
      const { direction, speed } = character === leader
        ? {
          direction: flown && flight.sliding ? inputDirection({}, view.yaw) : way,
          speed: flown ? FLY_SPEED : pace * rush * boost,
        }
        : followDirection(character, slotOf.get(character), leader.speed / boost);
      // 操作中のキャラは仲間に道をふさがれないよう、仲間の側だけがよける
      const crowd = character === leader ? [] : crew.othersOf(character).filter((c) => !overhead(c)).map(circleOf);
      const walls = flown ? flightWalls(around.obstaclesNear(character, character.position)) : character === leader ? solid : [...around.wallsFor(character), ...others];
      character.update(dt, direction, character === leader ? speed : speed * boost, [...crowd, ...walls], bounds, glide);
    }
    progress = leader.speed > 0 ? Math.hypot(leader.position.x - from.x, leader.position.z - from.z) / (leader.speed * dt) : 1;
    const { x, y, z } = leader.position;
    // 跳ぶ間は景色を揺らさず半分だけ追い、飛ぶ間は画面の上に切れないよう全部追う
    const ground = groundAt(x, z);
    return { focus: { x, y: (aloft ? y : ground + (y - ground) * 0.5) + 0.75, z }, distance: view.distance };
  }

  /** 呼ばれていない仲間は、それぞれ好きに過ごす。 */
  function stepStrolling(dt) {
    if (crew.together) return;
    // 舞台から降ろした子は、客席の前を歩き回らせない
    if (screens.concert.active) return;
    const parked = crew.parked.flatMap((car) => car.circles);
    const canWalk = (from, to) => features.mayRest(to) && world.canWalk(from, to, [...openWater(around.obstacles(), "wade"), ...parked]);
    characters.forEach((character, i) => {
      if (i === crew.active || character.riding || !character.object.visible) return;
      // 沖や小島に置き去りにせず、浅い所まで泳いで戻らせる
      const { direction, run, hop, speed } = features.drive(character) ?? (sea.isLeftBehind(character.position, crew.leader.position)
        ? { direction: sea.homeward(character.position) } : crew.strolls[i].update(dt, character.position, canWalk, (p) => features.mayRest(p)));
      // 壁のように車を止めると運転の邪魔になるので、住人と同じく跳び上がって下を通す
      const threats = threatsTo(character.position, [crew.driving?.state, ...crew.pushedCars]);
      if (threats.length) character.jump(DODGE_JUMP);
      else if (hop) character.jump();
      // よけている車は、下を通す
      const solid = [...around.wallsFor(character, "wade"), ...passable([...parked, ...around.movers()], threats),
        ...characters.filter((c) => c !== character && !c.riding && !overhead(c)).map(circleOf)];
      character.update(dt, direction, speed ?? (run ? RUN_SPEED : WALK_SPEED), solid, bounds);
    });
  }

  /** 移動のあとに呼ぶ。飛んでいるキャラの高さは、ここで上書きする。 */
  function stepFlight(dt) {
    flight.update(dt, { lift: held.brake || held.jump, allowed: Boolean(flight.flyer) && canFly(), ...(flight.flyer && crew.flightWorld()) });
    propellers.forEach((propeller, i) => propeller.show(characters[i].flying, dt));
  }

  return { stepOnFoot, stepStrolling, stepFlight };
}
