// 隠れた場所の定義の形。町ごとの nooks.ts が使う。町の定義どうしが読み合わないよう、一覧（nook-towns.ts）と分ける。
import type { Point } from "./movement.ts";

/** 座標は町の中心が原点。 */
export interface Nook extends Point {
  id: string;
  name: string;
  /** 見つけたあとに添える一言。 */
  word: string;
  /** まだの場所で出す手がかり。 */
  hint: string;
}

/** その町で count か所見つけるともらえる家具（decor.ts の id）。 */
export interface NookReward { count: number; gift: string }

/** id は町（area）の id。 */
export interface NookTown { id: string; name: string; places: Nook[]; rewards: NookReward[] }

export const nook = (id: string, x: number, z: number, name: string, word: string, hint: string): Nook => ({ id, x, z, name, word, hint });
