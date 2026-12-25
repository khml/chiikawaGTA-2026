// 水車の里の住人と、その依頼。舟を使う依頼は川の上の世界の座標を使うので、エリアの座標では書けない。
import { byDistance } from "../../area-sizes.ts";
import { BAKE_SPOT, FARMER, FARMER_START, PATCHES } from "./farm-plan.ts";
import type { Mission, Play, Player } from "../../missions.ts";
import type { Point } from "../../movement.ts";
import { LANDINGS, nearestOnRiver, onRiver, riverFlows } from "../../river.ts";

/** 座標は里の中心が原点。 */
export const residents = [
  { who: "miller", x: 2.4, z: -2.2, face: 0.3, reach: 1.7 },
  { who: "shipwright", x: 21.5, z: 22.3, face: -2.1, reach: 1.7 },
  { who: "farmer", ...FARMER, reach: 2.3 },
];
const MILLER_START = { x: 1.4, z: -1.2 };
const SHIPWRIGHT_START = { x: 20.3, z: 21.4 };
export const GEARS = [{ x: -6.5, z: 8 }, { x: 2, z: 4.5 }, { x: 10, z: -2.5 }, { x: -5.5, z: -6.5 }, { x: 12, z: 12 }];
const SACKS = [{ x: 4.5, z: -1 }, { x: 4.5, z: 2.8 }];

const landing = (id: string) => LANDINGS.find((o) => o.id === id);
const alongOf = (id: string) => nearestOnRiver(landing(id).to).along;

/** 舟から降りた人が立つ所。水ぎわの桟橋の口は歩けないので、少し陸へ入る。 */
export function deliveryOf(id: string): Point {
  const { from, to } = landing(id);
  return { x: from.x + Math.sign(from.x - to.x) * 1.5, z: from.z };
}

/** 帽子が流れる速さ。こぐ速さより十分遅くし、出遅れても追いつける。 */
export const HAT_DRIFT = 0.8;
export const HAT_FROM = alongOf("village") + 14;
/** 橋の柱の手前で引っかかる。流れ続けると、海まで行って取れなくなる。 */
export const HAT_STUCK = alongOf("bridge") - 9;
const HAT_REACH = 2.4;
/** 橋の手前へ流れ着いてからも、取りに行ける長さ。 */
export const HAT_SECONDS = Math.max(100, Math.ceil((HAT_STUCK - HAT_FROM) / HAT_DRIFT / 5) * 5 + 20);

const at = (along: number) => {
  const { x, z } = onRiver(along);
  return { x, z };
};
const touches = (player: Player, p: Point, reach: number) => Boolean(player.aboard) && Math.hypot(player.x - p.x, player.z - p.z) < reach;

/** 流れる帽子に、舟で触れる。 */
export function hatChase(): Play {
  let along = HAT_FROM;
  const hat = { ...at(along), kind: "hat" };
  return {
    targets: [hat],
    update(dt, player) {
      along = Math.min(HAT_STUCK, along + HAT_DRIFT * dt);
      Object.assign(hat, at(along));
      return touches(player, hat, HAT_REACH) ? { type: "done" } : null;
    },
  };
}

/** 見回る灯り。里の船着き場の上流と下流に、2つずつ。 */
export const LAMPS = [-40, -17, 17, 40].map((off) => at(alongOf("village") + off));
const LAMP_REACH = 2.8;

export function riverPatrol(): Play {
  const targets = LAMPS.map((p) => ({ ...p, kind: "riverlamp" }));
  return {
    targets,
    update(dt, player) {
      const reached = targets.findIndex((lamp) => touches(player, lamp, LAMP_REACH));
      if (reached < 0) return null;
      targets.splice(reached, 1);
      return targets.length ? { type: "progress", text: `灯りはぶじだよ！ あと${targets.length}つ` } : { type: "done" };
    },
  };
}

interface Placed { id: string; center: Point }

/** 里の住人の依頼。川の無い世界では、歩いて終わる依頼だけを渡す。 */
export function riverMissions(places: Placed[]): Mission[] {
  const { center } = places.find(({ id }) => id === "village");
  const move = ({ x, z }: Point) => ({ x: x + center.x, z: z + center.z });
  const miller = { from: "miller", start: move(MILLER_START) };
  const shipwright = { from: "shipwright", start: move(SHIPWRIGHT_START) };
  const gears: Mission = {
    ...miller, title: "水車の歯車さがし", reward: 220,
    ask: "歯車が5つ、ころがっていったの", thanks: "これで水車が、また元気に回るよ！",
    stages: [
      { text: "里で、小さな歯車を5つ集めよう", short: "歯車を5つ", kind: "gear", onFoot: true, targets: GEARS.map(move) },
      { text: "粉ひきに歯車をわたそう", short: "粉ひきへ", onFoot: true, targets: [move(MILLER_START)] },
    ],
  };
  const spotsOf = (crop: string) => PATCHES.filter((patch) => patch.crop === crop).map(({ x, z }) => move({ x: x + 1.7, z: z + 1 }));
  const picking: Mission = {
    from: "farmer", start: move(FARMER_START), title: "畑のお手伝い", reward: 320,
    ask: "花と茶葉を、粉屋へ届けてくれる？", thanks: "たすかった！ いいパンが焼けるね",
    stages: [
      { text: "花畑で、花かごを3つ集めよう", short: "花を3つ", kind: "petal", onFoot: true, targets: spotsOf("flower") },
      { text: "茶畑で、茶葉を3つ集めよう", short: "茶葉を3つ", kind: "tealeaf", onFoot: true, targets: spotsOf("tea") },
      { text: "水車のとなりの、石がまへ届けよう", short: "石がまへ", onFoot: true, carry: true, targets: [move(BAKE_SPOT)] },
    ],
  };
  if (!riverFlows(places)) return [gears, picking];
  return [
    gears,
    picking,
    {
      ...miller, title: "粉ぶくろの川の便", reward: byDistance(340, ["village", "forest", "meadow"]),
      ask: "森の橋まで、粉を届けてくれる？", thanks: "とどいた！ 舟の便は早いね",
      stages: [
        { text: "水車小屋のそばで、粉ぶくろを2つ積もう", short: "粉ぶくろ2つ", kind: "flour", onFoot: true, targets: SACKS.map(move) },
        {
          text: "森の橋の船着き場へ届けよう。舟でも渡し船でも行けるよ", short: "森の橋へ", onFoot: true, carry: true, radius: 5,
          targets: [deliveryOf("bridge")],
        },
      ],
    },
    {
      ...shipwright, title: "流された帽子", reward: 170, seconds: HAT_SECONDS, flat: true, estimate: 35,
      ask: "帽子が川に流れちゃった！", thanks: "ぬれてるけど、ぶじだ。ありがとう！",
      stages: [{ text: "舟に乗って、流れる帽子に触れよう", short: "舟で帽子へ", afloat: true, targets: [], play: hatChase }],
    },
    {
      ...shipwright, title: "夜の川の見回り", reward: 320, seconds: 150, flat: true, estimate: 60, nightOnly: true,
      ask: "川の灯りを、見てきてくれる？", thanks: "今夜も川は安心だ。おつかれさま！",
      stages: [{ text: "舟で、川の4つの灯りを回ろう", short: "舟で灯りへ", afloat: true, targets: [], play: riverPatrol }],
    },
  ];
}
