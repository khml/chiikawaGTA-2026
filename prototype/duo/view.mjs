import * as T from "three";
import { viewYaw } from "../src/race/feel.ts";
import { course } from "./course.ts";
import { addCoast } from "./coast.mjs";
import { makeKart } from "./models.mjs";

export function makeView(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(50, 1, 0.08, 550);
  addCoast(scene);
  const karts = [makeKart(0), makeKart(1)];
  for (const kart of karts) scene.add(kart.root);

  let racers, previous, slot, yaw, then, lastFrame = 0;
  const target = new T.Vector3();

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, 1750 / Math.max(w, h)));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    if (racers) {
      camera.clearViewOffset();
      camera.fov = w < h ? 72 : 58;
    } else {
      const tall = w <= 620 && h > w;
      camera.fov = tall ? 78 : 46;
      camera.setViewOffset(w, h, tall ? 0 : -w * 0.215, tall ? h * 0.18 : -h * 0.07, w, h);
    }
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", () => racers ? resize() : title());

  function title() {
    racers = null;
    resize();
    const tall = camera.aspect < 1 && canvas.clientWidth <= 620;
    const x = tall ? -0.6 : 0.05;
    camera.position.set(x - 3.18, 1.51, -7.95);
    camera.lookAt(x, 0.88, -12.2);
    camera.rotateZ(-0.054);
    const places = [[0.29, -12.08, -0.08], [-0.29, -15.49, 0.19]];
    karts.forEach(({ root, jets }, i) => {
      root.position.set(places[i][0], 0, places[i][1]);
      root.rotation.y = places[i][2];
      jets.visible = false;
    });
    renderer.render(scene, camera);
  }

  function receive(next, player) {
    if (!racers) {
      slot = player;
      yaw = next[slot].heading;
      racers = next;
      resize();
    }
    previous = racers;
    racers = next;
    then = performance.now();
  }

  function chase(now, dt) {
    // 約20Hzの受信間を補い、通信が止まったときは最後の確定位置で待つ。
    const t = T.MathUtils.clamp((now - then) / 50, 0, 1);
    karts.forEach(({ root, jets }, i) => {
      const r = racers[i], start = previous[i];
      root.position.set(start.x, start.y, start.z).lerp(target.set(r.x, r.y, r.z), t);
      root.rotation.y = T.MathUtils.lerp(start.heading, r.heading, t);
      jets.visible = r.boost > 0;
    });
    const pos = karts[slot].root.position;
    yaw = viewYaw(yaw, pos, course, dt);
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    const other = karts[1 - slot].root.position;
    // 画面の横幅が狭いときも、近くの相手を視野に収めたい。
    const near = 1 - T.MathUtils.smoothstep(pos.distanceTo(other), 4, 9);
    const narrow = 1 - T.MathUtils.smoothstep(camera.aspect, 0.55, 1.35);
    const focus = target.copy(pos).lerp(other, near * narrow * 0.5);
    const distance = 5.2 + narrow * (1.3 + near * 3.4) + racers[slot].speed * 0.046;
    camera.position.set(focus.x - dx * distance, 3.52 + narrow, focus.z - dz * distance);
    camera.lookAt(focus.x + dx * 4.3, 0.33, focus.z + dz * 4.3);
  }

  title();
  renderer.setAnimationLoop((now) => {
    if (!racers) return;
    const dt = Math.min((now - lastFrame) / 1000, 0.2);
    lastFrame = now;
    chase(now, dt);
    renderer.render(scene, camera);
  });
  return { title, receive };
}
