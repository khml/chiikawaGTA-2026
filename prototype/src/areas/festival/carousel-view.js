// 回転木馬の見た目。中心を原点にして作る。
import * as THREE from "three";
import { glowDisc, litPane } from "../../props/night.js";
import { ball, box, CREAM, DARK_WOOD, lathe, rod } from "../../props/shapes.js";
import { place, Sculpture } from "../../style.js";
import {
  ANIMALS, bobOf, boardingSpot, DECK_RADIUS, SEAT_HEIGHT, SEAT_RADIUS, seatAngle, SEATS,
} from "./carousel.ts";

const PINK = "#f48fb1";
const YELLOW = "#ffd166";
const BLUE = "#6fc3df";
const GREEN = "#8fd19e";
const PURPLE = "#c3a6e8";
const EYE = "#4a4540";
const ROOF_Y = 3.5;

/** 動物の形。+Z を向き、背中の上が y=0。put(形, 色, 位置, 向きと大きさ) で足す。 */
const SHAPES = {
  cloudSheep(put) {
    for (const [x, z, r] of [[0, 0, 0.36], [-0.2, -0.22, 0.26], [0.2, -0.22, 0.26], [0, -0.42, 0.24], [0, 0.26, 0.26]]) {
      put(ball, "#ffffff", [x, -r, z], { scale: [r, r, r] });
    }
    put(ball, "#ffe3c4", [0, -0.18, 0.62], { scale: [0.2, 0.22, 0.2] });
    for (const x of [-1, 1]) {
      put(ball, "#e8c9a0", [x * 0.22, -0.08, 0.56], { scale: [0.13, 0.07, 0.08] });
      put(ball, EYE, [x * 0.09, -0.14, 0.8], { scale: [0.035, 0.045, 0.03] });
    }
  },
  beanWhale(put) {
    put(ball, BLUE, [0, -0.34, 0], { scale: [0.38, 0.34, 0.62] });
    put(ball, "#e8f7ff", [0, -0.46, 0.08], { scale: [0.33, 0.24, 0.52] });
    for (const x of [-1, 1]) {
      put(ball, BLUE, [x * 0.19, -0.16, -0.72], { scale: [0.22, 0.06, 0.14] });
      put(ball, BLUE, [x * 0.42, -0.45, 0.1], { rotate: [0, 0, x * 0.5], scale: [0.18, 0.05, 0.14] });
      put(ball, EYE, [x * 0.24, -0.24, 0.5], { scale: [0.04, 0.05, 0.04] });
    }
  },
  acornBird(put) {
    put(ball, "#d9a066", [0, -0.38, 0], { scale: [0.38, 0.38, 0.46] });
    put(ball, "#8a5a3b", [0, -0.1, 0.42], { scale: [0.29, 0.18, 0.29] });
    put(ball, "#f2c98a", [0, -0.28, 0.42], { scale: [0.25, 0.22, 0.25] });
    put(new THREE.ConeGeometry(0.09, 0.2, 8), YELLOW, [0, -0.28, 0.72], { rotate: [Math.PI / 2, 0, 0] });
    put(ball, "#8a5a3b", [0, -0.28, -0.52], { rotate: [-0.5, 0, 0], scale: [0.16, 0.06, 0.24] });
    for (const x of [-1, 1]) {
      put(ball, "#b9774b", [x * 0.38, -0.36, -0.06], { scale: [0.07, 0.2, 0.3] });
      put(ball, EYE, [x * 0.11, -0.22, 0.65], { scale: [0.035, 0.045, 0.03] });
    }
  },
  starSnail(put) {
    put(ball, GREEN, [0, -0.52, 0.1], { scale: [0.28, 0.14, 0.66] });
    put(ball, PURPLE, [0, -0.28, -0.14], { scale: [0.33, 0.28, 0.38] });
    put(ball, PINK, [0, -0.2, -0.16], { scale: [0.37, 0.19, 0.23] });
    put(ball, YELLOW, [0, -0.04, -0.46], { scale: [0.11, 0.11, 0.11] });
    put(ball, GREEN, [0, -0.3, 0.55], { scale: [0.21, 0.23, 0.2] });
    for (const x of [-1, 1]) {
      put(rod(0.025, 0.025, 0.28, 6), GREEN, [x * 0.1, -0.02, 0.58]);
      put(ball, EYE, [x * 0.1, 0.13, 0.58], { scale: [0.055, 0.055, 0.055] });
    }
  },
};

const onSeat = (i, r) => [Math.sin(seatAngle(i)) * r, Math.cos(seatAngle(i)) * r];

/** 席 seats の動物を1つの形にまとめる。 */
function animals(seats) {
  const s = new Sculpture();
  for (const i of seats) {
    const [x, z] = onSeat(i, SEAT_RADIUS);
    const seat = new THREE.Matrix4().makeRotationY(seatAngle(i) + Math.PI / 2).setPosition(x, SEAT_HEIGHT, z);
    SHAPES[ANIMALS[i % ANIMALS.length]]((geometry, color, position, options) => {
      s.add(geometry, color, position, options);
      s.parts.at(-1).matrix.premultiply(seat);
    });
  }
  return s.geometry();
}

/** 回る床、中の柱、席ごとの支柱。 */
function platform() {
  const s = new Sculpture();
  s.add(rod(DECK_RADIUS - 0.15, DECK_RADIUS - 0.15, 0.14, 32), "#f3d9b0", [0, 0.23, 0]);
  s.add(rod(0.55, 0.7, ROOF_Y - 0.3, 16), CREAM, [0, ROOF_Y / 2 + 0.15, 0]);
  for (const y of [0.55, 1.9, ROOF_Y - 0.2]) s.add(rod(0.72, 0.72, 0.12, 16), PINK, [0, y, 0]);
  for (let i = 0; i < SEATS; i++) {
    const [x, z] = onSeat(i, SEAT_RADIUS + 0.45);
    s.add(rod(0.045, 0.045, ROOF_Y - 0.3, 8), YELLOW, [x, ROOF_Y / 2 + 0.15, z]);
  }
  return s.geometry();
}

/** 縞の屋根。 */
function roofShape() {
  const s = new Sculpture();
  const rim = DECK_RADIUS + 0.25;
  const profile = [[0, ROOF_Y - 0.1], [rim, ROOF_Y - 0.1], [rim, ROOF_Y + 0.12], [1.3, ROOF_Y + 0.85], [0.1, ROOF_Y + 1.35], [0, ROOF_Y + 1.36]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  for (let i = 0; i < 12; i++) {
    s.add(new THREE.LatheGeometry(profile, 3, (i / 12) * Math.PI * 2, Math.PI / 6), i % 2 ? CREAM : PINK);
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    s.add(ball, i % 2 ? YELLOW : BLUE, [Math.sin(a) * rim, ROOF_Y - 0.12, Math.cos(a) * rim], { scale: [0.3, 0.2, 0.3] });
  }
  s.add(ball, YELLOW, [0, ROOF_Y + 1.5, 0], { scale: [0.2, 0.2, 0.2] });
  return s.geometry();
}

function roofBulbs() {
  const s = new Sculpture();
  const shape = new THREE.IcosahedronGeometry(0.1, 0);
  const tones = ["#ffe9a0", "#ffb0c8", "#a8e6ff", "#c8f5a8"];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    s.add(shape, tones[i % tones.length], [Math.sin(a) * (DECK_RADIUS + 0.34), ROOF_Y + 0.03, Math.cos(a) * (DECK_RADIUS + 0.34)]);
  }
  const mesh = litPane(s.geometry(), "#ffffff", "#cdb9a4");
  mesh.material.vertexColors = true;
  // 視線をさえぎる物に数えると、昼の半透明化の起き方が変わる
  mesh.raycast = () => {};
  return mesh;
}

/** at は中心の位置と、乗り場の向き face。 */
export function createCarousel(parent, { x, z, face }) {
  const group = new THREE.Group();
  group.position.set(x, 0, z);
  parent.add(group);

  const base = new Sculpture();
  base.add(lathe([[0, 0], [DECK_RADIUS, 0], [DECK_RADIUS - 0.05, 0.16], [0, 0.16]], 32), DARK_WOOD);
  const step = boardingSpot({ x: 0, z: 0 }, face);
  base.add(box(1.4, 0.12, 0.6, 0.04), "#c99b6d", [step.x * 0.87, 0.06, step.z * 0.87], { rotate: [0, face, 0] });
  place(base.geometry(), group);

  const spin = new THREE.Group();
  group.add(spin);
  place(platform(), spin);
  const roof = place(roofShape(), spin);
  roof.add(roofBulbs());
  // 1体ずつ動かすと描く回数が席の数だけ増えるので、上下の向きが同じ席をまとめる
  const herds = [0, 1].map((odd) => place(animals(Array.from({ length: SEATS }, (_, i) => i).filter((i) => i % 2 === odd)), spin));

  const pool = glowDisc(DECK_RADIUS + 1.6, DECK_RADIUS + 1.6, "#4a3418");
  pool.position.y = 0.05;
  group.add(pool);

  const turn = (angle) => {
    spin.rotation.y = angle;
    herds.forEach((herd, odd) => (herd.position.y = bobOf(angle, odd)));
  };
  turn(0);
  return { group, roof, moving: [spin, ...herds], turn };
}
