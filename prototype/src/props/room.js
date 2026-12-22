// 丸いおうちの部屋の形。独自の意匠。外側は描かないので、壁と天井は内側の面だけを持つ。
import * as THREE from "three";
import {
  ceilingAt, DOOR_WIDTH, ROOM, ROOM_DOOR, ROOM_FURNITURE, SHELF_WIDTH, WINDOW_ANGLES, WINDOW_WIDTH,
} from "../room.js";
import { mixAt } from "../daytime.js";
import { place, Sculpture } from "../style.js";
import { ball, box, CREAM, DARK_WOOD, lathe, rod, WOOD } from "./shapes.js";

// 床、腰の高さまでの壁、その上の壁と天井
const PLAIN = ["#e9c48a", "#b7d3b0", "#e3efd9"];
const THEMES = { cave: ["#a98d70", "#7d6a58", "#b3a08a"], matsuri: ["#dba868", "#c9524a", "#fff0d2"] };

const SKY_OUTSIDE = { day: "#bfe6f5", dusk: "#f0b7c4", night: "#283a70" };
const WALL_AT = ROOM.radius;

// 部屋の明かりは昼夜で変えないので、町の光を受けない素材で塗る
const flatPaint = (color, side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ color, side });

function shell() {
  const group = new THREE.Group();
  const paints = PLAIN.map((color, i) => flatPaint(color, i ? THREE.BackSide : THREE.FrontSide));
  const rings = new THREE.Group();
  group.add(rings);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(WALL_AT, 40).rotateX(-Math.PI / 2), paints[0]);
  floor.name = "room-floor";
  group.add(floor);
  for (const [radius, color, y] of [[2.1, "#f6e7c1", 0.004], [1.5, "#d98c7a", 0.008], [0.9, "#f6e7c1", 0.012]]) {
    const ring = new THREE.Mesh(new THREE.CircleGeometry(radius, 32).rotateX(-Math.PI / 2), flatPaint(color));
    ring.position.set(0, y, 0.2);
    rings.add(ring);
  }
  const profile = Array.from({ length: 13 }, (_, i) => {
    const r = WALL_AT * (1 - i / 12);
    return [r, ceilingAt(r)];
  });
  group.add(new THREE.Mesh(lathe([[WALL_AT, 0], [WALL_AT, 0.9]], 40), paints[1]));
  group.add(new THREE.Mesh(lathe([[WALL_AT, 0.9], ...profile], 40), paints[2]));
  return { group, paints, rings };
}

/** 壁の、部屋の中心を向いた場所に mesh を置く。angle は +Z からの角度。 */
function onWall(mesh, angle, y, inset = 0.04) {
  mesh.position.set(Math.sin(angle) * (WALL_AT - inset), y, Math.cos(angle) * (WALL_AT - inset));
  mesh.rotation.y = angle + Math.PI;
  return mesh;
}

function furniture(s, { kind, x, z, r }) {
  if (kind === "table") {
    // 葉の形の天板
    s.add(ball, "#8fbf66", [x, 0.42, z], { scale: [r, 0.06, r * 0.72], rotate: [0, 0.5, 0] });
    s.add(rod(0.04, 0.04, r * 1.7, 6), "#6f9b4c", [x, 0.485, z], { rotate: [0, 0.5, Math.PI / 2] });
    s.add(rod(0.11, 0.18, 0.4, 10), DARK_WOOD, [x, 0.2, z]);
    s.add(rod(0.1, 0.08, 0.15, 12), "#e58a6a", [x + 0.18, 0.56, z + 0.1]);
  } else if (kind === "futon") {
    s.add(box(1.05, 0.16, 1.45, 0.08), CREAM, [x, 0.08, z], { rotate: [0, 0.35, 0] });
    s.add(box(1.0, 0.18, 0.95, 0.09), "#e99a86", [x + 0.08, 0.19, z + 0.22], { rotate: [0, 0.35, 0] });
    s.add(ball, "#fff4d6", [x - 0.18, 0.26, z - 0.45], { scale: [0.34, 0.13, 0.22] });
  } else {
    s.add(box(1.2, 0.72, 0.6, 0.08), WOOD, [x, 0.36, z], { rotate: [0, -1.13, 0] });
    s.add(box(1.28, 0.08, 0.68), "#5fa8a0", [x, 0.76, z], { rotate: [0, -1.13, 0] });
    s.add(rod(0.2, 0.17, 0.22, 14), "#d9675c", [x - 0.08, 0.91, z + 0.18]);
    s.add(ball, "#f5cd6b", [x + 0.14, 0.87, z - 0.22], { scale: [0.11, 0.09, 0.11] });
  }
}

/** 部屋を作る。group を置いて使い、setNight で窓の外の色を、decorate で壁と床の色を変える。 */
export function buildRoom() {
  const { group, paints, rings } = shell();
  const s = new Sculpture();
  for (const item of ROOM_FURNITURE) furniture(s, item);
  // 奥の棚
  s.add(box(SHELF_WIDTH, 0.1, 0.34), WOOD, [0, 1.25, -WALL_AT + 0.22]);
  for (const [x, color] of [[-0.55, "#8fc3e6"], [0, "#c3aee6"], [0.55, "#f3a6b4"]]) {
    s.add(rod(0.13, 0.11, 0.26, 10), color, [x, 1.43, -WALL_AT + 0.22]);
  }
  // 扉。歩ける丸の端から壁までは、敷石でつなぐ
  s.add(box(DOOR_WIDTH, 1.55, 0.14, 0.2), "#6f9fc4", [0, 0.78, WALL_AT - 0.1]);
  s.add(ball, "#ffd86b", [-0.3, 0.8, WALL_AT - 0.2], { scale: [0.07, 0.07, 0.07] });
  for (let z = ROOM_DOOR.z + 0.3; z < WALL_AT - 0.2; z += 0.45) {
    s.add(box(0.7, 0.03, 0.34, 0.014), "#d9c3a3", [0, 0.02, z]);
  }
  // つり灯り
  s.add(rod(0.012, 0.012, 1.2, 6), DARK_WOOD, [0, ROOM.height - 0.6, 0]);
  s.add(ball, "#ffd57a", [0, ROOM.height - 1.3, 0], { scale: [0.3, 0.24, 0.3] });
  place(s.geometry(), group);

  const sky = flatPaint(SKY_OUTSIDE.day);
  const pane = new THREE.PlaneGeometry(1.1, 0.9);
  for (const angle of WINDOW_ANGLES) {
    const frame = onWall(new THREE.Mesh(new THREE.PlaneGeometry(WINDOW_WIDTH, 1.1), flatPaint(WOOD)), angle, 1.75, 0.06);
    const glass = new THREE.Mesh(pane, sky);
    glass.position.z = 0.01;
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.9), frame.material);
    bar.position.z = 0.02;
    frame.add(glass, bar);
    group.add(frame);
  }

  const next = new THREE.Color();
  const setNight = (amount) => {
    const [from, to, k] = mixAt(amount);
    sky.color.set(SKY_OUTSIDE[from]).lerp(next.set(SKY_OUTSIDE[to]), k);
  };
  /** 敷物を敷いたら、元からある丸い敷物はしまう。 */
  const decorate = ({ spots, theme }) => {
    const colors = THEMES[theme] ?? PLAIN;
    paints.forEach((paint, i) => paint.color.set(colors[i]));
    rings.visible = !spots.center;
  };
  return { group, setNight, decorate };
}
