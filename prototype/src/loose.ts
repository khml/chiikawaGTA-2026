// 押す、積む、崩すができる物の、種類と置き場所。町の当たり判定には入れず、physics.ts が動かす。
import { RESERVED as MOUNTAIN } from "./areas/mountain/reserved.ts";
import { groundAt } from "./terrain.ts";
import type { RigidBody } from "@dimforge/rapier3d-compat";
import type { Object3D } from "three";
import type { Point } from "./movement.ts";
import type { LooseShape, Physics, Ramp } from "./physics.ts";
import { RESTORE_DISTANCE, RESTORE_SECONDS } from "./tuning.ts";

type LooseKind = "crate" | "bale" | "barrel" | "ball";
type LooseSet = "crates" | "bales" | "barrels" | "ball";
interface Place extends Point { set: LooseSet; turn?: number }
/** 物1つの、元の置き場所。 */
interface Home extends Point { kind: LooseKind; y: number; turn: number }
interface AreaSpot { id: string; center: Point }

/** 重さは kg。箱は1人で押せ、わらの束は重くてゆっくり、ビーチボールは軽くてよく跳ねる。 */
export const LOOSE_KINDS: Record<LooseKind, LooseShape> = {
  crate: { shape: "box", half: [0.3, 0.3, 0.3], mass: 9 },
  bale: { shape: "box", half: [0.55, 0.32, 0.35], mass: 22, friction: 0.55 },
  barrel: { shape: "barrel", r: 0.3, half: 0.38, mass: 16 },
  ball: { shape: "ball", r: 0.38, mass: 0.6, bounce: 0.75, drag: 0.35, friction: 0.5 },
};

const heightOf = (kind: LooseShape) => (kind.shape === "ball" ? kind.r : kind.shape === "box" ? kind.half[1] : kind.half);
// 積む物は少し浮かせる。重なって始まると、はじけ飛ぶ
const GAP = 0.004;

/** 下から rows の数ずつ並べて積む。 */
const pile = (kind: LooseKind, rows: number[], pitch: number) => rows.flatMap((count, level) => Array.from({ length: count }, (_, i) => ({
  kind, x: (i - (count - 1) / 2) * pitch, z: 0, y: heightOf(LOOSE_KINDS[kind]) * (2 * level + 1) + GAP * (level + 1),
})));
const row = (kind: LooseKind, count: number, pitch: number) => pile(kind, [count], pitch);

/** 積み方。中心から見た位置で並べる。 */
const SETS = {
  crates: pile("crate", [3, 2, 1], 0.64),
  bales: pile("bale", [2, 1], 1.16),
  barrels: row("barrel", 3, 0.75),
  ball: row("ball", 1, 1),
};

/** エリアの中心から見た置き場所。道、建物、依頼の場所を避ける（loose.test.js が確かめる）。 */
export const LOOSE_PLACES: Record<string, Place[]> = {
  meadow: [{ set: "ball", x: -1, z: 0.5 }, { set: "crates", x: 11, z: -9, turn: 0.5 }, { set: "bales", x: 3.5, z: 25.5 }],
  beach: [{ set: "ball", x: -9, z: -0.5 }, { set: "barrels", x: 19, z: -19.5, turn: 0.4 }],
  festival: [{ set: "crates", x: 21, z: -17, turn: 2.4 }, { set: "barrels", x: -19.5, z: -19.5, turn: 0.8 }],
  field: [{ set: "bales", x: 11, z: 22, turn: 0.3 }, { set: "crates", x: -22, z: 14.5, turn: 1.9 }],
  forest: [{ set: "bales", x: -13.5, z: 22.5 }, { set: "barrels", x: 17, z: -22 }],
};

/** 車で跳べる坂。x と z は坂の真ん中で、heading の向きへ上る。 */
export const RAMP = { width: 2.6, length: 2.8, height: 0.75 };
// 山の台は、空けてある丸い場所に収まる大きさ。下り坂にあるので、高くすると車が宙で回って着地できない。
// 向きは、途中を通るそりのコースの下る向き
const SLED_RAMP = { width: 1.9, length: 2.2, height: 0.45 };
const SLED_RAMP_HEADINGS = [0, 0.42, -0.46];
export const RAMP_PLACES: Record<string, (Point & { heading: number; width?: number; length?: number; height?: number })[]> = {
  mountain: MOUNTAIN.sledJumps.map(({ x, z }, i) => ({ x, z, heading: SLED_RAMP_HEADINGS[i], ...SLED_RAMP })),
  beach: [{ x: -4.5, z: -1, heading: (Math.PI * 3) / 4 }],
  festival: [{ x: -4, z: 13, heading: Math.PI / 4 }],
  field: [{ x: -23.5, z: -7, heading: 0 }, { x: 24, z: -4.5, heading: 0 }],
};
/** 坂の真ん中から前後に、助走と着地のために空けておく長さと、その帯の幅の半分。 */
export const RAMP_RUN = { length: 8, half: 1.25 };

/** エリアに置く坂を、世界の座標で返す。x と z は、上り口の真ん中になる。 */
export const rampsIn = ({ id, center }: AreaSpot): Ramp[] => (RAMP_PLACES[id] ?? []).map(({ x, z, heading, ...size }) => {
  const ramp = { ...RAMP, ...size };
  return { ...ramp, heading, x: center.x + x - (Math.sin(heading) * ramp.length) / 2, z: center.z + z - (Math.cos(heading) * ramp.length) / 2 };
});

/** 坂の上なら、その場所の高さ。外は0。 */
export function rampHeight(ramps: Ramp[], p: Point) {
  for (const { x, z, heading, width, length, height } of ramps) {
    const [dx, dz, sin, cos] = [p.x - x, p.z - z, Math.sin(heading), Math.cos(heading)];
    const along = dx * sin + dz * cos;
    if (along > 0 && along < length && Math.abs(dx * cos - dz * sin) < width / 2) return (height * along) / length;
  }
  return 0;
}

/** いちばん遠い物でも、置き場所の中心からこの距離に収まる。 */
export const SET_RADIUS = 1.5;

/** エリアに置く物を、世界の座標で返す。 */
export function looseIn({ id, center }: AreaSpot): Home[] {
  return (LOOSE_PLACES[id] ?? []).flatMap(({ set, x, z, turn = 0 }) => SETS[set].map((item) => ({
    kind: item.kind, y: groundAt(center.x + x, center.z + z) + item.y, turn,
    x: center.x + x + item.x * Math.cos(turn) + item.z * Math.sin(turn),
    z: center.z + z - item.x * Math.sin(turn) + item.z * Math.cos(turn),
  })));
}

const STILL = { x: 0, y: 0, z: 0 };
const MOVED = 0.3;
// 囲いに当たって戻るときに残る速さの割合。0にすると、茂みの中で止まって見えなくなる
const FENCE_BOUNCE = 0.4;
// 囲いから離しておく長さ。いちばん大きい物でも、茂みからはみ出して見える
const FENCE_GAP = 0.6;

/** 物の並びと、散らかった物を元の場所へ戻す決まり。 */
export class LooseThings {
  physics: Physics;
  /** at は、物の中心の今の位置。away は、元の場所を離れてからの秒数。object は、画面があるときの見た目。 */
  list: { home: Home; kind: LooseKind; body: RigidBody; at: { x: number; y: number; z: number }; away: number; object?: Object3D }[];

  constructor(physics: Physics, places: Home[]) {
    this.physics = physics;
    this.list = places.map((home) => {
      const body = physics.addLoose(LOOSE_KINDS[home.kind], home);
      return { home, kind: home.kind, body, at: body.translation(), away: 0 };
    });
  }

  /**
   * player が離れていて、しばらくたった物を戻す。
   * 囲いを越えた物は、その場で跳ね返す。元の場所へ戻すと、目の前で急に消えて見える。地面の下へ落ちた物だけは、すぐに戻す。
   */
  update(dt: number, player: Point) {
    for (const thing of this.list) {
      if (!thing.body.isSleeping()) {
        this.physics.keepInside(thing.body, FENCE_GAP, FENCE_BOUNCE);
        thing.at = thing.body.translation();
      }
      const { home, at } = thing;
      if (!this.physics.isInside(at)) {
        this.putBack(thing);
        continue;
      }
      const moved = Math.hypot(at.x - home.x, at.y - home.y, at.z - home.z) > MOVED;
      thing.away = moved ? thing.away + dt : 0;
      const seen = [at, home].some((p) => Math.hypot(p.x - player.x, p.z - player.z) < RESTORE_DISTANCE);
      if (thing.away > RESTORE_SECONDS && !seen) this.putBack(thing);
    }
  }

  putBack(thing: LooseThings["list"][number]) {
    const { x, y, z, turn } = thing.home;
    thing.away = 0;
    thing.at = { x, y, z };
    thing.body.setTranslation({ x, y, z }, true);
    thing.body.setRotation({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) }, true);
    thing.body.setLinvel(STILL, true);
    thing.body.setAngvel(STILL, true);
  }
}
