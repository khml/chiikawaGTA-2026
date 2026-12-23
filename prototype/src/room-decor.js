// 部屋ごとの飾り。丸いおうちの飾りは、これまでの記録（shop.room）のまま使い、ほかの部屋の分は別の引き出しに残す。
import { arrange, restoreRoom } from "./decor.js";
import { ROOMS } from "./rooms.js";

const OTHERS = ROOMS.filter(({ id, decorable }) => decorable && id !== "home");

export class RoomDecor {
  /** drawer は drawer.js の openDrawer。家具の持ち物は shop のものを、どの部屋でも使える。 */
  constructor(shop, drawer) {
    this.shop = shop;
    this.drawer = drawer;
    const saved = drawer.read();
    this.rooms = Object.fromEntries(OTHERS.map(({ id }) => [id, restoreRoom(saved?.[id], shop.owned)]));
    this.kept = true;
  }

  of(id) {
    return id === "home" ? this.shop.room : this.rooms[id];
  }

  decorate(id, spotId, itemId) {
    if (id === "home") return this.shop.decorate(spotId, itemId);
    this.keep(id, arrange(this.rooms[id], spotId, itemId));
  }

  paint(id, theme) {
    if (id === "home") return this.shop.paint(theme);
    this.keep(id, { ...this.rooms[id], theme });
  }

  keep(id, room) {
    this.rooms[id] = room;
    this.kept = this.drawer.write(this.rooms);
  }
}
