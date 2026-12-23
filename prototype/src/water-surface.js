// 海と池の水面。さざ波の筋と、空の映り込みを描く。
import { MeshToonNodeMaterial } from "three/webgpu";
import * as THREE from "three";
import { cameraPosition, color, float, mix, positionWorld, smoothstep, uniform } from "three/tsl";
import { skyColor } from "./materials.js";
import { gradientMap } from "./style.js";

const time = uniform(0);

/** 水面の時計を進める。店などで町が止まっている間は呼ばない。 */
export function flowWater(dt) {
  time.value += dt;
}

function waterMaterial(tone) {
  const material = new MeshToonNodeMaterial({ gradientMap });
  const { x, z } = positionWorld;
  const swell = x.mul(0.8).add(time.mul(0.6)).add(z.mul(0.55).sub(time.mul(0.45)).sin().mul(1.4)).sin();
  const chop = z.mul(1.9).sub(time.mul(0.8)).add(x.mul(0.6).add(time.mul(0.35)).sin().mul(1.7)).sin();
  const toEye = cameraPosition.sub(positionWorld);
  const distance = toEye.length();
  // 遠くの細い筋は、ちらついて見える
  const near = float(1).sub(smoothstep(14, 40, distance));
  // 絵柄に合わせ、なだらかな濃淡ではなく、縁のはっきりした筋にする
  const lines = float(1).sub(smoothstep(0.05, 0.11, swell.add(chop.mul(0.8)).abs())).mul(near);
  // 水面を浅い角度で見るほど、空がよく映る
  const grazing = float(1).sub(toEye.y.div(distance).add(swell.mul(chop).mul(0.05).mul(near)).clamp(0, 1));
  const mirror = grazing.pow(4).mul(0.55);
  material.colorNode = mix(color(tone), color("#ffffff"), lines.mul(0.42)).mul(float(1).sub(mirror));
  // 空の色はもう夜の暗さになっているので、町の光をもう一度掛けない
  material.emissiveNode = skyColor.mul(mirror);
  return material;
}

/** 水面を敷く。地面の仲間に入れると、1つの素材にまとめられて波が消える。 */
export function water(geometry, tone, y, scene) {
  const mesh = new THREE.Mesh(geometry, waterMaterial(tone));
  mesh.position.y = y;
  mesh.receiveShadow = true;
  scene.add(mesh);
}
