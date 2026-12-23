// 見つけた場所の記録と、お礼の決まり。描画は扱わない。
import { NOOKS } from "./areas/meadow/nooks.ts";

interface Drawer { read(): any; write(record: unknown): unknown }

/** 見つけた数がこの数になるたびに渡す家具（decor.ts の id）。 */
export const NOOK_REWARDS = [
  { count: 4, gift: "nook-cushion" },
  { count: 8, gift: "nook-lantern" },
  { count: 12, gift: "nook-birdhouse" },
];

export class NookBook {
  drawer: Drawer;
  found: Set<string>;

  /** drawer は drawer.ts の openDrawer。 */
  constructor(drawer: Drawer) {
    this.drawer = drawer;
    const saved = drawer.read()?.found;
    this.found = new Set((Array.isArray(saved) ? saved : []).filter((id) => NOOKS.some((nook) => nook.id === id)));
  }

  /** 初めて見つけたら true。 */
  add(id: string) {
    if (this.found.has(id)) return false;
    this.found.add(id);
    this.drawer.write({ found: [...this.found] });
    return true;
  }

  /** 届いているのに、まだ持っていないお礼。持ち物から数え直すので、受け取りの記録は持たない。 */
  dueRewards(owned: Set<string>) {
    return NOOK_REWARDS.filter(({ count, gift }) => this.found.size >= count && !owned.has(gift));
  }

  /** 次のお礼。すべて届いたら null。 */
  get nextReward() {
    return NOOK_REWARDS.find(({ count }) => this.found.size < count) ?? null;
  }
}
