import * as THREE from "three";
import { addInk, toon } from "./style.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CarDamage } from "./damage.js";
import { carCircles, collideCar, driveCar, forwardOf, leftOf, MAX_SPEED, ownedCircles } from "./vehicle.js";

const WHEEL_RADIUS = 0.27;

// 車から見た座席 [左, 前]。先頭が運転席。頭が大きいので、前は1人だけにしている
// 先頭が運転席（右ハンドル）
const SEATS = [[-0.42, 0.24], [0.42, 0.24], [0.43, -0.58], [-0.43, -0.58]];
const SEAT_HEIGHT = 0.3;

const paint = toon

function buildModel(color, roofed) {
  const car = new THREE.Group();
  const add = (geometry, material, x, y, z, parent = car) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    // 小さな部品まで線を引くと、遠くで黒くつぶれる
    if (material === body) addInk(m);
    return m;
  };
  const body = paint(color);
  const cream = paint("#fff6e6");
  const dark = paint("#4a4540");

  add(new RoundedBoxGeometry(1.62, 0.42, 2.7, 5, 0.18), body, 0, 0.42, 0);
  const hood = add(new RoundedBoxGeometry(1.44, 0.22, 0.75, 4, 0.1), body, 0, 0.64, 0.95);
  add(new RoundedBoxGeometry(1.5, 0.3, 0.2, 4, 0.09), body, 0, 0.7, -1.18);
  for (const side of [-1, 1]) {
    add(new RoundedBoxGeometry(0.12, 0.2, 1.9, 3, 0.05), body, side * 0.74, 0.68, -0.2);
  }
  add(new THREE.BoxGeometry(1.36, 0.04, 1.75), dark, 0, 0.625, -0.25);
  const bumpers = [1.33, -1.33].map((z) => add(new RoundedBoxGeometry(1.5, 0.14, 0.14, 3, 0.06), cream, 0, 0.32, z));

  const glass = new THREE.MeshStandardMaterial({
    color: "#cfeefa", transparent: true, opacity: 0.35, roughness: 0.1, side: THREE.DoubleSide,
  });
  const windshield = add(new THREE.PlaneGeometry(1.3, 0.42), glass, 0, 0.93, 0.68);
  windshield.rotation.x = -0.35;
  windshield.castShadow = false;

  if (roofed) {
    // 運転手のモデルを作らなくても無人に見えないよう、窓を濃くした屋根付きにする
    const tinted = new THREE.MeshStandardMaterial({ color: "#46586b", roughness: 0.2 });
    add(new RoundedBoxGeometry(1.4, 0.5, 1.6, 4, 0.12), tinted, 0, 0.92, -0.25);
    add(new RoundedBoxGeometry(1.46, 0.14, 1.66, 4, 0.06), body, 0, 1.2, -0.25);
    for (const x of [-0.68, 0.68]) add(new THREE.BoxGeometry(0.08, 0.5, 0.12), body, x, 0.92, -0.25);
  }

  const wheel = add(new THREE.TorusGeometry(0.15, 0.022, 8, 24), dark, SEATS[0][0], 0.84, 0.64);
  wheel.rotation.x = -0.6;

  const lamp = new THREE.MeshStandardMaterial({ color: "#fffbe0", emissive: "#fff2b0", emissiveIntensity: 0.6 });
  const tail = new THREE.MeshStandardMaterial({ color: "#e0474c", emissive: "#ff2020", emissiveIntensity: 0.25 });
  const headlamps = [];
  for (const side of [-1, 1]) {
    headlamps.push(add(new THREE.SphereGeometry(0.12, 16, 12), lamp, side * 0.52, 0.55, 1.29));
    add(new THREE.SphereGeometry(0.09, 16, 12), tail, side * 0.58, 0.55, -1.3);
  }

  const tire = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.2, 24).rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.14, 0.14, 0.22, 6).rotateZ(Math.PI / 2);
  const wheels = [];
  for (const z of [0.82, -0.82]) {
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.76, WHEEL_RADIUS, z);
      car.add(pivot);
      const spinner = new THREE.Group();
      pivot.add(spinner);
      add(tire, dark, 0, 0, 0, spinner);
      add(hub, cream, 0, 0, 0, spinner);
      wheels.push({ pivot, spinner, steers: z > 0 });
    }
  }
  // lamp は、night.js が "headlight" と名付ける光と同じ側。傷んだときに揃って消える
  return { car, wheels, wheel, tail, body, hood, bumpers, lamp: headlamps[1] };
}

function turnWheels({ wheels }, speed, steer, dt) {
  for (const { pivot, spinner, steers } of wheels) {
    if (steers) pivot.rotation.y = steer;
    spinner.rotation.x += (speed / WHEEL_RADIUS) * dt;
  }
}

/** 町を走る車の見た目。動きは traffic.js が決める。 */
export class TrafficView {
  constructor(state, color) {
    this.state = state;
    this.model = buildModel(color, true);
    this.object = this.model.car;
  }

  /** 車から見た位置を世界座標にする。傷みの煙を出す場所に使う。 */
  local(left, forward) {
    return Car.prototype.local.call(this, left, forward);
  }

  update(dt) {
    const { x, z, heading, speed } = this.state;
    const turn = Math.atan2(Math.sin(heading - this.object.rotation.y), Math.cos(heading - this.object.rotation.y));
    turnWheels(this.model, speed, Math.max(-0.5, Math.min(0.5, turn * 12)), dt);
    this.model.tail.emissiveIntensity = speed < 0.3 ? 2 : 0.25;
    this.object.position.set(x, 0, z);
    this.object.rotation.y = heading;
  }
}

export class Car {
  constructor(color, x, z, heading, roofed) {
    this.color = color;
    this.state = { x, z, heading, speed: 0, steer: 0 };
    this.model = buildModel(color, roofed);
    this.object = this.model.car;
    this.damage = new CarDamage();
    this.place();
  }

  setColor(color) {
    this.color = color;
    this.model.body.color.set(color);
  }

  get circles() {
    return ownedCircles(carCircles(this.state), "car", this);
  }

  distanceTo({ x, z }) {
    return Math.min(...this.circles.map((c) => Math.hypot(c.x - x, c.z - z) - c.r));
  }

  /** ぶつかった相手は、呼んだあとの state.hits と state.contacts にある。 */
  update(dt, input, obstacles, bounds, fragilityOf, yields) {
    // 押されて滑っていた車に乗ったら、運転する側の動きに切り替える
    delete this.state.push;
    const driven = driveCar(this.state, this.damage.restrict(input), dt,
      (this.topSpeed ?? MAX_SPEED) * this.damage.speedFactor, this.grip);
    this.state = collideCar(driven, obstacles, bounds, fragilityOf, yields);
    this.damage.apply(this.state.hits, this.topSpeed ?? MAX_SPEED);
    const { speed, steer } = this.state;
    turnWheels(this.model, speed, steer, dt);
    this.model.wheel.rotation.z = -steer * 2.5;
    this.model.tail.emissiveIntensity = input.brake || (input.back && speed > 0) ? 2 : 0.25;
    this.place();
  }

  place() {
    const { x, z, heading } = this.state;
    this.object.position.set(x, 0, z);
    this.object.rotation.y = heading;
  }

  local(left, forward) {
    const { x, z, heading } = this.state;
    const l = leftOf(heading);
    const f = forwardOf(heading);
    return { x: x + l.x * left + f.x * forward, z: z + l.z * left + f.z * forward };
  }

  seat(index) {
    return { ...this.local(...SEATS[index]), y: SEAT_HEIGHT };
  }

  /** 降りる場所の候補。狭い所に停めても出られるよう、左右だけでなく前後も含める。 */
  exits() {
    return [[1.5, 0.3], [-1.5, 0.3], [1.5, -0.8], [-1.5, -0.8], [0, -2.1], [0, 2.1], [1, -2.1], [-1, -2.1]]
      .map((offset) => this.local(...offset));
  }
}
