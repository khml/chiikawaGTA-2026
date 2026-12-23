// 山の池の水面と、番人と花育ての依頼の目印。
import * as THREE from "three";
import { pondWater } from "../../props/ground.js";
import { bead, box, CREAM, DARK_WOOD, rod, WOOD } from "../../props/shapes.js";
import { place, Sculpture } from "../../style.js";

export const buildPonds = (area, scene) => area.ponds.forEach((pond) => pondWater(pond, scene));

const RING = "#ff5c8a";

/** view.js の目印と同じく、草や道と見分ける輪を足元に付ける。 */
function marker(shape) {
  return () => {
    const group = new THREE.Group();
    const s = new Sculpture();
    shape(s);
    place(s.geometry(), group, { size: 1.15 });
    const circle = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.67, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: RING }));
    circle.position.y = 0.06;
    group.add(circle);
    return group;
  };
}

export const lifeMarkers = {
  firewood: marker((s) => {
    for (const [x, y] of [[-0.13, 0.13], [0.13, 0.13], [0, 0.34]]) s.add(rod(0.12, 0.12, 0.6, 7), WOOD, [x, y, 0], { rotate: [Math.PI / 2, 0, 0] });
    s.add(box(0.46, 0.05, 0.09, 0.01), "#e2604f", [0, 0.47, 0]);
  }),
  sheep: marker((s) => {
    for (const [x, y, z, r] of [[0, 0.36, -0.05, 0.27], [-0.13, 0.42, -0.14, 0.18], [0.13, 0.42, -0.14, 0.18]]) s.add(bead, "#fffaf0", [x, y, z], { scale: [r, r, r] });
    s.add(bead, "#f0d9c4", [0, 0.45, 0.24], { scale: [0.14, 0.15, 0.13] });
    for (const x of [-0.05, 0.05]) s.add(bead, DARK_WOOD, [x, 0.48, 0.36], { scale: [0.022, 0.022, 0.022] });
    for (const x of [-0.13, 0.13]) for (const z of [-0.17, 0.1]) s.add(rod(0.035, 0.035, 0.18, 5), DARK_WOOD, [x, 0.09, z]);
  }),
  seed: marker((s) => {
    s.add(bead, "#a9774f", [0, 0.05, 0], { scale: [0.3, 0.09, 0.3] });
    s.add(rod(0.02, 0.025, 0.26, 5), "#6f9a52", [0, 0.24, 0]);
    for (const x of [-1, 1]) s.add(bead, "#8fc46a", [x * 0.1, 0.38, 0], { scale: [0.11, 0.035, 0.07], rotate: [0, 0, x * 0.4] });
    s.add(box(0.16, 0.2, 0.03, 0.005), CREAM, [0.24, 0.14, 0]);
  }),
  star: marker((s) => {
    const point = new THREE.ConeGeometry(0.09, 0.26, 4);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      s.add(point, "#ffe27a", [-Math.sin(a) * 0.2, 0.55 + Math.cos(a) * 0.2, 0], { rotate: [0, 0, a], scale: [1, 1, 0.5] });
    }
    s.add(bead, "#ffe27a", [0, 0.55, 0], { scale: [0.13, 0.13, 0.07] });
  }),
};
