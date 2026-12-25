// 傷んでいない車を、塗り、線、灯りを1つずつにまとめた形で描く。部品のままでは、1台に30回近くかかる。
// 近い車は細かい形で、車輪だけを別にまとめ、窓、ハンドル、昼の灯りは元の部品を描く。遠い車は、すべてを粗い形にまとめる。
// 遠い車の夜の灯りと、まとめた車の地面の明かりは、どの車も同じ形なので、町じゅうの分を1回ずつで描く。
import * as THREE from "three";
import { coarseOf, coarsePart } from "./coarse.js";
import { DAMAGE_STAGES } from "./damage.ts";
import { ORIGINAL_LAYER } from "./herd.js";
import { InkMaterial } from "./materials.js";
import { LIGHT_TONES } from "./props/car-parts.js";
import { glowDisc, litPane, paintedLamp, TAIL_LIGHT } from "./props/night.js";
import { INK, mergeParts, toon } from "./style.js";

// カメラからこれより遠い車は、すべてを粗い形にまとめて描く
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
// 車と、前へ伸びる地面の明かりが入る大きさ
const CAR_REACH_METERS = 6;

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

const isWheel = (model, part) => model.wheels.some(({ spinner }) => spinner === part.parent);

/** 近い車で、まとめた形と車輪の写しが代わりに描く部品か。動く物、透ける物、明るさの変わる物は、元の部品のまま描く。 */
function isJoinedNear(car, part) {
  const { material } = part;
  if (material.side === THREE.BackSide) return isJoinedNear(car, part.parent);
  if (material.userData.glow) return true;
  // ハンドルを回すのは、乗れる車だけ
  if (part === car.model.wheel && "roofed" in car) return false;
  return material.isMeshToonMaterial && material.side === THREE.FrontSide && !material.transparent;
}

/** 夜に光る玉（night.js）は、昼の前照灯と尾灯をひと回り大きく包む。光っている間、昼の灯りは見えない。 */
const isDayLamp = ({ tail, lamp }, { material }) => material === tail || material === lamp.material;

/** 近い車の部品を、塗り、線、灯りに分けて書き出す。形は細かいまま使う。 */
function nearPartsOf(car) {
  const { object, model, style } = car;
  const tone = tonesOf(style);
  const [painted, lined, lit] = [[], [], []];
  object.traverse((part) => {
    if (!part.isMesh || !part.visible || part.material.side === THREE.BackSide || part.name === "pool" || part.userData.far) return;
    if (!isJoinedNear(car, part) || isWheel(model, part)) return;
    const { geometry, material } = part;
    const matrix = placeIn(object, part);
    if (material.userData.glow) return lit.push({ geometry, matrix, color: part.userData.lens ? tone.night : TAIL_LIGHT });
    painted.push({ geometry, matrix, color: material.color.clone(), body: material === model.body });
    if (part.children.some((/** @type {any} */ o) => o.material?.side === THREE.BackSide)) lined.push({ geometry, matrix, color: material.color });
  });
  return { painted, lined, lit };
}

const tonesOf = (style) => LIGHT_TONES[style && JSON.parse(style).light] ?? LIGHT_TONES.usual;

/** 遠い車の部品を、塗り、線、灯りに分けて書き出す。傷んでいない車を渡すこと。 */
function partsOf(car) {
  const { object, model, style } = car;
  const joints = model.wheels.flatMap(({ pivot, spinner }) => [pivot, spinner]).concat(model.wheel);
  // 同じ姿の車で使い回すので、曲がっている途中の車輪を写さない
  const turns = joints.map(({ rotation }) => rotation.clone());
  for (const { pivot, spinner } of model.wheels) [pivot, spinner].forEach(({ rotation }) => rotation.set(0, 0, 0));
  model.wheel.rotation.z = 0;

  const tone = tonesOf(style);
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
const lookOf = (car, near) => `${near ? "近い" : "遠い"} ${isRoofed(car)} ${car.style ?? ""}`;

/** 車の姿をまとめた形を、少しずつ作る。 */
function* build(car, near) {
  const key = lookOf(car, near);
  const { painted, lined, lit } = near ? nearPartsOf(car) : partsOf(car);
  yield;
  const { joined, bodies } = yield* join(painted);
  const { joined: line } = yield* join(lined);
  const { joined: lamp } = yield* join(lit);
  shapes.set(key, { joined, bodies, line, lamp, glow: glowOf(car, near ? [] : lit), colors: new Map() });
}

/** 町じゅうの分をまとめて描く灯りの、車から見た置き方と色。 */
function glowOf({ object, style }, lit) {
  const pool = object.getObjectByName("pool");
  return {
    pools: pool ? [{ matrix: placeIn(object, pool), color: new THREE.Color(tonesOf(style).pool) }] : [],
    bulbs: lit.map(({ geometry, matrix, color }) => {
      const { radius } = geometry.parameters;
      return { matrix: matrix.clone().scale(new THREE.Vector3(radius, radius, radius)), color: new THREE.Color(color) };
    }),
  };
}

/** 同じ形の灯りの、町じゅうの分。 */
class Glows {
  /** order は、ほかの半透明の物との描く順（renderOrder）。 */
  constructor({ geometry, material }, order = 0) {
    this.source = { geometry, material };
    this.order = order;
    this.group = new THREE.Group();
    this.grow(64);
  }

  grow(capacity) {
    this.mesh?.removeFromParent();
    this.mesh?.dispose();
    this.mesh = new THREE.InstancedMesh(this.source.geometry, this.source.material, capacity);
    this.mesh.setColorAt(0, new THREE.Color());
    // 映る車の分だけを選んで入れる
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = this.order;
    this.group.add(this.mesh);
  }

  /** @param {{ matrix: THREE.Matrix4, color: THREE.Color }[]} lights 町から見た置き方と色 */
  show(lights) {
    if (lights.length > this.mesh.instanceMatrix.count) this.grow(lights.length * 2);
    const { mesh } = this;
    mesh.count = lights.length;
    mesh.visible = lights.length > 0;
    lights.forEach(({ matrix, color }, i) => {
      if (replace(mesh.instanceMatrix, i, matrix.elements)) mesh.instanceMatrix.needsUpdate = true;
      if (replace(mesh.instanceColor, i, [color.r, color.g, color.b])) mesh.instanceColor.needsUpdate = true;
    });
  }
}

/** 値が変わったときだけ書き、変わったかを返す。同じ値を送り直すと、前のコマを描き終えるのを待つ機器がある。 */
function replace({ array, itemSize }, index, values) {
  const from = index * itemSize;
  let changed = false;
  for (let k = 0; k < itemSize; k++) {
    const value = Math.fround(values[k]);
    if (array[from + k] === value) continue;
    array[from + k] = value;
    changed = true;
  }
  return changed;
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

const spot = new THREE.Matrix4();
const seen = new THREE.Frustum();
const reach = new THREE.Sphere();

/**
 * 1台の、描き方の切り替え。"部品" は元の部品のまま、"近い" と "遠い" はまとめた形。
 * 入れ物は両方で使い回す。車ごとに別の入れ物を足すと、起動の間の描く準備がその分だけ延びる。
 */
class FarCar {
  constructor(car) {
    this.car = car;
    /** @type {"部品" | "近い" | "遠い"} */
    this.way = "部品";
    /** 夜の灯りをともしている姿か。 */
    this.lit = false;
    this.glow = { pools: [], bulbs: [] };
    /** まとめた形を選んだときの姿。 */
    this.model = null;
    this.color = 0;
    const [{ spinner }] = car.model.wheels;
    this.wheels = new THREE.InstancedMesh(spinner.children[0].geometry, spinner.children[0].material, car.model.wheels.length);
    this.meshes = [...[fill, ink, lamps].map((material) => new THREE.Mesh(EMPTY, material)), this.wheels];
    for (const mesh of this.meshes) {
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      mesh.raycast = () => {};
      mesh.userData.far = true;
    }
    for (const mesh of [this.meshes[0], this.wheels]) mesh.castShadow = mesh.receiveShadow = true;
  }

  /** 買い物で色や種類が変わったか。 */
  get repainted() {
    return this.model !== this.car.model || this.color !== this.car.model.body.color.getHex();
  }

  /** いまの姿と距離に合う描き方。傷んだ車と転がる車は、1台ずつ姿が違うので、まとめない。 */
  wants(meters) {
    const { damage = this.car.state.damage, tumbling, object, model } = this.car;
    // 直した直後は、傾いたボンネットや消えた灯りが戻るまで待つ
    if (!object.visible || tumbling || damage.amount >= DAMAGE_STAGES[0] || model.hood.rotation.x) return "部品";
    return meters > FAR_METERS - (this.way === "遠い" ? SLACK_METERS : 0) ? "遠い" : "近い";
  }

  show({ line, lamp, glow, ...shape }, way) {
    this.glow = glow;
    const { model } = this.car;
    const { color } = model.body;
    [paintedIn(/** @type {any} */ (shape), color), line, lamp].forEach((geometry, i) => (this.meshes[i].geometry = geometry));
    if (this.model !== model) {
      // 種類を替えると、車輪の太さと位置も替わる
      this.wheels.geometry = model.wheels[0].spinner.children[0].geometry;
      this.wheels.boundingSphere = null;
    }
    Object.assign(this, { model, color: color.getHex() });
    this.swap(way);
  }

  /** 部品の visible は使わない。傷んで片方だけ消えた前照灯が、戻したときに点いてしまう。 */
  swap(way) {
    this.way = way;
    this.lit = lamps.visible;
    const { object, model } = this.car;
    const joined = (part) => way === "遠い" || (way === "近い" && (isJoinedNear(this.car, part) || (this.lit && isDayLamp(model, part))));
    object.traverse((part) => {
      if (part.userData.far) part.visible = way === "近い" || (way === "遠い" && part !== this.wheels && part !== this.meshes[2]);
      else if (part.isMesh) part.layers.set(joined(part) ? ORIGINAL_LAYER : 0);
    });
  }

  /** 車輪の回転と向きを写す。 */
  turn() {
    const { instanceMatrix } = this.wheels;
    this.car.model.wheels.forEach(({ pivot, spinner }, i) => {
      pivot.updateMatrix();
      spinner.updateMatrix();
      if (replace(instanceMatrix, i, spot.multiplyMatrices(pivot.matrix, spinner.matrix).elements)) instanceMatrix.needsUpdate = true;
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
    // 車の窓は透けるのに奥行きを書くので、窓より後に描くと、窓越しの明かりが消える
    this.pools = new Glows(glowDisc(1.15, 2.1, "#ffffff"), -1);
    this.bulbs = new Glows(litPane(coarsePart(new THREE.SphereGeometry(1, 12, 8)), "#ffffff", "#ffffff"));
    /** 町に足す、灯りの入れ物。 */
    this.glows = new THREE.Group();
    this.glows.add(this.pools.group, this.bulbs.group);
  }

  /**
   * 描く直前に呼ぶ。camera からの距離に合わせて、車をまとめた形に替える。
   * @param {THREE.PerspectiveCamera} camera
   * @param {any[][]} groups car.js の Car か TrafficView の並びを、いくつか
   * @param {number} [milliseconds] このコマで形を作るのに使ってよい時間。Infinity なら、すべてそろうまで作る
   */
  look(camera, groups, milliseconds = BUILD_MILLISECONDS) {
    const zoom = Math.max(1, USUAL_VIEW / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    for (const cars of groups) {
      for (const car of cars) {
        const own = this.known.get(car) ?? this.meet(car);
        if (own.way !== "部品" && own.repainted) own.swap("部品");
        const meters = car.object.position.distanceTo(camera.position) / zoom;
        const way = own.wants(meters);
        if (way !== own.way) {
          const shape = way !== "部品" && shapes.get(lookOf(car, way === "近い"));
          if (shape) own.show(shape, way);
          else {
            // 形ができるまでは、元の部品で描く
            if (own.way !== "部品") own.swap("部品");
            if (way !== "部品") this.work ??= build(car, way === "近い");
          }
        }
        if (own.way === "近い") {
          if (own.lit !== lamps.visible) own.swap("近い");
          own.turn();
        }
        own.meshes[1].visible = own.way === "近い" || (own.way === "遠い" && meters < LINELESS_METERS);
      }
    }
    if (this.work) {
      this.advance(milliseconds);
      if (milliseconds === Infinity) return this.look(camera, groups, milliseconds);
    }
    this.shine(camera, groups);
  }

  /** 画面に入る車の灯りを集める。昼は描かれないので、集めない。 */
  shine(camera, groups) {
    const pools = [];
    const bulbs = [];
    if (lamps.visible) {
      camera.updateMatrixWorld();
      seen.setFromProjectionMatrix(spot.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
      for (const car of groups.flat()) {
        const { way, glow } = this.known.get(car);
        if (way === "部品" || !seen.intersectsSphere(reach.set(car.object.position, CAR_REACH_METERS))) continue;
        car.object.updateWorldMatrix(true, false);
        const place = ({ matrix, color }) => ({ matrix: matrix.clone().premultiply(car.object.matrixWorld), color });
        pools.push(...glow.pools.map(place));
        if (way === "遠い") bulbs.push(...glow.bulbs.map(place));
      }
    }
    this.pools.show(pools);
    this.bulbs.show(bulbs);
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
