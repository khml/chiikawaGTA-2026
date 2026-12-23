// 始めの案内と、遊びの場所の一言の紹介の決まり。いつ何を出すかだけを決め、言葉と見た目は features/welcome.js。
import { isSaveKey } from "./save-file.ts";

interface Drawer { read(): any; write(record: unknown): unknown }
interface Keys { length: number; key(i: number): string | null }

/** 案内する順。 */
export const STEPS = ["walk", "talk", "quest", "car", "board"] as const;
export type Step = (typeof STEPS)[number];
export type State = "active" | "done" | "off";
export type Card = { kind: "step"; id: Step } | { kind: "cheer" } | { kind: "place"; id: string } | null;

// 出したままにすると景色をふさぐので、しばらくで引っ込め、できないままなら、また出す
export const SHOW_SECONDS = 12;
export const REST_SECONDS = 30;
export const PLACE_SECONDS = 6;
/** 場所の紹介を出し終えてから、次の紹介までの間。町の近い所に場所が固まっていて、続けて出やすい。 */
export const PLACE_GAP_SECONDS = 30;
export const CHEER_SECONDS = 6;
export const WALK_METERS = 3;

export const DRAWER = "welcome";
const OWN_KEY = `chiikawa-town:${DRAWER}`;

/** この案内より前の版も含めて、遊んだ記録が1件でもあるか。種類を並べると、記録が増えたときに見落とす。 */
export function hasRecords(storage: Keys | null) {
  try {
    return Array.from({ length: storage?.length ?? 0 }, (_, i) => storage.key(i))
      .some((key) => key !== OWN_KEY && isSaveKey(key));
  } catch {
    return false;
  }
}

const texts = (list: unknown): string[] => (Array.isArray(list) ? list.filter((item) => typeof item === "string") : []);

export class Welcome {
  state: State;
  achieved: Set<Step>;
  /** 始めた時点の、終えた依頼の数。見直しでは、これより増えたら「依頼を1つ終えた」にする。 */
  base: number;
  /** 紹介した場所。 */
  seen: Set<string>;
  drawer: Drawer;
  walkedMeters = 0;
  clock = 0;
  showing: Step | null = null;
  place: string | null = null;
  placeLeft = 0;
  gap = 0;
  cheer = 0;

  /** veteran は、この案内の記録がなく、ほかの記録がある人。 */
  constructor(drawer: Drawer, veteran: boolean) {
    this.drawer = drawer;
    const saved = drawer.read();
    const known = ["active", "done", "off"].includes(saved?.state);
    this.state = known ? saved.state : veteran ? "off" : "active";
    this.achieved = new Set(texts(saved?.achieved).filter((step): step is Step => (STEPS as readonly string[]).includes(step)));
    this.base = Number.isSafeInteger(saved?.base) && saved.base >= 0 ? saved.base : 0;
    this.seen = new Set(texts(saved?.seen));
    // 遊ぶうちにほかの記録ができる。先に残さないと、次に開いたとき、記録のある人と取り違える
    if (!known) this.save();
  }

  /** まだできていない、最初の案内。 */
  get current(): Step | null {
    return this.state === "active" ? STEPS.find((step) => !this.achieved.has(step)) ?? null : null;
  }

  /** 案内より先にできたことも覚え、同じことは案内しない。 */
  achieve(step: Step) {
    if (this.state !== "active" || this.achieved.has(step)) return;
    // 歩き方を知る前に、そばの住人が話しかけただけでは、話せたことにしない
    if (step === "talk" && !this.achieved.has("walk")) return;
    this.achieved.add(step);
    if (!this.current) {
      this.state = "done";
      this.cheer = CHEER_SECONDS;
    }
    this.save();
  }

  walked(meters: number) {
    this.walkedMeters += meters;
    if (this.walkedMeters >= WALK_METERS) this.achieve("walk");
  }

  /** total は、終えた依頼の数。 */
  finished(total: number) {
    if (total > this.base) this.achieve("quest");
  }

  skip() {
    this.state = "off";
    this.save();
  }

  replay(total: number) {
    this.state = "active";
    this.achieved.clear();
    this.base = total;
    this.walkedMeters = 0;
    this.showing = null;
    this.cheer = 0;
    this.save();
  }

  /**
   * いま出す1枚。free でない間は何も出さず、表示の時間も進めない。
   * place は、そばにある紹介していない場所。
   */
  update(dt: number, free: boolean, place: string | null): Card {
    if (!free) return null;
    if (this.placeLeft > 0) {
      this.placeLeft -= dt;
      return { kind: "place", id: this.place };
    }
    this.gap -= dt;
    if (place && !this.seen.has(place) && this.gap <= 0) {
      this.seen.add(place);
      this.save();
      this.place = place;
      this.placeLeft = PLACE_SECONDS;
      this.gap = PLACE_GAP_SECONDS;
      return { kind: "place", id: place };
    }
    if (this.cheer > 0) {
      this.cheer -= dt;
      return { kind: "cheer" };
    }
    const step = this.current;
    if (!step) return null;
    if (step !== this.showing) {
      this.showing = step;
      this.clock = 0;
    }
    const shown = this.clock % (SHOW_SECONDS + REST_SECONDS) < SHOW_SECONDS;
    this.clock += dt;
    return shown ? { kind: "step", id: step } : null;
  }

  save() {
    this.drawer.write({ state: this.state, achieved: [...this.achieved], base: this.base, seen: [...this.seen] });
  }
}
