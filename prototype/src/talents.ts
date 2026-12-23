// 4体の得意なことと、それを使う依頼の決まり。描画に依存しない。

import type { Play, Player } from "./missions.ts";
import type { Point } from "./movement.ts";

export interface Talent {
  label?: string;
  /** 草を抜くとき、いっしょに抜ける範囲。 */
  pull?: number;
  tipPercent?: number;
  talker?: boolean;
  jump?: number;
  run?: number;
  glide?: boolean;
}
type Need = (player: Player & { air: number }) => number;

export const TALENTS: Record<string, Talent> = {
  "ちいかわ": { label: "草を2本ぬき", pull: 2.6 },
  "ハチワレ": { label: "お礼が1割増し", tipPercent: 10, talker: true },
  // run を 1.1 より大きくすると、集合した仲間の走る速さ（follow.js）を超えて、置いていく
  "うさぎ": { label: "高く跳び速い", jump: 1.22, run: 1.1 },
  "モモンガ": { label: "長押しで滑空", glide: true },
};

export const talentOf = (name: string): Talent => TALENTS[name] ?? {};

/** 跳び上がる速さと走る速さは、操作している子だけに掛ける。仲間の動きは変えない。 */
export const jumpSpeedFor = (talent: Talent, speed: number) => speed * (talent.jump ?? 1);
export const runSpeedFor = (talent: Talent, speed: number) => speed * (talent.run ?? 1);

/** 住人の依頼のお礼に足す額。端数は切り上げる。割合を掛け算で持つと、300円の1割が31円になる。 */
export const tipOf = (talent: Talent | undefined, earned: number) => Math.ceil((earned * (talent?.tipPercent ?? 0)) / 100);

/** 跳び上がる高さで取れる物の高さ。ふだんのジャンプは届かず、身軽な跳び方なら届く。 */
export const HIGH_REACH = 0.7;
/** これより長く浮いていられるのは、滑空だけ。うさぎの高いジャンプは 0.87 秒。 */
export const LONG_AIR = 0.9;
/** 足が地面から離れたとみなす高さ。 */
const OFF_GROUND = 0.05;
const NEAR = 1.1;

/** それぞれ、印のそばで何秒待てば取れるか。0秒は、そばにいればすぐ取れる。player.air は浮いている秒数。 */
export const NEEDS: Record<"talk" | "reachUp" | "float", Need> = {
  talk: (player) => (player.talent?.talker ? 0.6 : 5),
  reachUp: (player) => (player.height >= HIGH_REACH ? 0 : 4),
  float: (player) => (player.air >= LONG_AIR ? 0 : 5),
};

/**
 * 印を1つずつ回る遊び。need(player) の秒数だけそばにいると、その印が済む。
 * 得意な子でなくても、待てば必ず終えられる。返す物の約束は missions.js の MissionBoard を参照。
 */
export const lingering = ({ need, text, short, done }: { need: Need; text: string; short: string; done: string }) =>
  (targets: Point[]): Play => {
  let rest = [...targets];
  let spot: Point | null = null;
  let stayed = 0;
  let left = 0;
  let air = 0;
  return {
    get targets() {
      return rest;
    },
    get text() {
      return left > 0 ? `そのまま… あと${Math.ceil(left)}秒` : `${text} あと${rest.length}`;
    },
    get short() {
      return left > 0 ? `あと${Math.ceil(left)}秒` : `${short} ${rest.length}`;
    },
    update(dt, player) {
      air = player.height > OFF_GROUND ? air + dt : 0;
      const near = !player.driving && rest.find((t) => Math.hypot(t.x - player.x, t.z - player.z) < NEAR + (player.reach ?? 0));
      if (!near) {
        spot = null;
        left = 0;
        return null;
      }
      if (near !== spot) stayed = 0;
      spot = near;
      stayed += dt;
      left = need({ ...player, air }) - stayed;
      if (left > 0) return null;
      left = 0;
      rest = rest.filter((t) => t !== near);
      return rest.length ? { type: "progress", text: `${done} あと${rest.length}` } : { type: "done" };
    },
  };
};
