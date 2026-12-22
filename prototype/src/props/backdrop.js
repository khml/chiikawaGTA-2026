// 遠くに見える森、丘、山、雲。
import * as THREE from "three";
import { place, Sculpture } from "../style.js";
import { ball, DARK_WOOD, rod } from "./shapes.js";

export function backdrop(scene) {
  const forest = new Sculpture();
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2;
    const r = 37 + ((i * 17) % 11);
    const h = 3.6 + ((i * 7) % 5) * 0.6;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const color = i % 2 ? "#7fa68a" : "#8bb092";
    for (const [k, y] of [[1, 0.36], [0.76, 0.6], [0.5, 0.84]]) {
      forest.add(new THREE.ConeGeometry(h * 0.27 * k, h * 0.42, 8), color, [x, h * y, z]);
    }
    forest.add(rod(0.16, 0.2, h * 0.2, 6), DARK_WOOD, [x, h * 0.08, z]);
  }
  const trees = place(forest.geometry(), scene, { ink: "#56735f" });
  trees.castShadow = false;

  const hills = new Sculpture();
  const far = new Sculpture();
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + 0.2;
    hills.add(new THREE.SphereGeometry(1, 24, 12), i % 2 ? "#c3dba0" : "#b6d29a",
      [Math.cos(a) * 66, -2, Math.sin(a) * 66], { scale: [21, 9 + (i % 3) * 2.5, 15], rotate: [0, -a + Math.PI / 2, 0] });
    far.add(new THREE.ConeGeometry(17 + (i % 3) * 5, 24 + (i % 4) * 5, 7), i % 2 ? "#bcd2e8" : "#c9dcee",
      [Math.cos(a + 0.24) * 118, 9, Math.sin(a + 0.24) * 118]);
  }
  place(hills.geometry(), scene, { ink: "#94b27c" }).castShadow = false;
  const unlit = (geometry) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
    scene.add(mesh);
  };
  unlit(far.geometry());

  const clouds = new Sculpture();
  for (let i = 0; i < 12; i++) {
    const a = i * 0.55 + (i % 3) * 0.1;
    const [x, y, z] = [Math.cos(a) * 105, 36 + (i % 4) * 8, Math.sin(a) * 105];
    for (let k = -2; k <= 2; k++) {
      const size = 5.5 - Math.abs(k) * 1.2;
      clouds.add(ball, "#ffffff", [x - Math.sin(a) * k * 5, y + (k % 2 ? 0 : 1.2), z + Math.cos(a) * k * 5], { scale: [size, size * 0.72, size] });
    }
  }
  unlit(clouds.geometry());
}
