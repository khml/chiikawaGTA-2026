// 飛んでいる間だけ頭に出す、竹とんぼ形のプロペラ。
import * as THREE from "three";
import { addInk, toon } from "../style.js";

const TURNS = 3;

/** モデル座標で作り、帽子と同じく頭のボーンに付ける。王冠に埋もれないよう、軸を立てる。 */
export function createPropeller(head, headFromModel) {
  const root = new THREE.Group();
  const rotor = new THREE.Group();
  const part = (parent, geometry, color) => {
    const mesh = new THREE.Mesh(geometry, toon(color));
    mesh.castShadow = true;
    parent.add(mesh);
    return addInk(mesh);
  };
  part(root, new THREE.CylinderGeometry(0.022, 0.022, 0.26, 8), "#8a6a4f").position.y = 1.11;
  for (const side of [-1, 1]) {
    const blade = part(rotor, new THREE.SphereGeometry(0.2, 16, 8), "#ffc928");
    blade.scale.set(1, 0.12, 0.34);
    blade.position.x = side * 0.19;
    blade.rotation.x = side * 0.3;
  }
  part(rotor, new THREE.SphereGeometry(0.045, 12, 8), "#e8364f");
  rotor.position.y = 1.25;
  root.add(rotor);
  root.matrixAutoUpdate = false;
  root.matrix.copy(headFromModel);
  root.visible = false;
  head.add(root);
  return {
    show(on, dt) {
      root.visible = on;
      if (on) rotor.rotation.y += dt * TURNS * Math.PI * 2;
    },
  };
}
