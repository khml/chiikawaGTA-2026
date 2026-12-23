// 描画に依存しない、海の決まり。どこまで入れるか、どれだけ沈むか、浮き輪をだれが着けているか。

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
const OPEN_TO = { wade: ["shore"], swim: ["shore", "deep"] };

/** reach は "wade"（浅い所まで）か "swim"（ロープまで）。渡さなければ波打ち際で止まる。 */
export const openWater = (obstacles, reach) => obstacles.filter(({ water }) => !water || !OPEN_TO[reach].includes(water));

/** エリアの sea は { shoreAt, pier, rental }。海のあるエリアがなければ、どこも陸として答える。 */
export function createSea(areas) {
  const area = areas.find(({ sea }) => sea);
  const { shoreAt, pier, rental } = area?.sea ?? {};
  const local = ({ x, z }) => ({ x: x - area.center.x, z: z - area.center.z });
  const contains = (p) => Boolean(area) && Math.abs(p.x - area.center.x) <= 30 && Math.abs(p.z - area.center.z) <= 30;

  function depthAt(p) {
    if (!contains(p)) return 0;
    const { x, z } = local(p);
    if (Math.abs(x - pier.x) <= pier.half + 0.2 && z <= pier.to) return 0;
    const out = z - shoreAt(x);
    if (out <= 0) return 0;
    if (out <= WADE_WIDTH) return (WADE_DEPTH * out) / WADE_WIDTH;
    return WADE_DEPTH + (SWIM_DEPTH - WADE_DEPTH) * Math.min(1, (out - WADE_WIDTH) / DROP_WIDTH);
  }
  const isOffshore = (p) => depthAt(p) > WADE_DEPTH;

  return {
    contains, depthAt, isOffshore,
    /** 沖にいる間は、浅い所までのキャラにも壁を当てない。当てると、解散したとたんに押し飛ばされる。 */
    reachOf: (p, wants) => (isOffshore(p) ? "swim" : wants),
    /** 沖から浜へ戻る向き。桟橋の下へは入れないので、正面に来たら先に横へよける。 */
    homeward(p) {
      const aside = local(p).x - pier.x;
      const blocked = Math.abs(aside) < pier.half + PIER_CLEARANCE;
      const sideways = blocked ? (aside < 0 ? -1 : 1) : 0;
      const north = blocked && local(p).z > pier.to - 0.5 ? 0 : -1;
      const length = Math.hypot(sideways, north);
      return { x: sideways / length, z: north / length };
    },
    /** 浮き輪を借りる所までの近さ。遠ければ null。 */
    rentalGap(p) {
      if (!area) return null;
      const { x, z } = local(p);
      const distance = Math.hypot(x - rental.x, z - rental.z);
      return distance < RENTAL_REACH ? distance : null;
    },
  };
}

/** 海の家の浮き輪。無料で、着けられるのは操作中の1体だけ。 */
export class SwimRing {
  constructor(sea) {
    this.sea = sea;
    this.wearer = null;
  }

  /** 借りたら true、返したら false。 */
  toggle(who) {
    this.wearer = this.wearer === null ? who : null;
    return this.wearer !== null;
  }

  /** 海辺で使っていなければ海の家へ戻す。戻したら true。 */
  update({ who, position, driving }) {
    if (this.wearer === null || (this.wearer === who && !driving && this.sea.contains(position))) return false;
    this.wearer = null;
    return true;
  }
}
