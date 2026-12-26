// 今いるエリアと、その近くにある物。何が道をふさぐかは、ここに聞く。
import { NearWalls } from "../near-walls.ts";
import { openWater, type Reach } from "../sea.ts";
import type { AreaView } from "../area-view.js";
import type { Lending } from "../borrow.ts";
import type { Character } from "../character.js";
import type { Destruction } from "../destruction.ts";
import type { Features } from "../features.ts";
import type { MissionHud } from "../hud.js";
import type { MissionBoard } from "../missions.ts";
import type { Circle, Obstacle, Point } from "../movement.ts";
import type { Steps } from "../piecemeal.ts";
import type { World } from "../world.ts";
import type { BuiltTown } from "./build.js";

type Parts = Pick<Surroundings, "world" | "views" | "sea" | "boards" | "characters" | "destruction" | "features" | "lending" | "hud">;

export class Surroundings {
  world: World; views: AreaView[]; sea: BuiltTown["sea"]; boards: MissionBoard[]; characters: Character[];
  destruction: Destruction; features: Features; lending: Lending; hud: MissionHud;
  /** 今いるエリアの番号。通路にいる間は、最後にいたエリアのまま。 */
  here = 0;
  board: MissionBoard;
  near: AreaView[];
  crowd: Circle[] | null = null;
  nearWalls = new NearWalls();
  stood: { areas: AreaView[]; version: number; list: Obstacle[] } = { areas: [], version: -1, list: [] };
  /** 操作中のキャラの、最後に visit で受け取った場所。 */
  position: Point = { x: 0, z: 0 };

  constructor({ world, views, sea, boards, characters, destruction, features, lending, hud }: Parts) {
    this.world = world;
    this.views = views;
    this.sea = sea;
    this.boards = boards;
    this.characters = characters;
    this.destruction = destruction;
    this.features = features;
    this.lending = lending;
    this.hud = hud;
    this.board = boards[0];
    this.near = views;
  }

  get area() {
    return this.world.areas[this.here];
  }

  /** 操作中のキャラの近くだけを動かし、依頼と案内を今いるエリアのものにする。 */
  visit(position: Point) {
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

  /** まだ無い景色を、近い所から少しずつ作る。 */
  *buildRest(): Steps {
    const left = new Set(this.views);
    while (left.size) {
      const { position } = this;
      const gap = ({ area: { center, half } }: AreaView) => Math.max(Math.abs(center.x - position.x), Math.abs(center.z - position.z)) - half;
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
  standing(): Obstacle[] {
    const { near, destruction, stood } = this;
    if (stood.version !== destruction.version || near.length !== stood.areas.length || near.some((view, i) => view !== stood.areas[i])) {
      this.stood = { areas: near, version: destruction.version, list: destruction.standing(near.flatMap(({ area }) => area.obstacles)) };
    }
    return this.stood.list;
  }

  /** 動かない物。壊れて無くなった物は除く。 */
  obstacles(): Obstacle[] {
    return [...this.standing(), ...this.features.solids];
  }

  /**
   * obstacles() のうち、who（歩く人か車）のまわりにある物。当たりの計算には、これで足りる。
   * who は、前に選んだ一覧を、その人の分だけ使い回すための目印にもなる。
   */
  obstaclesNear(who: object, position: Point): Obstacle[] {
    return [...this.nearWalls.around(who, position, this.standing()), ...this.features.solids];
  }

  /** 町の車と住人。streets.js の刻みでしか動かないので、同じコマでは使い回す。 */
  movers(): Circle[] {
    return (this.crowd ??= this.near.flatMap(({ traffic, villagers }) => [...traffic.circles, ...villagers.circles]).concat(this.lending.circles));
  }

  /** 町の車と住人が動いたら呼ぶ。 */
  forgetCrowd() {
    this.crowd = null;
  }

  /** そのキャラから見た町の物。荷物を運ぶ間は、海の浅い所までにする。 */
  wallsFor(character: Character, wants: Reach = this.board.active && this.board.stage?.carry ? "wade" : "swim") {
    return openWater(this.obstaclesNear(character, character.position), this.sea.reachOf(character.position, wants));
  }
}
