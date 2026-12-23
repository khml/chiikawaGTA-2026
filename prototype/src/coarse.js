// 遠くにある物を、部品の置き方はそのままで、丸みだけを粗くした形で描く。
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// カメラからこれより近い区画は、細かい形で描く
const FINE_METERS = 18;
// 境目で行ったり来たりしても、形がちらつかないようにする余裕
const SLACK_METERS = 2.5;
const CELL_METERS = 10;
// 林や丘のようにエリアをまたぐ形は、近い所と遠い所を分けられない
export const WIDEST_METERS = 8;
// ほとんど減らない形まで差し替えると、手間だけが増える
const WORTHWHILE = 0.8;

const fewer = (count, least) => Math.min(count, Math.max(least, Math.round(count * 0.6)));

/** 種類ごとの、作り直すための引数の順。coarse は、そのうち粗くする値。 */
const KINDS = {
  SphereGeometry: {
    make: THREE.SphereGeometry, order: ["radius", "widthSegments", "heightSegments", "phiStart", "phiLength", "thetaStart", "thetaLength"],
    coarse: (p) => ({ widthSegments: fewer(p.widthSegments, 6), heightSegments: fewer(p.heightSegments, 4) }),
  },
  CylinderGeometry: {
    make: THREE.CylinderGeometry, order: ["radiusTop", "radiusBottom", "height", "radialSegments", "heightSegments", "openEnded", "thetaStart", "thetaLength"],
    coarse: (p) => ({ radialSegments: fewer(p.radialSegments, 6) }),
  },
  ConeGeometry: {
    make: THREE.ConeGeometry, order: ["radius", "height", "radialSegments", "heightSegments", "openEnded", "thetaStart", "thetaLength"],
    coarse: (p) => ({ radialSegments: fewer(p.radialSegments, 6) }),
  },
  LatheGeometry: {
    make: THREE.LatheGeometry, order: ["points", "segments", "phiStart", "phiLength"],
    coarse: (p) => ({ segments: fewer(p.segments, 8) }),
  },
  TorusGeometry: {
    make: THREE.TorusGeometry, order: ["radius", "tube", "radialSegments", "tubularSegments", "arc"],
    coarse: (p) => ({ radialSegments: fewer(p.radialSegments, 4), tubularSegments: fewer(p.tubularSegments, 10) }),
  },
  RoundedBoxGeometry: {
    make: RoundedBoxGeometry, order: ["width", "height", "depth", "segments", "radius"],
    coarse: () => ({ segments: 1 }),
  },
};

const remake = ({ make, order }, parameters) => new make(...order.map((name) => parameters[name]));
const samePoints = (a, b) => a.count === b.count && a.array.every((v, i) => v === b.array[i]);

// 同じ球や円柱を、町じゅうの物が何千回も使う
const parts = new WeakMap();
// 別々に作られていても、引数が同じなら同じ形になる
const remade = new Map();

function remakeOnce(kind, type, parameters) {
  const key = type + JSON.stringify(kind.order.map((name) => parameters[name]));
  if (!remade.has(key)) remade.set(key, remake(kind, parameters));
  return remade.get(key);
}

function makeCoarsePart(geometry) {
  const kind = KINDS[geometry.type];
  if (!kind) return geometry;
  // 作ったあとに動かしたり曲げたりした形は、引数から作り直すと元の姿に戻ってしまう
  if (!samePoints(remakeOnce(kind, geometry.type, geometry.parameters).attributes.position, geometry.attributes.position)) return geometry;
  return remakeOnce(kind, geometry.type, { ...geometry.parameters, ...kind.coarse(geometry.parameters) });
}

/** 部品の形の、丸みを粗くしたもの。粗くできない形は、そのまま返す。 */
export function coarsePart(geometry) {
  if (!parts.has(geometry)) parts.set(geometry, makeCoarsePart(geometry));
  return parts.get(geometry);
}

// geometry.userData に置くと、clone したあとで変えた形にも、変える前の粗い形が付いてくる
const recipes = new WeakMap();
const made = new WeakMap();
const waiting = new WeakMap();

/** 粗い形の作り方を覚える。遠くに置く物だけが使うので、要るまで作らない。 */
export const rememberCoarse = (geometry, make) => recipes.set(geometry, make);

/** 粗い形。無いか、粗くしてもほとんど減らなければ undefined。 */
export function coarseOf(geometry) {
  if (!made.has(geometry)) {
    const coarse = recipes.get(geometry)?.();
    const worthwhile = coarse && coarse.attributes.position.count < geometry.attributes.position.count * WORTHWHILE;
    made.set(geometry, worthwhile ? coarse : undefined);
    if (worthwhile) waiting.get(geometry)?.forEach((use) => use(coarse));
    waiting.delete(geometry);
  }
  return made.get(geometry);
}

/** 粗い形ができたら use に渡す。色を塗る側が、まだ要らない粗い形を作らせないで済む。 */
export function whenCoarse(geometry, use) {
  if (made.has(geometry)) {
    if (made.get(geometry)) use(made.get(geometry));
  } else if (recipes.has(geometry)) waiting.set(geometry, [...(waiting.get(geometry) ?? []), use]);
}

/** エリアを区画に分け、カメラから遠い区画の物を粗い形にする。 */
export class NearbyDetail {
  constructor(group) {
    group.updateMatrixWorld(true);
    /** まだ粗い形を調べていない物。 */
    this.rest = [];
    group.traverse((mesh) => {
      if (mesh.isMesh && !mesh.isInstancedMesh && !mesh.isSkinnedMesh) this.rest.push(mesh);
    });
    this.cells = new Map();
  }

  /** 粗い形を、すべて調べ終えたか。 */
  get ready() {
    return !this.rest.length;
  }

  /** 粗い形を、milliseconds を超えるまで作り進める。まとめて作ると、起動やエリアの出入りで止まって見える。 */
  prepare(milliseconds) {
    const until = performance.now() + milliseconds;
    while (this.rest.length && performance.now() < until) this.sort(this.rest.pop());
    return this.ready;
  }

  sort(mesh) {
    const fine = mesh.geometry;
    const coarse = coarseOf(fine);
    if (!coarse) return;
    const radius = fine.boundingSphere.radius * mesh.matrixWorld.getMaxScaleOnAxis();
    if (radius > WIDEST_METERS) return;
    const center = fine.boundingSphere.center.clone().applyMatrix4(mesh.matrixWorld);
    const key = `${Math.floor(center.x / CELL_METERS)},${Math.floor(center.z / CELL_METERS)}`;
    if (!this.cells.has(key)) this.cells.set(key, { box: new THREE.Box3(), meshes: [], fine: true });
    const cell = this.cells.get(key);
    cell.box.expandByPoint(center);
    cell.meshes.push({ mesh, fine, coarse });
  }

  /** eye はカメラの位置。milliseconds は、粗い形を作るのにこのコマで使ってよい時間。そろうまでは、すべて細かい形のまま見せる。 */
  look(eye, milliseconds = Infinity) {
    if (!this.prepare(milliseconds)) return;
    for (const cell of this.cells.values()) {
      const near = cell.box.distanceToPoint(eye) < FINE_METERS + (cell.fine ? SLACK_METERS : 0);
      if (near === cell.fine) continue;
      cell.fine = near;
      for (const { mesh, fine, coarse } of cell.meshes) mesh.geometry = near ? fine : coarse;
    }
  }
}
