// 4体のうちだれを操作していて、だれが付いてきて、どの車に乗っているか。
import { CAST } from "../cast.js";
import { exitSpots } from "../exit.ts";
import { overhead } from "../flying.js";
import { Stroll } from "../party.js";

export const BOARD_DISTANCE = 1.1;
const PERSONAL_SPACE = 0.38;

/** 立っているキャラがふさぐ所。 */
export const circleOf = ({ position }) => ({ x: position.x, z: position.z, r: PERSONAL_SPACE });

export class Crew {
  /**
   * cars は町が増やしたり減らしたりするので、写さずにそのまま持つ。
   * @param {{
   *   characters: import("../character.js").Character[], cars: import("../car.js").Car[],
   *   around: import("./surroundings.js").Surroundings, bounds: any,
   * }} parts
   */
  constructor({ characters, cars, around, bounds }) {
    this.characters = characters;
    this.cars = cars;
    this.around = around;
    this.bounds = bounds;
    /** 操作中のキャラの番号。 */
    this.active = 0;
    this.together = false;
    this.riders = [];
    /** @type {import("../car.js").Car | null} */
    this.driving = null;
    /** 走行中に降りようとして、止まるのを待っている間は true。 */
    this.leaving = false;
    this.strolls = CAST.map(({ mood }) => new Stroll(mood));
  }

  get leader() {
    return this.characters[this.active];
  }

  othersOf(character) {
    return this.characters.filter((c) => c !== character);
  }

  /** 呼ばれて付いてきている仲間。 */
  get companions() {
    return this.together ? this.othersOf(this.leader) : [];
  }

  /** 乗っている順。運転手が先頭。 */
  get seated() {
    return [this.leader, ...this.riders.filter((c) => c !== this.leader)];
  }

  get walkers() {
    return this.characters.filter((c) => !c.riding && !overhead(c)).map(circleOf);
  }

  get parked() {
    return this.cars.filter((car) => car !== this.driving);
  }

  get carCircles() {
    return this.cars.flatMap((car) => car.circles);
  }

  /** 押されて滑っている車。 */
  get pushedCars() {
    return [...this.parked.map((car) => car.state),
      ...this.around.near.flatMap(({ traffic }) => traffic.cars)].filter((pose) => pose.push);
  }

  /** 飛んでいるキャラが下りる所をふさぐもの。 */
  flightWorld() {
    return {
      obstacles: this.around.obstacles(), bounds: this.bounds,
      others: [...this.carCircles, ...this.around.movers(), ...this.characters.filter((c) => !c.riding && !c.flying).map(circleOf)],
    };
  }

  /** 乗れる近さにある、いちばん近い車。 */
  nearestCar() {
    const { position } = this.leader;
    const [car] = this.cars.filter((c) => !c.damage.wrecked).sort((a, b) => a.distanceTo(position) - b.distanceTo(position));
    return car && car.distanceTo(position) < BOARD_DISTANCE ? car : null;
  }

  getIn(car) {
    this.driving = car;
    this.leaving = false;
    this.riders = this.together ? this.characters : [this.leader];
    this.riders.forEach((c) => c.startRiding());
  }

  getOff() {
    const { seated, around, bounds } = this;
    const spots = exitSpots(this.driving, seated.length, {
      walls: around.obstacles(), others: [...this.carCircles, ...around.movers(), ...this.walkers], bounds, space: PERSONAL_SPACE,
    });
    seated.forEach((character, i) => character.getOff(spots[i]));
    this.driving = null;
    this.riders = [];
    this.leaving = false;
  }
}
