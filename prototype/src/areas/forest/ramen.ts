// ラーメン屋のお手伝いの決まり。注文、採点、報酬、難しさを扱う。描画は扱わない。

export const SHIFT_SECONDS = 90;
export const PRICE = 40;
export const BOIL_BONUS = 10;
export const STREAK_BONUS = 10;
export const STREAK = 3;
/** 1回のお手伝いの上限。ほかの依頼の報酬を超えると、そちらで遊ぶ理由が減る。 */
export const LIMIT = 360;
export const SOUPS = ["しょうゆ", "みそ", "しお"];
export const TOPPINGS = ["たまご", "のり", "ねぎ", "チャーシュー"];
/** ちょうどよくゆで上がる間の秒数。大盛りは麺が多く、時間がかかる。 */
export const BOIL = { normal: { from: 2, to: 3.2 }, large: { from: 3, to: 4.2 } };
export const BOIL_LIMIT = 5;
/** 何人に1人が、大盛りの食いしん坊か。 */
export const LARGE_EVERY = 4;
// お客さんの姿。VILLAGER_LOOKS の名前
const GUESTS = ["ears", "horn", "plain", "pajama", "armor"];

interface Order { guest: string; large: boolean; soup: string; toppings: string[] }

/** 1回分のお手伝い。報酬は1杯ごとに wallet へ入れるので、途中でやめても残る。 */
export class RamenShift {
  wallet: { money: number };
  random: () => number;
  left = SHIFT_SECONDS;
  over = false;
  bowls = 0;
  served = 0;
  earned = 0;
  streak = 0;
  guests = 0;
  order: Order;
  soup: string | null;
  /** ゆでている秒数。 */
  boil: number | null;
  /** 上げたときのゆで加減。 */
  boiled: string | null;
  toppings: string[];

  constructor(wallet: { money: number }, random = Math.random) {
    this.wallet = wallet;
    this.random = random;
    this.welcome();
  }

  welcome() {
    const large = ++this.guests % LARGE_EVERY === 0;
    const rest = [...TOPPINGS];
    this.order = {
      guest: large ? "gourmet" : GUESTS[(this.guests - 1) % GUESTS.length],
      large,
      soup: SOUPS[Math.floor(this.random() * SOUPS.length)],
      toppings: Array.from({ length: this.streak >= STREAK ? 3 : 2 }, () => rest.splice(Math.floor(this.random() * rest.length), 1)[0]),
    };
    this.soup = null;
    this.boil = null;
    this.boiled = null;
    this.toppings = [];
  }

  /** いま選ぶもの。"soup"、"noodle"、"topping"、終わったら "over"。 */
  get step() {
    if (this.over) return "over";
    if (!this.soup) return "soup";
    return this.boiled ? "topping" : "noodle";
  }

  get boilRange() {
    return this.order.large ? BOIL.large : BOIL.normal;
  }

  /** いま麺を上げたときのゆで加減。 */
  get doneness() {
    const { from, to } = this.boilRange;
    return this.boil < from ? "かため" : this.boil <= to ? "ちょうど" : "のびた";
  }

  /** 具が注文の数だけそろい、出せる。 */
  get ready() {
    return this.step === "topping" && this.toppings.length === this.order.toppings.length;
  }

  chooseSoup(soup: string) {
    if (this.step === "soup") this.soup = soup;
  }

  /** 1回目でゆで始め、2回目で上げる。 */
  pressNoodle() {
    if (this.step !== "noodle") return;
    if (this.boil === null) this.boil = 0;
    else this.boiled = this.doneness;
  }

  /** 具を入れる。入っていれば戻す。注文の数より多くは入らない。 */
  toggle(topping: string) {
    if (this.step !== "topping") return;
    if (this.toppings.includes(topping)) this.toppings = this.toppings.filter((t) => t !== topping);
    else if (!this.ready) this.toppings.push(topping);
  }

  /** ラーメンを出して、次のお客さんを迎える。出せないときは null。 */
  serve() {
    if (!this.ready) return null;
    const { order } = this;
    const correct = this.soup === order.soup && order.toppings.every((t) => this.toppings.includes(t));
    const price = PRICE + (this.boiled === "ちょうど" ? BOIL_BONUS : 0) + (order.toppings.length > 2 ? STREAK_BONUS : 0);
    const pay = correct ? Math.min(price, LIMIT - this.earned) : 0;
    this.bowls++;
    this.served += Number(correct);
    this.streak = correct ? this.streak + 1 : 0;
    this.earned += pay;
    this.wallet.money += pay;
    this.welcome();
    return { correct, pay };
  }

  quit() {
    this.over = true;
  }

  update(dt: number) {
    if (this.over) return;
    this.left = Math.max(0, this.left - dt);
    this.over = this.left === 0;
    if (this.boil !== null && !this.boiled) this.boil = Math.min(BOIL_LIMIT, this.boil + dt);
  }
}
