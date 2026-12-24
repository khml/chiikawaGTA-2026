// 大きなキメラを車で追いかけるボス戦の進み方。描画に依存しない。
import { byDistance } from "../../area-sizes.ts";
import type { Mission, MissionEvent, Player } from "../../missions.ts";
import type { Point } from "../../movement.ts";
import { headingOn, pointOn, polyline } from "../../layout.ts";
import { turnToward } from "../../movement.ts";
import { FLEE_SECONDS, POKE_SECONDS } from "./hunting.ts";

/** 体の幅の半分。道の幅の半分（2.5m）より細くないと、真ん中を走っても道ばたの物に当たる。 */
export const BOSS_BODY = 1.2;
export const HITS = 3;
/** この近さを車で保つと疲れていく。 */
export const CHASE_REACH = 8;
export const CHASE_SECONDS = 12;
export const TIRED_SECONDS = 15;
/** これより離れたまま LOST_SECONDS たつと、近くの道へ戻ってくる。 */
export const LOST_REACH = 24;
export const LOST_SECONDS = 8;
/** つつける近さ。体が大きいので、小さな相手より遠くから届く。 */
export const BOSS_POKE_REACH = 3;
const RETURN_DISTANCE = 14;
/** 着いた車と重ならないよう、これだけ離れた道の上に現れる。 */
export const APPEAR_DISTANCE = 12;
const APPEAR_SECONDS = 1.6;
const HURT_SECONDS = 0.4;
const DIZZY_SECONDS = 1.6;
const SPEED = 4.6;
const REST_SECONDS = 40;
const TURN_BACK_REACH = 9;
const TURN_BACK_SECONDS = 3;
const HOP_REACH = 3.4;
const HOP_HEIGHT = 1.8;

/** seen は、その場所が画面に映っているか。 */
type Driver = Player & { friends?: Point[]; others?: Point[]; seen?(spot: Point): boolean };

const FOREST = ["middle", "west", "southwest", "south", "entry"];
const MEADOW = ["D", "A", "B", "C", "F", "I", "H", "G", "D"];

const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const facing = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);

/**
 * キメラが逃げる道。森の広場から草原を回って戻る、ひと続きの輪。
 * 左右の車線の真ん中ではなく道の真ん中を通す。体が車の2倍あり、車線の上では道ばたにはみ出すため。
 */
export function bossRoute(forest: any, meadow: any) {
  const along = (area: any, stops: string[]) => stops.slice(1).flatMap((to, i) => (to === stops[i] ? [] : area.roadBetween(stops[i], to)));
  const passage = [...forest.passages[0]];
  if (gap(passage[0], forest.nodes.entry) > gap(passage.at(-1), forest.nodes.entry)) passage.reverse();
  const exit = meadow.exits?.west ?? MEADOW[0];
  const points = [
    ...along(forest, FOREST), ...passage, ...along(meadow, [exit, ...MEADOW, exit]), ...[...passage].reverse(), ...along(forest, ["entry", "middle"]),
  ];
  return polyline(points.filter((p, i) => !i || gap(p, points[i - 1]) > 0.01));
}

/**
 * 返す物の約束は missions.ts の MissionBoard と hunting.ts を参照。
 * nut は置いていった木の実の場所。まだなら null。
 */
export const chase = (route: ReturnType<typeof polyline>) => () => {
  let along = 0;
  let way = 1;
  let turned = 0;
  let lost = 0;
  let tiredness = 0;
  let player: Driver | null = null;
  let news = "大きなキメラが出た！ 車で追いかけよう";

  const foe = { look: "chimera", ...pointOn(route, along), heading: headingOn(route, along), hp: HITS, state: "appear", age: 0, height: 0 };
  const beaten = () => ["dizzy", "flee"].includes(foe.state);
  const canPoke = () => foe.state === "tired" || foe.state === "hurt";
  const play = {
    foes: [foe], nut: null,
    poked: Infinity, aim: null, friends: [], heard: [], fall: null,
    get targets() {
      return beaten() ? [] : [foe];
    },
    get text() {
      if (beaten()) return "キメラが森へ帰っていくよ";
      if (canPoke()) return player?.driving ? "疲れて止まった！ 車を降りて、つつこう" : `そばへ行って、つつこう！ あと${foe.hp}回`;
      if (!player?.driving) return "車に乗って、キメラを追いかけよう";
      return `キメラの近くを走って、疲れさせよう（疲れ ${Math.floor(tiredness * 100)}%）`;
    },
    get short() {
      if (beaten()) return "やった！";
      if (canPoke()) return player?.driving ? "降りよう" : `あと${foe.hp}回`;
      return player?.driving ? `疲れ${Math.floor(tiredness * 100)}%` : "車で追う";
    },
    // 走っている間は届かないので、ジャンプのままにしておく
    get action() {
      return canPoke() ? { label: "つつく", use: poke } : null;
    },
    get tiredness() {
      return tiredness;
    },
    /** 時間切れは失敗にせず、広場に戻って、もう一度追いかけられるようにする。 */
    timeUp() {
      return beaten() ? { bonus: 0 } : { again: true, text: "逃げられちゃった！ 森の広場から、もう一度" };
    },
    update,
  };

  const change = (state: string) => Object.assign(foe, { state, age: 0 });
  const say = (name: string, { x, z }: Point) => play.heard.push({ name, at: { x, z } });
  const wrap = (distance: number) => ((distance % route.length) + route.length) % route.length;
  const spots = Array.from({ length: Math.floor(route.length) }, (_, at) => ({ at, ...pointOn(route, at) }));
  const place = () => Object.assign(foe, pointOn(route, along));
  const courseOf = () => headingOn(route, along) + (way < 0 ? Math.PI : 0);

  function poke() {
    if (!player || player.driving || play.poked < POKE_SECONDS) return;
    play.poked = 0;
    say("poke", player);
    const reached = canPoke() && gap(foe, player) < BOSS_POKE_REACH;
    play.aim = reached ? facing(player, foe) : null;
    if (!reached) return;
    foe.hp -= 1;
    say("bonk", foe);
    if (foe.hp > 0) return change("hurt");
    change("dizzy");
    say("dizzy", foe);
    news = "目を回した！";
  }

  /** 道の上の at に立ち、プレイヤーから離れる向きを向く。 */
  function startFrom(at: number) {
    along = at;
    place();
    way = 1;
    if (Math.cos(facing(foe, player) - courseOf()) > 0) way = -1;
    foe.heading = courseOf();
  }

  /** 近くの道のうち、画面に映らない所へ戻す。すべて映っていたら、映る所でも戻す。 */
  function comeBack() {
    const near = spots.map((spot) => ({ ...spot, off: Math.abs(gap(spot, player) - RETURN_DISTANCE) })).sort((a, b) => a.off - b.off);
    const close = near.filter(({ off }) => off < near[0].off + 4);
    startFrom((close.find((spot) => !player.seen?.(spot)) ?? near[0]).at);
    lost = 0;
    news = "キメラが近くに戻ってきた！";
  }

  function run(dt: number) {
    const away = gap(foe, player);
    const near = player.driving && away < CHASE_REACH;
    tiredness = Math.max(0, Math.min(1, tiredness + (near ? dt / CHASE_SECONDS : -dt / REST_SECONDS)));
    if (tiredness >= 1) {
      news = "キメラが疲れて止まった！";
      return change("tired");
    }
    lost = away > LOST_REACH ? lost + dt : 0;
    if (lost > LOST_SECONDS) return comeBack();

    turned -= dt;
    const ahead = Math.cos(facing(foe, player) - courseOf()) > 0.5;
    if (ahead && away < TURN_BACK_REACH && turned <= 0) {
      way = -way;
      turned = TURN_BACK_SECONDS;
    }
    // 追いつかれて重ならないよう、詰められるほど速く逃げる
    along = wrap(along + way * (SPEED + Math.max(0, 4.5 - away) * 1.8) * dt);
    place();
    foe.heading = turnToward(foe.heading, courseOf(), dt * 6);
  }

  function update(dt: number, now: Driver): MissionEvent | null {
    const arrived = !player;
    player = now;
    if (arrived) startFrom(spots.find((spot) => gap(spot, player) >= APPEAR_DISTANCE).at);
    play.poked += dt;
    play.friends = (now.friends ?? []).map(({ x, z }) => ({ x, z, poked: Infinity, aim: null }));
    foe.age += dt;
    if (foe.state === "appear" && foe.age >= APPEAR_SECONDS) change("run");
    else if (foe.state === "run") run(dt);
    else if (foe.state === "hurt" && foe.age >= HURT_SECONDS) change("tired");
    else if (foe.state === "tired" && foe.age >= TIRED_SECONDS) {
      tiredness = 0.5;
      news = "キメラがまた走り出した！";
      change("run");
    } else if (foe.state === "dizzy" && foe.age >= DIZZY_SECONDS) {
      play.nut = { x: foe.x, z: foe.z };
      change("flee");
    } else if (foe.state === "flee") {
      if (foe.age >= FLEE_SECONDS) return { type: "done", bonus: 0 };
      along = wrap(along + way * SPEED * dt);
      place();
      foe.heading = turnToward(foe.heading, courseOf(), dt * 6);
    }
    // 道に残った車や人は、跳び越える
    const blocked = foe.state === "run" && [now, ...(now.others ?? [])].some((o) => gap(o, foe) < HOP_REACH);
    foe.height += ((blocked ? HOP_HEIGHT : 0) - foe.height) * Math.min(1, dt * 9);
    if (!news) return null;
    const text = news;
    news = null;
    return { type: "progress", text };
  }

  return play;
};

/** 討伐を続けて終えると、探検家から受けられる。森や草原の無い世界では出さない。 */
export function bossMission(places: any[], start: Point): Mission[] {
  const [forest, meadow] = ["forest", "meadow"].map((id) => places.find((place) => place.id === id));
  if (!forest || !meadow) return [];
  // 飾る部屋が無ければ、置物は渡さない
  const home = places.some(({ landmarks }) => landmarks.some(({ kind }) => kind === "home"));
  const { x, z } = forest.nodes[FOREST[0]];
  return [{
    title: "キメラを追え", from: "explorer", start, seconds: byDistance(240, ["field", "forest", "meadow"]), reward: 800, gift: home ? "acorn" : undefined,
    unlock: { title: "怖いやつの討伐", times: 3 }, clears: [forest.id, meadow.id],
    ask: "森の広場に、大きいのが出たよ！", thanks: home ? "木の実の置物をあげるね！" : "森も静かになったよ！",
    stages: [
      { text: "車で、大きな森の広場へ行こう", short: "森の広場へ", radius: 5, targets: [{ x, z }] },
      { text: "キメラを追いかけよう", short: "車で追う", targets: [], play: chase(bossRoute(forest, meadow)) },
    ],
  }];
}
