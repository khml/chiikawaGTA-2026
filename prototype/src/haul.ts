// 描画に依存しない、荷物を2つ運ぶ依頼の進み方。積める数の少ない車や歩きでは、2回に分けて運ぶ。
import type { Play, Player } from "./missions.ts";
import type { Point } from "./movement.ts";

const REACH = 1.8;

/** targets は受け取る所と、届け先2つ。返す物の約束は missions.ts の MissionBoard を参照。 */
export function haul([depot, ...homes]: Point[]): Play {
  let waiting = homes.length;
  let carrying = 0;
  let room = 1;
  let left = [...homes];
  const near = (player: Player, spot: Point) => Math.hypot(player.x - spot.x, player.z - spot.z) < REACH + (player.reach ?? 0);
  return {
    get carrying() {
      return carrying;
    },
    get targets() {
      return [...(waiting && carrying < room ? [depot] : []), ...(carrying ? left : [])];
    },
    get text() {
      return carrying ? `荷物を届けよう（積んでいる ${carrying}、残り${left.length}軒）` : "おにぎり屋さんで荷物を受け取ろう";
    },
    get short() {
      return carrying ? `届ける 残り${left.length}軒` : "荷物を受け取る";
    },
    update(dt: number, player: Player) {
      room = player.cargo ?? 1;
      if (waiting && carrying < room && near(player, depot)) {
        const taken = Math.min(room - carrying, waiting);
        waiting -= taken;
        carrying += taken;
        return { type: "progress", text: `荷物を${taken}つ積んだよ` };
      }
      const home = carrying && left.find((spot) => near(player, spot));
      if (!home) return null;
      left = left.filter((spot) => spot !== home);
      carrying--;
      return left.length ? { type: "progress", text: `届けた！ あと${left.length}軒` } : { type: "done" };
    },
  };
}
