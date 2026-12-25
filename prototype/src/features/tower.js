// 展望台で遊ぶ。扉から昇り、上を歩き、望遠鏡でのぞき、ボタンかモモンガの滑空で降りる。決まりは areas/meadow/tower.ts。
import * as THREE from "three";
import { around, creekCircles, DECK_HEIGHT, doorOf, doorSpots, FACE, startGlide, stepGlide } from "../areas/meadow/tower.ts";
import { landingSpot } from "../flying.ts";
import { jumpSpeedFor, talentOf } from "../talents.ts";
import { JUMP_SPEED } from "../character.js";
import { createLookout } from "./lookout.js";

export function create(town) {
  const meadow = town.world.areas.find((area) => area.outskirts);
  if (!meadow) return { id: "tower" };
  const center = meadow.outskirts.reserved.tower;
  const { view } = town;
  const creek = creekCircles(meadow.outskirts.creek);

  /** 遠くから見ると線はほとんど見えないので、上では輪郭線を省いて描く回数を減らす。 */
  function ink() {
    const lines = [];
    const { detail } = town.views[town.world.areas.indexOf(meadow)];
    detail.traverse((o) => {
      if (!o.isMesh || o.material.side !== THREE.BackSide || !o.visible || o.parent.userData.tower) return;
      lines.push(o);
    });
    return lines;
  }

  function glide(repeated) {
    const { leader } = town;
    if (repeated || !leader.grounded) return;
    // 向かう先は画面の奥。視点を回すと曲がれる
    deck.up.away = { who: leader, step: stepGliding, ...startGlide(leader.position, leader.position.y, view.yaw + Math.PI) };
    view.distance = 6;
    town.say("視点を回すと、向きが変わるよ");
  }

  const jump = () => town.leader.jump(jumpSpeedFor(talentOf(town.leader.name), town.shop.effect.jumpSpeed ?? JUMP_SPEED));

  const deck = createLookout(town, {
    center, height: DECK_HEIGHT, face: FACE, door: doorOf(center), exits: () => doorSpots(center), ink,
    words: { climb: "展望台にのぼる", down: "展望台を降りる", arrived: "展望台にのぼったよ" },
    role: {
      action: () => (talentOf(town.leader.name).glide ? { label: "滑空する", use: glide } : { label: "ジャンプ", use: jump }),
      busy: () => (deck.up.away ? { label: "すぐに着地する", use: () => (deck.up.away.hurried = true) } : null),
    },
  });

  /** 物、水、車、人をよけて降りられる所。taken は、先に降りた仲間の分。 */
  const landing = (from, taken = []) => landingSpot(from, {
    obstacles: [...town.obstacles(), ...creek, ...town.cars.flatMap((car) => car.circles), ...town.movers(), ...taken],
    // 空から降りるので、途中の壁は数えない
    walls: [], bounds: town.bounds, fallback: doorOf(center),
  });

  function land() {
    const { who, x, z, heading } = deck.up.away;
    deck.leave();
    deck.settleAt(who, { x, z }, 0);
    const taken = [{ x, z, r: 0.45 }];
    for (const c of town.characters) {
      if (c === who) continue;
      const spot = landing(around({ x, z }, heading + Math.PI + (taken.length - 2) * 0.9, 1), taken);
      deck.settleAt(c, spot, 0);
      c.object.rotation.y = heading;
      taken.push({ ...spot, r: 0.45 });
    }
    town.crew.strolls.forEach((stroll) => stroll.stop());
    town.around.visit(who.position);
    town.say("ふんわり着いたよ");
  }

  function stepGliding(dt) {
    const state = deck.up.away;
    stepGlide(state, dt, {
      heading: view.yaw + Math.PI, center, limit: meadow.half - 5, landing,
    });
    const { who } = state;
    // 地面の高さごと動かすと、落ちる計算に引かれず、塔の下の物にも押されない
    deck.settleAt(who, state, state.height);
    who.object.rotation.set(0.4, state.heading, 0);
    if (state.done) land();
  }

  // 展開すると、読むたびに変わる値が作ったときの値に固まる
  return Object.defineProperties({ id: "tower" }, {
    ...Object.getOwnPropertyDescriptors(deck),
    gliding: { get: () => deck.up?.away ?? null },
  });
}

/** 天気が霧を、置き物の遊びがキャラクターの地面を決めるので、展望台の仕上げはその後に並べる。 */
export function createSettle(town) {
  return { id: "tower-settle", step: (dt, now) => town.features.get("tower").settle?.(dt, now) };
}
