// 部屋の形。独自の意匠。外側は描かないので、壁と天井は内側の面だけを持つ。
import * as THREE from "three";
import { ceilingAt, DOOR_WIDTH, SHELF_WIDTH, WINDOW_ANGLES, WINDOW_WIDTH } from "../room.js";
import { exitOf, HOME } from "../rooms.js";
import { mixAt } from "../daytime.js";
import { place, Sculpture } from "../style.js";
import { addFurniture, addShelfThings } from "./room-things.js";
import { ball, box, DARK_WOOD, lathe, rod, WOOD } from "./shapes.js";

const THEMES = { cave: ["#a98d70", "#7d6a58", "#b3a08a"], matsuri: ["#dba868", "#c9524a", "#fff0d2"] };

const SKY_OUTSIDE = { day: "#bfe6f5", dusk: "#f0b7c4", night: "#283a70" };

// 部屋の明かりは昼夜で変えないので、町の光を受けない素材で塗る
/** @type {(color: string, side?: THREE.Side) => THREE.MeshBasicMaterial} */
const flatPaint = (color, side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ color, side });

function shell(room) {
  const wallAt = room.size.radius;
  const group = new THREE.Group();
  // colors は床、腰の高さまでの壁、その上の壁と天井の順
  const paints = room.colors.map((color, i) => flatPaint(color, i ? THREE.BackSide : THREE.FrontSide));
  const rings = new THREE.Group();
  group.add(rings);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(wallAt, 40).rotateX(-Math.PI / 2), paints[0]);
  floor.name = "room-floor";
  group.add(floor);
  [[2.1, 0.004], [1.5, 0.008], [0.9, 0.012]].forEach(([radius, y], i) => {
    const ring = new THREE.Mesh(new THREE.CircleGeometry(radius, 32).rotateX(-Math.PI / 2), flatPaint(room.rings[i]));
    ring.position.set(0, y, 0.2);
    rings.add(ring);
  });
  const profile = Array.from({ length: 13 }, (_, i) => {
    const r = wallAt * (1 - i / 12);
    return [r, ceilingAt(r, room)];
  });
  group.add(new THREE.Mesh(lathe([[wallAt, 0], [wallAt, 0.9]], 40), paints[1]));
  group.add(new THREE.Mesh(lathe([[wallAt, 0.9], ...profile], 40), paints[2]));
  return { group, paints, rings };
}

/** 壁の、部屋の中心を向いた場所に mesh を置く。angle は +Z からの角度。 */
function onWall(mesh, wallAt, angle, y, inset = 0.04) {
  mesh.position.set(Math.sin(angle) * (wallAt - inset), y, Math.cos(angle) * (wallAt - inset));
  mesh.rotation.y = angle + Math.PI;
  return mesh;
}

/** 部屋を作る。group を置いて使い、setNight で窓の外の色を、decorate で壁と床の色を変える。 */
export function buildRoom(room = HOME) {
  const { radius: wallAt, height } = room.size;
  const { group, paints, rings } = shell(room);
  const s = new Sculpture();
  for (const item of room.furniture) addFurniture(s, item);
  // 奥の棚と、部屋ごとの小物
  addShelfThings(s, room.trinkets, { z: -wallAt + 0.22, width: SHELF_WIDTH });
  // 扉。歩ける丸の端から壁までは、敷石でつなぐ
  s.add(box(DOOR_WIDTH, 1.55, 0.14, 0.2), room.doorColor, [0, 0.78, wallAt - 0.1]);
  s.add(ball, "#ffd86b", [-0.3, 0.8, wallAt - 0.2], { scale: [0.07, 0.07, 0.07] });
  for (let z = exitOf(room).z + 0.3; z < wallAt - 0.2; z += 0.45) {
    s.add(box(0.7, 0.03, 0.34, 0.014), "#d9c3a3", [0, 0.02, z]);
  }
  // つり灯り
  s.add(rod(0.012, 0.012, 1.2, 6), DARK_WOOD, [0, height - 0.6, 0]);
  s.add(ball, "#ffd57a", [0, height - 1.3, 0], { scale: [0.3, 0.24, 0.3] });
  place(s.geometry(), group);

  const sky = flatPaint(SKY_OUTSIDE.day);
  const pane = new THREE.PlaneGeometry(1.1, 0.9);
  for (const angle of WINDOW_ANGLES) {
    const frame = onWall(new THREE.Mesh(new THREE.PlaneGeometry(WINDOW_WIDTH, 1.1), flatPaint(WOOD)), wallAt, angle, 1.75, 0.06);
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
    const colors = THEMES[theme] ?? room.colors;
    paints.forEach((paint, i) => paint.color.set(colors[i]));
    rings.visible = !spots.center;
  };
  return { group, setNight, decorate };
}
