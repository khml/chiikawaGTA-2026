// 画面の用意と、キャラクターを追うカメラ。
import * as THREE from "three";
import { SKY } from "./style.js";

const FIELD_OF_VIEW = 50;
// 縦長の画面でも、この幅だけは左右が見えるようにする
const MIN_HORIZONTAL_VIEW = 40;

export function createScene() {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.shadowMap.enabled = true;
  document.body.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 34, 120);
  scene.add(new THREE.HemisphereLight("#ffffff", "#fbf6ea", 2.35));

  const sun = new THREE.DirectionalLight("#fff6e6", 1.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 40 });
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
  return { renderer, scene, camera, sun };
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
  camera.lookAt(view.target);
}

const raycaster = new THREE.Raycaster();
const near = new THREE.Vector3();

/** カメラを寄せると壁際で画面がキャラで埋まるため、遮る物の方を透かす。 */
export function fadeOccluders(occluders, camera, view, dt) {
  const direction = camera.position.clone().sub(view.target).normalize();
  raycaster.set(view.target, direction);
  raycaster.far = camera.position.distanceTo(view.target);
  for (const group of occluders) {
    // 視線をさえぎらなくても、カメラのすぐそばにある物は画面の下半分をふさぐ
    const { center, radius } = group.geometry.boundingSphere;
    const nearby = group.localToWorld(near.copy(center)).distanceTo(camera.position) < radius * group.scale.x + 0.6;
    const hidden = nearby || raycaster.intersectObject(group, true).length > 0;
    const opacity = THREE.MathUtils.damp(group.userData.opacity ?? 1, hidden ? 0.2 : 1, 12, dt);
    group.userData.opacity = opacity > 0.99 ? 1 : opacity;
    group.traverse((o) => {
      if (!o.isMesh) return;
      const transparent = group.userData.opacity < 1;
      if (o.material.transparent !== transparent) {
        o.material.transparent = transparent;
        o.material.needsUpdate = true;
      }
      o.material.opacity = group.userData.opacity;
    });
  }
}
