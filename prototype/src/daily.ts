// 日替わりの依頼。日付と町の形だけから今日の3つを組み立てる。描画と画面に依存しない。
// 場所を数字で書かず道と建物から選ぶのは、エリアが広がっても終えられる依頼になるようにするため。
import { RUN_SPEED } from "./character.js";
import { CAR, FOOT, START } from "./economy.ts";
import { pointOn, polyline } from "./layout.js";
import type { Mission, MissionPoint, MissionStage } from "./missions.ts";
import type { Obstacle, Point, Rect } from "./movement.ts";
import { inSteps, type Steps } from "./piecemeal.ts";
import { createRouter } from "./route.ts";
import { placesIn } from "./route-guide.ts";
import { TALK_SPOTS } from "./stories.ts";
import { NAMES } from "./story-text.ts";

export type DailyType = "deliver" | "collect" | "find" | "photo" | "fish";
export const TYPES: DailyType[] = ["deliver", "collect", "find", "photo", "fish"];
export const PER_DAY = 3;
export const TITLES: Record<DailyType, string> = {
  deliver: "日替わり：おとどけ", collect: "日替わり：あつめもの", find: "日替わり：さがしもの",
  photo: "日替わり：しゃしん", fish: "日替わり：つり",
};

interface Area {
  id: string; name: string; center: Point; roads: { points: Point[] }[]; passages: Point[][]; obstacles: Obstacle[];
  landmarks: (Point & { kind: string; r: number })[]; doorstep?: Point; notice?: Point;
  [extra: string]: any;
}
export interface DailyWorld { areas: Area[]; bounds: Rect[] }
export interface Daily { type: DailyType; about: string; mission: Mission }

// 依頼の1分あたりの額。economy.ts の BAND の中で、ふつうの依頼と同じくらい
const YEN_PER_MINUTE = 240;
// 掲示板はどこからでも開けるので、時間はいちばん遠いエリアから受けても歩いて間に合う長さにする
const SLACK = 1.6;
const SPARE_SECONDS = 45;
/** 着いてから、その場ですること（探す、構える、浮きを待つ）にかかる秒数。 */
const SEARCH_SECONDS = 25;
const PHOTO_SECONDS = 15;
const FISH_SECONDS = 25;

export const COLLECT_COUNT = 5;
export const FOUND_RADIUS = 1;
export const PHOTO_RADIUS = 7;
export const FISH_RADIUS = 9;
const ITEM_MARGIN = 0.7;

const PARCELS = ["おにぎり", "お花", "焼きたてパン", "手紙", "ジャムのびん"];
const COLLECTIBLES = [
  { kind: "book", name: "落ちた本", count: "冊" },
  { kind: "weed", name: "のびた草", count: "本" },
];
const LOST = ["手帳", "絵本", "日記帳", "地図帳"];
const SUBJECTS: Record<string, string> = {
  pudding: "大きなプリン", taiyaki: "たい焼き屋", stall: "屋台", bookshop: "本屋", boat: "ボート", campfire: "たき火",
  castle: "砂のお城", stage: "舞台", circus: "サーカスの小屋", ferris: "観覧車", windmill: "風車", cave: "ほら穴",
  sphinx: "石の像", mushhouse: "きのこの家",
};

const two = (n: number) => String(n).padStart(2, "0");
/** 端末のその土地の日付。 */
export const dayKeyOf = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;

/** 同じ言葉からは、どの端末でも同じ並びの乱数が出る（mulberry32）。 */
function randomFrom(words: string) {
  let seed = 2166136261;
  for (let i = 0; i < words.length; i++) seed = Math.imul(seed ^ words.charCodeAt(i), 16777619);
  return () => {
    let t = (seed = (seed + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], random: () => number) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1));
    [out[i], out[k]] = [out[k], out[i]];
  }
  return out;
}

const between = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const gapTo = (p: Point, o: Obstacle) => ("r" in o ? between(p, o) - o.r
  : Math.hypot(Math.max(o.minX - p.x, 0, p.x - o.maxX), Math.max(o.minZ - p.z, 0, p.z - o.maxZ)));
/** 何十万回も調べるので、離れた物は、測る前に外す。 */
const mayTouch = (p: Point, o: Obstacle) => ("r" in o
  ? Math.abs(p.x - o.x) < o.r + ITEM_MARGIN + 0.01 && Math.abs(p.z - o.z) < o.r + ITEM_MARGIN + 0.01
  : p.x > o.minX - ITEM_MARGIN && p.x < o.maxX + ITEM_MARGIN && p.z > o.minZ - ITEM_MARGIN && p.z < o.maxZ + ITEM_MARGIN);
const round = ({ x, z }: Point) => ({ x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 });

/** 町の形から、依頼に使える場所を先に洗い出しておく。 */
function surveyOf({ areas, bounds }: DailyWorld) {
  const obstacles = areas.flatMap((area) => area.obstacles);
  const clear = (p: Point) => bounds.some((b) => p.x > b.minX + 1 && p.x < b.maxX - 1 && p.z > b.minZ + 1 && p.z < b.maxZ - 1)
    && !obstacles.some((o) => mayTouch(p, o) && gapTo(p, o) < ITEM_MARGIN);
  const around = (center: Point, radii: number[]) => radii.flatMap((r) => Array.from({ length: 12 }, (_, i) =>
    round({ x: center.x + r * Math.sin((i * Math.PI) / 6), z: center.z + r * Math.cos((i * Math.PI) / 6) }))).filter(clear);

  const roadside = areas.flatMap((area) => area.roads.flatMap(({ points }) => {
    const line = polyline(points);
    return [0.2, 0.35, 0.5, 0.65, 0.8].map((t) => ({ area, at: round(pointOn(line, line.length * t)) }));
  })).filter(({ at }) => clear(at));

  const subjects = areas.flatMap((area) => area.landmarks.filter(({ kind }) => SUBJECTS[kind]).flatMap((mark) => {
    const spots = around(mark, [mark.r + 1.5, mark.r + 3]);
    return spots.length ? [{ area, name: SUBJECTS[mark.kind], spots }] : [];
  }));

  const partners = Object.values(TALK_SPOTS).flatMap(({ key, area: id, x, z }) => {
    const area = areas.find((a) => a.id === id);
    return area ? [{ area, name: NAMES[key], at: { x: area.center.x + x, z: area.center.z + z } }] : [];
  });

  const waters = placesIn(areas).filter(({ kind }) => kind === "fishing");
  const board = areas.find((area) => area.notice).notice;
  // 道の終わりにあり、どのエリアからも受けに来られる所
  const doors = areas.flatMap((area) => (area.doorstep ? [area.doorstep] : []));
  const router = createRouter(areas);
  const lengths = new Map<string, number>();
  const walk = (from: Point, to: Point): number => {
    const key = `${from.x},${from.z},${to.x},${to.z}`;
    if (!lengths.has(key)) lengths.set(key, router.route(from, to)?.length ?? between(from, to));
    return lengths.get(key);
  };
  return { around, roadside, subjects, partners, waters, board, doors, walk };
}

const surveys = new WeakMap<DailyWorld, ReturnType<typeof surveyOf>>();
type Survey = ReturnType<typeof surveyOf>;

/** 依頼の中身。path は順に向かう場所で、extra は着いてからの秒数。 */
interface Plan { about: string; stages: MissionStage[]; path: { at: Point; speed: number }[]; extra: number }

const flag = (targets: MissionPoint[], text: string, short: string, done: (player: any) => boolean) => ({
  targets, text, short,
  update: (_dt: number, player: any) => (done(player) ? { type: "done" } : null),
});

const PLANS: Record<DailyType, (survey: Survey, random: () => number) => Plan | null> = {
  deliver({ roadside, partners, walk }, random) {
    const to = shuffle(partners, random)[0];
    if (!to) return null;
    const item = shuffle(PARCELS, random)[0];
    const from = shuffle(roadside, random).find(({ at }) => walk(at, to.at) > 20);
    if (!from) return null;
    return {
      about: `${from.area.name}で${item}を受け取って、${to.name}に届ける`,
      stages: [
        { text: `${from.area.name}で${item}を受け取ろう`, short: `${item}を受け取る`, targets: [{ ...from.at }] },
        { text: `${to.area.name}の${to.name}に届けよう`, short: `${to.name}へ届ける`, carry: true, targets: [{ ...to.at }] },
      ],
      path: [{ at: from.at, speed: CAR }, { at: to.at, speed: CAR }],
      extra: 0,
    };
  },

  collect({ roadside, around }, random) {
    const thing = shuffle(COLLECTIBLES, random)[0];
    for (const { area, at } of shuffle(roadside, random)) {
      const items: Point[] = [];
      for (const p of shuffle(around(at, [2, 3.5, 5]), random)) {
        if (items.every((q) => between(p, q) > 2)) items.push(p);
        if (items.length < COLLECT_COUNT) continue;
        const text = `${thing.name}を${COLLECT_COUNT}${thing.count}、歩いて集めよう`;
        return {
          about: `${area.name}で${thing.name}を${COLLECT_COUNT}${thing.count}集める`,
          stages: [{ text, short: `${thing.name}を集める`, kind: thing.kind, onFoot: true, radius: 0.9, targets: items }],
          path: [{ at: items[0], speed: CAR }, ...items.slice(1).map((p) => ({ at: p, speed: FOOT }))],
          extra: 0,
        };
      }
    }
    return null;
  },

  find({ roadside, around }, random) {
    const name = shuffle(LOST, random)[0];
    for (const { area, at } of shuffle(roadside, random)) {
      const [hidden] = shuffle(around(at, [4, 6]), random);
      if (!hidden) continue;
      const short = `${name}を探す`;
      const text = `${area.name}の光の近くで、落ちた${name}を歩いて探そう`;
      const targets: MissionPoint[] = [{ ...at }, { ...hidden, hidden: true, kind: "book" }];
      return {
        about: `${area.name}で落とした${name}を見つける`,
        stages: [{
          text, short, targets,
          play: ([, goal]: MissionPoint[]) => flag(targets, text, short,
            (p) => !p.driving && between(p, goal) < FOUND_RADIUS + (p.reach ?? 0)),
        }],
        path: [{ at, speed: CAR }],
        extra: SEARCH_SECONDS,
      };
    }
    return null;
  },

  photo({ subjects }, random) {
    const subject = shuffle(subjects, random)[0];
    if (!subject) return null;
    const at = shuffle(subject.spots, random)[0];
    const text = `${subject.name}のそばで、写真を1枚撮ろう（「☰」の「写真を撮る」かPキー）`;
    const short = "写真を撮る";
    return {
      about: `${subject.area.name}の${subject.name}の写真を撮る`,
      stages: [{
        text, short, targets: [{ ...at }],
        play([spot]: MissionPoint[]) {
          let taken = false;
          return { ...flag([spot], text, short, () => taken), snapped: (from: Point) => (taken ||= between(from, spot) < PHOTO_RADIUS) };
        },
      }],
      path: [{ at, speed: CAR }],
      extra: PHOTO_SECONDS,
    };
  },

  fish({ waters }, random) {
    const water = shuffle(waters, random)[0];
    if (!water) return null;
    const at = round(water);
    const text = `${water.label}で、魚を1匹釣ろう`;
    const short = "魚を釣る";
    return {
      about: text.replace("釣ろう", "釣る"),
      stages: [{
        text, short, targets: [{ ...at }],
        play([spot]: MissionPoint[]) {
          let caught = false;
          return { ...flag([spot], text, short, () => caught), fishing: true, caught: (from: Point) => (caught ||= between(from, spot) < FISH_RADIUS) };
        },
      }],
      path: [{ at, speed: CAR }],
      extra: FISH_SECONDS,
    };
  },
};

function* missionOf(type: DailyType, plan: Plan, { board, doors, walk }: Survey): Steps<Mission> {
  let here: Point = board;
  let active = plan.extra;
  let rest = 0;
  for (const [i, { at, speed }] of plan.path.entries()) {
    const length = walk(here, at);
    active += length / speed;
    if (i) rest += length;
    here = at;
    yield;
  }
  let farthest = walk(board, plan.path[0].at);
  for (const door of doors) {
    farthest = Math.max(farthest, walk(door, plan.path[0].at));
    yield;
  }
  const seconds = Math.ceil((Math.max(active * SLACK, (farthest + rest) / RUN_SPEED + plan.extra) + SPARE_SECONDS) / 10) * 10;
  return {
    title: TITLES[type], start: { x: board.x, z: board.z }, stages: plan.stages, seconds,
    estimate: Math.round(active), flat: true, spot: true, retry: "掲示板でもう一度受けられるよ",
    reward: Math.round((YEN_PER_MINUTE * (Math.round(active) + START)) / 600) * 10,
  };
}

/**
 * その日の依頼。rod は釣り竿を持っているか。持っていない日は、釣りの代わりに別の型を出す。
 * 型ごとに別の乱数にするのは、持ち物で型が入れ替わっても、ほかの依頼の中身が変わらないようにするため。
 */
export const dailiesFor = inSteps(function* (day: string, world: DailyWorld, { rod = false } = {}): Steps<Daily[]> {
  if (!surveys.has(world)) surveys.set(world, surveyOf(world));
  yield;
  const survey = surveys.get(world);
  const list: Daily[] = [];
  for (const type of shuffle(TYPES, randomFrom(day))) {
    if (list.length === PER_DAY || (type === "fish" && !rod)) continue;
    const plan = PLANS[type](survey, randomFrom(`${day}:${type}`));
    yield;
    if (plan) list.push({ type, about: plan.about, mission: yield* missionOf(type, plan, survey) });
  }
  return list;
});

interface Drawer { read(): any; write(value: unknown): boolean }
interface DayRecord { rod: boolean; done: DailyType[] }
interface Saved { days: { [day: string]: DayRecord }; taken: { day: string; type: DailyType } | null }

// 途中の依頼を日をまたいで続ける分と、時計を戻した分より多ければよい
const KEPT_DAYS = 14;
const isDay = (day: unknown): day is string => typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day);

/** 日ごとの受け取り済みと、最後に受けた依頼。ほかのタブの分も見るので、毎回読み直す。 */
export class DailyLog {
  drawer: Drawer;
  // 保存できない環境でも、開いている間は2回受け取れないようにする
  memory: Saved = { days: {}, taken: null };

  constructor(drawer: Drawer) {
    this.drawer = drawer;
  }

  data(): Saved {
    const saved = this.drawer.read();
    const days = { ...this.memory.days };
    for (const [day, record] of Object.entries<any>(saved?.days ?? {})) {
      if (!isDay(day) || !Array.isArray(record?.done)) continue;
      days[day] = { rod: record.rod === true, done: [...new Set([...(days[day]?.done ?? []), ...record.done.filter((t) => TYPES.includes(t))])] };
    }
    const { taken } = saved ?? {};
    return { days, taken: isDay(taken?.day) && TYPES.includes(taken.type) ? { day: taken.day, type: taken.type } : this.memory.taken };
  }

  write({ days, taken }: Saved) {
    const kept = Object.fromEntries(Object.entries(days).sort(([a], [b]) => b.localeCompare(a)).slice(0, KEPT_DAYS));
    this.memory = { days: kept, taken };
    this.drawer.write(this.memory);
  }

  /** その日に釣り竿があったか。日の途中で買っても3つが入れ替わらないよう、初めて見たときに決める。 */
  rodOn(day: string, has: boolean) {
    const record = this.data();
    if (!record.days[day]) {
      record.days[day] = { rod: has, done: [] };
      this.write(record);
    }
    return record.days[day].rod;
  }

  done(day: string, type: DailyType) {
    return Boolean(this.data().days[day]?.done.includes(type));
  }

  /** 報酬を受け取れるなら記録して true。 */
  claim(day: string, type: DailyType) {
    if (this.done(day, type)) return false;
    const record = this.data();
    record.days[day] ??= { rod: false, done: [] };
    record.days[day].done.push(type);
    this.write(record);
    return true;
  }

  take(day: string, type: DailyType) {
    this.write({ ...this.data(), taken: { day, type } });
  }

  get taken() {
    return this.data().taken;
  }
}
