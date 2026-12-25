// 役割のある住人の1日。いつ、どこで、何をするかと、そこまでの歩き方を決める。描画には依存しない。
// 居場所は時計だけから決まる。保存すると、開き直したときや昼夜を手で切り替えたときに時計と食い違う。
import { CYCLE_SECONDS, DAWN_TIME, NIGHT_TIME } from "./daytime.ts";
import { pointOn, polyline } from "./layout.ts";
import type { Point } from "./movement.ts";

export type Slot = "morning" | "day" | "evening" | "night";

// 夜の始まりと朝の始まりは、「よる」「ひる」で時計が飛ぶ先に合わせる
export const SLOTS: { slot: Slot; name: string; start: number }[] = [
  { slot: "morning", name: "朝", start: DAWN_TIME },
  { slot: "day", name: "昼", start: 90 },
  { slot: "evening", name: "夕方", start: 215 },
  { slot: "night", name: "夜", start: NIGHT_TIME },
];
export const WALK_SPEED = 1.2;

const wrap = (time: number) => ((time % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
export const slotSeconds = (slot: Slot) => {
  const i = SLOTS.findIndex((s) => s.slot === slot);
  return wrap(SLOTS[(i + 1) % SLOTS.length].start - SLOTS[i].start);
};

/** 予定の1か所。座標はエリアの中心が原点。 */
export interface Spot extends Point {
  face: number;
  /** 地図と掲示板に出す、いましていること。 */
  doing: string;
  /** 話しかけたときの一言。 */
  line?: string;
  pose?: "wave" | "sit" | "eat" | "cheer" | "dance";
  /** 眠る所。呼び鈴を鳴らすまで姿が見えない。 */
  sleep?: boolean;
  lift?: number; reach?: number; hop?: number;
  /** 物に囲まれた場所へ出入りするときに通る点。ここからは、ひとまたぎする。 */
  via?: Point;
  /** 持ち場と違うエリアへ出かける先。省くと持ち場のエリア。 */
  area?: string;
  /** お店を開けに来る所。利用者に見えていても現れてよい。 */
  opens?: boolean;
}
/** "post" は area.ts の residents に書いた持ち場。配列は、その時間帯を等分して順に回る。 */
export type Entry = "post" | Spot;
export type Plan = Record<string, Record<Slot, Entry | Entry[]>>;

export const PLAN: Plan = {
  cook: {
    morning: "post",
    day: { x: 1, z: -1, face: 0.6, doing: "きのこを見くらべている", line: "いいきのこ、ないかなあ" },
    evening: { x: 12.8, z: -3.2, face: -0.6, doing: "お店の前でひと休み", line: "夜の分の仕込み、おわったよ", pose: "sit" },
    night: { x: 9, z: 6.1, face: Math.PI, doing: "おうちでねむっている", line: "ふわぁ…注文？ いいよ", sleep: true },
  },
  gourmet: {
    morning: "post",
    day: { x: 10.7, z: -4.1, face: Math.PI / 2, doing: "屋台をのぞいている", line: "今日の屋台、いいにおい！", pose: "wave" },
    evening: { x: 7.6, z: -12.4, face: Math.PI, doing: "たいやきを待っている", line: "焼きたてが食べたくて", pose: "eat" },
    night: { x: 6.3, z: 17.8, face: 0.4, doing: "おうちでねむっている", line: "むにゃ…おかわり…あ、おはよう", sleep: true },
  },
  bookseller: {
    morning: "post",
    day: { x: -1.9, z: 1.7, face: -1.3, doing: "掲示板にお知らせを貼っている", line: "お知らせ、読んでいってね" },
    evening: { x: -5.2, z: 11.2, face: -Math.PI / 2, doing: "池のほとりで読書", line: "ここは、本がすすむんです", pose: "sit" },
    night: { x: 8, z: -31.8, face: Math.PI, doing: "おうちでねむっている", line: "はい…起きてますよ、本の話ですか？", sleep: true },
  },
  explorer: {
    morning: "post",
    day: { x: -5.4, z: -19.6, face: 0.15, doing: "風車のまわりを見はっている", line: "高い所は、遠くまで見えそうだ" },
    evening: { x: -12.6, z: 23.8, face: 0.5, doing: "ほら穴の前で探検の練習", line: "奥には、何があるかな", pose: "cheer" },
    night: { x: 12, z: -7.9, face: -0.9, doing: "小屋でねむっている", line: "むっ、出発の時間か…？", sleep: true },
  },
};

/** 持ち場の見回りに使う、area.ts の居場所。 */
export interface Post extends Point { who: string; face: number; area?: string; lift?: number; reach?: number; hop?: number }
const POST_DOING: Record<string, { doing: string; via?: Point }> = {
  cook: { doing: "ラーメン屋でお店番", via: { x: 9.6, z: -3.4 } },
  gourmet: { doing: "食卓でごはん" },
  bookseller: { doing: "本の屋台の店番" },
  explorer: { doing: "受付で地図を広げている" },
};
const REACH = 1.7;
export const slotAt = (time: number): Slot => {
  const t = wrap(time);
  return SLOTS.find(({ slot, start }) => wrap(t - start) < slotSeconds(slot)).slot;
};

/** 時間帯を割った予定の1こま。key は、行き先が変わったかを見分ける値。 */
export interface Stop extends Spot { key: string; post: boolean; slot: Slot; start: number; seconds: number }
export interface Due { stop: Stop; from: Stop; elapsed: number }
interface Change { who: string; slot: Slot; entry: Entry | Entry[]; when: () => boolean }

export class Routine {
  posts: Map<string, Post>;
  plan: Plan;
  changes: Change[] = [];

  /** posts は、エリアの中心を原点にした持ち場。 */
  constructor(posts: Post[], plan: Plan = PLAN) {
    this.plan = plan;
    this.posts = new Map(posts.filter(({ who }) => plan[who]).map((post) => [post.who, post]));
  }

  get residents() {
    return [...this.posts.keys()];
  }

  /**
   * when が真の間、who の slot の予定を entry に差し替える。あとから足した方が勝つ。
   * when を省くと、いつも差し替える。
   */
  change(who: string, slot: Slot, entry: Entry | Entry[], when: () => boolean = () => true) {
    this.changes.push({ who, slot, entry, when });
  }

  entriesOf(who: string, slot: Slot): Entry[] {
    const changed = this.changes.findLast((c) => c.who === who && c.slot === slot && c.when());
    return [changed?.entry ?? this.plan[who][slot]].flat();
  }

  /** 持ち場のこま。slot の予定が差し替わっていても、呼び戻すときはここへ立たせる。 */
  homeStop(who: string): Stop {
    return this.stopAt(who, "post", { slot: "morning", start: 0, seconds: slotSeconds("morning") });
  }

  stopAt(who: string, entry: Entry, when: { slot: Slot; start: number; seconds: number }): Stop {
    const post = this.posts.get(who);
    const spot: Spot = entry === "post"
      ? { x: post.x, z: post.z, face: post.face, lift: post.lift, reach: post.reach, hop: post.hop, ...POST_DOING[who] }
      : entry;
    const area = spot.area ?? post.area;
    return { reach: REACH, ...spot, area, post: entry === "post", ...when, key: `${area},${spot.x},${spot.z},${spot.doing}` };
  }

  stopsIn(who: string, { slot, start }: { slot: Slot; start: number }): Stop[] {
    const entries = this.entriesOf(who, slot);
    const seconds = slotSeconds(slot) / entries.length;
    return entries.map((entry, i) => this.stopAt(who, entry, { slot, seconds, start: wrap(start + seconds * i) }));
  }

  /** 1日分のこま。朝から順。 */
  stopsOf(who: string): Stop[] {
    return SLOTS.flatMap((slot) => this.stopsIn(who, slot));
  }

  /** time に向かっている（着いている）こまと、その前にいたこま。 */
  due(who: string, time: number): Due {
    // 住人の数だけ毎刻み呼ぶので、1日分は作らない
    const t = wrap(time);
    const now = SLOTS.findIndex(({ slot, start }) => wrap(t - start) < slotSeconds(slot));
    const stops = this.stopsIn(who, SLOTS[now]);
    // 割り算の誤差で、終わりぎわに次のこまを指さないようにする
    const i = Math.min(stops.length - 1, Math.floor(wrap(t - SLOTS[now].start) / stops[0].seconds));
    return { stop: stops[i], from: stops[i - 1] ?? this.stopsIn(who, SLOTS.at(now - 1)).at(-1), elapsed: wrap(t - stops[i].start) };
  }
}

type Line = ReturnType<typeof polyline>;
/** from から to への歩く点の列。from が予定の場所なら、via を持つ。 */
export type Finder = (from: Point & { via?: Point }, to: Stop) => Point[];

/** finder に渡す道すじに、出入り口のひとまたぎを足す。 */
export function walkVia(find: (from: Point, to: Point, area?: string) => Point[] | null): Finder {
  return (from, to) => {
    const [out, back] = [from.via ?? from, to.via ?? to];
    const points = find(out, back, to.area) ?? [out, back];
    return [...(from.via ? [from] : []), ...points, ...(to.via ? [to] : [])].map(({ x, z }) => ({ x, z }));
  };
}

const between = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const HOP_HEIGHT = 0.5;
/** 回り道を入れても、町のどこからでも来る店番（opens）を除けば、道のりはまっすぐの長さのこれだけに収まる。どの予定でも成り立つことは、テストで確かめている。 */
export const DETOUR = { times: 1.5, metres: 25 };

/** 住人1人の、いまの歩き具合。 */
export class Stroll {
  routine: Routine;
  who: string;
  finder: Finder;
  stop: Stop;
  from: Stop;
  path: Line;
  walked = 0;
  /** 予定の道すじを歩いている間は true。途中から求め直したら false。 */
  onPlan = false;
  lines = new Map<string, Line>();
  /** 別のエリアへ移ってよいか。歩いてつながらないので、移る様子が映る間は止める。 */
  mayMove: (from: Stop, to: Stop) => boolean = () => true;

  constructor(routine: Routine, who: string, finder: Finder) {
    this.routine = routine;
    this.who = who;
    this.finder = finder;
  }

  lineOf(from: Stop, to: Stop) {
    const key = `${from.key}>${to.key}`;
    if (!this.lines.has(key)) {
      const points = from.key === to.key || from.area !== to.area ? [to] : this.finder(from, to);
      this.lines.set(key, polyline(points.length > 1 ? points : [points[0], points[0]]));
    }
    return this.lines.get(key);
  }

  /** 時計どおりの場所へ置く。 */
  place(time: number) {
    const { stop, from, elapsed } = this.routine.due(this.who, time);
    if (this.stays(stop)) {
      this.walked = this.path.length;
      return;
    }
    if (!this.onPlan || this.stop.key !== stop.key || this.from.key !== from.key) {
      this.stop = stop;
      this.from = from;
      // 着いたあとは道すじを使わない。起動のときはどの住人も着いているので、探さずに済ませる
      const longest = between(from, stop) * DETOUR.times + DETOUR.metres;
      if (!stop.opens && elapsed * WALK_SPEED > longest) return this.stay(stop);
      this.path = this.lineOf(from, stop);
      this.onPlan = true;
    }
    this.walked = Math.min(this.path.length, elapsed * WALK_SPEED);
  }

  /**
   * seen は利用者に見えている間。見えない間は道のりの計算だけで時計に合わせ、見えている間は途切れずに歩く。
   * held は依頼や話の相手として待つ間（行き先を変えない）、waiting は話しかけられて立ち止まる間。
   */
  update(dt: number, time: number, { seen = false, held = false, waiting = false } = {}) {
    if (!this.path) return this.place(time);
    if (held) {
      if (!seen) this.walked = this.path.length;
      else if (!waiting) this.walked = Math.min(this.path.length, this.walked + dt * WALK_SPEED);
      return;
    }
    if (!seen) return this.place(time);
    const { stop } = this.routine.due(this.who, time);
    if (stop.key !== this.stop.key && stop.area !== this.stop.area) {
      if (!this.stays(stop)) this.stay(stop);
    } else if (stop.key !== this.stop.key) {
      const points = this.finder({ ...this.point, via: this.arrived ? this.stop.via : undefined }, stop);
      this.from = this.stop;
      this.stop = stop;
      this.path = polyline(points.length > 1 ? points : [points[0], points[0]]);
      this.walked = 0;
      this.onPlan = false;
    }
    if (!waiting) this.walked = Math.min(this.path.length, this.walked + dt * WALK_SPEED);
  }

  stays(next: Stop) {
    return Boolean(this.stop) && next.area !== this.stop.area && !this.mayMove(this.stop, next);
  }

  /** 予定に関わらず、いますぐ stop に立たせる。 */
  stay(stop: Stop) {
    this.stop = this.from = stop;
    this.path = this.lineOf(stop, stop);
    this.walked = this.path.length;
    this.onPlan = false;
  }

  get arrived() {
    return this.walked >= this.path.length;
  }

  get point(): Point {
    return this.arrived ? { x: this.stop.x, z: this.stop.z } : pointOn(this.path, this.walked);
  }

  /** 進む向き。着いたら、その場所の向き。 */
  get heading() {
    if (this.arrived) return this.stop.face;
    const ahead = pointOn(this.path, Math.min(this.path.length, this.walked + 0.3));
    const here = this.point;
    return Math.atan2(ahead.x - here.x, ahead.z - here.z);
  }

  /** 足元の高さ。踏み台に出入りするときは、ひとまたぎする。 */
  get lift() {
    const { stop, from, walked, path } = this;
    if (this.arrived) return stop.lift ?? 0;
    for (const [spot, along] of [[stop, path.length - walked], [from, walked]] as const) {
      const span = spot.lift && spot.via ? between(spot, spot.via) : 0;
      if (along < span) return spot.lift * (1 - along / span) + Math.sin((Math.PI * along) / span) * HOP_HEIGHT;
    }
    return 0;
  }
}

/** 2話まで聞き終えた探検家が、昼に1日1地区ずつ回る所。草原の地区の順。 */
export const TOUR: Spot[] = [
  { area: "meadow", x: 17.6, z: -30.4, face: 0, doing: "住宅地を見回っている", line: "きょうは住宅地を探検だ" },
  { area: "meadow", x: -30, z: -12, face: 1.6, doing: "公園を見回っている", line: "きょうは公園を探検だ" },
  { area: "meadow", x: -26, z: 24, face: 3.1, doing: "水辺を見回っている", line: "きょうは水辺を探検だ" },
  { area: "meadow", x: 24, z: 24, face: -1.6, doing: "畑を見回っている", line: "きょうは畑を探検だ" },
];
export const WATERSIDE: Spot = { area: "meadow", x: -18, z: 30.4, face: 0, doing: "水辺でスープの鍋を見ている", line: "湯気を見ていると、落ちつくね" };
export const SNACKS: Spot = { area: "meadow", x: 29, z: 19.5, face: -1.6, doing: "畑のそばでおやつを配っている", line: "はい、ひとつどうぞ", pose: "wave" };
export const READING: Spot = { area: "meadow", x: -36, z: -19, face: 1.6, doing: "あずまやで本を読んでいる", line: "むかし、むかし…", pose: "sit" };
/** 丸太のそばの「まるた屋」の店番が立つ所。 */
export const KEEPING: Spot = { area: "meadow", x: -5.7, z: 5.35, face: 1.6, doing: "まるた屋で店番をしている", line: "まるた屋へようこそ", opens: true };

/** 話の進み具合で、住人の予定を差し替える。told は「その後の話」を聞き終えたか。 */
export function settle(routine: Routine, { told, keeper }: { told: (who: string) => boolean; keeper: () => string | null }, day: () => number) {
  routine.change("cook", "morning", WATERSIDE, () => told("cook"));
  routine.change("gourmet", "evening", SNACKS, () => told("gourmet"));
  routine.change("bookseller", "night", READING, () => told("bookseller"));
  TOUR.forEach((spot, i) => routine.change("explorer", "day", spot, () => told("explorer") && day() % TOUR.length === i));
  for (const who of routine.residents) {
    for (const slot of ["evening", "night"] as Slot[]) routine.change(who, slot, KEEPING, () => keeper() === who);
  }
}
