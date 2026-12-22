// 描画に依存しない、町を走る車の動き。左側通行で、決まった線の上を進む。
import { headingOn, pointOn, polyline } from "./layout.js";
import { resolvePosition, turnToward } from "./movement.js";
import { slidingSpeed, REST_SPEED } from "./shove.js";
import { carCircles, CAR_RADIUS, forwardOf, leftOf, ownedCircles } from "./vehicle.js";

export const TRAFFIC_SPEED = 3.4;
const ACCELERATION = 2.5;
const BRAKE = 7;
const LANE_OFFSET = 0.95;
const TURN_START = 3.2;
// 交差点を待つ車の鼻先が、曲がってくる車に触れない距離
const STOP_BEFORE_TURN = 1.8;
const RESERVE_DISTANCE = 5;
const FRONT = 1.4;
const GAP = 0.5;
const LOOK_AHEAD = 3.4;
const PROBE_RADIUS = 0.75;
const STUCK_SECONDS = 12;
const RESPAWN_DISTANCE = 14;
const RECOVER_AFTER = 1.5;
const RECOVER_SPEED = 2;
// 戻った車がすぐ走り出して向きがそろうよう、一番近い点より少し先をねらう
const REJOIN_AHEAD = 1.5;

/** 道の左側の車線。分かれ目の手前で終わり、その先は曲がり道につなぐ。 */
function laneSegment(network, from, to) {
  const road = polyline(network.roadBetween(from, to));
  const steps = Math.ceil((road.length - TURN_START * 2) / 0.4);
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const distance = TURN_START + ((road.length - TURN_START * 2) * i) / steps;
    const p = pointOn(road, distance);
    const left = leftOf(headingOn(road, distance));
    return { x: p.x + left.x * LANE_OFFSET, z: p.z + left.z * LANE_OFFSET };
  });
  return polyline(points, { kind: "lane", from, to });
}

function turnSegment(before, after) {
  const a = before.points.at(-1);
  const b = after.points[0];
  // 前後の車線の向きに引いた曲線にすると、道がどの角度で交わっても入口と出口がなめらかにつながる
  const reach = Math.hypot(b.x - a.x, b.z - a.z) * 0.4;
  const f = forwardOf(headingOn(before, before.length));
  const g = forwardOf(headingOn(after, 0));
  const p = { x: a.x + f.x * reach, z: a.z + f.z * reach };
  const q = { x: b.x - g.x * reach, z: b.z - g.z * reach };
  const points = Array.from({ length: 17 }, (_, k) => {
    const t = k / 16;
    const mix = (u) => (1 - t) ** 3 * a[u] + 3 * t * (1 - t) ** 2 * p[u] + 3 * t * t * (1 - t) * q[u] + t ** 3 * b[u];
    return { x: mix("x"), z: mix("z") };
  });
  return polyline(points, { kind: "turn" });
}

function pointAhead(car, distance) {
  let rest = car.travelled + distance;
  for (const segment of car.route) {
    if (rest <= segment.length) return pointOn(segment, rest);
    rest -= segment.length;
  }
  return pointOn(car.route.at(-1), car.route.at(-1).length);
}

/** 同じ町を再現できるよう、種から決まる乱数。 */
function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const farFrom = (p, circles, margin) =>
  circles.every((c) => Math.hypot(c.x - p.x, c.z - p.z) > c.r + margin);

export class Traffic {
  constructor(network, count, seed = 7) {
    this.neighbours = (id) => network.roads.flatMap(({ from, to }) => (from === id ? [to] : to === id ? [from] : []));
    this.lanes = Object.keys(network.nodes).flatMap((from) =>
      this.neighbours(from).map((to) => laneSegment(network, from, to)));
    this.random = seededRandom(seed);
    // 交差点ごとの到着順の行列。先頭の1台だけが入れる
    this.queues = new Map(Object.keys(network.nodes).map((id) => [id, []]));
    this.cars = [];
    const step = this.lanes.length / count;
    for (let k = 0; k < count; k++) {
      const car = { speed: 0, stuck: 0 };
      this.putOn(car, this.lanes[Math.floor(k * step)]);
      this.cars.push(car);
    }
  }

  putOn(car, lane) {
    delete car.push;
    car.route = [lane];
    car.travelled = car.route[0].length / 2;
    car.speed = 0;
    car.stuck = 0;
    this.extend(car);
    this.place(car);
  }

  extend(car) {
    while (car.route.length < 4) {
      const lane = car.route.at(-1);
      const options = this.neighbours(lane.to).filter((n) => n !== lane.from);
      const to = options[Math.floor(this.random() * options.length)];
      const next = this.lanes.find((l) => l.from === lane.to && l.to === to);
      car.route.push(turnSegment(lane, next), next);
    }
  }

  place(car) {
    const here = pointAhead(car, 0);
    const ahead = pointAhead(car, 0.3);
    car.x = here.x;
    car.z = here.z;
    car.heading = Math.atan2(ahead.x - here.x, ahead.z - here.z);
  }

  get circles() {
    return this.cars.flatMap((car) => ownedCircles(carCircles(car), "trafficCar", car));
  }

  release(car) {
    for (const [id, queue] of this.queues) this.queues.set(id, queue.filter((c) => c !== car));
  }

  /** 前方の空きから、安全に止まれる距離を求める。 */
  clearDistance(car, circles) {
    let clear = Infinity;
    for (let d = FRONT; d <= FRONT + LOOK_AHEAD && clear === Infinity; d += 0.3) {
      if (!farFrom(pointAhead(car, d), circles, PROBE_RADIUS)) clear = Math.max(0, d - FRONT - GAP);
    }
    const [segment] = car.route;
    if (segment.kind !== "lane") return clear;

    // 早い者勝ちで空きを取らせると、後ろの車が前の車より先に権利を得て、両方動けなくなる
    const toStop = segment.length - STOP_BEFORE_TURN - car.travelled;
    const queue = this.queues.get(segment.to);
    if (toStop < RESERVE_DISTANCE && !queue.includes(car)) queue.push(car);
    const mayEnter = queue[0] === car;
    return mayEnter ? clear : Math.min(clear, Math.max(0, toStop));
  }

  /** lane の上で、押された車が戻る場所。分かれ目の中へ戻すと、順番を持つ車と向き合って動けなくなる。 */
  rejoinPoint(car, lane) {
    const gaps = lane.points.map((p) => Math.hypot(p.x - car.x, p.z - car.z));
    const nearest = lane.lengths[gaps.indexOf(Math.min(...gaps))];
    const travelled = Math.max(0, Math.min(nearest + REJOIN_AHEAD, lane.length - STOP_BEFORE_TURN - 0.5));
    return { lane, travelled, ...pointOn(lane, travelled), heading: headingOn(lane, travelled) };
  }

  /** 走っていた線を先に試し、ふさがっていれば、向きの近い線を近い順に試す。 */
  goalFor(car, walls, bounds, circles) {
    const isClear = (goal) => {
      const length = Math.hypot(goal.x - car.x, goal.z - car.z);
      const steps = Math.ceil(length / 0.25);
      return Array.from({ length: steps }, (_, i) => (i + 1) / steps).every((t) => carCircles({
        x: car.x + (goal.x - car.x) * t, z: car.z + (goal.z - car.z) * t,
        heading: turnToward(car.heading, goal.heading, t),
      }).every((c) => {
        const free = resolvePosition(c, walls, bounds, CAR_RADIUS);
        // 壁に触れて止まった車が、歩き出しの分でふさがっていると判断しないようにする
        return Math.hypot(free.x - c.x, free.z - c.z) < (t * length < 0.5 ? 0.3 : 0.05)
          && farFrom(c, circles, CAR_RADIUS - 0.15);
      }));
    };
    // 毎コマ選び直すと、2つの線の間を行き来して着かないことがある
    if (car.push.goal && isClear(car.push.goal)) return car.push.goal;
    const original = car.route.find((segment) => segment.kind === "lane");
    const first = this.rejoinPoint(car, original);
    if (isClear(first)) return first;
    return this.lanes.map((lane) => this.rejoinPoint(car, lane))
      .filter((goal) => Math.cos(goal.heading - car.heading) > 0)
      .sort((a, b) => Math.hypot(a.x - car.x, a.z - car.z) - Math.hypot(b.x - car.x, b.z - car.z))
      .slice(0, 4).find(isClear);
  }

  rejoin(car, { lane, travelled }) {
    const at = car.route.indexOf(lane);
    car.route = at < 0 ? [lane] : car.route.slice(at);
    car.travelled = travelled;
    delete car.push;
    this.extend(car);
    this.place(car);
    // 後ろの車が順番を持ったままだと、前に戻った車が分かれ目へ入れず、両方動けなくなる
    const queue = this.queues.get(lane.to);
    const behind = queue.findIndex((c) => c.route[0] === lane && c.travelled < travelled);
    if (behind >= 0) queue.splice(behind, 0, car);
    // 順番を取る距離の中へ戻るなら、ここで並ぶ。次のコマに任せると、後ろの車が先に並ぶことがある
    else if (lane.length - STOP_BEFORE_TURN - travelled < RESERVE_DISTANCE) queue.push(car);
  }

  /** 押された車を、止まって少し待ってから線へ戻す。 */
  recover(car, dt, walls, bounds, circles, player) {
    this.release(car);
    car.speed = 0;
    if (slidingSpeed(car) > REST_SPEED) return;
    car.push.still += dt;
    if (car.push.still < RECOVER_AFTER) return;

    const goal = this.goalFor(car, walls, bounds, circles);
    car.push.goal = goal;
    if (!goal) {
      car.stuck += dt;
      const distance = Math.hypot(car.x - player.x, car.z - player.z);
      if (car.stuck > STUCK_SECONDS && distance > RESPAWN_DISTANCE) this.respawn(car, circles, player);
      return;
    }
    car.stuck = 0;
    const dx = goal.x - car.x;
    const dz = goal.z - car.z;
    const distance = Math.hypot(dx, dz);
    if (distance <= RECOVER_SPEED * dt) return this.rejoin(car, goal);
    car.x += (dx / distance) * RECOVER_SPEED * dt;
    car.z += (dz / distance) * RECOVER_SPEED * dt;
    car.heading = turnToward(car.heading, goal.heading, (RECOVER_SPEED * dt) / distance);
    car.speed = RECOVER_SPEED;
  }

  /**
   * obstacles は人や、プレイヤーの車など、走る車が避けるべき円。
   * walls と bounds は、押された車が戻るときに通り抜けてはいけない物。
   */
  update(dt, obstacles, player, walls = [], bounds = Number.MAX_SAFE_INTEGER) {
    for (const car of this.cars) {
      const others = this.cars.filter((c) => c !== car).flatMap(carCircles);
      if (car.push) {
        this.recover(car, dt, walls, bounds, [...obstacles, ...others], player);
        continue;
      }
      const clear = this.clearDistance(car, [...obstacles, ...others]);
      const safe = Math.min(TRAFFIC_SPEED, Math.sqrt(2 * BRAKE * 0.7 * clear));
      car.speed = safe < car.speed
        ? Math.max(safe, car.speed - BRAKE * dt)
        : Math.min(safe, car.speed + ACCELERATION * dt);
      if (clear < 0.02) car.speed = 0;

      car.travelled += car.speed * dt;
      while (car.travelled > car.route[0].length) {
        car.travelled -= car.route[0].length;
        car.route.shift();
        this.extend(car);
      }
      const [segment] = car.route;
      if (segment.kind === "lane" && car.travelled > STOP_BEFORE_TURN
        && this.queues.get(segment.from)[0] === car) this.queues.get(segment.from).shift();
      this.place(car);

      // 道に車を置き去りにされると後ろが詰まるので、見えにくい所にいるときだけ移す
      car.stuck = car.speed < 0.05 ? car.stuck + dt : 0;
      const distance = Math.hypot(car.x - player.x, car.z - player.z);
      if (car.stuck > STUCK_SECONDS && distance > RESPAWN_DISTANCE) this.respawn(car, [...obstacles, ...others], player);
    }
  }

  respawn(car, circles, player) {
    const free = this.lanes.filter((lane) => {
      const p = pointOn(lane, lane.length / 2);
      return farFrom(p, circles, 4) && Math.hypot(p.x - player.x, p.z - player.z) > RESPAWN_DISTANCE;
    });
    if (!free.length) return;
    this.release(car);
    this.putOn(car, free[Math.floor(this.random() * free.length)]);
  }
}

