// 画面の用意と、キャラクターを追うカメラ。
import * as THREE from "three";
import { WebGPURenderer } from "three/webgpu";
import { mixAt } from "./daytime.ts";
import { ORIGINAL_LAYER, SHADOW_LAYER } from "./herd.js";
import { shadeUnlit, skyColor, softShadow, unlitShade } from "./materials.js";
import { skipHidden } from "./onstage.js";
import { SKY } from "./style.js";
import { clearHeight, isHilly } from "./terrain.ts";

const FIELD_OF_VIEW = 50;
// 縦長の画面でも、この幅だけは左右が見えるようにする
const MIN_HORIZONTAL_VIEW = 40;
// 指で操作する機器は画面が小さく、PCと同じ距離では先の道が見えにくいので、引いて始める
export const TOUCH_START_DISTANCE = 5.8;

/** WebGPUを使えない機器では、three.js がWebGL 2に切り替える。forceWebGL は、その描き方を確かめるときに使う。 */
export async function createScene({ forceWebGL = false } = {}) {
  const renderer = new WebGPURenderer({ antialias: true, forceWebGL });
  await renderer.init();
  shadeUnlit(renderer);
  renderer.shadowMap.enabled = true;
  document.body.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  // 町の全体は動かない。毎コマ計算し直すと、変わらない物の位置まで、すべて計算し直すことになる
  scene.matrixAutoUpdate = false;
  skipHidden(scene);
  scene.background = new THREE.Color(SKY);
  // 天気が空の色を変えても、そのまま水面に映るようにする
  skyColor.value = scene.background;
  scene.fog = new THREE.Fog(SKY, 34, 120);
  const hemi = new THREE.HemisphereLight();
  scene.add(hemi);

  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  // 縁をならすので、細かさは半分で足りる
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.05;
  sun.shadow.filterNode = softShadow;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 40 });
  sun.shadow.camera.layers.enable(SHADOW_LAYER);
  scene.add(sun, sun.target);

  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 220);
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    const half = Math.tan(THREE.MathUtils.degToRad(MIN_HORIZONTAL_VIEW / 2)) / camera.aspect;
    camera.fov = Math.max(FIELD_OF_VIEW, THREE.MathUtils.radToDeg(Math.atan(half)) * 2);
    camera.updateProjectionMatrix();
  };
  addEventListener("resize", resize);
  resize();
  const daylight = createDaylight(scene, hemi, sun);
  daylight(0);
  return { renderer, scene, camera, sun, daylight };
}

// offset は、照らす先から見た太陽（夜は月）の位置。夜もキャラの顔が暗くならないよう、手前側に置く
const SKIES = {
  day: { sky: SKY, hemi: "#ffffff", ground: "#fbf6ea", hemiPower: 2.35, sun: "#fff6e6", sunPower: 1.0, offset: [7, 13, 6] },
  // 空と光を別の色味にする。どちらも橙にすると、地面と空が溶けて平らに見える
  dusk: { sky: "#e6b0cd", hemi: "#d6cdf2", ground: "#c9b09a", hemiPower: 1.85, sun: "#ffa050", sunPower: 1.35, offset: [11, 6, 3] },
  night: { sky: "#1c2956", hemi: "#8ea6f2", ground: "#66709f", hemiPower: 1.5, sun: "#b4c8ff", sunPower: 0.7, offset: [-4, 12, 8] },
};

/** 明るい面が受ける光のおおよその色。光に反応しない素材を、周りと同じだけ暗くするのに使う。 */
const irradiance = (hemi, sun) =>
  hemi.color.clone().multiplyScalar(0.8 * hemi.intensity)
    .add(hemi.groundColor.clone().multiplyScalar(0.2 * hemi.intensity))
    .add(sun.color.clone().multiplyScalar(0.7 * sun.intensity));

/** 夜の深さに合わせて空と光を変える関数を作る。返り値は、照らす先から見た太陽の位置。 */
function createDaylight(scene, hemi, sun) {
  const offset = new THREE.Vector3();
  const color = new THREE.Color();
  let noon;
  return (night) => {
    const [from, to, k] = mixAt(night);
    const [a, b] = [SKIES[from], SKIES[to]];
    const blend = (target, key) => target.set(a[key]).lerp(color.set(b[key]), k);
    blend(scene.background, "sky");
    scene.fog.color.copy(scene.background);
    blend(hemi.color, "hemi");
    blend(hemi.groundColor, "ground");
    blend(sun.color, "sun");
    hemi.intensity = THREE.MathUtils.lerp(a.hemiPower, b.hemiPower, k);
    sun.intensity = THREE.MathUtils.lerp(a.sunPower, b.sunPower, k);
    const light = irradiance(hemi, sun);
    noon ??= light.clone();
    unlitShade.value.setRGB(light.r / noon.r, light.g / noon.g, light.b / noon.b);
    return offset.fromArray(a.offset).lerp(new THREE.Vector3(...b.offset), k);
  };
}

export function placeCamera(camera, view, focus, distance, dt) {
  const target = new THREE.Vector3(focus.x, focus.y, focus.z);
  view.target ??= target.clone();
  view.target.lerp(target, 1 - Math.exp(-10 * dt));
  camera.position.set(
    Math.sin(view.yaw) * Math.cos(view.pitch),
    Math.sin(view.pitch),
    Math.cos(view.yaw) * Math.cos(view.pitch),
  ).multiplyScalar(distance).add(view.target);
  if (isHilly()) camera.position.y = clearHeight(camera.position, view.target);
  camera.lookAt(view.target);
}

const raycaster = new THREE.Raycaster();
// まとめて描いている植物も、視線をさえぎる
raycaster.layers.enable(ORIGINAL_LAYER);
const near = new THREE.Vector3();
/** 形ごとの、置いた点からいちばん遠い所までの距離。 */
const spans = new WeakMap();
function spanOf({ geometry }) {
  if (!spans.has(geometry)) spans.set(geometry, geometry.boundingSphere.radius + geometry.boundingSphere.center.length());
  return spans.get(geometry);
}

/** カメラを寄せると壁際で画面がキャラで埋まるため、遮る物の方を透かす。 */
export function fadeOccluders(occluders, camera, view, dt) {
  const direction = camera.position.clone().sub(view.target).normalize();
  raycaster.set(view.target, direction);
  raycaster.far = camera.position.distanceTo(view.target);
  for (const group of occluders) {
    // 地面に広く置いた低い物をまとめた形は、囲みが大きくてカメラがいつも内側になり、ずっと薄くなる
    if (group.userData.low) continue;
    // raycaster は見えない物にも当たる。壊れて消えた物は透かさず、生え直しが薄いまま始まらないように戻す
    if (!group.visible) {
      if (group.userData.opacity < 1) setOpacity(group, 1);
      continue;
    }
    // 町じゅうの物を毎回調べるので、届くはずのない遠くの物は、位置だけで外す
    const [x, z] = [group.matrixWorld.elements[12], group.matrixWorld.elements[14]];
    const reach = raycaster.far + spanOf(group) * group.scale.x + 1;
    if (group.userData.opacity === 1 && (x - camera.position.x) ** 2 + (z - camera.position.z) ** 2 > reach * reach) continue;
    // 視線をさえぎらなくても、カメラのすぐそばにある物は画面の下半分をふさぐ
    const { center, radius } = group.geometry.boundingSphere;
    const nearby = group.localToWorld(near.copy(center)).distanceTo(camera.position) < radius * group.scale.x + 0.6;
    const hidden = nearby || raycaster.intersectObject(group, true).length > 0;
    const opacity = THREE.MathUtils.damp(group.userData.opacity ?? 1, hidden ? 0.2 : 1, 12, dt);
    setOpacity(group, opacity > 0.99 ? 1 : opacity);
  }
}

function setOpacity(group, value) {
  if (group.userData.opacity === value) return;
  group.userData.opacity = value;
  group.traverse((o) => {
    if (!o.isMesh) return;
    const transparent = value < 1;
    if (o.material.transparent !== transparent) {
      o.material.transparent = transparent;
      o.material.needsUpdate = true;
    }
    // 輪郭線は裏返した殻なので、カメラが物の中へ入ると画面全体に膜がかかる。塗りより先に消す
    const line = o.material.side === THREE.BackSide;
    o.material.opacity = line ? Math.max(0, value * 2 - 1) : value;
    if (line) o.visible = o.material.opacity > 0;
  });
}
