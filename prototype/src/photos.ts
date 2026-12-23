// アルバムと、壁に飾る写真の決まり。描画に依存しないので、容量切れなどを計算のテストで確かめられる。
import { ALL_SPOTS } from "./decor.ts";

export const PHOTO_MAX = 12;
export const PHOTO_KEY = "chiikawa-town-photos";
export const WALL_SPOTS = ALL_SPOTS.filter(({ fits }) => fits === "wall").map(({ id }) => id);

const RESERVE_KEY = `${PHOTO_KEY}-reserve`;
// お金や家具の記録は2千字に満たないので、後から増えても書ける大きさ
export const RESERVE = 16 * 1024;
// 壁の掛け替えのような小さな増え方では、空きを確かめない。写真1枚はこれより大きい
const SMALL_GROWTH = 1024;

export interface Photo { id: number; data: string }
type PhotoStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const isPhoto = (photo: any): photo is Photo => Number.isSafeInteger(photo?.id) && typeof photo.data === "string" && photo.data.startsWith("data:image/");

export class Album {
  storage: PhotoStorage | null;
  kept: boolean;
  list: Photo[] = [];
  /** 壁の場所と、飾っている写真の番号。 */
  walls: Record<string, number> = {};

  /** storage は使えない環境では null。kept が false の間は、今の中身が開き直すと消える。 */
  constructor(storage: PhotoStorage | null = null) {
    this.storage = storage;
    this.kept = Boolean(storage);
    this.load();
  }

  get full() {
    return this.list.length >= PHOTO_MAX;
  }

  find(id: number) {
    return this.list.find((photo) => photo.id === id) ?? null;
  }

  /** 足した写真を返す。いっぱいのときは、replace に消す1枚を指定しないと null。古い物を勝手には消さない。 */
  add(data: string, replace: number | null = null) {
    const at = replace === null ? this.list.length : this.list.findIndex(({ id }) => id === replace);
    if (at < 0 || (replace === null && this.full)) return null;
    const photo = { id: Math.max(0, ...this.list.map(({ id }) => id)) + 1, data };
    this.unhang(replace);
    this.list[at] = photo;
    this.save();
    return photo;
  }

  remove(id: number) {
    this.unhang(id);
    this.list = this.list.filter((photo) => photo.id !== id);
    this.save();
  }

  /** 壁に飾る。同じ写真は1か所だけで、id が null なら外す。 */
  hang(spot: string, id: number | null) {
    if (!WALL_SPOTS.includes(spot) || (id !== null && !this.find(id))) return;
    this.unhang(id);
    delete this.walls[spot];
    if (id !== null) this.walls[spot] = id;
    this.save();
  }

  unhang(id: number | null) {
    this.walls = Object.fromEntries(Object.entries(this.walls).filter(([, hung]) => hung !== id));
  }

  /** 飾っている場所と、その写真の中身。 */
  onWalls() {
    return Object.fromEntries(Object.entries(this.walls).map(([spot, id]) => [spot, this.find(id).data]));
  }

  save() {
    if (!this.storage) return;
    const text = JSON.stringify({ photos: this.list, walls: this.walls });
    try {
      // 写真で使い切ると、お金や家具が保存できなくなる。空きを残せるときだけ増やす
      const grows = text.length > (this.storage.getItem(PHOTO_KEY)?.length ?? 0) + SMALL_GROWTH;
      if (grows) this.storage.setItem(RESERVE_KEY, "0".repeat(RESERVE));
      try {
        this.storage.setItem(PHOTO_KEY, text);
      } finally {
        if (grows) this.storage.removeItem(RESERVE_KEY);
      }
      this.kept = true;
    } catch {
      // 後で空きができれば残せるので、Shop と違い、保存をやめない
      this.kept = false;
    }
  }

  load() {
    let saved: any;
    try {
      // 途中で閉じると確認用の空きが残るので、消しておく
      this.storage?.removeItem(RESERVE_KEY);
      saved = JSON.parse(this.storage?.getItem(PHOTO_KEY) ?? "null");
    } catch {
      return;
    }
    const photos = Array.isArray(saved?.photos) ? saved.photos.filter(isPhoto) : [];
    this.list = photos.filter((photo, i) => photos.findIndex(({ id }) => id === photo.id) === i).slice(0, PHOTO_MAX);
    for (const spot of WALL_SPOTS) {
      const id = saved?.walls?.[spot];
      if (this.find(id) && !Object.values(this.walls).includes(id)) this.walls[spot] = id;
    }
  }
}
