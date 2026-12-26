// くさはらグランプリの入口。町のゲームとは別のページにして、町の読み込みの重さを持ち込まない。
import * as THREE from "three";
import { WebGPURenderer } from "three/webgpu";
import { shadeUnlit } from "../materials.js";
import { Car } from "../car.js";
import { COURSES, createCourse } from "./course.ts";
import { createKart, driftLevel, stepKart } from "./drive.ts";
import { buildScenery, LOOKS } from "./scenery.js";
import { createControls } from "./controls.js";

const STEP = 1 / 60;

async function start() {
  const renderer = new WebGPURenderer({ antialias: true });
  await renderer.init();
  shadeUnlit(renderer);
  renderer.shadowMap.enabled = true;
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 500);
  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener("resize", resize);
  resize();
  const sun = new THREE.DirectionalLight("#fff2d8", 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, far: 90 });
  scene.add(new THREE.HemisphereLight("#ffffff", "#9a8c70", 1.7), sun, sun.target);

  const course = createCourse(COURSES[0]);
  const look = LOOKS[course.id];
  scene.background = new THREE.Color(look.sky);
  scene.fog = new THREE.Fog(look.sky, 70, 280);
  scene.add(buildScenery(course));
  const car = new Car("#f7a8b8", 0, 0, 0, false);
  car.model.wheel.position.x = 0;
  scene.add(car.object);

  const controls = createControls();
  let kart = createKart(course.at(course.start));
  let lean = 0;
  let time = 0;

  function update(dt, input) {
    kart = stepKart(kart, input, course, dt);
    time += dt;
  }

  function draw(dt) {
    lean += ((kart.drift * 0.45) - lean) * Math.min(1, dt * 10);
    car.object.position.set(kart.x, 0, kart.z);
    car.object.rotation.set(0, kart.heading + lean, 0);
    for (const { pivot, spinner, steers } of car.model.wheels) {
      spinner.rotation.x += (kart.speed / 0.27) * dt;
      if (steers) pivot.rotation.y = -lean * 0.6;
    }
    const [sin, cos] = [Math.sin(kart.heading), Math.cos(kart.heading)];
    camera.position.lerp(new THREE.Vector3(kart.x - sin * 7.2, 3.6, kart.z - cos * 7.2), Math.min(1, dt * 8));
    camera.lookAt(kart.x + sin * 5, 1.1, kart.z + cos * 5);
    const fov = kart.boost ? 72 : 58;
    camera.fov += (fov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
    sun.position.set(kart.x - 15, 30, kart.z + 12);
    sun.target.position.set(kart.x, 0, kart.z);
    document.getElementById("time").textContent = time.toFixed(2);
    renderer.render(scene, camera);
  }

  camera.position.set(kart.x - Math.sin(kart.heading) * 7.2, 3.6, kart.z - Math.cos(kart.heading) * 7.2);
  document.getElementById("notice").textContent = "";
  let last = performance.now();
  let rest = 0;
  const loop = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    rest += dt;
    const input = controls.read();
    // 計算の刻みを描く速さから切り離し、遅い機器でも走りが変わらないようにする
    for (; rest >= STEP; rest -= STEP) update(STEP, input);
    draw(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);

  // 画面なしの確認が、時間を進めて状態を読むための入口
  globalThis.race = {
    get kart() { return { ...kart, level: driftLevel(kart.charge) }; },
    course,
    advance(seconds, input = { steer: 0 }) {
      for (let t = 0; t < seconds; t += STEP) update(STEP, input);
      draw(STEP);
    },
  };
}

start().catch((error) => {
  document.getElementById("notice").textContent = `始められません: ${error.message}`;
  console.error(error);
});
