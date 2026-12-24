// 川に浮かべる物と、夜の灯りの形。同じ形は1つにまとめて描く。当たり判定は持たせない。
import * as THREE from "three";
import { toon } from "../style.js";

const flat = (sides, radius = 1) => new THREE.CircleGeometry(radius, sides).rotateX(-Math.PI / 2);

/** 切れ込みのある丸い葉。 */
const lilyPad = () => new THREE.CircleGeometry(0.34, 9, 0.35, Math.PI * 2 - 0.7).rotateX(-Math.PI / 2);

// 夜は町の光で暗くなるよう、toon で塗る。光る虫と雨の輪だけは、暗くしない
const painted = () => toon({ side: THREE.DoubleSide });

const LOOKS = {
  petal: { shape: () => flat(5, 0.19).scale(1, 1, 0.65), colors: ["#ffb7cc", "#ffd3df", "#ff9ebb", "#fff0f4"], material: painted },
  lily: { shape: lilyPad, colors: ["#5f9e4c", "#74b05a", "#f6b9cf"], material: painted },
  leaf: { shape: () => flat(4, 0.21).scale(1, 1, 0.55), colors: ["#e2602f", "#f0a32c", "#c2412f", "#e8c23f"], material: painted },
  ice: { shape: () => new THREE.CylinderGeometry(0.34, 0.4, 0.09, 6), colors: ["#eef8ff", "#cfe9f8", "#ffffff"], material: painted },
  snow: { shape: () => new THREE.IcosahedronGeometry(1, 0).scale(0.45, 0.2, 0.85), colors: ["#ffffff", "#f1f6fd"], material: () => toon({}) },
  firefly: {
    shape: () => new THREE.OctahedronGeometry(0.1),
    colors: ["#e4ff7a", "#c8ff5c", "#fff59a"],
    material: () => {
      const material = new THREE.MeshBasicMaterial();
      material.userData.glow = true;
      return material;
    },
  },
  ripple: {
    shape: () => new THREE.RingGeometry(0.82, 1, 12).rotateX(-Math.PI / 2),
    colors: ["#ffffff"],
    material: () => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75, depthWrite: false }),
  },
};

const pose = new THREE.Object3D();

function instances(scene, name, geometry, material, capacity) {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = name;
  // 中身が毎回動くので、形の大きさからは画面の外かを決められない
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.count = 0;
  scene.add(mesh);
  return mesh;
}

/** spots の並びを mesh に写す。null は飛ばす。 */
export function arrange(mesh, spots) {
  let n = 0;
  for (const spot of spots) {
    if (!spot) continue;
    pose.position.set(spot.x, spot.y, spot.z);
    pose.rotation.set(0, spot.turn ?? 0, 0);
    pose.scale.set(spot.scale ?? 1, spot.scale ?? 1, (spot.scale ?? 1) * (spot.stretch ?? 1));
    pose.updateMatrix();
    mesh.setMatrixAt(n++, pose.matrix);
  }
  mesh.count = n;
  mesh.visible = n > 0;
  mesh.instanceMatrix.needsUpdate = true;
}

export function createFloaters(scene, kind, capacity) {
  const { shape, colors, material } = LOOKS[kind];
  const mesh = instances(scene, `river-${kind}`, shape(), material(), capacity);
  const color = new THREE.Color();
  for (let i = 0; i < capacity; i++) mesh.setColorAt(i, color.set(colors[i % colors.length]));
  return mesh;
}

/** 水面に伸びる光。手前へ行くほど細く暗い、とぎれた横筋。原点から +Z へ長さ1。 */
function streak() {
  const at = [];
  const shade = [];
  const dashes = 8;
  for (let i = 0; i < dashes; i++) {
    const [from, to] = [i / dashes, (i + 0.62) / dashes];
    const half = 0.45 * (1 - i / (dashes + 1)) * (i % 2 ? 0.7 : 1);
    const bright = 1 - (i / dashes) * 0.5;
    const corners = [[-half, from], [-half * 0.8, to], [half, from], [half, from], [-half * 0.8, to], [half * 0.8, to]];
    for (const [x, z] of corners) {
      at.push(x, 0, z);
      shade.push(bright, bright, bright);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(shade, 3));
  return geometry;
}

const DARK = new THREE.Color("#000000");

/** 夜の灯りの玉と、水面の映り込み。光源を増やすと全部の素材の描画が重くなるので、光る色だけで表す。 */
export function createLanterns(scene, capacity) {
  const bulb = new THREE.MeshBasicMaterial({ color: "#ffd56b" });
  bulb.userData.glow = true;
  const shine = new THREE.MeshBasicMaterial({
    // 加算の面に霧を掛けると、遠くで霧の色が足されて浮く
    vertexColors: true, fog: false, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  const bulbs = instances(scene, "river-lamps", new THREE.SphereGeometry(0.2, 8, 6), bulb, capacity);
  const glints = instances(scene, "river-glints", streak(), shine, capacity);
  return {
    bulbs,
    glints,
    /** night は夜の深さ。reflections は帯の位置と向きと長さ。 */
    show(night, lamps, reflections) {
      shine.color.set("#e68200").lerp(DARK, 1 - night);
      arrange(bulbs, lamps);
      arrange(glints, reflections);
    },
  };
}
