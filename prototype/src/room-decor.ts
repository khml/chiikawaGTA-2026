// 部屋ごとの飾り。丸いおうちの飾りは、これまでの記録（shop.room）のまま使い、ほかの部屋の分は別の引き出しに残す。
import type { RoomLook } from "./decor.ts";
import { arrange, restoreRoom } from "./decor.ts";
import { ROOMS } from "./rooms.ts";

interface Drawer { read(): any; write(record: unknown): unknown }
/** お店の持ち物と、丸いおうちの飾り。 */
interface Shop {
  owned: Set<string>; room: RoomLook;
  decorate(spotId: string, itemId: string | null): unknown;
  paint(theme: string | null): unknown;
}

const OTHERS = ROOMS.filter(({ id, decorable }) => decorable && id !== "home");

export class RoomDecor {
  shop: Shop;
  drawer: Drawer;
  rooms: Record<string, RoomLook>;
  /** 最後の飾りを保存できた。 */
  kept: unknown = true;

  /** drawer は drawer.js の openDrawer。家具の持ち物は shop のものを、どの部屋でも使える。 */
  constructor(shop: Shop, drawer: Drawer) {
    this.shop = shop;
    this.drawer = drawer;
    const saved = drawer.read();
    this.rooms = Object.fromEntries(OTHERS.map(({ id }) => [id, restoreRoom(saved?.[id], shop.owned)]));
  }

  of(id: string) {
    return id === "home" ? this.shop.room : this.rooms[id];
  }

  decorate(id: string, spotId: string, itemId: string | null) {
    if (id === "home") return this.shop.decorate(spotId, itemId);
    this.keep(id, arrange(this.rooms[id], spotId, itemId));
  }

  paint(id: string, theme: string | null) {
    if (id === "home") return this.shop.paint(theme);
    this.keep(id, { ...this.rooms[id], theme });
  }

  keep(id: string, room: RoomLook) {
    this.rooms[id] = room;
    this.kept = this.drawer.write(this.rooms);
  }
}
