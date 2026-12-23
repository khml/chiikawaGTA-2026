// 遠くの建物と窓を、区画ごとに1つの形にまとめて描く。同じ形がほとんど無いので、herd.js のように形ごとにはまとめられない。
import * as THREE from "three";
import { join } from "./car-far.js";
import { coarseOf, WIDEST_METERS } from "./coarse.js";
import { ORIGINAL_LAYER } from "./herd.js";
import { InkMaterial } from "./materials.js";
import { toon } from "./style.js";

// 大きいほど描く回数は減るが、画面の外の物まで描き、近づいたときに一度に分かれる物も増える。
// coarse.js の区画の倍数にする。形の細かさの変わり目がそろう
const CELL_METERS = 20;
const EMPTY = new THREE.BufferGeometry();

const fill = toon({ vertexColors: true });
const WHITE = 0xffffff;

/** まとめられる素材の種類。違う種類は、1回では描けない。まとめられなければ undefined。 */
function kindOf({ material }) {
  const { side, transparent, vertexColors, map, color, userData } = material;
  if (side !== THREE.FrontSide || transparent || map) return undefined;
  if (material.isMeshToonMaterial) return vertexColors && color.getHex() === WHITE ? "塗り" : undefined;
  return userData.tones && `${userData.tones} ${vertexColors}`;
}

const lineOf = (mesh) => mesh.children.find((/** @type {any} */ o) => o.material?.side === THREE.BackSide);

/** 1つの区画の、同じ種類の物の集まり。元の物の姿がまとめた形と違う間は、元の物を1つずつ描く。 */
class Cluster {
  constructor(root) {
    this.root = root;
    this.members = [];
    /** まとめた形で描いているか。 */
    this.on = false;
    /** まとめた形が無いか、中の物が変わって作り直しが要る。 */
    this.stale = true;
  }

  add(mesh) {
    this.members.push({
      mesh, line: lineOf(mesh), fine: mesh.geometry, shape: null, material: mesh.material,
      // 動く物は、動いた所で外す
      place: mesh.matrixWorld.clone(), moves: false, joined: false, start: 0, version: 0,
    });
  }

  /** 物を集め終えたあとに、描く物を用意する。形はあとで入れる。 */
  open() {
    const [{ mesh, line, material }] = this.members;
    this.colored = material.vertexColors;
    this.fill = new THREE.Mesh(EMPTY, material.isMeshToonMaterial ? fill : material);
    this.fill.castShadow = mesh.castShadow;
    this.fill.receiveShadow = mesh.receiveShadow;
    this.ink = line && new THREE.Mesh(EMPTY, new InkMaterial(line.material.color));
    this.meshes = [this.fill, this.ink].filter(Boolean);
    for (const own of this.meshes) {
      own.matrixAutoUpdate = false;
      own.visible = false;
      // 当たりは元の物で調べる
      own.raycast = () => {};
    }
  }

  /** 元の物の姿を見て、まとめた形で描くかを決める。 */
  check() {
    let whole = true;
    let lines = 0;
    let count = 0;
    let repainted = false;
    for (const member of this.members) {
      const { mesh, line, place, shape } = member;
      if (!member.moves && !mesh.matrixWorld.equals(place)) member.moves = true;
      let shown = !member.moves && mesh.material === member.material;
      let o = mesh;
      for (; shown && o !== this.root; o = o.parent) {
        if (!o?.visible) shown = false;
        else if (o.userData.opacity < 1) whole = false;
      }
      if (shown !== member.joined) this.stale = true;
      if (!shown) continue;
      count++;
      if (line?.visible) lines++;
      if (mesh.geometry !== shape) whole = false;
      else if (this.colored && shape.attributes.color.version !== member.version) repainted = true;
    }
    // 1つだけなら、まとめても減らない
    const on = whole && !this.stale && count > 1 && (lines === 0 || lines === count);
    if (on && repainted) this.repaint();
    if (this.ink) this.ink.visible = on && lines > 0;
    if (on !== this.on) this.swap(on);
    /** 作れば、すぐに使えるか。 */
    this.wanted = whole && this.stale;
  }

  swap(on) {
    this.on = this.fill.visible = on;
    for (const { mesh, line, joined } of this.members) {
      const layer = on && joined ? ORIGINAL_LAYER : 0;
      mesh.layers.set(layer);
      line?.layers.set(layer);
    }
  }

  repaint() {
    const { color } = this.fill.geometry.attributes;
    for (const member of this.members) {
      if (!member.joined) continue;
      const own = member.shape.attributes.color;
      if (own.version === member.version) continue;
      member.version = own.version;
      color.array.set(own.array, member.start * 3);
      color.needsUpdate = true;
    }
  }

  /** いま見えている物で、まとめた形を作り直す。 */
  *build() {
    for (const member of this.members) {
      const { mesh, moves, material } = member;
      let o = mesh;
      while (o && o !== this.root && o.visible) o = o.parent;
      member.joined = o === this.root && !moves && mesh.material === material;
      // 途中で塗り替わったら、次に見たときに写し直す
      member.version = member.shape.attributes.color?.version;
    }
    const members = this.members.filter(({ joined }) => joined);
    const { joined } = yield* join(members.map(({ shape, place }) => ({ geometry: shape, matrix: place, color: WHITE })));
    let start = 0;
    for (const member of members) {
      const { index, attributes } = member.shape;
      member.start = start;
      start += (index ?? attributes.position).count;
    }
    if (!this.colored) joined.deleteAttribute("color");
    const { geometry } = this.fill;
    for (const mesh of this.meshes) mesh.geometry = joined;
    if (geometry !== EMPTY) geometry.dispose();
    this.stale = false;
  }
}

/**
 * detail の中の、壊れず、動かず、透けない物を、まとめて描く。
 * 隠す、透かす、塗り替える、粗い形への差し替えは、これまでどおり元の物に行えばよい。
 */
export class Clusters {
  /**
   * @param {THREE.Object3D} detail
   * @param {import("./coarse.js").NearbyDetail} nearby
   */
  constructor(detail, nearby) {
    this.nearby = nearby;
    this.object = new THREE.Group();
    /** @type {Generator | null} */
    this.work = null;
    const { props = new Map(), plants = new Map() } = detail.userData;
    // 壊れる物は1つずつ動く。植物は herd.js がまとめている
    const alone = new Set([...props.values(), ...plants.values()].map(({ mesh }) => mesh));
    const cells = new Map();
    const center = new THREE.Vector3();
    const gather = (/** @type {any} */ mesh) => {
      if (alone.has(mesh)) return;
      mesh.children.forEach(gather);
      if (!mesh.isMesh || mesh.isInstancedMesh || mesh.isSkinnedMesh) return;
      const { geometry, matrixWorld, castShadow, receiveShadow } = mesh;
      const kind = kindOf(mesh);
      if (!kind || (geometry.index && mesh.material.vertexColors) || matrixWorld.determinant() < 0) return;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      if (geometry.boundingSphere.radius * matrixWorld.getMaxScaleOnAxis() > WIDEST_METERS) return;
      center.copy(geometry.boundingSphere.center).applyMatrix4(matrixWorld);
      const key = [Math.floor(center.x / CELL_METERS), Math.floor(center.z / CELL_METERS), kind,
        lineOf(mesh)?.material.color.getHex(), castShadow, receiveShadow].join();
      if (!cells.has(key)) cells.set(key, new Cluster(detail));
      cells.get(key).add(mesh);
    };
    gather(detail);
    this.list = [...cells.values()].filter(({ members }) => members.length > 1);
    for (const cluster of this.list) {
      cluster.open();
      this.object.add(...cluster.meshes);
    }
  }

  /** 描く直前に呼ぶ。まとめた形は、performance.now() が until を超えるまで作り進める。できるまでは、元の物を描く。 */
  look(until) {
    if (!this.nearby.ready) return;
    // 粗い形は、ここで初めてそろう
    if (!this.settled) {
      for (const { members } of this.list) for (const member of members) member.shape = coarseOf(member.fine) ?? member.fine;
      this.settled = true;
    }
    for (const cluster of this.list) cluster.check();
    while (performance.now() < until) {
      this.work ??= this.list.find(({ wanted }) => wanted)?.build();
      if (!this.work) return;
      if (!this.work.next().done) continue;
      this.work = null;
      for (const cluster of this.list) cluster.check();
    }
  }
}
