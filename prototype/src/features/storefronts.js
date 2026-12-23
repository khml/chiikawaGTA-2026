// 商店街の店の中で、帳場の前に立つと買い物の画面を開く。買う計算は、町のおみせと同じ。
import { CAST } from "../cast.js";
import { roomOf, ROOMS } from "../rooms.ts";
import { STORES } from "../shop.ts";

export function create(town) {
  const ids = new Set(ROOMS.filter(({ counter }) => counter).map(({ id }) => id));
  let inside = null;
  return {
    id: "storefronts",
    // 画面を開くときに言うと、品の一覧に吹き出しが重なるので、店に入ったときに言う
    step() {
      const id = town.indoors.room?.id ?? null;
      if (id !== inside && ids.has(id)) town.say(roomOf(id).greeting);
      inside = id;
    },
    target({ x, z, indoors }) {
      const id = town.indoors.room?.id;
      if (!indoors || !ids.has(id)) return null;
      const { counter } = roomOf(id);
      const gap = Math.hypot(x - counter.x, z - counter.z);
      if (gap >= counter.reach) return null;
      const use = () => town.shopPanel.show(town.active, CAST[town.active].name, STORES[id]);
      return { gap, label: "買い物をする", use };
    },
  };
}
