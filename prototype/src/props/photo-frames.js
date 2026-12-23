// おうちの壁に飾る写真の額。かべの絵と同じ場所、同じ大きさにする。
import * as THREE from "three";
import { PAINTING_WIDTH } from "../decor.ts";
import { PAINTING_HEIGHT } from "./furniture.js";
import { WOOD } from "./shapes.js";

const loader = new THREE.TextureLoader();

export function createPhotoFrames(parent, spots) {
  const border = new THREE.BoxGeometry(PAINTING_WIDTH, 0.7, 0.05);
  const picture = new THREE.PlaneGeometry(0.76, 0.57);
  const wood = new THREE.MeshBasicMaterial({ color: WOOD });
  const frames = new Map();

  /** photos は、場所の id から写真の data URL への対応。 */
  return (photos) => {
    for (const spot of spots.filter(({ fits }) => fits === "wall")) {
      const data = photos[spot.id];
      let frame = frames.get(spot.id);
      if (frame?.data === data) continue;
      if (frame) {
        frame.group.removeFromParent();
        frame.material.map.dispose();
        frame.material.dispose();
        frames.delete(spot.id);
      }
      if (!data) continue;
      const map = loader.load(data);
      map.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.MeshBasicMaterial({ map });
      const group = new THREE.Group();
      const print = new THREE.Mesh(picture, material);
      print.position.z = 0.03;
      group.add(new THREE.Mesh(border, wood), print);
      group.name = `photo-${spot.id}`;
      group.position.set(spot.x, PAINTING_HEIGHT, spot.z);
      group.rotation.y = spot.angle + Math.PI;
      parent.add(group);
      frames.set(spot.id, { data, group, material });
    }
  };
}
