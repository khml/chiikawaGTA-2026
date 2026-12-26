// ドリフトの火花、道の包みと道具の見た目。
import * as THREE from "three";
import { Sculpture, place } from "../style.js";

/** 段階ごとの火花の色。ためていない間は白。 */
export const SPARK = ["#ffffff", "#4fb4ff", "#ff9b2f"];

export function createSparks(scene) {
  const material = new THREE.MeshBasicMaterial({ color: SPARK[0] });
  const sparks = Array.from({ length: 24 }, () => {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.09), material);
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });
  let beat = 0;
  return (kart, level) => {
    material.color.set(SPARK[level]);
    beat += 1;
    const [sin, cos] = [Math.sin(kart.heading), Math.cos(kart.heading)];
    sparks.forEach((mesh, i) => {
      mesh.visible = Boolean(kart.drift);
      if (!mesh.visible) return;
      const age = ((beat + i * 5) % 24) / 24;
      const side = (i % 2 ? 0.75 : -0.75) + Math.sin(i * 7) * 0.3 * age;
      const back = 1 + age * 1.6;
      mesh.position.set(kart.x + cos * side - sin * back, 0.15 + Math.sin(age * Math.PI) * 0.6, kart.z - sin * side - cos * back);
      mesh.scale.setScalar(1.3 - age);
    });
  };
}

const ball = (r, w = 10, h = 7) => new THREE.SphereGeometry(r, w, h);

function shape(build, parent) {
  const sculpture = new Sculpture();
  build(sculpture);
  const group = new THREE.Group();
  place(sculpture.geometry(), group);
  parent.add(group);
  return group;
}

const parcel = (scene) => shape((s) => s
  .add(new THREE.BoxGeometry(1, 0.8, 1), "#f9d977", [0, 0, 0])
  .add(new THREE.BoxGeometry(1.04, 0.84, 0.2), "#f29b7a", [0, 0, 0])
  .add(new THREE.BoxGeometry(0.2, 0.84, 1.04), "#f29b7a", [0, 0, 0])
  .add(ball(0.18), "#f29b7a", [0, 0.5, 0]), scene);

const acorn = (scene) => shape((s) => s
  .add(ball(0.45), "#c08a52", [0, 0, 0], { scale: [1, 1.15, 1] })
  .add(ball(0.47), "#7a5536", [0, 0.3, 0], { scale: [1, 0.5, 1] })
  .add(new THREE.CylinderGeometry(0.06, 0.06, 0.25, 6), "#7a5536", [0, 0.6, 0]), scene);

const umbrella = (scene) => shape((s) => s
  .add(new THREE.ConeGeometry(1.2, 0.55, 10), "#8cc6ee", [0, 2.75, 0])
  .add(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6), "#7a5536", [0, 2, 0]), scene);

const PIECES = ["#f7a8b8", "#f9d977", "#8cc6ee", "#c7aee8", "#a8d98a"];

/** 1位の紙吹雪と、ゆきやまに降る雪。どちらも中心の周りを落ち続ける。 */
export function createFall(scene, { count, colors, size, speed }) {
  const group = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(size, size);
  const materials = colors.map((color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  for (let i = 0; i < count; i++) group.add(new THREE.Mesh(geometry, materials[i % materials.length]));
  group.visible = false;
  scene.add(group);
  return (center, clock) => {
    group.visible = Boolean(center);
    if (!center) return;
    group.children.forEach((piece, i) => {
      const fall = (clock * speed + i * 0.731) % 7;
      piece.position.set(center.x + Math.sin(i * 12.9) * 9 + Math.sin(clock + i), 7 - fall, center.z + Math.cos(i * 7.7) * 9);
      piece.rotation.set(clock * 3 + i, i, clock * 2);
    });
  };
}
export const confetti = (scene) => createFall(scene, { count: 160, colors: PIECES, size: 0.22, speed: 2.4 });
export const snowfall = (scene) => createFall(scene, { count: 220, colors: ["#ffffff"], size: 0.09, speed: 1.2 });

/** かさは車に付けたままコースをまたぐので、包みとは分けて1回だけ作る。 */
export const createUmbrellas = (cars) => cars.map((car) => umbrella(car.object));

/** 計算の状態に合わせて、包み、転がるどんぐり、開いたかさを置き直す。 */
export function createItemViews(scene, items, umbrellas) {
  const parcels = items.parcels.map(({ x, z }) => {
    const view = parcel(scene);
    view.position.set(x, 0.9, z);
    return view;
  });
  const acorns = [];
  return (now, clock) => {
    now.parcels.forEach(({ wait }, i) => {
      parcels[i].visible = !wait;
      parcels[i].rotation.y = clock * 1.5;
    });
    umbrellas.forEach((view, i) => (view.visible = now.shield[i] > 0));
    while (acorns.length < now.acorns.length) acorns.push(acorn(scene));
    acorns.forEach((view, i) => {
      const it = now.acorns[i];
      view.visible = Boolean(it);
      if (!it) return;
      view.position.set(it.x, 0.55, it.z);
      view.rotation.x = clock * 14;
    });
  };
}
