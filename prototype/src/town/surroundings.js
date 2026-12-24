// 今いるエリアと、その近くにある物。何が道をふさぐかは、ここに聞く。
import { NearWalls } from "../near-walls.ts";
import { openWater } from "../sea.ts";

export class Surroundings {
  /**
   * @param {{
   *   world: import("./build.js").BuiltTown["world"], views: import("../area-view.js").AreaView[], sea: import("./build.js").BuiltTown["sea"],
   *   boards: import("../missions.ts").MissionBoard[], characters: import("../character.js").Character[],
   *   destruction: import("../destruction.ts").Destruction, features: import("../features.ts").Features,
   *   lending: import("../borrow.ts").Lending, hud: import("../hud.js").MissionHud,
   * }} parts
   */
  constructor({ world, views, sea, boards, characters, destruction, features, lending, hud }) {
    this.world = world;
    this.views = views;
    this.sea = sea;
    this.boards = boards;
    this.characters = characters;
    this.destruction = destruction;
    this.features = features;
    this.lending = lending;
    this.hud = hud;
    /** 今いるエリアの番号。通路にいる間は、最後にいたエリアのまま。 */
    this.here = 0;
    this.board = boards[0];
    this.near = views;
    this.crowd = null;
    this.nearWalls = new NearWalls();
    this.stood = { areas: [], version: -1, list: [] };
    /** 操作中のキャラの、最後に visit で受け取った場所。 */
    this.position = { x: 0, z: 0 };
  }

  get area() {
    return this.world.areas[this.here];
  }

  /** 操作中のキャラの近くだけを動かし、依頼と案内を今いるエリアのものにする。 */
  visit(position) {
    const { world, views } = this;
    this.position = position;
    this.near = views.filter(({ area }) => world.near(position).includes(area));
    views.forEach((view) => (view.awake = this.near.includes(view)));
    this.characters.forEach((c) => (c.object.visible = this.near.some(({ area }) => world.near(c.position).includes(area))));
    const now = world.areas.indexOf(world.areaAt(position));
    if (now >= 0 && now !== this.here) {
      this.here = now;
      this.hud.announce({ type: "arrived", name: this.area.name });
    }
    // 受けた依頼は、よそのエリアへ行っても続ける
    if (!this.board.active) this.board = this.boards[this.here];
  }

  /** まだ無い景色を、近い所から少しずつ作る。 @returns {import("../piecemeal.ts").Steps} */
  *buildRest() {
    const left = new Set(this.views);
    while (left.size) {
      const { position } = this;
      const gap = ({ area: { center, half } }) => Math.max(Math.abs(center.x - position.x), Math.abs(center.z - position.z)) - half;
      const [next] = [...left].sort((a, b) => gap(a) - gap(b));
      if (!next.advance()) left.delete(next);
      yield;
    }
  }

  /** 高い所から遠くまで見渡す前に呼ぶ。景色の欠けた町を見せない。 */
  showAll() {
    for (const view of this.views) view.finish();
  }

  /** 町に元からある、壊れていない物。近くのエリアか、壊れた物が変わるまでは、同じ配列を返す。書き換えないこと。 */
  standing() {
    const { near, destruction, stood } = this;
    if (stood.version !== destruction.version || near.length !== stood.areas.length || near.some((view, i) => view !== stood.areas[i])) {
      this.stood = { areas: near, version: destruction.version, list: destruction.standing(near.flatMap(({ area }) => area.obstacles)) };
    }
    return this.stood.list;
  }

  /** 動かない物。壊れて無くなった物は除く。 */
  obstacles() {
    return [...this.standing(), ...this.features.solids];
  }

  /**
   * obstacles() のうち、who（歩く人か車）のまわりにある物。当たりの計算には、これで足りる。
   * @param {object} who 前に選んだ一覧を、その人の分だけ使い回すための目印
   * @param {{ x: number, z: number }} position
   */
  obstaclesNear(who, position) {
    return [...this.nearWalls.around(who, position, this.standing()), ...this.features.solids];
  }

  /** 町の車と住人。streets.js の刻みでしか動かないので、同じコマでは使い回す。 */
  movers() {
    return (this.crowd ??= this.near.flatMap(({ traffic, villagers }) => [...traffic.circles, ...villagers.circles]).concat(this.lending.circles));
  }

  /** 町の車と住人が動いたら呼ぶ。 */
  forgetCrowd() {
    this.crowd = null;
  }

  /**
   * そのキャラから見た町の物。荷物を運ぶ間は、海の浅い所までにする。
   * @param {any} character
   * @param {import("../sea.ts").Reach} [wants]
   */
  wallsFor(character, wants = this.board.active && this.board.stage?.carry ? "wade" : "swim") {
    return openWater(this.obstaclesNear(character, character.position), this.sea.reachOf(character.position, wants));
  }
}
