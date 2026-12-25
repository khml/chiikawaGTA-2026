// 町の住人の、続きのある話の進み方。描画と画面に依存しない。せりふは story-text.ts。
import { byDistance } from "./area-sizes.ts";
import { createFriendship } from "./friendship.ts";
import type { Point } from "./movement.ts";

interface Drawer { read(): any; write(record: unknown): unknown }
/** 話で訪ねる場所。座標は、エリア（area）の中心が原点。 */
export interface StorySpot extends Point { key: string; area: string }
/** 話の1段階。spots は、行けば数える場所。 */
export interface Step {
  /** snap は、spots の地区で写真を撮る段階。 */
  type: "talk" | "collect" | "visit" | "concert" | "invite" | "snap";
  to?: string; spots?: StorySpot[];
  /** 済ませる数。省くと spots のすべて。 */
  need?: number;
  /** 着くまでの秒数。 */
  limit?: number;
  thing?: string; night?: boolean;
  /** 朝だけ、夕方か夜だけできる段階。 */
  when?: "morning" | "dusk";
  /** 4人が集まって見える所。 */
  staged?: "log" | "shop";
  /** 看板の色を選ぶ。 */
  choose?: boolean;
  /** 場所に立っている人の見た目（VILLAGER_LOOKS）。 */
  figure?: string; together?: boolean; hidden?: boolean; open?: boolean; photo?: boolean;
}
type StepOptions = Omit<Step, "type" | "spots" | "to">;
interface Progress { step: number; got: string[]; base: number }

export const OWNERS = ["cook", "gourmet", "bookseller", "explorer"];
export const FINALE = "picnic";
/** 8話のあとの、お店を開く話。 */
export const SHOP = "maruta";
export const KEYS = [...OWNERS, FINALE, SHOP];
/** ピクニックまでの、住人1人の話の数。これより後ろの話は、ピクニックを終えると始まる。 */
export const FIRST = 3;
/** 1話、2話、3話を聞ける仲良し度。1話は出会ってすぐ聞けるので、続きがあることが分かる。 */
export const UNLOCK = [0, 8, 16];
export const SOUP_SECONDS = byDistance(180, ["forest", "meadow"]);
/** 話を最後まで聞くと手紙と一緒にもらう、お礼の家具（decor.ts の id）。 */
export const REWARDS: Record<string, string> = { cook: "soupPot", gourmet: "foodMap", bookseller: "nameBook", explorer: "oldCompass", picnic: "picnicRug", maruta: "marutaSign" };
export const SIGN_COLORS = [
  { id: "red", name: "あか", color: "#e2705f" }, { id: "yellow", name: "きいろ", color: "#f2c14e" },
  { id: "green", name: "みどり", color: "#7cae5a" }, { id: "blue", name: "あお", color: "#6f9fd8" },
];

/** 場所の座標は、そのエリアの中心が原点。 */
const at = (key: string, area: string, x: number, z: number): StorySpot => ({ key, area, x, z });

/** 立て札からこの距離まで近づくと、行動ボタンが「おはなし」になる。 */
export const TALK_REACH = 1.1;

/** 住人に「おはなし」を聞く場所。依頼の光と話しかける向き、停めた車のドアを避けて、横に置く。 */
export const TALK_SPOTS: Record<string, StorySpot> = {
  cook: at("cook", "forest", 12.1, -4.6),
  gourmet: at("gourmet", "meadow", -1.15, -1.9),
  bookseller: at("bookseller", "meadow", -0.8, -5.7),
  explorer: at("explorer", "field", 1.9, 14.3),
};

/** 丸太のそばの、食べ物を分けてピクニックを開く場所。 */
export const LOG_SPOT = at("log", "meadow", -1.3, 7.4);

/** 丸太のそばの「まるた屋」と、客が前に立つ所。 */
export const SHOP_SPOT = at("shop", "meadow", -7, 5.25);
export const COUNTER_SPOT = at("counter", "meadow", -7, 6.55);
export const FLAG_SPOT = at("flag", "meadow", -8.6, 5.4);

const talk = (to: string, extra?: StepOptions): Step => ({ type: "talk", to, ...extra });
/** 歩いて近づくと手に入る。 */
const collect = (spots: StorySpot[], extra?: StepOptions): Step => ({ type: "collect", spots, ...extra });
/** 行動ボタンで調べる。 */
const visit = (spots: StorySpot[], extra?: StepOptions): Step => ({ type: "visit", spots, ...extra });
/** 住人の画面のボタンで、何人かに声をかける。 */
const ask = (whom: string[], extra?: StepOptions): Step => ({ type: "invite", spots: whom.map((who) => TALK_SPOTS[who]), need: whom.length, ...extra });

export const STEPS: Record<string, Step[][]> = {
  cook: [
    [
      collect([at("p1", "forest", -5.5, -2.5), at("p2", "forest", 3.5, 13), at("p3", "forest", -15, 6)], { thing: "paper" }),
      talk("cook"),
    ],
    [collect([at("shell", "beach", -8, 12)], { thing: "shell" }), talk("cook")],
    [talk("cook"), talk("gourmet", { limit: SOUP_SECONDS }), talk("cook")],
    [ask(["gourmet", "bookseller", "explorer"], { when: "morning" }), talk("cook")],
    [visit([at("steam", "meadow", -18, 31.6)], { when: "morning", thing: "pot" }), talk("cook")],
  ],
  gourmet: [
    [
      visit([at("meadow", "meadow", 12.6, -2.2), at("beach", "beach", 14.8, 8.4), at("festival", "festival", 0.6, 8.8),
        at("forest", "forest", 6, -2.6), at("field", "field", -11.6, 5.2)], { need: 3, thing: "note" }),
      talk("gourmet"),
    ],
    [collect([at("f1", "field", -8, 3), at("f2", "field", 6, -5), at("f3", "field", 2, 6)], { thing: "fruit", night: true }), talk("gourmet")],
    [visit([LOG_SPOT], { together: true, thing: "basket" }), talk("gourmet")],
    [
      visit([at("stall", "meadow", 12.6, -2.2)], { thing: "note" }),
      visit([at("c1", "meadow", 10.8, -2), at("c2", "meadow", 14.4, -2.4), at("c3", "meadow", 10.6, -4.4)], { thing: "basket" }),
      talk("gourmet"),
    ],
    [visit([at("farmer", "meadow", 29.6, 17)], { when: "dusk", figure: "plain" }), talk("gourmet")],
  ],
  bookseller: [
    [
      collect([at("b1", "meadow", 8, 6.5), at("b2", "meadow", -8, -1), at("b3", "meadow", 13.5, 15)], { thing: "bookmark" }),
      talk("bookseller"),
    ],
    [{ type: "concert" }, visit([at("box", "festival", 4.9, -9.6)], { thing: "box" })],
    [talk("bookseller", { photo: true })],
    [
      visit([at("gazebo", "meadow", -36, -17), at("windmill", "meadow", 43.2, 45), at("lamp", "meadow", -28.4, 25.8)], { thing: "book" }),
      talk("bookseller"),
    ],
    [talk("bookseller"), visit([at("night", "meadow", -36, -19)], { night: true, together: true, thing: "book" })],
  ],
  explorer: [
    [visit([at("dig", "field", -10, -16)], { hidden: true, thing: "flag" }), talk("explorer")],
    [visit([at("stone", "beach", 20.6, 23.6)], { thing: "stone" })],
    [visit([at("hill", "field", -3.2, -20.5)], { night: true, thing: "star" }), talk("explorer")],
    [
      { type: "snap", need: 4, spots: [at("houses", "meadow", 17.6, -30.4), at("park", "meadow", -30, -12), at("water", "meadow", -26, 24), at("farm", "meadow", 24, 24)] },
      talk("explorer"),
    ],
    [talk("explorer"), visit([FLAG_SPOT], { thing: "flag" }), talk("explorer")],
  ],
  picnic: [[
    { type: "invite", spots: OWNERS.map((who) => TALK_SPOTS[who]), need: OWNERS.length },
    visit([at("l1", "meadow", -5.2, 6.4), at("l2", "meadow", -3, 9.4), at("l3", "meadow", -0.8, 5), at("l4", "meadow", -3, 3.4)],
      { night: true, thing: "lantern" }),
    visit([LOG_SPOT], { night: true, together: true, open: true, thing: "basket" }),
  ]],
  maruta: [[
    visit([LOG_SPOT], { staged: "log", thing: "basket" }),
    collect([at("desk", "meadow", -2.6, -1.4), at("pot", "meadow", -16, 29.5), at("board", "meadow", -34, -16.5), at("cloth", "meadow", 24, 25.5)], { thing: "parts" }),
    visit([COUNTER_SPOT], { choose: true, thing: "signboard" }),
    visit([COUNTER_SPOT], { when: "dusk", staged: "shop", thing: "pot" }),
    visit([at("seat1", "meadow", -8.2, 6.2), at("seat2", "meadow", -7.6, 7.6), at("seat3", "meadow", -5.4, 7.6)], { staged: "shop", thing: "basket", figure: "guest" }),
    visit([COUNTER_SPOT], { staged: "shop", thing: "pot" }),
  ]],
};

export const needOf = (step: Step) => step.need ?? step.spots.length;
/** 住人の画面のボタンで、who に声をかける段階か。 */
export const asks = (step: Step | null, who: string) => step?.type === "invite" && step.spots.some(({ key }) => key === who);

const whole = (value: any, max: number): number => (Number.isInteger(value) && value > 0 ? Math.min(value, max) : 0);

/** drawer は drawer.ts の入れ物。壊れた記録は、点検して捨てる。 */
export function createStories(drawer: Drawer) {
  const kept = drawer.read();
  const friendship = createFriendship(kept?.friendship);
  const keys = KEYS;
  const done = Object.fromEntries(keys.map((who) => [who, whole(kept?.done?.[who], STEPS[who].length)]));
  const open: Record<string, Progress> = {};
  const heard = (count: number) => OWNERS.every((who) => done[who] >= count);
  // 順番の合わない記録は、手前の話まで戻す
  if (!done[FINALE]) for (const who of OWNERS) done[who] = Math.min(done[who], FIRST);
  if (!heard(STEPS.cook.length)) done[SHOP] = 0;
  const unlocked = (who: string) => (who === FINALE ? heard(FIRST) : who === SHOP ? heard(STEPS.cook.length) : done[who] < FIRST || done[FINALE] > 0);
  for (const who of keys) {
    const saved = kept?.open?.[who];
    const steps = STEPS[who][done[who]];
    if (!steps || !saved || !unlocked(who)) continue;
    const index = whole(saved.step, steps.length - 1);
    const known = (steps[index].spots ?? []).map(({ key }) => key);
    const got = Array.isArray(saved.got) ? [...new Set<string>(saved.got)].filter((key) => known.includes(key)) : [];
    // 集め終わった形の記録は、進めなくなるので、その段階を最初からにする
    open[who] = { step: index, got: got.length < (known.length ? needOf(steps[index]) : 1) ? got : [], base: whole(saved.base, Infinity) };
  }
  let focus: string | null = open[kept?.focus] ? kept.focus : null;
  let writer: string | null = typeof kept?.writer === "string" ? kept.writer : null;
  let sign: string = SIGN_COLORS.some(({ id }) => id === kept?.sign) ? kept.sign : SIGN_COLORS[0].id;

  const save = () => drawer.write({ done, open, focus, writer, sign, friendship: friendship.record() });

  const stepOf = (who: string): Step | null => (open[who] ? STEPS[who][done[who]][open[who].step] : null);

  /** "complete"（終わった）、"active"（話の途中）、"ready"（次の話が聞ける）、"waiting"（仲良し度待ち）、"locked"。 */
  function status(who: string): "complete" | "active" | "ready" | "waiting" | "locked" {
    if (done[who] === STEPS[who].length) return "complete";
    if (open[who]) return "active";
    if (who === FINALE || who === SHOP) return unlocked(who) ? "ready" : "locked";
    // ピクニックの前は、後ろの話があることを出さない
    if (!unlocked(who)) return "complete";
    return friendship.points(who) >= (UNLOCK[done[who]] ?? 0) ? "ready" : "waiting";
  }

  /** 次の段階へ。話が終わったら "chapter" を返す。 */
  function advance(who: string): "step" | "chapter" | null {
    const progress = open[who];
    if (!progress) return null;
    progress.step++;
    progress.got = [];
    progress.base = 0;
    let result: "step" | "chapter" = "step";
    if (progress.step === STEPS[who][done[who]].length) {
      done[who]++;
      delete open[who];
      if (focus === who) focus = Object.keys(open)[0] ?? null;
      if (OWNERS.includes(who)) friendship.add(who, "story");
      result = "chapter";
    }
    save();
    return result;
  }

  const lettered = (who: string) => done[who] >= (OWNERS.includes(who) ? FIRST : 1);

  return {
    friendship,
    status,
    step: stepOf,
    advance,
    save,
    get focus() { return focus; },
    get writer(): string | null { return writer; },
    set writer(name: string | null) {
      writer = name;
      save();
    },
    get sign(): string { return sign; },
    set sign(id: string) {
      if (!SIGN_COLORS.some((color) => color.id === id)) return;
      sign = id;
      save();
    },
    /** その人の手紙とお礼を受け取れる所まで聞いたか。 */
    lettered,
    /** 手紙を受け取った分の、お礼の家具。 */
    get rewards() {
      return keys.filter(lettered).map((who) => REWARDS[who]);
    },
    /** 終えた話の数。 */
    told: (who: string) => done[who],
    progress: (who: string) => open[who] ?? null,
    /** 次の話を聞くのに、あと何点いるか。 */
    short: (who: string) => Math.max(0, (UNLOCK[done[who]] ?? 0) - friendship.points(who)),
    follow(who: string) {
      if (!open[who]) return;
      focus = who;
      save();
    },
    start(who: string) {
      if (status(who) !== "ready") return false;
      open[who] = { step: 0, got: [], base: 0 };
      focus = who;
      save();
      return true;
    },
    /** 場所を1つ済ませる。数がそろうと次の段階へ進み、advance の結果を返す。数えただけなら "got"。 */
    mark(who: string, key: string) {
      const step = stepOf(who);
      const progress = open[who];
      if (!step?.spots?.some((spot) => spot.key === key) || progress.got.includes(key)) return null;
      progress.got.push(key);
      if (progress.got.length >= needOf(step)) return advance(who);
      save();
      return "got";
    },
    /** スープが冷めたときのように、1つ前の段階へ戻す。 */
    back(who: string) {
      if (!open[who]?.step) return;
      open[who].step--;
      open[who].got = [];
      save();
    },
    /** 演奏会の回数のように、段階を始めたときの数を覚える。 */
    baseline(who: string, value: number) {
      open[who].base = value + 1;
      save();
    },
  };
}
