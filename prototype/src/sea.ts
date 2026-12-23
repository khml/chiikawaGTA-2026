// 描画に依存しない、海の決まり。どこまで入れるか、どれだけ沈むか、浮き輪をだれが着けているか。
import { halfOf } from "./layout.js";

import type { Obstacle, Point } from "./movement.ts";

export type Reach = "wade" | "swim";
/** 海のあるエリアの、海の形。islet は小島で、なくてもよい。座標はエリアの中心が原点。 */
interface SeaShape {
  shoreAt(x: number): number;
  pier: { x: number; half: number; to: number };
  rental: Point;
  islet?: Point & { rx: number; rz: number };
}
interface Coast { center: Point; half?: number; sea?: SeaShape }
export type Sea = ReturnType<typeof createSea>;

/** 波打ち際から、歩いて入れる所まで。 */
export const WADE_WIDTH = 3;
const WADE_DEPTH = 0.14;
// 浅い所の終わりから、足が着かなくなるまで
const DROP_WIDTH = 0.8;
export const SWIM_DEPTH = 0.5;
// ここより沈んだら泳ぐ
export const SWIM_FROM = 0.3;
const RENTAL_REACH = 1.3;
const PIER_CLEARANCE = 1.1;

/** 当たり判定の water の印。壁を消さずに印で通すのは、車や住人には今までどおり壁として見せるため。 */
const OPEN_TO: Record<Reach, string[]> = { wade: ["shore"], swim: ["shore", "deep"] };

/** reach は "wade"（浅い所まで）か "swim"（ロープまで）。渡さなければ波打ち際で止まる。 */
export const openWater = (obstacles: Obstacle[], reach?: Reach | null) => obstacles.filter(({ water }) => !water || !OPEN_TO[reach].includes(water));

// 小島のまわりは、浜より急に深くなる
const ISLET_WADE = 0.5;

/** 海のあるエリアがなければ、どこも陸として答える。 */
export function createSea(areas: Coast[]) {
  const area = areas.find(({ sea }) => sea);
  const { shoreAt, pier, rental, islet } = area?.sea ?? ({} as SeaShape);
  const local = ({ x, z }: Point) => ({ x: x - area.center.x, z: z - area.center.z });
  const contains = (p: Point) => Boolean(area) && Math.abs(p.x - area.center.x) <= halfOf(area) && Math.abs(p.z - area.center.z) <= halfOf(area);

  /** 小島の波打ち際からの距離。島の上は負。 */
  function offIslet({ x, z }: Point) {
    if (!islet) return Infinity;
    const [dx, dz] = [x - islet.x, z - islet.z];
    const scale = Math.hypot(dx / islet.rx, dz / islet.rz);
    return scale === 0 ? -islet.rz : Math.hypot(dx, dz) * (1 - 1 / scale);
  }
  const deepen = (out: number, wade: number) => (out <= 0 ? 0 : out <= wade ? (WADE_DEPTH * out) / wade
    : WADE_DEPTH + (SWIM_DEPTH - WADE_DEPTH) * Math.min(1, (out - wade) / DROP_WIDTH));

  function depthAt(p: Point) {
    if (!contains(p)) return 0;
    const { x, z } = local(p);
    if (Math.abs(x - pier.x) <= pier.half + 0.2 && z <= pier.to) return 0;
    return Math.min(deepen(z - shoreAt(x), WADE_WIDTH), deepen(offIslet({ x, z }), ISLET_WADE));
  }
  const isOffshore = (p: Point) => depthAt(p) > WADE_DEPTH;
  const onIslet = (p: Point) => contains(p) && offIslet(local(p)) <= ISLET_WADE;

  return {
    contains, depthAt, isOffshore, onIslet,
    /** 沖にいる間は、浅い所までのキャラにも壁を当てない。当てると、解散したとたんに押し飛ばされる。 */
    reachOf: (p: Point, wants?: Reach): Reach | undefined => (isOffshore(p) ? "swim" : wants),
    /** 呼ばれていない仲間が、浜へ戻るところか。小島では、操作中のキャラ（leader）がいる間だけ一緒に過ごす。 */
    isLeftBehind: (p: Point, leader: Point) => isOffshore(p) || (onIslet(p) && !onIslet(leader)),
    /** 沖から浜へ戻る向き。桟橋の下へは入れないので、正面に来たら先に横へよける。 */
    homeward(p: Point): Point {
      const aside = local(p).x - pier.x;
      const blocked = Math.abs(aside) < pier.half + PIER_CLEARANCE;
      const sideways = blocked ? (aside < 0 ? -1 : 1) : 0;
      const north = blocked && local(p).z > pier.to - 0.5 ? 0 : -1;
      const length = Math.hypot(sideways, north);
      return { x: sideways / length, z: north / length };
    },
    /** 浮き輪を借りる所までの近さ。遠ければ null。 */
    rentalGap(p: Point) {
      if (!area) return null;
      const { x, z } = local(p);
      const distance = Math.hypot(x - rental.x, z - rental.z);
      return distance < RENTAL_REACH ? distance : null;
    },
  };
}

/** 海の家の浮き輪。無料で、着けられるのは操作中の1体だけ。 */
export class SwimRing {
  sea: Pick<Sea, "contains">;
  /** 着けているキャラの番号。 */
  wearer: number | null = null;

  constructor(sea: Pick<Sea, "contains">) {
    this.sea = sea;
  }

  /** 借りたら true、返したら false。 */
  toggle(who: number) {
    this.wearer = this.wearer === null ? who : null;
    return this.wearer !== null;
  }

  /** 海辺で使っていなければ海の家へ戻す。戻したら true。 */
  update({ who, position, driving }: { who: number; position: Point; driving: boolean }) {
    if (this.wearer === null || (this.wearer === who && !driving && this.sea.contains(position))) return false;
    this.wearer = null;
    return true;
  }
}
