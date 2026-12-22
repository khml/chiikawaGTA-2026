import * as THREE from "three";
// WASMを使わない版。共有先のCSPではWASMが禁止されていることがある
import { MeshoptDecoder } from "../node_modules/meshoptimizer/meshopt_decoder_reference.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import chiikawa from "../../assets/models/chiikawa.glb";
import hachiware from "../../assets/models/hachiware.glb";
import momonga from "../../assets/models/momonga.glb";
import usagi from "../../assets/models/usagi.glb";
import villagerEars from "../../assets/models/villager_ears.glb";
import villagerHorn from "../../assets/models/villager_horn.glb";
import villagerPajama from "../../assets/models/villager_pajama.glb";
import villagerPlain from "../../assets/models/villager_plain.glb";
import { Car, TrafficView } from "./car.js";
import { Character, DODGE_JUMP, RUN_SPEED, WALK_SPEED } from "./character.js";
import { inputDirection, resolvePosition, turnToward } from "./movement.js";
import { MissionHud } from "./hud.js";
import { HALF_SIZE, PARKING, SHOP } from "./layout.js";
import { createParcel, createShopfront, Markers } from "./markers.js";
import { Minimap } from "./minimap.js";
import { MissionBoard } from "./missions.js";
import { Quality } from "./quality.js";
import { chooseOrder, FOLLOW_SLOTS, Stroll } from "./party.js";
import { isOpenPath } from "./scenery.js";
import { ShopPanel } from "./shop-panel.js";
import { openStorage, Shop, SNACK_SPEED } from "./shop.js";
import { createTouchControls, drivingInput, isTouchMode, onPress, RUN_TILT } from "./touch.js";
import { createTown, SKY } from "./town.js";
import { Traffic } from "./traffic.js";
import { MAX_SPEED, TURBO_SPEED } from "./vehicle.js";
import { VillagerView } from "./villager-view.js";
import { isInPath, Villagers } from "./villagers.js";

const CAST = [
  { name: "ちいかわ", data: chiikawa, x: 0, z: 0, top: 1.25, mood: { rest: 5, run: 0.1, hop: 0.05 } },
  { name: "ハチワレ", data: hachiware, x: -1.1, z: -0.3, top: 1.25, mood: { rest: 3.5, run: 0.3, hop: 0.12 } },
  { name: "うさぎ", data: usagi, x: 1.1, z: -0.3, top: 1.55, mood: { rest: 1.5, run: 0.8, hop: 0.6 } },
  { name: "モモンガ", data: momonga, x: -2.1, z: -0.6, top: 1.4, mood: { rest: 3, run: 0.5, hop: 0.25 } },
];

const VILLAGERS = [villagerEars, villagerHorn, villagerPajama, villagerPlain];
const VILLAGER_COUNT = 8;

const KEYS = {
  KeyW: "forward", ArrowUp: "forward",
  KeyS: "back", ArrowDown: "back",
  KeyA: "left", ArrowLeft: "left",
  KeyD: "right", ArrowRight: "right",
  ShiftLeft: "run", ShiftRight: "run",
  Space: "brake",
  KeyQ: "turnLeft", KeyR: "turnRight",
};

const CARS = [
  { color: "#f7a8b8", ...PARKING[0] },
  { color: "#8cc6ee", ...PARKING[1] },
  { color: "#f9d977", ...PARKING[2] },
];
const TRAFFIC_COLORS = ["#9fd3b0", "#f6b98a", "#c3aee6", "#fbf6ea"];
const GOLD = "#ffc21a";
const BOARD_DISTANCE = 1.1;
const CAMERA_CLEARANCE = 2.6;
// 視点を手で動かした直後は、カメラを勝手に車の後ろへ戻さない
const CAMERA_REST_SECONDS = 1.5;
// 1周に約2.6秒
const TURN_SPEED = 2.4;
const FIELD_OF_VIEW = 50;
// 縦長の画面でも、この幅だけは左右が見えるようにする
const MIN_HORIZONTAL_VIEW = 40;
const TOUCH_HELP_SECONDS = 12;

const FOLLOW_START = 0.6;
const FOLLOW_STOP = 0.12;
const FOLLOW_RUN = 1.4;
const FOLLOW_LOST = 9;
const PERSONAL_SPACE = 0.38;
// これより遠いキャラへ交代するときは、カメラを滑らせずに切り替える
const CAMERA_CUT_DISTANCE = 5;

const message = document.getElementById("message");
const prompt = document.getElementById("prompt");
const speedometer = document.getElementById("speed");
const help = document.getElementById("help");
const snack = document.getElementById("snack");

function createScene() {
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

function createInput(canvas, view, onJump, onSelect, onUse, onGather, onCancel) {
  const held = {};
  addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    // ボタンにフォーカスがある間は、Spaceをボタン操作として使えるようにする
    if (event.code === "Space" && event.target.closest?.("#shop")) return;
    if (KEYS[event.code]) held[KEYS[event.code]] = true;
    if (event.code === "Space") onJump();
    else if (KEYS[event.code]);
    // 押し続けで、乗った直後に降りてしまうのを防ぐ
    else if (event.code === "KeyE") event.repeat || onUse();
    else if (event.code === "KeyF") event.repeat || onGather();
    else if (event.code === "Escape") onCancel();
    else if (/^Digit[1-4]$/.test(event.code)) onSelect(Number(event.code.at(-1)) - 1);
    else return;
    event.preventDefault();
  });
  addEventListener("keyup", (event) => {
    if (KEYS[event.code]) held[KEYS[event.code]] = false;
  });
  // 別ウィンドウへ移るとkeyupが届かず、歩き続けてしまう
  addEventListener("blur", () => Object.keys(held).forEach((key) => (held[key] = false)));

  const zoom = (ratio) => (view.distance = THREE.MathUtils.clamp(view.distance * ratio, 1.8, 9));
  const pointers = new Map();
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  });
  canvas.addEventListener("pointermove", (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const before = pointers.size === 2 && spread();
    // movementX は、タッチ操作だとブラウザによって単位が違ったり0だったりする
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    Object.assign(last, { x: event.clientX, y: event.clientY });
    view.sinceDrag = 0;
    if (before) return zoom(before / Math.max(1, spread()));
    view.yaw -= dx * 0.006;
    view.pitch = THREE.MathUtils.clamp(view.pitch + dy * 0.005, 0.05, 1.3);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, (event) => pointers.delete(event.pointerId));
  }
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoom(Math.exp(event.deltaY * 0.001));
  }, { passive: false });
  return held;
}

function createSelector(cast, onSelect) {
  const buttons = cast.map(({ name }, index) => {
    const button = document.createElement("button");
    const key = document.createElement("span");
    key.className = "key";
    key.textContent = `${index + 1} `;
    button.append(key, name);
    onPress(button, () => onSelect(index));
    return button;
  });
  document.getElementById("characters").append(...buttons);
  return (active) => buttons.forEach((b, i) => b.setAttribute("aria-pressed", i === active));
}

/** 仲間が向かう場所。 */
function followSlots(leader, obstacles) {
  const heading = leader.object.rotation.y;
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  // 家の中を目標にすると壁に向かって歩き続けるので、立てる場所へずらす
  return FOLLOW_SLOTS.map(([side, back]) => resolvePosition({
    x: leader.position.x + side * cos - back * sin,
    z: leader.position.z - side * sin - back * cos,
  }, obstacles, HALF_SIZE));
}

function followDirection(follower, slot) {
  const dx = slot.x - follower.position.x;
  const dz = slot.z - follower.position.z;
  const distance = Math.hypot(dx, dz);
  // 経路探索はしないので、家の裏で引っかかってはぐれたら呼び戻す
  if (distance > FOLLOW_LOST) {
    follower.position.x = slot.x;
    follower.position.z = slot.z;
    return { direction: { x: 0, z: 0 }, speed: 0 };
  }
  // 開始と停止の距離を分けないと、境目で小刻みに動き続ける
  follower.following = distance > (follower.following ? FOLLOW_STOP : FOLLOW_START);
  return {
    direction: follower.following ? { x: dx / distance, z: dz / distance } : { x: 0, z: 0 },
    speed: distance > FOLLOW_RUN ? RUN_SPEED * 1.1 : WALK_SPEED * 1.1,
  };
}

function placeCamera(camera, view, focus, distance, dt) {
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
function fadeOccluders(occluders, camera, view, dt) {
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

async function start() {
  const { renderer, scene, camera, sun } = createScene();
  const { obstacles, occluders } = createTown(scene);

  const loader = new GLTFLoader().setMeshoptDecoder({ ...MeshoptDecoder, supported: true, ready: Promise.resolve() });
  const load = (data) =>
    loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), "");
  const characters = await Promise.all(CAST.map(async ({ name, data, x, z }) => {
    const gltf = await load(data);
    scene.add(gltf.scene);
    return new Character(name, gltf, x, z);
  }));

  const cars = CARS.map(({ color, x, z, heading }) => {
    const car = new Car(color, x, z, heading);
    scene.add(car.object);
    return car;
  });

  const traffic = new Traffic(TRAFFIC_COLORS.length);
  const trafficViews = traffic.cars.map((state, i) => new TrafficView(state, TRAFFIC_COLORS[i]));
  scene.add(...trafficViews.map((view) => view.object));

  const villagers = new Villagers(VILLAGER_COUNT);
  const villagerModels = await Promise.all(VILLAGERS.map(load));
  // 同じ区画の2体が同じ姿にならないよう、2周目は種類をずらす
  const villagerViews = villagers.list.map((state, i) =>
    new VillagerView(state, villagerModels[(i + Math.floor(i / 4)) % 4], i));
  scene.add(...villagerViews.map((view) => view.object));

  const board = new MissionBoard();
  const markers = new Markers(scene);
  const hud = new MissionHud();
  const minimap = new Minimap(document.getElementById("map"));
  const parcel = createParcel();
  scene.add(parcel);
  let time = 0;
  const view = { yaw: 0.5, pitch: 0.32, distance: 4.2, sinceDrag: 0 };

  const shop = new Shop(board, CAST.length, openStorage());
  const shopPanel = new ShopPanel(shop, { onChange: applyPurchases, onClose: () => shopPanel.hide() });
  scene.add(createShopfront(SHOP));
  function applyPurchases() {
    characters.forEach((character, i) => character.wear(shop.hats[i]));
    cars.forEach((car, i) => {
      car.topSpeed = shop.isOn("turbo") ? TURBO_SPEED : MAX_SPEED;
      car.setColor(shop.isOn("gold") ? GOLD : CARS[i].color);
    });
  }
  applyPurchases();

  const strolls = CAST.map(({ mood }) => new Stroll(mood));
  let together = false;
  let riders = [];
  let active = 0;
  let driving = null;
  let leaving = false;
  const showActive = createSelector(CAST, select);
  function select(index) {
    // 車に乗っていないキャラへ交代したら、車が無人で走り続けないよう全員降ろす
    if (driving && !characters[index].riding) {
      driving.state.speed = 0;
      getOff();
    }
    if (characters[active].position.distanceTo(characters[index].position) > CAMERA_CUT_DISTANCE) view.target = null;
    strolls[active].stop();
    active = index;
    showActive(index);
    if (shopPanel.open) shopPanel.show(index, CAST[index].name);
  }
  select(0);

  const othersOf = (leader) => characters.filter((c) => c !== leader);
  const circleOf = ({ position }) => ({ x: position.x, z: position.z, r: PERSONAL_SPACE });
  const walkers = () => characters.filter((c) => !c.riding).map(circleOf);
  /** 乗っている順。運転手が先頭。 */
  const seated = () => [characters[active], ...riders.filter((c) => c !== characters[active])];
  const nearestCar = (leader) => {
    const [car] = [...cars].sort((a, b) => a.distanceTo(leader.position) - b.distanceTo(leader.position));
    return car.distanceTo(leader.position) < BOARD_DISTANCE ? car : null;
  };

  function getIn(car) {
    driving = car;
    leaving = false;
    riders = together ? characters : [characters[active]];
    riders.forEach((c) => c.startRiding());
  }

  const gather = document.getElementById("gather");
  function showGather() {
    const key = document.createElement("span");
    key.className = "key";
    key.textContent = "（F）";
    gather.replaceChildren(together ? "解散する" : "みんなを呼ぶ", key);
  }
  function toggleTogether() {
    if (shopPanel.open) return;
    together = !together;
    strolls.forEach((stroll) => stroll.stop());
    characters.forEach((c) => (c.following = false));
    if (together && driving) {
      const [door] = driving.exits();
      const waiting = characters.filter((c) => !c.riding);
      // 町の反対側から飛んでこないよう、車のそばから乗せる
      waiting.filter((c) => driving.distanceTo(c.position) > FOLLOW_LOST).forEach((c) => c.position.set(door.x, 0, door.z));
      waiting.forEach((c) => c.startRiding());
      riders = characters;
    }
    showGather();
    hud.announce({ type: together ? "together" : "free" });
  }
  showGather();
  onPress(gather, toggleTogether);

  function getOff() {
    const blocked = [...obstacles, ...cars.flatMap((c) => c.circles), ...traffic.circles, ...villagers.circles, ...walkers()];
    const taken = [];
    const exits = driving.exits();
    for (const character of seated()) {
      const around = [...blocked, ...taken];
      const free = exits.find((spot) => {
        const p = resolvePosition(spot, around, HALF_SIZE);
        return Math.hypot(p.x - spot.x, p.z - spot.z) < 0.01;
      });
      const spot = free ?? resolvePosition(exits[0], around, HALF_SIZE);
      character.getOff(spot);
      taken.push({ ...spot, r: PERSONAL_SPACE });
    }
    driving = null;
    riders = [];
    leaving = false;
  }

  const atShop = () => {
    const { x, z } = characters[active].position;
    return !driving && Math.hypot(x - SHOP.x, z - SHOP.z) < SHOP.r;
  };

  function use() {
    if (shopPanel.open) return shopPanel.hide();
    if (atShop()) return shopPanel.show(active, CAST[active].name);
    // 走行中に押されたら、先に止まってから降りる
    if (driving) {
      leaving = true;
      return;
    }
    const car = nearestCar(characters[active]);
    if (car) getIn(car);
  }
  onPress(prompt, use);

  const jump = () => driving || shopPanel.open || characters[active].jump();
  const held = createInput(renderer.domElement, view, jump, select, use, toggleTogether, () => shopPanel.hide());
  createTouchControls(held, jump);
  const quality = new Quality(({ pixelRatio, shadows }) => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, pixelRatio));
    sun.castShadow = shadows;
  });
  let order;

  function stepOnFoot(dt, input = held) {
    const boost = shop.snackLeft > 0 ? SNACK_SPEED : 1;
    const running = input.run || (input.stick && Math.hypot(input.stick.x, input.stick.y) >= RUN_TILT);
    const leader = characters[active];
    const solid = [...obstacles, ...cars.flatMap((car) => car.circles), ...traffic.circles, ...villagers.circles];
    const followers = together ? othersOf(leader) : [];
    const slots = followSlots(leader, solid);
    if (together) order = chooseOrder(followers.map((f) => f.position), slots, order);
    const slotOf = new Map(followers.map((f, i) => [f, slots[order[i]]]));
    for (const character of [leader, ...followers]) {
      const { direction, speed } = character === leader
        ? { direction: inputDirection(input, view.yaw), speed: (running ? RUN_SPEED : WALK_SPEED) * boost }
        : followDirection(character, slotOf.get(character));
      // 操作中のキャラは仲間に道をふさがれないよう、仲間の側だけがよける
      const crowd = character === leader ? [] : othersOf(character).map(circleOf);
      character.update(dt, direction, character === leader ? speed : speed * boost, [...crowd, ...solid], HALF_SIZE);
    }
    const { x, y, z } = leader.position;
    return { focus: { x, y: y * 0.5 + 0.75, z }, distance: view.distance };
  }

  /** 呼ばれていない仲間は、それぞれ好きに過ごす。 */
  function stepStrolling(dt) {
    if (together) return;
    const parked = cars.filter((car) => car !== driving).flatMap((car) => car.circles);
    const canWalk = (from, to) => isOpenPath(from, to, [...obstacles, ...parked]);
    characters.forEach((character, i) => {
      if (i === active || character.riding) return;
      const { direction, run, hop } = strolls[i].update(dt, character.position, canWalk);
      // 壁のように車を止めると運転の邪魔になるので、住人と同じく跳び上がって下を通す
      if (driving && isInPath(character.position, driving.state)) character.jump(DODGE_JUMP);
      else if (hop) character.jump();
      const solid = [...obstacles, ...parked, ...traffic.circles, ...villagers.circles,
        ...characters.filter((c) => c !== character && !c.riding).map(circleOf)];
      character.update(dt, direction, run ? RUN_SPEED : WALK_SPEED, solid, HALF_SIZE);
    });
  }

  function stepDriving(dt) {
    const solid = [...obstacles, ...cars.filter((c) => c !== driving).flatMap((c) => c.circles), ...traffic.circles];
    driving.update(dt, leaving ? { brake: true } : drivingInput(held), solid, HALF_SIZE);
    seated().forEach((c, i) => c.ride(dt, driving.seat(i), driving.state.heading));

    const { x, z, heading, speed } = driving.state;
    view.sinceDrag += dt;
    if (view.sinceDrag > CAMERA_REST_SECONDS && speed > 0.5) {
      view.yaw = turnToward(view.yaw, heading + Math.PI, dt * 2.5);
    }
    if (leaving && speed === 0) getOff();
    return { focus: { x, y: 0.9, z }, distance: view.distance * 1.5 };
  }

  function showStatus() {
    const canBoard = !driving && nearestCar(characters[active]);
    prompt.hidden = shopPanel.open || !(driving || atShop() || canBoard);
    const action = driving ? "降りる" : atShop() ? "お店に入る" : "車に乗る";
    prompt.textContent = isTouchMode() ? action : `E：${action}`;
    snack.hidden = shop.snackLeft === 0;
    snack.textContent = `足が速い 残り${Math.ceil(shop.snackLeft)}秒`;
    speedometer.hidden = !driving;
    if (driving) speedometer.textContent = `${Math.round(Math.abs(driving.state.speed) * 3.6)} km/h`;
    document.body.dataset.mode = help.dataset.mode = driving ? "car" : "foot";
    // 小さな画面では、説明を出し続けると町が見えない
    help.classList.toggle("seen", time > TOUCH_HELP_SECONDS);
  }

  function stepTraffic(dt) {
    const people = walkers();
    traffic.update(dt, [...people, ...cars.flatMap((car) => car.circles), ...villagers.circles], characters[active].position);
    trafficViews.forEach((view) => view.update(dt));
    villagers.update(dt, people, cars.map((car) => car.state), driving ? null : characters[active].position);
    villagerViews.forEach((view) => view.update(dt));
  }

  function stepMission(dt) {
    time += dt;
    const { position, object } = characters[active];
    const place = driving ? driving.state : position;
    const player = { x: place.x, z: place.z, driving: Boolean(driving) };
    const event = board.update(dt, player);
    if (event) hud.announce(event);
    if (event?.type === "completed") shop.save();
    hud.update(dt, board, player);
    markers.update(board, time);

    parcel.visible = Boolean(board.stage?.carry);
    if (driving) {
      // 車では頭上だと視界の邪魔なので、ボンネットに載せる
      const spot = driving.local(0, 1);
      parcel.position.set(spot.x, 0.89, spot.z);
      parcel.rotation.y = driving.state.heading;
    } else {
      parcel.position.set(position.x, position.y + CAST[active].top, position.z);
      parcel.rotation.y = object.rotation.y;
    }
    minimap.draw({
      player, heading: driving ? driving.state.heading : object.rotation.y,
      friends: characters.filter((c, i) => i !== active && !c.riding).map((c) => c.position),
      parked: cars.filter((car) => car !== driving), traffic: traffic.cars, board,
    });
  }

  /** 買い物中は時間を止め、着けた物が見えるよう正面から映す。 */
  function stepShopping(dt) {
    const { object } = characters[active];
    object.rotation.y = turnToward(object.rotation.y, Math.PI, dt * 8);
    view.yaw = turnToward(view.yaw, Math.PI, dt * 4);
    view.pitch = THREE.MathUtils.damp(view.pitch, 0.25, 5, dt);
    return { ...stepOnFoot(dt, {}), distance: 3.4 };
  }

  const step = (dt) => {
    const shopping = shopPanel.open;
    if (!shopping) {
      stepTraffic(dt);
      shop.update(dt);
      const turn = (held.turnLeft ? 1 : 0) - (held.turnRight ? 1 : 0);
      if (turn) {
        view.yaw += turn * TURN_SPEED * dt;
        view.sinceDrag = 0;
      }
    }
    const { focus, distance } = shopping ? stepShopping(dt) : driving ? stepDriving(dt) : stepOnFoot(dt);
    stepStrolling(dt);
    placeCamera(camera, view, focus, distance, dt);
    fadeOccluders(occluders, camera, view, dt);
    sun.target.position.set(focus.x, 0, focus.z);
    sun.position.set(focus.x + 7, 13, focus.z + 6);
    stepMission(shopping ? 0 : dt);
    showStatus();
  };

  let previous;
  renderer.setAnimationLoop((now) => {
    // タブを離れて戻ったときの大きな時間差で、壁を突き抜けないようにする
    const elapsed = (now - (previous ?? now)) / 1000;
    const dt = Math.min(0.05, elapsed);
    quality.frame(elapsed);
    previous = now;
    step(dt);
    // 走る車がカメラの目の前を通ると画面全体がふさがるので、その間だけ隠す
    for (const { object } of trafficViews) {
      object.visible = Math.hypot(object.position.x - camera.position.x, object.position.z - camera.position.z) > CAMERA_CLEARANCE;
    }
    // 買い物中は、お店の画面に隠れない場所へキャラを寄せる
    if (shopPanel.open) {
      const { left, top } = shopPanel.box;
      const below = left < innerWidth * 0.2;
      camera.setViewOffset(innerWidth, innerHeight,
        below ? 0 : (innerWidth - left) / 2, below ? (innerHeight - top) / 2 : 0, innerWidth, innerHeight);
    } else if (camera.view?.enabled) camera.clearViewOffset();
    renderer.render(scene, camera);
  });

  message.hidden = true;
  // 開発者ツールと自動テストから状態を確かめるための窓口
  window.game = {
    characters, cars, view, obstacles, traffic, board, shop, villagers, held, quality, camera, drawn: renderer.info.render,
    // 描画の速さに左右されずに検査できるよう、時間だけを進める
    advance(seconds) { for (let t = 0; t < seconds; t += 1 / 60) step(1 / 60); },
    get active() { return active; },
    get together() { return together; },
    get driving() { return cars.indexOf(driving); },
  };
}

start().catch((error) => {
  console.error(error);
  message.hidden = false;
  message.textContent = `起動できませんでした: ${error.message}`;
});
