// 季節のお祭りの飾りと屋台、遊びで動く物の形。いまの季節の分だけを作り、季節が替わったら捨てる。
import * as THREE from "three";
import { ball, bead, box, CREAM, DARK_WOOD, rod, WOOD } from "../../props/shapes.js";
import { place, Sculpture, signTexture } from "../../style.js";
import { poles } from "./area.ts";
import { FESTIVALS, LANTERNS, petalHeight, POOL, SHOOT, SQUIRT, STALL, STAND, VENUE, VENUE_TURN, venuePoint } from "./seasons.ts";

const COLORS = {
  spring: { roof: "#f7a8c4", trim: "#a9d98b", ring: "#ffc2d6", title: "花まつり" },
  summer: { roof: "#5bb8e0", trim: "#ffffff", ring: "#9fdcf2", title: "水遊び" },
  autumn: { roof: "#d9743c", trim: "#f5c95a", ring: "#f2b366", title: "実りの市" },
  winter: { roof: "#5c6fb0", trim: "#ffe29a", ring: "#c9d6ff", title: "灯りの夜" },
};
const DECOR_POLES = [-1, 1].flatMap((a) => [-1, 1].map((b) => venuePoint(a * 2.97, b * 2.97)));
const POLE_HEIGHT = 3.4;
const UNLIT = new THREE.Color("#8b8791");
const LIT = new THREE.Color("#ffd35c");
const PRODUCE_COLORS = ["#9a5b34", "#d9a066", "#8a5fb5", "#b8496a"];

// 形は季節ごとに捨てるので、ほかと分け合う形は使わず、ここで作る
const glowMaterial = (color) => {
  const material = new THREE.MeshBasicMaterial({ color });
  material.userData.glow = true;
  return material;
};

/** 同じ形をまとめて描く、遊びで動く物。 */
function many(geometry, material, count, parent) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  // 動かすたびに範囲を測り直さないので、画面の外の判定はしない
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
}

const pose = new THREE.Object3D();
function set(mesh, i, x, y, z, { size = 1, turn = 0, tilt = 0 } = {}) {
  pose.position.set(x, y, z);
  pose.rotation.set(tilt, turn, 0);
  pose.scale.setScalar(size);
  pose.updateMatrix();
  mesh.setMatrixAt(i, pose.matrix);
  mesh.instanceMatrix.needsUpdate = true;
}

/** 飾りの1つ分。高さ y から下がる。 */
const PENDANTS = {
  spring(s, [x, y, z], i) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      s.add(bead, i % 2 ? "#ffc2d6" : "#fff0f5", [x + Math.cos(a) * 0.11, y - 0.12 + Math.sin(a) * 0.11, z], { scale: [0.09, 0.09, 0.05] });
    }
    s.add(bead, "#f5c95a", [x, y - 0.12, z], { scale: [0.06, 0.06, 0.07] });
  },
  summer(s, [x, y, z], i) {
    s.add(rod(0.008, 0.008, 0.16, 4), "#b3a08c", [x, y - 0.08, z]);
    s.add(ball, i % 2 ? "#8fd3f0" : "#d7f3fb", [x, y - 0.24, z], { scale: [0.11, 0.11, 0.11] });
    s.add(box(0.07, 0.22, 0.015, 0.005), i % 2 ? CREAM : "#f7a8c4", [x, y - 0.46, z]);
  },
  autumn(s, [x, y, z], i) {
    for (const [dx, dy, turn] of [[-0.07, -0.08, 0.6], [0.07, -0.14, -0.7], [0, -0.26, 0.2]]) {
      s.add(ball, ["#d9743c", "#f5c95a", "#c4503a"][(i + Math.round(Number(turn) + 1)) % 3], [x + dx, y + dy, z], { scale: [0.11, 0.055, 0.03], rotate: [0, 0, turn] });
    }
  },
  winter(s, [x, y, z]) {
    s.add(box(0.2, 0.04, 0.2, 0.01), DARK_WOOD, [x, y - 0.06, z]);
    s.add(box(0.2, 0.04, 0.2, 0.01), DARK_WOOD, [x, y - 0.34, z]);
  },
};

/** 屋台の台に並べる物。 */
const WARES = {
  spring(s, x) {
    s.add(rod(0.13, 0.09, 0.16, 10), "#c9855a", [x, 1.1, 0.5]);
    for (const [dx, dy, color] of /** @type {const} */ ([[-0.09, 0.14, "#f7a8c4"], [0.08, 0.16, "#fff0f5"], [0, 0.25, "#f5c95a"]])) {
      s.add(bead, color, [x + dx, 1.14 + dy, 0.5], { scale: [0.1, 0.09, 0.1] });
    }
  },
  summer(s, x, i) {
    s.add(ball, ["#f7a8c4", "#8fd3f0", "#a9d98b"][i], [x, 1.18, 0.5], { scale: [0.15, 0.17, 0.15] });
    s.add(bead, "#5bb8e0", [x, 1.36, 0.5], { scale: [0.04, 0.04, 0.04] });
  },
  autumn(s, x, i) {
    for (const [dx, dz] of [[-0.11, 0], [0.11, 0], [0, 0.11], [0, -0.06]]) {
      s.add(ball, PRODUCE_COLORS[i], [x + dx, 1.12 + (dz < 0 ? 0.11 : 0), 0.5 + dz], { scale: [0.1, 0.09, 0.1] });
    }
  },
  winter(s, x) {
    s.add(box(0.24, 0.05, 0.24, 0.01), DARK_WOOD, [x, 1.05, 0.5]);
    s.add(box(0.2, 0.26, 0.2, 0.03), "#ffe9a8", [x, 1.2, 0.5]);
    s.add(box(0.26, 0.05, 0.26, 0.01), DARK_WOOD, [x, 1.35, 0.5]);
  },
};

function stall(season, scene) {
  const { roof, trim } = COLORS[season];
  const s = new Sculpture();
  s.add(box(1.9, 0.85, 0.5), CREAM, [0, 0.43, 0.45]);
  s.add(box(2.05, 0.12, 0.65), WOOD, [0, 0.94, 0.47]);
  for (const x of [-0.92, 0.92]) for (const z of [-0.45, 0.65]) s.add(rod(0.05, 0.05, 2.05, 8), DARK_WOOD, [x, 1.02, z]);
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.37;
    s.add(box(0.37, 0.12, 1.55, 0.04), i % 2 ? trim : roof, [x, 2.13, 0.12], { rotate: [0.18, 0, 0] });
    s.add(ball, i % 2 ? trim : roof, [x, 1.95, 0.88], { scale: [0.18, 0.15, 0.07] });
  }
  [-0.6, 0, 0.6].forEach((x, i) => WARES[season](s, x, i));
  const mesh = place(s.geometry(), scene, { x: STALL.x, z: STALL.z, turn: VENUE_TURN });
  const map = signTexture(COLORS[season].title, { width: 320 });
  const material = new THREE.MeshBasicMaterial({ map });
  for (const [y, z, turn] of [[2.52, 0.55, 0], [0.45, 0.72, 0], [1.1, -0.52, Math.PI]]) {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.42), material);
    board.position.set(0, y, z);
    board.rotation.y = turn;
    mesh.add(board);
  }
}

/** 会場の柱と、広場の旗の柱に下げる飾り。 */
function decorations(season, scene) {
  const { roof, ring } = COLORS[season];
  const s = new Sculpture();
  const lamps = [];
  const hang = (point, i) => {
    PENDANTS[season](s, point, i);
    if (season === "winter") lamps.push([point[0], point[1] - 0.2, point[2]]);
  };
  DECOR_POLES.forEach(({ x, z }, i) => {
    s.add(rod(0.06, 0.08, POLE_HEIGHT, 8), CREAM, [x, POLE_HEIGHT / 2, z]);
    s.add(ball, roof, [x, POLE_HEIGHT + 0.1, z], { scale: [0.18, 0.18, 0.18] });
    for (const [dx, dz] of [[-0.24, 0], [0.24, 0], [0, -0.24], [0, 0.24]]) hang([x + dx, POLE_HEIGHT, z + dz], i + Math.round(dx * 4));
  });
  poles.forEach(({ x, z }, i) => [-0.22, 0.22].forEach((dx) => hang([x + dx, 3.7, z], i)));
  // 地面の輪は、どこからが会場かを見せる
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    s.add(bead, i % 2 ? ring : CREAM, [VENUE.x + Math.sin(a) * 2.75, 0.02, VENUE.z + Math.cos(a) * 2.75], { scale: [0.13, 0.03, 0.13] });
  }
  SCENERY[season]?.(s);
  place(s.geometry(), scene, { ink: "#b98f7a" });
  if (!lamps.length) return;
  const glow = many(new THREE.BoxGeometry(0.17, 0.24, 0.17), glowMaterial("#ffdf8a"), lamps.length, scene);
  lamps.forEach(([x, y, z], i) => set(glow, i, x, y, z));
}

const SCENERY = {
  spring(s) {
    for (let i = 0; i < 70; i++) {
      const [a, r] = [i * 2.39996, 3.4 * Math.sqrt(i / 70)];
      s.add(bead, i % 3 ? "#ffc2d6" : "#fff0f5", [VENUE.x + Math.sin(a) * r, 0.015, VENUE.z + Math.cos(a) * r], { scale: [0.09, 0.015, 0.06], rotate: [0, a, 0] });
    }
  },
  summer(s) {
    // 歩いて入れる浅さにする
    s.add(rod(POOL.r, POOL.r, 0.04, 32), "#8fd8ee", [POOL.x, 0.03, POOL.z]);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      s.add(ball, i % 2 ? "#5bb8e0" : CREAM, [POOL.x + Math.sin(a) * POOL.r, 0.08, POOL.z + Math.cos(a) * POOL.r], { scale: [0.17, 0.1, 0.17] });
    }
  },
  autumn(s) {
    [[0.2, 2.15], [1.1, 1.95], [0.2, -2.15], [1.1, -1.95]].forEach(([ahead, side], i) => {
      const { x, z } = venuePoint(ahead, side);
      s.add(box(0.6, 0.34, 0.6, 0.05), WOOD, [x, 0.17, z], { rotate: [0, VENUE_TURN, 0] });
      for (const [dx, dz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14], [0, 0]]) {
        s.add(ball, PRODUCE_COLORS[i], [x + dx, dx || dz ? 0.4 : 0.52, z + dz], { scale: [0.14, 0.13, 0.14] });
      }
    });
  },
  winter(s) {
    for (const { x, z } of LANTERNS) {
      s.add(rod(0.1, 0.16, 0.6, 8), "#e8edf7", [x, 0.3, z]);
      s.add(box(0.42, 0.07, 0.42, 0.02), DARK_WOOD, [x, 0.63, z]);
      for (const [dx, dz] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) s.add(rod(0.02, 0.02, 0.36, 4), DARK_WOOD, [x + dx, 0.84, z + dz]);
      s.add(rod(0.02, 0.34, 0.2, 4), "#5c6fb0", [x, 1.1, z], { rotate: [0, Math.PI / 4, 0] });
    }
  },
};

/** 遊びで動く物。show に、遊びの今の様子を渡す。遊んでいないときは何も出さない。 */
const PROPS = {
  spring(scene) {
    const petals = many(new THREE.SphereGeometry(1, 6, 4).scale(0.18, 0.05, 0.12), glowMaterial("#ff8fb8"), 4, scene);
    const marks = many(new THREE.RingGeometry(0.22, 0.3, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#e85f92" }), 4, scene);
    return (game, time) => {
      for (let i = 0; i < 4; i++) {
        const petal = game?.petals[i];
        const size = petal ? 1 : 0;
        set(petals, i, petal?.x ?? 0, petal ? petalHeight(petal) + 0.25 : 0, petal?.z ?? 0, { size, turn: time * 3 + i, tilt: Math.sin(time * 4 + i) * 0.5 });
        set(marks, i, petal?.x ?? 0, 0.06, petal?.z ?? 0, { size });
      }
    };
  },
  summer(scene) {
    const floats = many(new THREE.SphereGeometry(0.19, 12, 8), glowMaterial("#ff8a5c"), 3, scene);
    // どの向きから見ても分かるよう、的の上から指す
    const aim = many(new THREE.ConeGeometry(0.16, 0.32, 10).rotateX(Math.PI), glowMaterial("#e8364f"), 1, scene);
    const drops = many(new THREE.SphereGeometry(0.06, 6, 4), glowMaterial("#bfeeff"), 8, scene);
    // ねらいと的は、水をとばす所から見た左右に並べる
    const across = (x) => ({ x: POOL.x - Math.cos(VENUE_TURN) * x, z: POOL.z + Math.sin(VENUE_TURN) * x });
    return (game, time) => {
      SQUIRT.targets.forEach((x, i) => {
        const at = across(x);
        set(floats, i, at.x, 0.42 + 0.04 * Math.sin(time * 3 + i * 2), at.z, { size: game && !game.hit[i] ? 1 : 0, turn: VENUE_TURN });
      });
      const at = across(game?.aim ?? 0);
      set(aim, 0, at.x, 0.9, at.z, { size: game ? 1 : 0, turn: VENUE_TURN });
      const flight = game?.splash ?? 1;
      const to = across(game?.shot ?? 0);
      for (let i = 0; i < 8; i++) {
        const t = flight * 1.3 - i * 0.04;
        const on = game && t > 0 && t < 1;
        set(drops, i, SHOOT.x + (to.x - SHOOT.x) * t, 0.6 + Math.sin(t * Math.PI) * 0.5 - t * 0.15, SHOOT.z + (to.z - SHOOT.z) * t, { size: on ? 1 : 0 });
      }
    };
  },
  autumn: () => () => {},
  winter(scene) {
    const flames = many(new THREE.SphereGeometry(0.17, 12, 8), glowMaterial("#ffffff"), LANTERNS.length, scene);
    const halos = many(new THREE.RingGeometry(0.4, 0.55, 20).rotateX(-Math.PI / 2), glowMaterial("#ffd35c"), LANTERNS.length, scene);
    return (game) => LANTERNS.forEach(({ x, z }, i) => {
      // 遊んでいないときは、飾りとして全部ともしておく
      const lit = game ? game.lit[i] : true;
      set(flames, i, x, 0.86, z, { size: lit ? 1.15 : 0.85 });
      set(halos, i, x, 0.04, z, { size: lit ? 1 : 0 });
      flames.setColorAt(i, lit ? LIT : UNLIT);
      flames.instanceColor.needsUpdate = true;
    });
  },
};

/** parent（お祭り広場の detail）に、season の飾りと屋台を作る。座標はエリアの中の位置。 */
export function createSeason(season, parent) {
  const group = new THREE.Group();
  group.name = `season-${season}`;
  stall(season, group);
  decorations(season, group);
  const show = PROPS[season](group);
  show(null, 0);
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 32).rotateX(-Math.PI / 2), glowMaterial("#ff5c8a"));
  marker.position.set(STAND.x, 0.045, STAND.z);
  group.add(marker);
  parent.add(group);
  return {
    season,
    title: FESTIVALS[season].name,
    group,
    show,
    dispose() {
      parent.remove(group);
      group.traverse((/** @type {any} */ o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.dispose();
        if (o.isInstancedMesh) o.dispose();
      });
    },
  };
}
