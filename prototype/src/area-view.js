// 1つのエリアの見た目と、そこで動く住人と車。遠くにいる間は簡略な形だけを見せる。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TrafficView } from "./car.js";
import { join } from "./car-far.js";
import { Clusters } from "./cluster.js";
import { coarseOf, NearbyDetail } from "./coarse.js";
import { thinned } from "./distant.js";
import { Herd } from "./herd.js";
import { buildTownNooks } from "./nook-views.js";
import { finish } from "./piecemeal.ts";
import { DamageLook } from "./props/car-damage.js";
import { createHeadlights } from "./props/night.js";
import { drape, raise, terrainSurface } from "./props/terrain.js";
import { scatteredIn } from "./scattered.js";
import { mixedGround, slopeGround, snowLead } from "./snowy-ground.js";
import { evenColor, toon } from "./style.js";
import { Traffic } from "./traffic.ts";
import { VillagerView } from "./villager-view.js";
import { residentsIn, Villagers } from "./villagers.ts";

const TRAFFIC_COLORS = ["#9fd3b0", "#f6b98a", "#c3aee6", "#fbf6ea"];

// 坂に沿わせた地面は三角形が多いので、遠くから見る分は粗く割る
const FAR_DRAPE = { cell: 1.5, lift: 0.15 };
// 初めて描く物には、描く準備がいる。まとめて見せると、遠くの景色が増えたコマだけ止まって見える
const SHOWN_AT_ONCE = 4;
// 遠景に替わる距離では、スマートフォンの2ピクセルほどにしかならない
const UNSEEN_METERS = 0.2;
const IN_PLACE = new THREE.Matrix4();

/** 地面の色を1つの形にまとめる。どのエリアの地面も常に描くので、描く回数を減らす。 */
function* mergeGround(parts, heightAt, options) {
  if (!parts.length) return new THREE.Group();
  const geometries = [];
  for (const mesh of parts) {
    let geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    geometry.deleteAttribute("uv");
    geometry.translate(0, mesh.position.y, 0);
    if (heightAt) {
      geometry = drape(geometry, heightAt, options);
      yield;
    }
    const snow = new Float32Array(geometry.attributes.position.count).fill(mesh.userData.snow);
    geometries.push(geometry.setAttribute("color", evenColor(geometry.attributes.position.count, mesh.material.color)).setAttribute("snow", new THREE.BufferAttribute(snow, 1)));
  }
  yield;
  const merged = mergeGeometries(geometries);
  if (heightAt) merged.setAttribute("lead", snowLead(merged.attributes.position));
  const ground = new THREE.Mesh(merged, heightAt ? slopeGround() : mixedGround());
  ground.receiveShadow = true;
  return ground;
}

/** 1つの形にまとめても、色と季節の塗り替えが変わらない素材か。頂点に色が無い物は、まとめると季節の塗り替えの相手になってしまう。 */
const isPainted = ({ isMeshToonMaterial, vertexColors, color, side, transparent, map }) =>
  isMeshToonMaterial && vertexColors && !transparent && !map && side === THREE.FrontSide && color.getHex() === 0xffffff;

/**
 * 簡略な景色の材料。あとで透けたり、粗い形に替わったり、折れたりしても、できる景色が変わらないよう、組み立てた時の姿を控える。
 * まとめるのに時間がかかる物は painted に分け、ほかはすぐに置ける形にする。
 */
function sketch(tall) {
  const plain = [];
  const blob = new THREE.IcosahedronGeometry(1, 1);
  const pose = new THREE.Object3D();
  for (const kind of new Set(tall.map((o) => o.userData.leaf?.kind).filter(Boolean))) {
    const plants = tall.filter((o) => o.userData.leaf?.kind === kind);
    const mesh = new THREE.InstancedMesh(blob, toon(plants[0].userData.leaf.color), plants.length);
    plants.forEach(({ position, scale: { x: size } }, i) => {
      pose.position.set(position.x, position.y + (kind === "bush" ? size * 0.5 : size * 2.1), position.z);
      pose.scale.set(size, size * 0.8, size);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    plain.push(mesh);
  }
  const buildings = tall.filter((o) => !o.userData.leaf);
  const painted = buildings.filter(({ material, geometry }) => isPainted(material) && geometry.attributes.color && !geometry.index);
  const joins = painted.length > 1;
  for (const mesh of buildings.filter((o) => !joins || !painted.includes(o))) {
    const copy = new THREE.Mesh(mesh.geometry, mesh.material);
    copy.position.copy(mesh.position);
    copy.quaternion.copy(mesh.quaternion);
    copy.scale.copy(mesh.scale);
    plain.push(copy);
  }
  const placed = joins ? painted : [];
  return {
    plain, material: placed[0]?.material,
    painted: placed.map(({ geometry, position, quaternion, scale }) => ({ geometry, matrix: new THREE.Matrix4().compose(position, quaternion, scale) })),
  };
}

/** 通路の先に見える、輪郭線も影もない簡略な景色。頂上からは町じゅうの分が一度に映るので、建物は1つの形にまとめる。 */
function* simplify({ plain, painted, material }, far) {
  if (painted.length) {
    const recipes = [];
    for (const { geometry, matrix } of painted) {
      // まとめると画面の外の建物まで描く。細かい形のままだと、頂上の夜の三角形が上限を超える
      recipes.push({ geometry: yield* thinned(coarseOf(geometry) ?? geometry, matrix, UNSEEN_METERS), matrix: IN_PLACE, color: 0xffffff });
      yield;
    }
    const { joined } = yield* join(recipes);
    far.add(new THREE.Mesh(joined, material));
  }
  if (plain.length) far.add(...plain);
}

/**
 * 動く物はすぐに、景色はあとから作る。まだ無い景色に触ると、その場で作る。
 * 遠くから見る簡略な景色は、町の中にいる間は見えないので、中の景色のあとに作る。
 */
export class AreaView {
  constructor(area, models, looks, scene) {
    this.area = area;
    this.parts = { detail: new THREE.Group(), far: new THREE.Group(), ground: null, occluders: [], nearby: null, herd: null, clusters: null };
    const { center: { x, z } } = area;
    for (const group of [this.parts.detail, this.parts.far]) {
      group.position.set(x, 0, z);
      group.visible = false;
      scene.add(group);
    }

    this.traffic = new Traffic(area, area.traffic);
    this.villagers = new Villagers(area.circuits, area.villagers, residentsIn(area));
    this.cars = this.traffic.cars.map((state, i) => new TrafficView(state, TRAFFIC_COLORS[i % TRAFFIC_COLORS.length]));
    for (const { object } of this.cars) object.add(createHeadlights());
    this.damageLooks = this.cars.map(({ model }) => new DamageLook(model));
    this.people = this.villagers.list.map((state, i) =>
      new VillagerView(state, models[looks[i]], i, area.lines));
    this.movers = new THREE.Group();
    this.movers.add(...[...this.cars, ...this.people].map((view) => view.object));
    this.movers.visible = false;
    scene.add(this.movers);

    /** 町の中の景色がそろった。 */
    this.built = false;
    /** 遠くから見る簡略な景色も、そろった。 */
    this.whole = false;
    this.waiting = [];
    this.waitingWhole = [];
    this.inside = this.assemble(scene);
    this.outside = this.outline();
  }

  *assemble(scene) {
    const { area, parts } = this;
    const { detail } = parts;
    const { center: { x, z }, local } = area;
    const { heightAt } = local;
    parts.occluders = area.build.steps ? yield* area.build.steps(local, detail) : area.build(local, detail);
    buildTownNooks(area.id, detail);
    yield;
    if (heightAt) raise(detail, heightAt);
    this.sketch = sketch(parts.occluders);
    // 透けるときの描き方も、先に準備できるようにする（drawing.js）
    for (const occluder of parts.occluders) occluder.traverse((o) => { o.userData.fades = true; });
    const grounds = /** @type {THREE.Mesh[]} */ (detail.children.filter((o) => o.userData.ground));
    detail.remove(...grounds);
    // 平らなエリアの地面は常に描く。坂のあるエリアは、近くと遠くで地面も切り替える
    /** @type {THREE.Object3D} */
    let ground = new THREE.Group();
    if (!heightAt) ground = yield* mergeGround(grounds);
    else {
      // mergeGround は渡した形を直接動かすので、あとで作る遠景には写しを残す
      this.sketch.grounds = grounds.map((mesh) => Object.assign(mesh.clone(), { geometry: mesh.geometry.clone() }));
      detail.add(yield* mergeGround(grounds, heightAt));
      yield;
      detail.add(yield* terrainSurface.steps(local));
    }
    yield;
    ground.position.set(x, 0, z);
    parts.ground = ground;
    parts.nearby = new NearbyDetail(detail);
    // detail の中へは入れない。季節の色や輪郭線をまとめて書き換える側が、元の物と二重に扱ってしまう
    parts.herd = new Herd([...(detail.userData.plants?.values() ?? [])].map(({ mesh }) => mesh), scatteredIn(detail));
    parts.clusters = new Clusters(detail, parts.nearby);
    for (const { object } of [parts.herd, parts.clusters]) {
      object.visible = this.awake;
      scene.add(object);
    }
    this.built = true;
    // 起動中に、ほかの町まで作っていないかを確かめる手がかり
    performance.mark(`built-${area.id}`);
    if (this.depth !== undefined) detail.userData.night?.(this.depth);
    yield;

    // 季節の色を塗る前に見せると、色の変わる所が見えるので、見せるのは手を加え終えてからにする
    for (const use of this.waiting.splice(0)) {
      use(this);
      yield;
    }
    scene.add(ground);
  }

  /** 町の中の景色のあとに作る、簡略な景色。 */
  *outline() {
    const { area: { local }, parts: { far }, sketch: { grounds, ...shapes } } = this;
    yield* simplify(shapes, far);
    if (grounds) {
      far.add(yield* mergeGround(grounds, local.heightAt, FAR_DRAPE));
      yield;
      // 遠くから見ても坂の形が分かるように、中の景色と同じ面を置く。形が分かればよいので、粗い1つの面にする
      far.add(yield* terrainSurface.steps(local, { cell: 3, chunk: Infinity }));
      yield;
    }
    this.sketch = null;
    this.whole = true;
    // 起動中に作っていないかを確かめる手がかり
    performance.mark(`whole-${this.area.id}`);
    for (const use of this.waitingWhole.splice(0)) {
      use(far);
      yield;
    }
    const unseen = far.children.filter((o) => o.visible);
    for (const o of unseen) o.visible = false;
    far.visible = !this.awake;
    while (unseen.length) {
      for (const o of unseen.splice(0, SHOWN_AT_ONCE)) o.visible = true;
      yield;
    }
  }

  /** 景色を少し作り進める。残りがあれば true。 */
  advance() {
    return !this.inside.next().done || !this.outside.next().done;
  }

  /** 町の中にいる間に見える分だけを、作り終える。 */
  finishInside() {
    finish(this.inside);
  }

  finish() {
    this.finishInside();
    finish(this.outside);
  }

  /** 町の中の景色がそろったら use に渡す。景色に手を加える遊びが、まだ要らない景色を作らせないで済む。簡略な景色は whenWhole で受け取る。 */
  whenBuilt(use) {
    if (this.built) use(this);
    else this.waiting.push(use);
  }

  /** 遠くから見る簡略な景色がそろったら use に渡す。 */
  whenWhole(use) {
    if (this.whole) use(this.parts.far);
    else this.waitingWhole.push(use);
  }

  partOf(name) {
    if (!this.built) this.finishInside();
    return this.parts[name];
  }

  get detail() {
    return this.partOf("detail");
  }

  get far() {
    if (!this.whole) this.finish();
    return this.parts.far;
  }

  get ground() {
    return this.partOf("ground");
  }

  get occluders() {
    return this.partOf("occluders");
  }

  get nearby() {
    return this.partOf("nearby");
  }

  /** まとめて描く植物。 */
  get herd() {
    return this.partOf("herd");
  }

  /** 区画ごとにまとめて描く、建物と窓。 */
  get clusters() {
    return this.partOf("clusters");
  }

  get awake() {
    return this.parts.detail.visible;
  }

  set awake(awake) {
    if (awake) this.finishInside();
    // 作り終わる前に町を離れると、町が丸ごと消えて見える
    else if (this.awake) this.finish();
    this.parts.detail.visible = this.movers.visible = awake;
    this.parts.far.visible = this.whole && !awake;
    if (this.built) this.parts.herd.object.visible = this.parts.clusters.object.visible = awake;
  }

  /** エリアは、build で scene.userData.night に夜の飾り方を入れておける。amount は夜の深さ（0〜1）。 */
  setNight(amount) {
    this.night = amount >= 0.5;
    this.depth = amount;
    if (this.built) this.parts.detail.userData.night?.(amount);
  }

  /** drivers はプレイヤーが乗れる車、player は操作中のキャラの位置、visitor は住人が話しかける相手。 */
  update(dt, people, drivers, player, visitor, { walls, bounds, debris, seen, scary, quiet = [] }) {
    this.time = (this.time ?? 0) + dt;
    // 波のように動く物があるエリアは、build で scene.userData.tick に動かし方を入れておく
    this.detail.userData.tick?.(this.time);
    this.traffic.quiet = quiet.includes(this.area.id);
    const parked = drivers.flatMap((car) => car.circles);
    this.traffic.update(dt, [...people, ...parked, ...this.villagers.circles], player, walls, bounds, seen);
    for (const car of this.traffic.cars) {
      if (car.jolted) this.villagers.startle(car);
      delete car.jolted;
    }
    const pushed = this.traffic.cars.filter((car) => car.push);
    this.villagers.update(dt, people, [...drivers.map((car) => car.state), ...pushed], visitor, scary);
    for (const { object, state } of this.cars) object.visible = !this.traffic.away.includes(state);
    for (const view of [...this.cars, ...this.people]) view.update(dt, this.night, player);
    if (debris) {
      this.cars.forEach((view, i) => {
        // 代わってもらっている車は表示の組から外れている。動かすと、借りた場所に煙が残る
        if (view.object.parent) this.damageLooks[i].update(dt, view.state.damage, view, debris, player);
      });
    }
  }
}
