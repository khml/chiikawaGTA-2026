// 季節のお祭りの中身と、4つの遊びの決まり。画面なしで確かめられるよう、描画を扱わない。
import type { Point } from "../../movement.ts";
import type { Season } from "../../weather.ts";

export interface Festival {
  name: string;
  /** 遊びを始めたときの、やり方の一言。 */
  how: string;
  reward: { id: string; name: string };
  /** 住人が話す言葉と、天気の一言の代わりにはさむ言葉。仲間はそばに来たときに companions を話す。 */
  lines: string[];
  remarks: string[];
  companions: string[];
}

export const FESTIVALS: Record<Season, Festival> = {
  spring: {
    name: "春の花まつり",
    how: "舞い落ちる花びらを、歩いて6こ受け止めてね",
    reward: { id: "season-blossom", name: "花まつりの花かざり" },
    lines: ["花のかんむり、作れるかな", "花びら、くるくる回ってる", "甘いにおいがするね", "花の屋台、寄ってみて"],
    remarks: ["春のおまつり、はじまったよ", "花びらが肩にのったよ"],
    companions: ["花だらけだね", "ひらひら、待てー", "いいにおい！"],
  },
  summer: {
    name: "夏の夜の水遊び",
    how: "ねらいが的に重なったら「水をとばす」。3つ当ててね",
    reward: { id: "season-chime", name: "水あそびの風鈴" },
    lines: ["水しぶき、つめたい！", "ちりん、と鳴ったよ", "浮き的、ゆれてるね", "足だけでも涼しいよ"],
    remarks: ["水あそびの季節だね", "夕すずみに来たんだ"],
    companions: ["ひんやりする〜", "ねらって、ねらって", "ぱしゃっ！"],
  },
  autumn: {
    name: "秋の実りの市",
    how: "注文の順番を覚えて、かごに入れてね",
    reward: { id: "season-basket", name: "実りのかご" },
    lines: ["くり、ころころだよ", "きのこは大きいのが人気", "ぶどう、ひと房どうぞ", "おいも、焼くと甘いんだ"],
    remarks: ["実りの市へようこそ", "落ち葉の音が好きなんだ"],
    companions: ["おいしそうだね", "どれにしようかな", "かご、持つよ"],
  },
  winter: {
    name: "冬の灯りの夜",
    how: "灯りにふれると、両どなりも変わるよ。5つ全部つけてね",
    reward: { id: "season-lantern", name: "冬の灯りのランタン" },
    lines: ["灯りって、ほっとするね", "手がぽかぽかしてきた", "となりの灯りもゆれたよ", "全部ともるときれいだよ"],
    remarks: ["灯りの夜に、ようこそ", "吐く息が白いね"],
    companions: ["あったかい色だね", "きらきらしてる", "もう少し見ていこう"],
  },
};

/** お祭り広場の中の会場。南西の散歩道の輪の内側で、住人が周りを歩く。 */
export const VENUE = { x: -9.5, z: 9 };
const TOWARD = { x: 10 / Math.hypot(10, 9.5), z: -9.5 / Math.hypot(10, 9.5) };
/** 会場の中の点。ahead は広場の中心へ向かう向き、side はその横。 */
export const venuePoint = (ahead: number, side: number): Point => ({
  x: VENUE.x + TOWARD.x * ahead - TOWARD.z * side,
  z: VENUE.z + TOWARD.z * ahead + TOWARD.x * side,
});
export const VENUE_TURN = Math.atan2(TOWARD.x, TOWARD.z);
export const STALL = { ...venuePoint(-1.9, 0), r: 0.9 };
/** 屋台の前の、遊びを始める所。 */
export const STAND = venuePoint(-0.7, 0);
export const POOL = { ...venuePoint(1.3, 0), r: 1.2 };
/** 水遊びで水をとばす所。屋台の前から撃つと、後ろのカメラが屋根にふさがれるので、水場の向こう側に立つ。 */
export const SHOOT = venuePoint(2.7, 0);

/** 季節の品をまだ持っていなければ受け取る。受け取ったら true。 */
export function claim(shop: { owned: Set<string>; receive(id: string): void }, season: Season) {
  const { id } = FESTIVALS[season].reward;
  if (shop.owned.has(id)) return false;
  shop.receive(id);
  return true;
}

export const PETALS = { goal: 6, seconds: 40, fall: 3.6, height: 2.6, reach: 0.65, every: 1.5 };
const PETAL_RING = 2.4;

export interface Petal extends Point { age: number }
export type PetalEvent = "caught" | "clear" | "over";

export const petalHeight = ({ age }: Petal) => PETALS.height * (1 - age / PETALS.fall);

/** 春。落ちてくる花びらの下へ歩いて、受け止める。 */
export class PetalCatch {
  petals: Petal[] = [];
  caught = 0;
  left = PETALS.seconds;
  random: () => number;
  wait = 0;

  constructor(random = Math.random) {
    this.random = random;
  }

  drop() {
    for (;;) {
      const [a, r] = [this.random() * Math.PI * 2, PETAL_RING * Math.sqrt(this.random())];
      const spot = { x: VENUE.x + Math.sin(a) * r, z: VENUE.z + Math.cos(a) * r, age: 0 };
      // 屋台の中に落ちると取れない
      if (Math.hypot(spot.x - STALL.x, spot.z - STALL.z) > STALL.r + 0.4) return this.petals.push(spot);
    }
  }

  update(dt: number, player: Point): PetalEvent | null {
    this.left -= dt;
    if (this.left <= 0) return "over";
    if ((this.wait -= dt) <= 0) {
      this.wait = PETALS.every;
      this.drop();
    }
    let event: PetalEvent | null = null;
    this.petals = this.petals.filter((petal) => {
      petal.age += dt;
      // 高い所にあるうちは、真下にいても手が届かない
      if (petal.age > PETALS.fall / 2 && Math.hypot(player.x - petal.x, player.z - petal.z) < PETALS.reach) {
        this.caught++;
        event = this.caught >= PETALS.goal ? "clear" : "caught";
        return false;
      }
      return petal.age < PETALS.fall;
    });
    return event;
  }
}

export const SQUIRT = { targets: [-0.7, 0, 0.7], sweep: 1, hit: 0.22, shots: 6, speeds: [1.5, 1.8, 2.1], rest: 0.5 };
export type ShotResult = "hit" | "miss" | "clear" | "over";

/** 夏。左右に動くねらいが的に重なったときに、水をとばす。 */
export class Squirt {
  phase = 0;
  shots = SQUIRT.shots;
  hit = [false, false, false];
  rest = 0;
  /** 最後にとばした水の左右の位置と、飛んでいる途中の割合（0〜1）。飛んでいなければ null。 */
  shot = 0;
  splash: number | null = null;

  /** ねらいの、左右の位置。 */
  get aim() {
    return Math.sin(this.phase) * SQUIRT.sweep;
  }

  get hits() {
    return this.hit.filter(Boolean).length;
  }

  update(dt: number) {
    this.rest -= dt;
    if (this.splash !== null && (this.splash += dt / SQUIRT.rest) >= 1) this.splash = null;
    this.phase += dt * SQUIRT.speeds[Math.min(this.hits, SQUIRT.speeds.length - 1)];
  }

  /** 連打で当たらないよう、水が落ちるまで次は出ない（null）。 */
  shoot(): ShotResult | null {
    if (this.rest > 0) return null;
    this.rest = SQUIRT.rest;
    this.shots--;
    this.shot = this.aim;
    this.splash = 0;
    const i = SQUIRT.targets.findIndex((x, n) => !this.hit[n] && Math.abs(this.aim - x) < SQUIRT.hit);
    if (i >= 0) this.hit[i] = true;
    if (this.hit.every(Boolean)) return "clear";
    if (!this.shots) return "over";
    return i >= 0 ? "hit" : "miss";
  }
}

export const PRODUCE = ["くり", "きのこ", "ぶどう", "おいも"];
export const ORDER_LENGTHS = [3, 4, 5];
export type PickResult = "ok" | "round" | "wrong" | "clear";

/** 秋。注文を覚えてから、同じ順にかごへ入れる。急がせない。 */
export class Market {
  round = 0;
  order: number[] = [];
  basket: number[] = [];
  /** 注文を見ている間。 */
  memorizing = true;
  random: () => number;

  constructor(random = Math.random) {
    this.random = random;
    this.deal();
  }

  deal() {
    this.order = Array.from({ length: ORDER_LENGTHS[this.round] }, () => Math.floor(this.random() * PRODUCE.length));
    this.basket = [];
    this.memorizing = true;
  }

  ready() {
    this.memorizing = false;
  }

  pick(item: number): PickResult | null {
    if (this.memorizing || this.basket.length >= this.order.length) return null;
    if (this.order[this.basket.length] !== item) {
      this.deal();
      return "wrong";
    }
    this.basket.push(item);
    if (this.basket.length < this.order.length) return "ok";
    if (this.round === ORDER_LENGTHS.length - 1) return "clear";
    this.round++;
    this.deal();
    return "round";
  }
}

export const LANTERN_COUNT = 5;
/** 冬の灯りの置き場所。屋台をふさがないよう、屋台の側は間を空ける。 */
export const LANTERNS: Point[] = Array.from({ length: LANTERN_COUNT }, (_, i) => {
  const a = ((i + 0.5) / LANTERN_COUNT) * Math.PI * 2;
  return venuePoint(0.6 - Math.cos(a) * 1.7, Math.sin(a) * 1.7);
});

/** 冬。ふれた灯りと両どなりが入れ替わる。全部ともせば終わり。 */
export class Lanterns {
  lit: boolean[] = Array(LANTERN_COUNT).fill(true);

  constructor(random = Math.random) {
    // 全部ついた形から崩すので、必ず解ける。違う3か所を崩せば、始めから全部つくことはない
    const rest = [...this.lit.keys()];
    for (let i = 0; i < 3; i++) this.press(rest.splice(Math.floor(random() * rest.length), 1)[0]);
  }

  press(i: number) {
    for (const step of [-1, 0, 1]) {
      const n = (i + step + LANTERN_COUNT) % LANTERN_COUNT;
      this.lit[n] = !this.lit[n];
    }
    return this.done;
  }

  get done() {
    return this.lit.every(Boolean);
  }
}
