import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { coarsePart, rememberCoarse } from "./coarse.js";
import { addInk, Sculpture, toon } from "./style.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CarDamage } from "./damage.ts";
import { CAR_TYPES, plainStyle } from "./car-types.ts";
import { BOULEVARD_BOOST } from "./tuning.ts";
import { bodyShapeOf, dressCar, LIGHT_TONES } from "./props/car-parts.js";
import { setHeadlightTone } from "./props/night.js";
import { gradeAlong, groundAt } from "./terrain.ts";
import { carCircles, collideCar, driveCar, forwardOf, leftOf, MAX_SPEED, ownedCircles } from "./vehicle.ts";

const WHEEL_RADIUS = 0.27;
// 車の中心から車軸まで
const AXLE = 0.82;

// 車から見た座席 [左, 前]。先頭が運転席。頭が大きいので、前は1人だけにしている
// 先頭が運転席（右ハンドル）
const SEATS = [[-0.42, 0.24], [0.42, 0.24], [0.43, -0.58], [-0.43, -0.58]];
const SEAT_HEIGHT = 0.3;

const paint = toon

// 車は十数台あり、角の丸い箱は作るのに時間がかかる。車ごとに形を変えないので、同じ物を使い回す
const boxes = new Map();
function roundedBox(...size) {
  const key = size.join();
  if (!boxes.has(key)) boxes.set(key, new RoundedBoxGeometry(...size));
  return boxes.get(key);
}

// 同じ姿の車は、まとめた形も使い回す
const bundles = new Map();
const wheelShapes = new Map();
const wheelPaint = toon({ vertexColors: true });
const shared = (geometry) => [boxes, bundles, wheelShapes].some((shapes) => [...shapes.values()].includes(geometry));

const joinShapes = (shapes) => mergeGeometries(shapes.map(({ geometry, matrix }) => {
  const shape = geometry.index ? geometry.toNonIndexed() : new THREE.BufferGeometry().copy(geometry);
  shape.deleteAttribute("uv");
  return shape.applyMatrix4(matrix);
}));

/** 動かさない部品を、素材ごとに1つの形にまとめる。1台を50近い部品のまま描くと、車の多い町では描く回数の大半を占める。 */
function bundleParts(car, parts, look) {
  const groups = new Map();
  for (const part of parts) {
    const key = `${part.material.uuid} ${part.castShadow}`;
    groups.set(key, [...(groups.get(key) ?? []), part]);
  }
  [...groups.values()].forEach((group, i) => {
    if (group.length < 2) return;
    const key = `${look} ${i}`;
    if (!bundles.has(key)) {
      const shapes = group.map((part) => {
        part.updateMatrix();
        return { geometry: part.geometry, matrix: part.matrix.clone() };
      });
      const bundle = joinShapes(shapes);
      // 束ねると丸みの作り方が失われ、遠くの車だけが細かいまま残る
      rememberCoarse(bundle, () => joinShapes(shapes.map(({ geometry, matrix }) => ({ geometry: coarsePart(geometry), matrix }))));
      bundles.set(key, bundle);
    }
    const mesh = new THREE.Mesh(bundles.get(key), group[0].material);
    mesh.castShadow = group[0].castShadow;
    mesh.receiveShadow = true;
    if (group[0].children.length) addInk(mesh);
    for (const part of group) {
      car.remove(part);
      if (!shared(part.geometry)) part.geometry.dispose();
    }
    car.add(mesh);
  });
}

function wheelShape(radius, width) {
  const key = `${radius} ${width}`;
  if (!wheelShapes.has(key)) {
    const tire = new THREE.CylinderGeometry(radius, radius, width, 24).rotateZ(Math.PI / 2);
    const hub = new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, width + 0.02, 6).rotateZ(Math.PI / 2);
    wheelShapes.set(key, new Sculpture().add(tire, "#4a4540").add(hub, "#fff6e6").geometry());
  }
  return wheelShapes.get(key);
}

/** @param {{ type?: string, flag?: string, rack?: string, sticker?: string, light?: string }} [style] */
function buildModel(color, roofed, style = {}, car = new THREE.Group()) {
  // 組み直すときに外せるよう、ここで足した部品を覚える。前照灯や傷みの跡は、あとから別に足される
  const before = car.children.length;
  const { radius = WHEEL_RADIUS, track = 0.76, width = 0.2 } = bodyShapeOf(style.type);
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

  add(roundedBox(1.62, 0.42, 2.7, 5, 0.18), body, 0, 0.42, 0);
  const hood = add(roundedBox(1.44, 0.22, 0.75, 4, 0.1), body, 0, 0.64, 0.95);
  add(roundedBox(1.5, 0.3, 0.2, 4, 0.09), body, 0, 0.7, -1.18);
  for (const side of [-1, 1]) {
    add(roundedBox(0.12, 0.2, 1.9, 3, 0.05), body, side * 0.74, 0.68, -0.2);
  }
  add(new THREE.BoxGeometry(1.36, 0.04, 1.75), dark, 0, 0.625, -0.25);
  const bumpers = [1.33, -1.33].map((z) => add(roundedBox(1.5, 0.14, 0.14, 3, 0.06), cream, 0, 0.32, z));

  const glass = new THREE.MeshStandardMaterial({
    color: "#cfeefa", transparent: true, opacity: 0.35, roughness: 0.1, side: THREE.DoubleSide,
  });
  const windshield = add(new THREE.PlaneGeometry(1.3, 0.42), glass, 0, 0.93, 0.68);
  windshield.rotation.x = -0.35;
  windshield.castShadow = false;

  if (roofed) {
    // 運転手のモデルを作らなくても無人に見えないよう、窓を濃くした屋根付きにする
    const tinted = new THREE.MeshStandardMaterial({ color: "#46586b", roughness: 0.2 });
    add(roundedBox(1.4, 0.5, 1.6, 4, 0.12), tinted, 0, 0.92, -0.25);
    add(roundedBox(1.46, 0.14, 1.66, 4, 0.06), body, 0, 1.2, -0.25);
    for (const x of [-0.68, 0.68]) add(new THREE.BoxGeometry(0.08, 0.5, 0.12), body, x, 0.92, -0.25);
  }

  const wheel = add(new THREE.TorusGeometry(0.15, 0.022, 8, 24), dark, SEATS[0][0], 0.84, 0.64);
  wheel.rotation.x = -0.6;

  const tone = LIGHT_TONES[style.light] ?? LIGHT_TONES.usual;
  const lamp = new THREE.MeshStandardMaterial({ color: tone.lens, emissive: tone.glow, emissiveIntensity: 0.6 });
  const tail = new THREE.MeshStandardMaterial({ color: "#e0474c", emissive: "#ff2020", emissiveIntensity: 0.25 });
  const headlamps = [];
  for (const side of [-1, 1]) {
    headlamps.push(add(new THREE.SphereGeometry(0.12, 16, 12), lamp, side * 0.52, 0.55, 1.29));
    add(new THREE.SphereGeometry(0.09, 16, 12), tail, side * 0.58, 0.55, -1.3);
  }

  const wheels = [];
  for (const z of [0.82, -0.82]) {
    for (const side of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(side * track, radius, z);
      car.add(pivot);
      const spinner = new THREE.Group();
      pivot.add(spinner);
      add(wheelShape(radius, width), wheelPaint, 0, 0, 0, spinner);
      wheels.push({ pivot, spinner, steers: z > 0 });
    }
  }
  dressCar(add, style, { body, cream, dark });
  // ハンドルは回り、傷むとボンネットとバンパーは傾き、前照灯は片方だけ消える
  const moving = [wheel, hood, ...bumpers, ...headlamps];
  // 車体の影に隠れて見えない影は描かない
  for (const part of [wheel, ...bumpers, ...headlamps]) part.castShadow = false;
  bundleParts(car, car.children.slice(before).filter((o) => /** @type {any} */ (o).isMesh && !moving.includes(/** @type {any} */ (o))),
    [roofed, style.type, style.flag, style.rack, style.sticker]);
  // lamp は、night.js が "headlight" と名付ける光と同じ側。傷んだときに揃って消える
  return { car, wheels, radius, wheel, tail, body, hood, bumpers, lamp: headlamps[1], parts: car.children.slice(before) };
}

/** 組み直す前の部品を外して、描画の資源を返す。 */
function strip({ car, parts }) {
  for (const part of parts) {
    car.remove(part);
    part.traverse((o) => {
      // ほかの車も使っている物は残す
      if (!shared(o.geometry)) o.geometry?.dispose();
      if (o.material !== wheelPaint) o.material?.dispose();
    });
  }
}

function turnWheels({ wheels, radius }, speed, steer, dt) {
  for (const { pivot, spinner, steers } of wheels) {
    if (steers) pivot.rotation.y = steer;
    spinner.rotation.x += (speed / radius) * dt;
  }
}

/** 町を走る車の見た目。動きは traffic.ts が決める。 */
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
    this.object.position.set(x, groundAt(x, z), z);
    // 町の車は物理で動かさないので、坂に沿う傾きはここで付ける。向きを回してから前後に傾ける
    this.object.rotation.order = "YXZ";
    this.object.rotation.x = -Math.atan(gradeAlong(x, z, Math.sin(heading), Math.cos(heading), AXLE));
    this.object.rotation.y = heading;
  }
}

export class Car {
  constructor(color, x, z, heading, roofed) {
    this.color = color;
    /** @type {{ x: number, z: number, heading: number, speed: number, steer: number, [key: string]: any }} 押されたりぶつかったりすると、項目が増える。 */
    this.state = { x, z, heading, speed: 0, steer: 0 };
    this.model = buildModel(color, roofed);
    this.object = this.model.car;
    this.damage = new CarDamage();
    this.roofed = roofed;
    /** @type {number | undefined} ターボなどで変えた最高速。undefined なら MAX_SPEED。 */
    this.topSpeed = undefined;
    /** 速く走れる道にいる間の、最高速の倍率。town/driving.js が決める。 */
    this.boost = 1;
    /** 直前の運転で、速く走れる道の分だけ元の最高速を超えていた倍率。超えていなければ1。 */
    this.overspeed = 1;
    /** @type {number | undefined} 路面の滑りにくさ。雨や雪の日に features/weather.js が下げる。 */
    this.grip = undefined;
    /** 組み立てた姿を比べるための控え。 */
    this.style = JSON.stringify(plainStyle());
    /** 種類ごとの性能。 */
    this.traits = CAR_TYPES.standard;
    /** 車体のずれと傾き。物理の計算（features/loose.js）が決め、向き（heading）は含まない。 */
    this.shift = new THREE.Vector3(0, groundAt(x, z), 0);
    this.tilt = new THREE.Quaternion();
    /** 転がっている間と、ひっくり返っている間は true。運転できない。 */
    this.tumbling = false;
    /** 道から外れて走っている間は true。 */
    this.onRough = false;
    this.place();
  }

  /** ガレージで選んだ姿と性能にする。style は car-types.ts の Garage.styleOf が返す物。 */
  setStyle(style) {
    const key = JSON.stringify(style);
    // 買い物のたびに呼ばれるので、姿が同じなら組み直さない
    if (key === this.style) return;
    this.style = key;
    this.traits = CAR_TYPES[style.type];
    strip(this.model);
    this.model = buildModel(this.color, this.roofed, style, this.object);
    setHeadlightTone(this.object, style.light ?? "usual");
  }

  setColor(color) {
    this.color = color;
    this.model.body.color.set(color);
  }

  /** 1刻みに何度も聞かれるので、動くまでは同じ並びを返す。受け取った側で書き換えない。 */
  get circles() {
    const { x, z, heading } = this.state;
    const { standing } = this;
    if (standing?.x === x && standing.z === z && standing.heading === heading) return standing.circles;
    this.standing = { x, z, heading, circles: ownedCircles(carCircles(this.state), "car", this) };
    return this.standing.circles;
  }

  distanceTo({ x, z }) {
    return Math.min(...this.circles.map((c) => Math.hypot(c.x - x, c.z - z) - c.r));
  }

  /** ぶつかった相手は、呼んだあとの state.hits と state.contacts にある。 */
  update(dt, input, obstacles, bounds, fragilityOf, yields) {
    // 押されて滑っていた車に乗ったら、運転する側の動きに切り替える
    delete this.state.push;
    if (this.tumbling) {
      Object.assign(this.state, { speed: 0, steer: 0, hits: [], contacts: [] });
      turnWheels(this.model, 0, 0, dt);
      this.place();
      return;
    }
    const { offroad, plow } = this.traits;
    // 下の damage.apply の上限には倍率を掛けない。掛けると、大通りでの衝突だけ傷みが大きくなる
    const top = Math.min((this.topSpeed ?? MAX_SPEED) * this.boost, BOULEVARD_BOOST.max);
    this.overspeed = Math.max(1, Math.abs(this.state.speed) / (this.topSpeed ?? MAX_SPEED));
    const driven = driveCar(this.state, this.damage.restrict(input), dt,
      top * this.damage.speedFactor * (this.onRough ? offroad : 1), this.traits, this.grip);
    // 壊れる速さは変えず、失う速さだけを種類で変える
    const plowed = fragilityOf && ((obstacle) => {
      const fragility = fragilityOf(obstacle);
      return fragility && { ...fragility, drag: Math.min(0.9, fragility.drag * plow) };
    });
    this.state = collideCar(driven, obstacles, bounds, plowed, yields);
    this.damage.apply(this.state.hits, this.topSpeed ?? MAX_SPEED);
    const { speed, steer } = this.state;
    turnWheels(this.model, speed, steer, dt);
    this.model.wheel.rotation.z = -steer * 2.5;
    this.model.tail.emissiveIntensity = input.brake || (input.back && speed > 0) ? 2 : 0.25;
    this.place();
  }

  place() {
    const { x, z, heading } = this.state;
    this.object.position.set(x, 0, z).add(this.shift);
    this.object.rotation.set(0, heading, 0);
    this.object.quaternion.premultiply(this.tilt);
  }

  local(left, forward) {
    const { x, z, heading } = this.state;
    const l = leftOf(heading);
    const f = forwardOf(heading);
    return { x: x + l.x * left + f.x * forward, z: z + l.z * left + f.z * forward };
  }

  seat(index) {
    const { x, z } = this.state;
    const at = this.local(...SEATS[index]);
    const { x: dx, y, z: dz } = new THREE.Vector3(at.x - x, SEAT_HEIGHT, at.z - z).applyQuaternion(this.tilt);
    return { x: x + this.shift.x + dx, y: this.shift.y + y, z: z + this.shift.z + dz };
  }

  /** 降りる場所の候補。狭い所に停めても出られるよう、左右だけでなく前後も含める。 */
  exits() {
    return [[1.5, 0.3], [-1.5, 0.3], [1.5, -0.8], [-1.5, -0.8], [0, -2.1], [0, 2.1], [1, -2.1], [-1, -2.1]]
      .map((offset) => this.local(...offset));
  }
}
