// 町じゅうの動かない物から、歩く人や車のまわりの物だけを選ぶ。物が増えても、当たりの計算を重くしないため。
import type { Obstacle, Point } from "./movement.ts";

// 押し戻しは、重なった物の端まで動いてから次の物を調べる。いちばん大きい建物から押し出されても、選んだ範囲を出ない広さにする
export const SURE_METERS = 12;
// 選び直すまでに動ける距離。長いほど選び直しが減り、選ぶ物が増える
const SLACK_METERS = 4;

const within = (p: Point, o: Obstacle, reach: number) => ("r" in o
  ? Math.abs(o.x - p.x) <= reach + o.r && Math.abs(o.z - p.z) <= reach + o.r
  : o.minX - p.x <= reach && p.x - o.maxX <= reach && o.minZ - p.z <= reach && p.z - o.maxZ <= reach);

export class NearWalls {
  #picked = new WeakMap<object, { all: Obstacle[]; at: Point; near: Obstacle[] }>();

  /**
   * who の今の場所 p から SURE_METERS 以内にある物を、必ず含む一覧。並びは all のまま変えない。
   * 変えると、角や狭い所で止まる位置が変わる。all の中身を変えるときは、配列ごと作り直すこと。
   */
  around(who: object, { x, z }: Point, all: Obstacle[]): Obstacle[] {
    const last = this.#picked.get(who);
    if (last?.all === all && Math.abs(last.at.x - x) <= SLACK_METERS && Math.abs(last.at.z - z) <= SLACK_METERS) return last.near;
    const at = { x, z };
    const near = all.filter((o) => within(at, o, SURE_METERS + SLACK_METERS));
    this.#picked.set(who, { all, at, near });
    return near;
  }
}
