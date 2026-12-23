// 町づくりで建つ物の形。どれも独自の意匠。遠くでは丸ごと隠すので、物ごとに1つの group を返す。
import * as THREE from "three";
import { PATH } from "../town-works.js";
import { place, Sculpture, signTexture, toon } from "../style.js";
import { glowDisc, litPane } from "./night.js";
import { ball, bead, box, CREAM, DARK_WOOD, lathe, rod, WOOD } from "./shapes.js";

const PASTELS = ["#f48fb1", "#ffd166", "#8fd19e", "#9fc5f8", "#c3a6e8", "#f6a96b"];
const STONE = "#e8e0d0";
const WATER = "#8fd6ee";

function sign(text, width, height) {
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: signTexture(text, { width: Math.round((width / height) * 88) }) }));
}

/** お金を入れる箱。 */
export function createBox() {
  const group = new THREE.Group();
  const s = new Sculpture();
  s.add(box(0.56, 0.5, 0.42, 0.08), "#e07a6a", [0, 0.55, 0]);
  s.add(box(0.64, 0.1, 0.5, 0.04), CREAM, [0, 0.83, 0]);
  s.add(box(0.24, 0.02, 0.05, 0.01), "#5b4636", [0, 0.89, 0]);
  s.add(rod(0.07, 0.09, 0.3, 8), DARK_WOOD, [0, 0.15, 0]);
  place(s.geometry(), group);
  const plate = sign("町づくり", 0.5, 0.2);
  plate.position.set(0, 0.56, 0.215);
  group.add(plate);
  return { group };
}

function fountain() {
  const group = new THREE.Group();
  const s = new Sculpture();
  s.add(lathe([[0, 0.12], [0.82, 0.14], [0.86, 0.42], [1, 0.42], [1.02, 0]], 24), STONE);
  s.add(rod(0.12, 0.2, 0.9, 10), STONE, [0, 0.5, 0]);
  s.add(lathe([[0, 0.9], [0.45, 1.04], [0.5, 1.14], [0.36, 1.1], [0, 1.02]], 20), STONE);
  s.add(ball, "#ffd166", [0, 1.2, 0], { scale: [0.14, 0.14, 0.14] });
  place(s.geometry(), group);
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.84, 24).rotateX(-Math.PI / 2), toon(WATER));
  water.position.y = 0.32;
  group.add(water);
  const drops = new THREE.InstancedMesh(bead, toon("#c6ecf8"), 48);
  drops.frustumCulled = false;
  group.add(drops);
  const pose = new THREE.Object3D();
  return {
    group,
    /** boost は水を高くしている間 1。 */
    tick(time, boost) {
      for (let i = 0; i < drops.count; i++) {
        const t = (time * 0.8 + i * 0.618) % 1;
        const angle = (i % 8) * (Math.PI / 4);
        const reach = 0.1 + t * (0.55 + 0.1 * boost);
        pose.position.set(Math.cos(angle) * reach, 1.25 + (1.6 + 4.4 * boost) * t * (1 - t) - 0.9 * t * t, Math.sin(angle) * reach);
        pose.scale.setScalar(0.045);
        pose.updateMatrix();
        drops.setMatrixAt(i, pose.matrix);
      }
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}

function lighthouse() {
  const group = new THREE.Group();
  const s = new Sculpture();
  s.add(lathe([[1.1, 0], [1.05, 0.3], [0.8, 0.32]], 18), "#b9aec2");
  const radius = (y) => 0.82 - (y - 0.3) * 0.055;
  for (let i = 0; i < 5; i++) {
    const [a, b] = [0.3 + i * 1.1, 1.4 + i * 1.1];
    s.add(lathe([[radius(a), a], [radius(b), b]], 18), i % 2 ? "#ef8a7a" : CREAM);
  }
  s.add(lathe([[0.55, 5.8], [0.85, 5.9], [0.85, 6.05], [0, 6.06]], 18), "#6f9fc4");
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    s.add(rod(0.03, 0.03, 0.8, 5), "#5b4636", [Math.cos(a) * 0.5, 6.45, Math.sin(a) * 0.5]);
  }
  s.add(lathe([[0.72, 6.85], [0.4, 7.25], [0, 7.5]], 18), "#ef8a7a");
  s.add(box(0.5, 0.8, 0.14, 0.06), DARK_WOOD, [0, 0.7, -0.78]);
  // 夜の灯りは昼には描かれないので、昼に見える形を内側に置く
  s.add(new THREE.CylinderGeometry(0.43, 0.43, 0.74, 12), "#cfe8f2", [0, 6.45, 0]);
  place(s.geometry(), group);
  const lamp = litPane(new THREE.CylinderGeometry(0.45, 0.45, 0.75, 12), "#fff2a8", "#cfe8f2");
  lamp.position.y = 6.45;
  group.add(lamp);
  const light = new THREE.MeshBasicMaterial({ color: "#fff0a0", transparent: true, opacity: 0.22, depthWrite: false, fog: false });
  light.userData.glow = true;
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1.1, 9, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 4.7), light);
  beam.position.y = 6.45;
  group.add(beam);
  return {
    group,
    tick(time, boost, night) {
      beam.visible = night > 0.3;
      beam.rotation.y = time * 0.7;
    },
  };
}

/** 観覧車そのものは広場にあるので、足すのは乗り場の台と門。 */
function wheel() {
  const group = new THREE.Group();
  const s = new Sculpture();
  s.add(rod(0.75, 0.8, 0.2, 16), WOOD, [0, 0.1, 0]);
  for (const z of [-0.55, 0.55]) {
    s.add(rod(0.06, 0.06, 1.8, 8), "#f48fb1", [-0.3, 1.1, z]);
    s.add(ball, "#ffd166", [-0.3, 2.05, z], { scale: [0.13, 0.13, 0.13] });
  }
  s.add(box(0.16, 0.42, 1.3, 0.05), CREAM, [-0.3, 1.75, 0]);
  place(s.geometry(), group);
  const plate = sign("のりば", 0.9, 0.3);
  plate.position.set(-0.39, 1.75, 0);
  plate.rotation.y = -Math.PI / 2;
  group.add(plate);
  for (let i = 0; i < 5; i++) {
    const bulb = litPane(bead, ["#ffd57a", "#ff9ab8", "#9fe0ff"][i % 3], PASTELS[i]);
    bulb.scale.setScalar(0.08);
    bulb.position.set(-0.3, 2.06, -0.36 + i * 0.18);
    group.add(bulb);
  }
  const pool = glowDisc(1.6, 1.6, "#4a3a20");
  pool.position.y = 0.22;
  group.add(pool);
  return { group };
}

/** 森は描く量の余裕が小さいので、角ばった形だけで作り、輪郭線を付けない。 */
function path() {
  const group = new THREE.Group();
  const s = new Sculpture();
  const plank = new THREE.BoxGeometry(0.36, 0.08, PATH.width * 2 - 0.1);
  for (let i = 0; i <= PATH.half * 2 * 2; i++) {
    s.add(plank, i % 2 ? WOOD : "#d9a874", [i * 0.5 - PATH.half, 0.05, 0]);
  }
  const post = new THREE.BoxGeometry(0.14, 1, 0.14);
  const rope = new THREE.BoxGeometry(0.56, 0.05, 0.05);
  for (const side of [-1, 1]) {
    const z = side * PATH.width;
    for (let i = 0; i <= PATH.half * 2; i++) {
      s.add(post, DARK_WOOD, [i - PATH.half, 0.5, z]);
      if (i === PATH.half * 2) continue;
      // たるんだ綱は、まっすぐな2本を下がり気味につなぐ
      for (const half of [0, 1]) {
        s.add(rope, "#c9a46a", [i - PATH.half + 0.25 + half * 0.5, 0.82, z], { rotate: [0, 0, half ? 0.4 : -0.4] });
      }
    }
  }
  const paper = new THREE.OctahedronGeometry(0.16);
  const hung = Array.from({ length: PATH.half * 2 + 1 }, (_, i) =>
    /** @type {[number, number, number]} */ ([i - PATH.half, 1.14, (i % 2 ? -1 : 1) * PATH.width]));
  // 夜の灯りは昼には描かれないので、昼に見える形を内側に置く
  for (const at of hung) s.add(paper, "#f3e3c8", at, { scale: [0.94, 0.94, 0.94] });
  place(s.geometry(), group, { ink: null });
  const lanterns = [];
  const forced = new THREE.MeshBasicMaterial({ color: "#ffe39a" });
  forced.userData.glow = true;
  for (const at of hung) {
    const lantern = litPane(paper, "#ffd57a", "#f3e3c8");
    lantern.position.set(...at);
    group.add(lantern);
    lanterns.push({ lantern, own: lantern.material });
  }
  return {
    group,
    /** 昼でも、ボタンで灯せる。 */
    light(on) {
      for (const { lantern, own } of lanterns) lantern.material = on ? forced : own;
    },
  };
}

function pinwheels() {
  const group = new THREE.Group();
  const s = new Sculpture();
  s.add(lathe([[1.8, 0], [1.6, 0.18], [0, 0.3]], 20), "#b7d98a");
  for (let i = 0; i < 14; i++) {
    const a = i * 2.39996;
    const r = 0.4 + (i % 5) * 0.26;
    s.add(bead, PASTELS[i % PASTELS.length], [Math.cos(a) * r, 0.3, Math.sin(a) * r], { scale: [0.09, 0.06, 0.09] });
  }
  const spots = [[0, 0, 2.3], [-1.05, 0.5, 1.5], [1.05, 0.45, 1.7], [-0.6, -0.9, 1.8], [0.75, -0.95, 1.35]];
  for (const [x, z, y] of spots) s.add(rod(0.04, 0.04, y, 6), CREAM, [x, y / 2, z]);
  place(s.geometry(), group);
  const blade = new THREE.ConeGeometry(0.2, 0.5, 3).scale(1, 1, 0.2).translate(0.1, 0.25, 0);
  const rotors = spots.map(([x, z, y], i) => {
    const r = new Sculpture();
    for (let k = 0; k < 4; k++) {
      r.add(blade, PASTELS[(i + k) % PASTELS.length], [0, 0, 0], { rotate: [0, 0, (k * Math.PI) / 2] });
    }
    r.add(bead, "#ffd166", [0, 0, 0.06], { scale: [0.09, 0.09, 0.09] });
    // 広場の方（南）へ向ける
    return place(r.geometry(), group, { x, y, z: z + 0.08 });
  });
  let angle = 0;
  let last = 0;
  return {
    group,
    tick(time, boost) {
      angle += (time - last) * (1.2 + 9 * boost);
      last = time;
      rotors.forEach((rotor, i) => (rotor.rotation.z = angle + i));
    },
  };
}

export const SHAPES = { fountain, lighthouse, wheel, path, pinwheels };
