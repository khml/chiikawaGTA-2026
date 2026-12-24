// 遠くの車を、塗り、線、灯りを1つずつにまとめた形で描く。部品のままでは、1台に30回近くかかる。
import * as THREE from "three";
import { coarseOf, coarsePart } from "./coarse.js";
import { DAMAGE_STAGES } from "./damage.ts";
import { ORIGINAL_LAYER } from "./herd.js";
import { InkMaterial } from "./materials.js";
import { LIGHT_TONES } from "./props/car-parts.js";
import { paintedLamp, TAIL_LIGHT } from "./props/night.js";
import { INK, mergeParts, toon } from "./style.js";

// カメラからこれより遠い車は、まとめた形で描く
const FAR_METERS = 25;
// これより遠い車は10ピクセルほどにしか映らず、輪郭線は見えない。山頂からは、町じゅうの車が一度に入る
const LINELESS_METERS = 100;
// 1コマのうち、形を作るのに使ってよい時間
const BUILD_MILLISECONDS = 1;
// 境目で行ったり来たりしても、形がちらつかないようにする余裕
const SLACK_METERS = 2.5;
// 望遠鏡でのぞくと大きく映る。これより狭い画角では、その分だけ近い物として扱う（camera.js のふだんの画角）
const USUAL_VIEW = Math.tan(THREE.MathUtils.degToRad(50 / 2));

// 屋根のある車の、窓の向こうに見える色（car.js）
const CABIN = new THREE.Color("#46586b");

const [fill, ink, lamps] = [toon({ vertexColors: true }), new InkMaterial(INK), paintedLamp()];
const EMPTY = new THREE.BufferGeometry();

/** 裏から見える面。まとめた形は、表だけを描く。 */
function turnedOver(geometry) {
  const turned = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const { position, normal } = turned.attributes;
  for (let i = 0; i < position.count; i += 3) {
    for (const attribute of [position, normal]) {
      const [x, y, z] = [attribute.getX(i), attribute.getY(i), attribute.getZ(i)];
      attribute.setXYZ(i, attribute.getX(i + 1), attribute.getY(i + 1), attribute.getZ(i + 1));
      attribute.setXYZ(i + 1, x, y, z);
    }
  }
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
  return turned;
}

/** part の、車から見た位置。matrixWorld は、車が動いたあとの描く前には古い。 */
function placeIn(car, part) {
  const matrix = new THREE.Matrix4();
  for (let o = part; o !== car; o = o.parent) {
    o.updateMatrix();
    matrix.premultiply(o.matrix);
  }
  return matrix;
}

/** 町の車はすべて屋根付き。停めた車は、屋根がなければ roofed が undefined になる。 */
const isRoofed = (car) => !("roofed" in car) || Boolean(car.roofed);

/** 1台分の部品を、塗り、線、灯りに分けて書き出す。傷んでいない車を渡すこと。 */
function partsOf(car) {
  const { object, model, style } = car;
  const joints = model.wheels.flatMap(({ pivot, spinner }) => [pivot, spinner]).concat(model.wheel);
  // 同じ姿の車で使い回すので、曲がっている途中の車輪を写さない
  const turns = joints.map(({ rotation }) => rotation.clone());
  for (const { pivot, spinner } of model.wheels) [pivot, spinner].forEach(({ rotation }) => rotation.set(0, 0, 0));
  model.wheel.rotation.z = 0;

  const tone = LIGHT_TONES[style && JSON.parse(style).light] ?? LIGHT_TONES.usual;
  const [painted, lined, lit] = [[], [], []];
  object.traverse((part) => {
    if (!part.isMesh || !part.visible || part.material.side === THREE.BackSide || part.name === "pool" || part.userData.far) return;
    const { material } = part;
    // 25mより先では丸みの差は見えない。町じゅうの車が一度に映るので、細かいままだと三角形の1割を占める
    const geometry = coarseOf(part.geometry) ?? coarsePart(part.geometry);
    const matrix = placeIn(object, part);
    if (material.userData.glow) return lit.push({ geometry, matrix, color: part.userData.lens ? tone.night : TAIL_LIGHT });
    const color = material.color.clone();
    if (material.emissive) color.add(material.emissive.clone().multiplyScalar(material === model.tail ? 0.25 : material.emissiveIntensity));
    if (material.transparent) {
      // 屋根のない車の窓は、向こうの景色が透ける。塗りつぶすと濃く見えるので、遠くでは省く
      if (isRoofed(car)) painted.push({ geometry, matrix, color: color.lerp(CABIN, 1 - material.opacity) });
      return;
    }
    painted.push({ geometry, matrix, color, body: material === model.body });
    if (material.side === THREE.DoubleSide) painted.push({ geometry: turnedOver(geometry), matrix, color });
    if (part.children.some((/** @type {any} */ o) => o.material?.side === THREE.BackSide)) lined.push({ geometry, matrix, color });
  });
  joints.forEach(({ rotation }, i) => rotation.copy(turns[i]));

  return { painted, lined, lit };
}

/** 部品を1つの形にする。車の色で塗る所は、頂点の範囲を bodies に入れておく。 */
export function* join(recipes) {
  const pieces = [];
  for (const recipe of recipes) {
    pieces.push(mergeParts([recipe]).attributes);
    yield;
  }
  const joined = new THREE.BufferGeometry();
  const total = pieces.reduce((sum, { position }) => sum + position.array.length, 0);
  for (const name of ["position", "normal", "color"]) {
    const values = new Float32Array(total);
    let at = 0;
    pieces.forEach((piece, i) => {
      // 車輪は、1つの形の中で色が分かれている
      const own = name === "color" && recipes[i].geometry.attributes.color;
      values.set((own || piece[name]).array, at);
      at += piece[name].array.length;
    });
    joined.setAttribute(name, new THREE.BufferAttribute(values, 3));
    yield;
  }
  joined.computeBoundingSphere();
  let at = 0;
  const bodies = [];
  recipes.forEach(({ body }, i) => {
    const { count } = pieces[i].position;
    if (body) bodies.push([at, at + count]);
    at += count;
  });
  return { joined, bodies };
}

// 同じ姿の車は、まとめた形を使い回す
const shapes = new Map();
const lookOf = (car) => `${isRoofed(car)} ${car.style ?? ""}`;

/** 車の姿をまとめた形を、少しずつ作る。 */
function* build(car) {
  const key = lookOf(car);
  const { painted, lined, lit } = partsOf(car);
  yield;
  const { joined, bodies } = yield* join(painted);
  const { joined: line } = yield* join(lined);
  const { joined: lamp } = yield* join(lit);
  shapes.set(key, { joined, bodies, line, lamp, colors: new Map() });
}

/** color で塗った形。色だけが違う車は、位置を使い回す。 */
function paintedIn({ joined, bodies, colors }, color) {
  const key = color.getHex();
  if (!colors.has(key)) {
    const own = new THREE.BufferGeometry();
    const tints = joined.attributes.color.clone();
    for (const [from, to] of bodies) for (let i = from; i < to; i++) tints.setXYZ(i, color.r, color.g, color.b);
    own.setAttribute("position", joined.attributes.position).setAttribute("normal", joined.attributes.normal).setAttribute("color", tints);
    own.boundingSphere = joined.boundingSphere;
    colors.set(key, own);
  }
  return colors.get(key);
}

/** 1台の、まとめた形と細かい部品の切り替え。 */
class FarCar {
  constructor(car) {
    this.car = car;
    this.far = false;
    /** まとめた形を選んだときの姿。 */
    this.model = null;
    this.color = 0;
    this.meshes = [fill, ink, lamps].map((material) => {
      const mesh = new THREE.Mesh(EMPTY, material);
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      mesh.raycast = () => {};
      mesh.userData.far = true;
      return mesh;
    });
    this.meshes[0].castShadow = this.meshes[0].receiveShadow = true;
  }

  /** 買い物で色や種類が変わったか。 */
  get repainted() {
    return this.model !== this.car.model || this.color !== this.car.model.body.color.getHex();
  }

  /** まとめた形で描いてよいほど遠いか。傷んだ車と転がる車は、1台ずつ姿が違うので、まとめない。 */
  wants(meters) {
    const { damage = this.car.state.damage, tumbling, object } = this.car;
    return object.visible && !tumbling && damage.amount < DAMAGE_STAGES[0] && meters > FAR_METERS - (this.far ? SLACK_METERS : 0);
  }

  show({ line, lamp, ...shape }) {
    const { model } = this.car;
    const { color } = model.body;
    [paintedIn(/** @type {any} */ (shape), color), line, lamp].forEach((geometry, i) => (this.meshes[i].geometry = geometry));
    Object.assign(this, { model, color: color.getHex() });
    this.swap(true);
  }

  /** 部品の visible は使わない。傷んで片方だけ消えた前照灯が、戻したときに点いてしまう。 */
  swap(far) {
    this.far = far;
    this.car.object.traverse((part) => {
      if (part.userData.far) part.visible = far;
      // 地面の明かりは1つだけなので、そのまま描く
      else if (part.isMesh && part.name !== "pool") part.layers.set(far ? ORIGINAL_LAYER : 0);
    });
  }
}

export class FarCars {
  /** @param {(object: THREE.Object3D) => void} join 町へ足す前に、足す物を渡す先（drawing.js の join） */
  constructor(join) {
    this.join = join;
    this.known = new Map();
    /** 作りかけの形。 */
    this.work = null;
  }

  /**
   * 描く直前に呼ぶ。camera から遠い車を、まとめた形に替える。
   * @param {THREE.PerspectiveCamera} camera
   * @param {any[][]} groups car.js の Car か TrafficView の並びを、いくつか
   * @param {number} [milliseconds] このコマで形を作るのに使ってよい時間。Infinity なら、すべてそろうまで作る
   */
  look(camera, groups, milliseconds = BUILD_MILLISECONDS) {
    const zoom = Math.max(1, USUAL_VIEW / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    for (const cars of groups) {
      for (const car of cars) {
        const own = this.known.get(car) ?? this.meet(car);
        if (own.far && own.repainted) own.swap(false);
        const meters = car.object.position.distanceTo(camera.position) / zoom;
        const wants = own.wants(meters);
        if (!wants && own.far) own.swap(false);
        own.meshes[1].visible = own.far && meters < LINELESS_METERS;
        if (!wants || own.far) continue;
        const shape = shapes.get(lookOf(car));
        if (shape) own.show(shape);
        else this.work ??= build(car);
      }
    }
    if (!this.work) return;
    this.advance(milliseconds);
    if (milliseconds === Infinity) this.look(camera, groups, milliseconds);
  }

  /** 形ができるまで、車は細かいまま描かれる。まとめて作ると、起動やエリアの出入りで止まって見える。 */
  advance(milliseconds) {
    const until = performance.now() + milliseconds;
    while (this.work && performance.now() < until) if (this.work.next().done) this.work = null;
  }

  meet(car) {
    const own = new FarCar(car);
    this.known.set(car, own);
    own.meshes.forEach(this.join);
    car.object.add(...own.meshes);
    return own;
  }
}
