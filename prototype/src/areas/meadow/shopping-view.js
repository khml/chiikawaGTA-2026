// 商店街の見た目。建物と看板の形はオリジナル。遠くや夜でも見分けられるよう、屋根の形と上の飾りを店ごとに変える。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { glowDisc, litPane } from "../../props/night.js";
import { ball, box, CREAM, DARK_WOOD, rod, WOOD } from "../../props/shapes.js";
import { place, Sculpture, toon } from "../../style.js";
import { BENCHES, FLAG_POLES, STORE_SIZE, STOREFRONTS, STREET_LAMPS } from "./shopping.ts";

const { width: W, depth: D } = STORE_SIZE;
const FRONT = D / 2;
const WALL = 1.9;
const WINDOWS_AT = [-1.2, 1.2];

/** 屋根から上。当たり判定の外に出ても、頭より高いので困らない。 */
const ROOFS = {
  // 平らな屋根に、大きなシャツの看板
  clothesShop(s) {
    s.add(box(W + 0.3, 0.2, D + 0.3, 0.06), "#e68aa6", [0, WALL + 0.1, 0]);
    s.add(box(0.95, 1.05, 0.3, 0.1), "#fffaf0", [0, WALL + 0.85, 0]);
    for (const side of [-1, 1]) s.add(box(0.62, 0.36, 0.28, 0.1), "#fffaf0", [side * 0.66, WALL + 1.14, 0], { rotate: [0, 0, side * -0.6] });
    for (const z of [-0.17, 0.17]) {
      s.add(ball, "#c9587c", [0, WALL + 1.38, z], { scale: [0.2, 0.11, 0.05] });
      for (const y of [0.6, 0.9]) s.add(ball, "#c9587c", [0, WALL + y, z], { scale: [0.07, 0.07, 0.04] });
    }
  },
  // 三角屋根に、大きないす
  furnitureShop(s) {
    for (const side of [-1, 1]) s.add(box(W / 2 + 0.35, 0.18, D + 0.35, 0.05), "#7a5436", [side * 0.93, WALL + 0.4, 0], { rotate: [0, 0, side * -0.42] });
    s.add(box(W - 0.8, 0.5, D - 0.1, 0.05), "#8a9a6a", [0, WALL + 0.25, 0]);
    const y = WALL + 0.95;
    s.add(box(0.95, 0.14, 0.8, 0.05), "#f5cd6b", [0, y + 0.35, 0]);
    s.add(box(0.95, 0.8, 0.14, 0.05), "#f5cd6b", [0, y + 0.8, -0.33]);
    for (const [x, z] of [[-0.38, -0.3], [0.38, -0.3], [-0.38, 0.3], [0.38, 0.3]]) s.add(box(0.13, 0.6, 0.13, 0.03), DARK_WOOD, [x, y + 0.03, z]);
  },
  // 丸屋根に、大きなパンと煙突
  bakery(s) {
    s.add(ball, "#e0894a", [0, WALL, 0], { scale: [W / 2 + 0.15, 0.75, D / 2 + 0.15] });
    s.add(ball, "#e8b56c", [0, WALL + 1.05, 0], { scale: [1.05, 0.52, 0.55] });
    for (const x of [-0.45, 0, 0.45]) s.add(box(0.14, 0.12, 0.85, 0.05), "#fff0c9", [x, WALL + 1.52 - Math.abs(x) * 0.18, 0], { rotate: [0, 0.45, 0] });
    s.add(box(0.34, 0.9, 0.34, 0.05), "#b96a35", [1.25, WALL + 0.8, -0.4]);
  },
  // とんがり屋根に、積み木と玉
  toyShop(s) {
    s.add(box(W + 0.2, 0.18, D + 0.2, 0.06), "#f5cd6b", [0, WALL + 0.09, 0]);
    s.add(rod(0, 1.45, 1.35, 8), "#5f9fd0", [0, WALL + 0.85, 0]);
    s.add(ball, "#e8806c", [0, WALL + 1.72, 0], { scale: [0.28, 0.28, 0.28] });
    for (const side of [-1, 1]) {
      s.add(box(0.55, 0.55, 0.55, 0.06), side < 0 ? "#f3a6b4" : "#8fbf66", [side * 1.45, WALL + 0.45, 0.2], { rotate: [0, side * 0.4, 0] });
      s.add(box(0.36, 0.36, 0.36, 0.05), side < 0 ? "#c3aee6" : "#e8806c", [side * 1.45, WALL + 0.9, 0.2], { rotate: [0, -side * 0.3, 0] });
    }
  },
};

const WALLS = { clothesShop: "#f9dde6", furnitureShop: "#ecdcba", bakery: "#fff0c9", toyShop: "#d4e9f7" };
const DOORS = { clothesShop: "#c9587c", furnitureShop: "#7a5436", bakery: "#b96a35", toyShop: "#3f7fb8" };

function building({ room, color }) {
  const s = new Sculpture();
  s.add(box(W, WALL, D, 0.08), WALLS[room], [0, WALL / 2, 0]);
  s.add(box(0.86, 1.2, 0.08, 0.05), DOORS[room], [0, 0.6, FRONT]);
  s.add(ball, "#ffd86b", [0.25, 0.6, FRONT + 0.07], { scale: [0.06, 0.06, 0.06] });
  s.add(box(0.96, 0.04, 0.46, 0.018), "#ffd34d", [0, 0.03, FRONT + 0.28]);
  for (const x of WINDOWS_AT) {
    s.add(box(0.86, 0.8, 0.06, 0.03), WOOD, [x, 0.82, FRONT]);
    s.add(box(0.96, 0.1, 0.22, 0.03), WOOD, [x, 0.4, FRONT + 0.06]);
  }
  // 日よけ。しま模様は店の色と白
  for (let i = 0; i < 9; i++) s.add(box(0.4, 0.06, 0.6, 0.02), i % 2 ? CREAM : color, [(i - 4) * 0.4, 1.38, FRONT + 0.26], { rotate: [0.35, 0, 0] });
  ROOFS[room](s);
  return s.geometry();
}

function windows() {
  return mergeGeometries(WINDOWS_AT.map((x) => new THREE.PlaneGeometry(0.72, 0.66).translate(x, 0.82, FRONT + 0.04)));
}

/** 4軒の看板を1枚の絵にまとめて、1回で描く。町の中心からも読めるよう、裏にも付ける。 */
function signs() {
  const ROW = 96;
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = ROW * STOREFRONTS.length;
  const c = canvas.getContext("2d");
  c.font = `bold ${ROW * 0.6}px system-ui, "Hiragino Maru Gothic ProN", "Noto Sans JP", sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  const panes = STOREFRONTS.flatMap(({ sign, x, z, color }, i) => {
    c.fillStyle = color;
    c.fillRect(0, i * ROW, canvas.width, ROW);
    c.fillStyle = "#fffaf0";
    c.fillRect(8, i * ROW + 8, canvas.width - 16, ROW - 16);
    c.fillStyle = "#4b3426";
    c.fillText(sign, canvas.width / 2, i * ROW + ROW * 0.54, canvas.width - 24);
    return [0, Math.PI].map((turn) => {
      const pane = new THREE.PlaneGeometry(1.8, 0.45);
      const uv = pane.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / STOREFRONTS.length);
      return pane.translate(0, 0, FRONT + 0.14).rotateY(turn).translate(x, 1.78, z);
    });
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(mergeGeometries(panes), new THREE.MeshBasicMaterial({ map }));
}

/** 柱、ベンチ、旗。小さいので、輪郭線と影を付けず、1つの形にする。 */
function streetThings() {
  const s = new Sculpture();
  const post = rod(0.07, 0.09, 1, 6);
  const plank = new THREE.BoxGeometry(1, 1, 1);
  const flag = new THREE.ConeGeometry(0.17, 0.4, 3);
  for (const { x, z } of FLAG_POLES) {
    // 低いと、通りから見たとき旗が看板に重なる
    s.add(post, "#c9524a", [x, 1.9, z], { scale: [1, 3.8, 1] });
    s.add(ball, "#ffd86b", [x, 3.85, z], { scale: [0.12, 0.12, 0.12] });
  }
  const colors = ["#f59aae", "#ffd65c", "#8fc9ea", "#9ad17f"];
  FLAG_POLES.slice(1).forEach((to, k) => {
    const from = FLAG_POLES[k];
    const count = 14;
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const x = from.x + (to.x - from.x) * t;
      const y = 3.65 - Math.sin(t * Math.PI) * 0.35;
      s.add(flag, colors[i % colors.length], [x, y - 0.22, from.z], { rotate: [Math.PI, 0, 0], scale: [1, 1, 0.15] });
      s.add(plank, DARK_WOOD, [x, y, from.z], { scale: [(to.x - from.x) / count + 0.05, 0.025, 0.025] });
    }
  });
  for (const { x, z } of BENCHES) {
    s.add(plank, WOOD, [x, 0.45, z], { scale: [1.4, 0.12, 0.5] });
    s.add(plank, WOOD, [x, 0.82, z + 0.24], { scale: [1.4, 0.4, 0.1] });
    for (const dx of [-0.55, 0.55]) s.add(plank, DARK_WOOD, [x + dx, 0.22, z], { scale: [0.12, 0.45, 0.45] });
  }
  for (const { x, z } of STREET_LAMPS) {
    s.add(post, "#6f7f8a", [x, 1.15, z], { scale: [1, 2.3, 1] });
    s.add(rod(0.04, 0.3, 0.2, 6), "#c9524a", [x, 2.66, z]);
  }
  return s.geometry();
}

/** scene に商店街を置き、キャラクターを隠したら半透明にする物を返す。 */
export function* buildShopping(scene) {
  const buildings = [];
  for (const shop of STOREFRONTS) {
    const mesh = place(building(shop), scene, { x: shop.x, z: shop.z });
    mesh.add(litPane(windows()));
    buildings.push(mesh);
    yield;
  }
  scene.add(signs());
  const street = new THREE.Mesh(streetThings(), toon({ vertexColors: true }));
  street.receiveShadow = true;
  scene.add(street);

  const bulb = new THREE.IcosahedronGeometry(0.2, 1);
  scene.add(litPane(mergeGeometries(STREET_LAMPS.map(({ x, z }) => bulb.clone().translate(x, 2.45, z))), "#ffdf8a", "#f4efe0"));
  // 明かりは1回で描けるよう、店の前と灯りの下を1つの形にする
  const pool = glowDisc(1.6, 1.2);
  pool.geometry = /** @type {any} */ (mergeGeometries([
    ...STOREFRONTS.map(({ x, z }) => [x, z + FRONT + 0.9]), ...STREET_LAMPS.map(({ x, z }) => [x, z]),
  ].map(([x, z]) => pool.geometry.clone().translate(x, 0.05, z))));
  scene.add(pool);
  return buildings;
}
