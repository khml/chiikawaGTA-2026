// 踏むと弾むきのこの見た目。踏んだときの動きと光は features/forest-touch.js が決める。
import * as THREE from "three";
import { glowDisc } from "../../props/night.js";
import { bead, lathe } from "../../props/shapes.js";
import { place, Sculpture } from "../../style.js";

function padShape() {
  const s = new Sculpture();
  s.add(lathe([[0.16, 0], [0.12, 0.22], [0, 0.24]], 8), "#fff1d6");
  s.add(lathe([[0.04, 0.18], [0.46, 0.2], [0.4, 0.34], [0.2, 0.46], [0, 0.5]], 12), "#9fd8e8");
  for (const [x, y, z] of [[0.2, 0.41, 0.08], [-0.15, 0.43, -0.12], [-0.05, 0.47, 0.17]]) s.add(bead, "#fffaf0", [x, y, z], { scale: [0.07, 0.03, 0.07] });
  return s.geometry();
}

/** spots は世界の座標。夜の光は灯りの素材なので、昼は揺れと音だけになる。 */
export function buildPads(scene, spots) {
  const group = new THREE.Group();
  scene.add(group);
  const geometry = padShape();
  const meshes = spots.map(({ x, z }) => place(geometry, group, { x, z, ink: null }));
  const flash = glowDisc(1, 1, "#3d8f7a");
  flash.position.y = 0.07;
  flash.visible = false;
  group.add(flash);
  return {
    group,
    show(pads) {
      let brightest = 0;
      meshes.forEach((mesh, i) => {
        const height = pads.squash(i);
        mesh.scale.set(2 - height, height, 2 - height);
        if (pads.glow(i) <= brightest) return;
        brightest = pads.glow(i);
        flash.position.x = spots[i].x;
        flash.position.z = spots[i].z;
      });
      flash.visible = brightest > 0;
      flash.scale.setScalar(0.5 + 1.3 * (1 - brightest));
    },
  };
}
