// 描画に依存しない、仲間との遊びの決まり。遊び場は clearing.js が探し、ここはその中の動きと勝ち負けを決める。
import type { Field, FieldShape } from "./clearing.ts";
import { localIn, pointIn } from "./clearing.ts";
import type { Point } from "./movement.ts";

interface Game { id: string; title: string; seconds: number; shapes: FieldShape[] }
/** 遊び相手1体の、このコマの動き。 */
export interface PlayMove { direction: Point; speed: number; pose?: string | null; heading?: number }
interface Turn {
  moves: PlayMove[]; say: string | null; status: string;
  /** 置き直す場所。動かさないなら null。 */
  playerTo?: Point | null; places?: (Point | null)[];
}
interface Rules {
  setup: { player: Point; friends: Point[] };
  intro: string;
  step(dt: number, player: Point, positions: Point[]): Turn;
  ending(): string;
}
interface Players { field: Field; friends: string[]; random: () => number }

export const GAMES: Game[] = [
  { id: "tag", title: "おにごっこ", seconds: 75, shapes: [{ length: 8, half: 3 }, { length: 7, half: 2.2 }, { length: 5.5, half: 1.6 }, { length: 4.5, half: 1.5 }] },
  { id: "daruma", title: "だるまさんがころんだ", seconds: 80, shapes: [{ length: 9, half: 1.7 }, { length: 7, half: 1.5 }, { length: 6, half: 1.5 }] },
  { id: "race", title: "かけっこ", seconds: 70, shapes: [{ length: 10, half: 1.7 }, { length: 7.5, half: 1.5 }, { length: 6, half: 1.5 }] },
];

/** 始められない理由。始められるなら null。 */
export function playRefusal({ driving, indoors, mission, concert, flying, wet, busy }:
  Partial<Record<"driving" | "indoors" | "mission" | "concert" | "flying" | "wet" | "busy", unknown>>) {
  if (driving) return "車を降りてから遊ぼう";
  if (indoors) return "外に出てから遊ぼう";
  if (concert) return "演奏が終わってから遊ぼう";
  if (mission) return "依頼が終わってから遊ぼう";
  if (flying) return "下りてから遊ぼう";
  if (wet) return "水から上がってから遊ぼう";
  if (busy) return "いまの用事が済んでから遊ぼう";
  return null;
}

// 性格。lag は動き出すまでの秒。速さは、走る操作中のキャラ（2.4）より遅くする
export const PLAY_STYLES: Record<string, { lag: number; speed: number; run: number; rest: number }> = {
  "ちいかわ": { lag: 1.3, speed: 1.55, run: 3.1, rest: 1.6 },
  "ハチワレ": { lag: 0.7, speed: 1.75, run: 3.8, rest: 1.3 },
  "うさぎ": { lag: 0.15, speed: 2.1, run: 2.6, rest: 1.1 },
  "モモンガ": { lag: 1.9, speed: 1.7, run: 3.4, rest: 1.9 },
};

const TOUCH = 1;
const STILL = { x: 0, z: 0 };
const toward = (from: Point, to: Point, near = 0.15) => {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const d = Math.hypot(dx, dz);
  return d < near ? STILL : { x: dx / d, z: dz / d };
};
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const stand = (extra?: Partial<PlayMove>): PlayMove => ({ direction: STILL, speed: 0, ...extra });
const go = (direction: Point, speed: number, extra?: Partial<PlayMove>): PlayMove => (direction === STILL ? stand(extra) : { direction, speed, ...extra });

/** 追いかけて、つかまえる。つかまった子は喜んでから、また逃げる。 */
function tag({ field, friends }: Players): Rules {
  const runners = friends.map((name, i) => ({ name, style: PLAY_STYLES[name], free: PLAY_STYLES[name].lag, clock: i * 1.1, caught: 0 }));
  let count = 0;
  const setup = {
    player: pointIn(field, -field.length / 2 + 0.6),
    friends: friends.map((_, i) => pointIn(field, field.length * 0.2 + (i % 2) * 0.8, (i - 1) * Math.min(1.5, field.half - 0.4))),
  };
  return {
    setup,
    intro: "おにごっこ！ おいかけて、タッチしよう",
    step(dt, player, positions) {
      let say = null;
      const moves = runners.map((r, i) => {
        const p = positions[i];
        r.clock += dt;
        r.free -= dt;
        r.caught = Math.max(0, r.caught - dt);
        if (r.caught > 0) return stand({ pose: "cheer" });
        if (r.free > 0) return stand({ pose: "wave" });
        if (gap(p, player) < TOUCH) {
          count++;
          say = `${r.name}にタッチ！`;
          r.caught = 2;
          r.free = 2 + r.style.lag;
          return stand({ pose: "cheer" });
        }
        // ときどき息をつくので、追いつける
        if (r.clock % (r.style.run + r.style.rest) > r.style.run) return stand({});
        const away = toward(player, p, 0);
        const sway = Math.sin(r.clock * (1.3 + i * 0.4)) * 0.8;
        let [x, z] = [away.x - away.z * sway, away.z + away.x * sway];
        const { along, across } = localIn(field, p);
        const edge = Math.abs(along) > field.length / 2 - 1 || Math.abs(across) > field.half - 0.6;
        if (edge) {
          const home = toward(p, field, 0);
          [x, z] = [x + home.x * 2, z + home.z * 2];
        }
        const length = Math.hypot(x, z) || 1;
        return { direction: { x: x / length, z: z / length }, speed: r.style.speed };
      });
      return { moves, say, status: `タッチ ${count}回` };
    },
    ending: () => (count >= 3 ? `${count}回タッチ！ みんな、にこにこ` : count ? `${count}回タッチ！ たくさん走ったね` : "みんな速かったね！ 走って楽しかった！"),
  };
}

const LOOK_GRACE = 0.45;
const MOVING = 0.25;

/** 呼ぶ子が後ろを向いている間に近づく。振り向いた時に動いていると、出発の所へもどる。 */
function daruma({ field, friends, random }: Players): Rules {
  const [caller, ...rest] = [...friends].sort((a, b) => Number(b === "ハチワレ") - Number(a === "ハチワレ"));
  const goal = pointIn(field, field.length / 2 - 0.5);
  const startOf = (across: number) => pointIn(field, -field.length / 2 + 0.5, across);
  const runners = rest.map((name, i) => ({ name, style: PLAY_STYLES[name], start: startOf(i ? 1.2 : -1.2), wobble: false }));
  const setup = { player: startOf(0), friends: friends.map((name) => (name === caller ? goal : runners.find((r) => r.name === name).start)) };
  let phase = "call";
  let left = 2;
  let time = 0;
  let before: Point | null = null;
  let touched = 0;
  const forward = Math.atan2(field.dir.x, field.dir.z);

  return {
    setup,
    intro: `${caller}が後ろを向いている間に近づこう`,
    step(dt, player, positions) {
      let say = null;
      let playerTo = null;
      const places: (Point | null)[] = positions.map(() => null);
      time += dt;
      left -= dt;
      if (left <= 0) {
        phase = phase === "call" ? "look" : "call";
        left = phase === "call" ? 1.2 + random() * 1.4 : 2.2;
        time = 0;
        say = phase === "call" ? "だるまさんが…" : "ころんだ！";
        // ときどき1人がぐらつくので、見ている側も笑える
        for (const r of runners) r.wobble = phase === "look" && random() < 0.25;
      }
      const speed = before && dt > 0 ? gap(before, player) / dt : 0;
      if (phase === "look" && time > LOOK_GRACE && speed > MOVING) {
        playerTo = setup.player;
        say = "ころんじゃった！ もう一回";
        time = -Infinity;
      }
      let arrived = gap(player, goal) < TOUCH + 0.2;
      const moves = friends.map((name, i) => {
        if (name === caller) return stand({ heading: phase === "call" ? forward : forward + Math.PI, pose: phase === "look" ? null : "eat" });
        const r = runners.find((o) => o.name === name);
        const p = positions[i];
        if (phase === "look") {
          if (r.wobble && time > 0.7) {
            r.wobble = false;
            places[i] = r.start;
            say = `${name}がぐらり！ くすくす`;
          }
          const stopping = time >= 0 && time < r.style.lag * 0.15;
          return stopping ? go(toward(p, goal), 1) : stand(r.wobble ? { pose: "dance" } : {});
        }
        if (time < r.style.lag * 0.6) return stand({});
        if (gap(p, goal) < TOUCH + 0.2) {
          places[i] = r.start;
          return stand({});
        }
        return go(toward(p, goal), 0.6 + r.style.speed * 0.25);
      });
      if (arrived && !playerTo) {
        touched++;
        say = "タッチ！ にげろー！";
        playerTo = setup.player;
        runners.forEach((r) => (places[friends.indexOf(r.name)] = r.start));
        phase = "call";
        left = 2.5;
        time = 0;
      }
      before = playerTo ?? { x: player.x, z: player.z };
      return { moves, say, playerTo, places, status: `タッチ ${touched}回` };
    },
    ending: () => (touched ? `${touched}回タッチできた！ みんなで大笑い` : "ころんでも楽しかったね！ みんなにこにこ"),
  };
}

const READY = 3.2;
const AFTER_FIRST = 8;
const REST = 2.2;

/** 端から端へ何本も走る。次の1本は、着いた所から反対向きに走る。 */
function race({ field, friends, random }: Players): Rules {
  const lane = (i: number) => (i - 1.5) * ((field.half - 0.3) / 1.5);
  const names = [null, ...friends];
  const at = (end: number, i: number) => pointIn(field, end * (field.length / 2 - 0.5), lane(i));
  let end = -1;
  let phase = "ready";
  let time = 0;
  let paces: { lag: number; speed: number }[] = [];
  let order: number[] = [];
  let wins = 0;
  let heats = 0;
  let firstAt = 0;
  return {
    setup: { player: at(-1, 0), friends: friends.map((_, i) => at(-1, i + 1)) },
    intro: "かけっこ！ 「どん！」で向こうの旗まで走ろう",
    step(dt, player, positions) {
      let say = null;
      let playerTo = null;
      time += dt;
      const past = (p: Point, line: number) => localIn(field, p).along * -end >= line;
      if (phase === "ready") {
        // 合図より先に出たら、線へもどす
        if (past(player, -field.length / 2 + 1.1)) playerTo = at(end, 0);
        if (time >= READY) {
          phase = "run";
          time = 0;
          order = [];
          paces = friends.map((name) => ({ lag: PLAY_STYLES[name].lag * 0.3 + random() * 0.05, speed: PLAY_STYLES[name].speed * (0.92 + random() * 0.16) }));
          say = "どん！";
        }
      } else if (phase === "run") {
        const here = [player, ...positions];
        here.forEach((p, i) => {
          if (!order.includes(i) && past(p, field.length / 2 - 0.8)) order.push(i);
        });
        if (order.length && !firstAt) firstAt = time;
        if (order.includes(0) || (firstAt && time - firstAt > AFTER_FIRST)) {
          heats++;
          if (order[0] === 0) wins++;
          say = order[0] === 0 ? "いちばん！ やったね" : `${names[order[0]]}がいちばん！ みんな、がんばった`;
          phase = "rest";
          time = 0;
          firstAt = 0;
        }
      } else if (time >= REST) {
        end = -end;
        phase = "ready";
        time = 0;
        say = "反対向きで、よーい…";
      }
      const moves = friends.map((_, i) => {
        const p = positions[i];
        if (phase === "ready") return go(toward(p, at(end, i + 1)), 1.8, { heading: Math.atan2(-end * field.dir.x, -end * field.dir.z) });
        const goal = at(-end, i + 1);
        if (phase === "rest") return gap(p, goal) < 0.3 ? stand({ pose: "cheer" }) : go(toward(p, goal), paces[i].speed);
        return time < paces[i].lag ? stand({}) : go(toward(p, goal), paces[i].speed);
      });
      return { moves, say, playerTo, status: heats ? `いちばん ${wins}/${heats}本` : "よーい…" };
    },
    ending: () => (wins ? `${wins}本いちばん！ いい汗かいたね` : "みんな速かった！ いい汗かいたね"),
  };
}

const RULES: Record<string, (players: Players) => Rules> = { tag, daruma, race };

/**
 * 1回の遊び。friends は操作中でない3体の名前。
 * update は、仲間それぞれの動き moves と、知らせ say、置き直し playerTo と places、残り秒数、終わりを返す。
 */
export function createMatch(id: string, { field, friends, random = Math.random }: Omit<Players, "random"> & Partial<Players>) {
  const game = GAMES.find((g) => g.id === id);
  const rules = RULES[id]({ field, friends, random });
  let left = game.seconds;
  return {
    game,
    setup: rules.setup,
    intro: rules.intro,
    update(dt: number, player: Point, positions: Point[]) {
      left = Math.max(0, left - dt);
      const out = rules.step(dt, player, positions);
      return { ...out, left, done: left === 0, ending: left === 0 ? rules.ending() : null };
    },
  };
}
