// 描画に依存しない、壊れる物の決まりと、壊れた物の状態。状態はページを閉じるまでで、保存しない。
import type { Circle, Obstacle, Point } from "./movement.ts";
import { FRAGILITY, RESTORE_DISTANCE, RESTORE_SECONDS } from "./tuning.ts";
import type { Hit } from "./vehicle.ts";
import { idOf } from "./vehicle.ts";

export { FRAGILITY, RESTORE_DISTANCE, RESTORE_SECONDS };

/** 植物の種類ごとの壊れやすさ。ここに無い種類（岩、切り株、囲いの茂み hedge など）は壊れない。 */
export const PLANT_FRAGILITY: Record<string, string> = {
  hibiscus: "small", toadstool: "small", balloons: "small", tub: "small",
  bush: "bush",
  tree: "tree", palm: "tree", wood: "tree",
};

// 戻した物に体が触れないための余白
const CLEARANCE = 0.5;

/** 見た目へ知らせる出来事。restored には、当たり方が付かない。 */
export interface BreakEvent {
  id: any; kind: string; target: Obstacle;
  speed?: number; direction?: Point; point?: Point;
}
export interface BreakView {
  broke?(event: BreakEvent): void;
  hit?(event: BreakEvent): void;
  restored?(event: BreakEvent): void;
}

const gapTo = (p: Point, o: Obstacle) => ("r" in o ? Math.hypot(p.x - o.x, p.z - o.z) - o.r : Math.hypot(
  Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)));

export class Destruction {
  views = new Map<string, BreakView[]>();
  broken = new Map<unknown, { parts: Obstacle[]; seconds: number }>();
  /** 壊れるか戻るたびに増える。立っている物の一覧を使い回す側が、作り直す時を知るため。 */
  version = 0;

  /**
   * kinds の見た目を受け持つ。受け持ちのある種類だけが壊れる。
   * 見た目のない種類まで壊すと、立ったままの物を通り抜けることになる。
   * view の broke、hit（壊れずに当たった）、restored は { id, kind, target } を受け取り、
   * broke と hit には speed、direction、point も付く。
   */
  register(kinds: Iterable<string>, view: BreakView = {}) {
    for (const kind of kinds) this.views.set(kind, [...(this.views.get(kind) ?? []), view]);
  }

  /** collideCar に渡す。壊れない相手には null。植物でない物は、障害物の fragility に FRAGILITY の名前を書く。 */
  fragilityOf = (obstacle: Obstacle): { speed: number; drag: number } | null => (this.views.has(obstacle.kind)
    ? FRAGILITY[obstacle.fragility ?? PLANT_FRAGILITY[obstacle.kind]] ?? null : null);

  isBroken(id: unknown) {
    return this.broken.has(id);
  }

  get hasBroken() {
    return this.broken.size > 0;
  }

  /** 当たり判定に使う、壊れていない物。 */
  standing(obstacles: Obstacle[]) {
    return this.broken.size ? obstacles.filter((o) => !this.broken.has(idOf(o))) : obstacles;
  }

  /** collideCar の hits を見た目へ知らせ、壊れた物を記録する。obstacles は collideCar に渡した並び。 */
  apply(hits: Hit[], obstacles: Obstacle[]) {
    for (const { target, speed, direction, point, broke } of hits) {
      const id = idOf(target);
      const event = { id, kind: target.kind, target, speed, direction, point };
      if (!broke) this.notify("hit", event);
      else if (!this.broken.has(id)) {
        this.broken.set(id, { parts: obstacles.filter((o) => idOf(o) === id), seconds: 0 });
        this.version++;
        this.notify("broke", event);
      }
    }
  }

  /** player はプレイヤーの位置、occupants は車、人、仲間の円。 */
  update(dt: number, player: Point, occupants: Circle[]) {
    for (const [id, item] of this.broken) {
      item.seconds += dt;
      if (item.seconds < RESTORE_SECONDS) continue;
      const busy = item.parts.some((part) => gapTo(player, part) < RESTORE_DISTANCE
        || occupants.some((c) => gapTo(c, part) < c.r + CLEARANCE));
      if (busy) continue;
      this.broken.delete(id);
      this.version++;
      const [target] = item.parts;
      this.notify("restored", { id, kind: target.kind, target });
    }
  }

  notify(name: keyof BreakView, event: BreakEvent) {
    for (const view of this.views.get(event.kind) ?? []) view[name]?.(event);
  }
}
