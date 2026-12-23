// 依頼とお手伝いの、1分あたりに稼げる額の目安。値段と報酬の釣り合いを、計算のテストで見るためにある。
import { PAY, payOf } from "./areas/festival/concert.js";
import { GOLD_YEN, WEED_YEN } from "./areas/field/weeding.js";
import { BOIL_BONUS, LIMIT, PRICE, SHIFT_SECONDS } from "./areas/forest/ramen.js";
import type { Mission } from "./missions.ts";
import { SECONDS_BONUS } from "./missions.ts";
import type { Point } from "./movement.ts";
import { RANKS } from "./notice-board.ts";

/** 1分あたりの額は、この幅に収める。上は、あとで報酬を1割増しにしても飛び抜けない所。 */
export const BAND = { min: 150, max: 450 };

/*
 * 所要時間の目安（秒）。
 *   受けに行き、乗り降りする分に START を足す
 *   回って集める依頼は、近い順に回る縦横の道のりを、車は CAR、歩きは FOOT の速さで割る
 *   遊びのある依頼は、道のりでは決まらないので、制限時間の PLAY_SHARE。制限が無ければ PLAY
 *   曲の長さのように分かっている物は SECONDS に書く
 */
export const START = 20;
export const CAR = 4;
export const FOOT = 1.5;
const PLAY_SHARE = 0.6;
const PLAY = 90;
const SECONDS: Record<string, number> = { 演奏会: 45 };
/** ゆで加減や連続抜きのように腕で変わる分は、ふつうにできたときの値。 */
const CHAIN = 20;
const CONCERT_RATE = 0.7;
const BOWL_SECONDS = 9;
const MENU_SECONDS = 10;

function travelSeconds({ start, stages }: Mission) {
  let here: Point = start;
  let seconds = 0;
  for (const { targets, onFoot } of stages) {
    const left = [...targets];
    while (left.length) {
      const length = (t: Point) => Math.abs(t.x - here.x) + Math.abs(t.z - here.z);
      left.sort((a, b) => length(a) - length(b));
      seconds += length(left[0]) / (onFoot ? FOOT : CAR);
      here = left.shift();
    }
  }
  return seconds;
}

/** 依頼の報酬のほかに、遊びの中で増える分。 */
const extraOf = ({ exam, spot, reward }: Mission) => (exam ? RANKS[0].count * WEED_YEN + GOLD_YEN + CHAIN
  : spot ? payOf(CONCERT_RATE) - Math.max(PAY.min, reward) : 0);

/** 1回分の { seconds, yen, perMinute }。制限時間が余れば、その分の上乗せも数える。 */
export function earningOf(mission: Mission) {
  const play = mission.stages.some((stage) => stage.play);
  const active = mission.estimate ?? SECONDS[mission.title] ?? (play ? (mission.seconds ? mission.seconds * PLAY_SHARE : PLAY) : travelSeconds(mission));
  const spare = mission.seconds && !mission.flat ? Math.max(0, Math.floor(mission.seconds - active)) : 0;
  const yen = mission.reward + spare * SECONDS_BONUS + (mission.flat ? 0 : extraOf(mission));
  const seconds = active + START;
  return { seconds: Math.round(seconds), yen, perMinute: Math.round((yen / seconds) * 60) };
}

/** ラーメン屋のお手伝い。ちょうどよくゆでて作り続け、1回の上限までに収まる分。 */
function shiftEarning() {
  const yen = Math.min(LIMIT, Math.floor(SHIFT_SECONDS / BOWL_SECONDS) * (PRICE + BOIL_BONUS));
  const seconds = SHIFT_SECONDS + MENU_SECONDS;
  return { seconds, yen, perMinute: Math.round((yen / seconds) * 60) };
}

/** 世界にある依頼すべてと、お手伝いの表。依頼を足すと、自動で行が増える。 */
export const earningTable = (areas: { name: string; missions: Mission[] }[]) => [
  ...areas.flatMap((area) => area.missions.map((mission) => ({
    area: area.name, title: mission.title, reward: mission.reward, ...earningOf(mission),
  }))),
  { area: "大きな森", title: "ラーメン屋のお手伝い", reward: null, ...shiftEarning() },
];
