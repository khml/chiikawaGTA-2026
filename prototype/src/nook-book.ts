// 見つけた場所の記録と、町ごとのお礼の決まり。描画は扱わない。
import { NOOK_TOWNS } from "./nook-towns.ts";
import type { NookReward, NookTown } from "./nook-types.ts";

interface Drawer { read(): any; write(record: unknown): unknown }

export class NookBook {
  drawer: Drawer;
  found: Set<string>;

  /** drawer は drawer.ts の openDrawer。 */
  constructor(drawer: Drawer) {
    this.drawer = drawer;
    const saved = drawer.read()?.found;
    this.found = new Set((Array.isArray(saved) ? saved : []).filter((id) => NOOK_TOWNS.some(({ places }) => places.some((nook) => nook.id === id))));
  }

  /** 初めて見つけたら true。 */
  add(id: string) {
    if (this.found.has(id)) return false;
    this.found.add(id);
    this.drawer.write({ found: [...this.found] });
    return true;
  }

  countIn({ places }: NookTown) {
    return places.filter(({ id }) => this.found.has(id)).length;
  }

  /** 届いているのに、まだ持っていないお礼。持ち物から数え直すので、受け取りの記録は持たない。 */
  dueRewards(owned: Set<string>): (NookReward & { town: NookTown })[] {
    return NOOK_TOWNS.flatMap((town) => town.rewards
      .filter(({ count, gift }) => this.countIn(town) >= count && !owned.has(gift))
      .map((reward) => ({ ...reward, town })));
  }

  /** その町の次のお礼。すべて届いたら null。 */
  nextReward(town: NookTown) {
    return town.rewards.find(({ count }) => this.countIn(town) < count) ?? null;
  }
}
