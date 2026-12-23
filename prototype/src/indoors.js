// 丸いおうちへの出入りと、部屋の中の時間の進め方。部屋は町とは別の scene にして、町の光と霧を受けないようにする。
import * as THREE from "three";
import { RUN_SPEED, WALK_SPEED } from "./character.js";
import { blocksView, SPOTS } from "./decor.js";
import { followDirection, followSlots } from "./follow.js";
import { inputDirection, square } from "./movement.js";
import { chooseOrder } from "./party.js";
import { createFurniture } from "./props/furniture.js";
import { createPhotoFrames } from "./props/photo-frames.js";
import { buildRoom } from "./props/room.js";
import { blockedReason, fitCamera, resolveInRoom, ROOM_DOOR, ROOM_FURNITURE, ROOM_SPOTS } from "./room.js";
import { unlitShade } from "./materials.js";
import { RUN_TILT } from "./touch.js";

const DOOR_REACH = 1.1;
const ROOM_BOUNDS = [square(10)];

/** 町にある丸いおうちの扉の前。位置はエリアの情報から読み、決め打ちしない。 */
function doorOf(areas) {
  for (const { center, local } of areas) {
    const home = local.landmarks.find(({ kind }) => kind === "home");
    if (!home) continue;
    const face = home.face ?? 0;
    return {
      x: center.x + home.x + Math.sin(face) * (home.r + 0.6),
      z: center.z + home.z + Math.cos(face) * (home.r + 0.6),
      face,
    };
  }
  return null;
}

export function createIndoors({ areas, characters, camera, view, town }) {
  const door = doorOf(areas);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#e3efd9");
  const sun = new THREE.DirectionalLight("#fff6e6", 1);
  sun.position.set(3, 8, 5);
  scene.add(new THREE.HemisphereLight("#ffffff", "#fbf6ea", 2.35), sun);
  const room = buildRoom();
  scene.add(room.group);
  const furniture = createFurniture(scene);
  const showPhotos = createPhotoFrames(scene);
  let placed = [];

  const guests = new Set();
  let order;
  let inside = false;
  let outside;

  const curtain = document.createElement("div");
  curtain.style.cssText = "position:fixed;inset:0;background:#2b211c;opacity:0;pointer-events:none;z-index:5";
  document.body.append(curtain);
  /** 場面が切り替わる瞬間を見せないための、短い暗転。 */
  function blink() {
    curtain.style.transition = "none";
    curtain.style.opacity = "1";
    curtain.getBoundingClientRect();
    curtain.style.transition = "opacity .4s";
    curtain.style.opacity = "0";
  }

  function bringIn(character, spot) {
    guests.add(character);
    scene.add(character.object);
    character.object.visible = true;
    character.position.set(spot.x, 0, spot.z);
    character.object.rotation.y = Math.PI;
    character.speed = 0;
    character.following = false;
    character.setNight(0);
  }

  function nextSpot() {
    return ROOM_SPOTS.find((s) => [...guests].every((c) => Math.hypot(c.position.x - s.x, c.position.z - s.z) > 0.6))
      ?? ROOM_SPOTS[0];
  }

  return {
    scene,

    /** 飾りを、記録のとおりに置き直す。写真のある壁には、かべの絵を重ねない。 */
    decorate(decor, photos) {
      room.decorate(decor);
      showPhotos(photos);
      placed = SPOTS.filter(({ id }) => decor.spots[id] && !photos[id]).map((spot) => ({ spot, id: decor.spots[spot.id] }));
      for (const id of furniture.pieces.keys()) furniture.place(id, placed.find((p) => p.id === id)?.spot);
    },

    get active() { return inside; },
    nearDoor: ({ x, z }) => !inside && door !== null && Math.hypot(x - door.x, z - door.z) < DOOR_REACH,
    atExit: ({ x, z }) => inside && Math.hypot(x - ROOM_DOOR.x, z - ROOM_DOOR.z) < DOOR_REACH,

    /** 入れたら null、入れなければ理由を返す。 */
    enter(leader, together, board) {
      const reason = blockedReason(board);
      if (reason) return reason;
      outside = { yaw: view.yaw, pitch: view.pitch };
      inside = true;
      for (const [i, c] of (together ? [leader, ...characters.filter((c) => c !== leader)] : [leader]).entries()) {
        bringIn(c, ROOM_SPOTS[i]);
      }
      view.yaw = 0;
      blink();
      return null;
    },

    /** 部屋にいる全員を扉の前へ出す。 */
    leave(leader) {
      const group = [leader, ...[...guests].filter((c) => c !== leader)];
      for (const [i, c] of group.entries()) {
        town.add(c.object);
        const side = i ? (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.8 : 0;
        c.position.set(door.x + Math.cos(door.face) * side, 0, door.z - Math.sin(door.face) * side);
        c.object.rotation.y = door.face;
      }
      guests.clear();
      inside = false;
      Object.assign(view, outside, { target: null });
      blink();
    },

    /** 交代した相手や呼んだ仲間が外にいれば、部屋へ入れる。 */
    invite(members) {
      for (const c of members) if (!guests.has(c)) bringIn(c, nextSpot());
    },

    /** gaze は { x, z, share }。share の割合だけ、視線を操作中のキャラからその場所へ寄せる。 */
    step(dt, leader, together, input, gaze) {
      const running = input.run || (input.stick && Math.hypot(input.stick.x, input.stick.y) >= RUN_TILT);
      const present = [...guests];
      const followers = together ? present.filter((c) => c !== leader) : [];
      const circle = ({ position }) => ({ x: position.x, z: position.z, r: 0.38 });
      const slots = followSlots(leader, ROOM_FURNITURE, ROOM_BOUNDS);
      if (together && followers.length === 3) order = chooseOrder(followers.map((f) => f.position), slots, order);
      for (const c of present) {
        const i = followers.indexOf(c);
        const { direction, speed } = c === leader
          ? { direction: inputDirection(input, view.yaw), speed: running ? RUN_SPEED : WALK_SPEED }
          : i < 0 ? { direction: { x: 0, z: 0 }, speed: 0 } : followDirection(c, slots[order?.[i] ?? i]);
        const crowd = c === leader ? [] : present.filter((o) => o !== c).map(circle);
        c.update(dt, direction, speed, [...ROOM_FURNITURE, ...crowd], ROOM_BOUNDS);
        const p = resolveInRoom(c.position);
        c.position.x = p.x;
        c.position.z = p.z;
      }
      const { x, y, z } = leader.position;
      const focus = { x, y: y * 0.5 + 0.75, z };
      const fitted = fitCamera(focus, view.yaw, view.pitch, view.distance);
      const flat = Math.cos(fitted.pitch) * fitted.distance;
      camera.position.set(x + Math.sin(view.yaw) * flat, focus.y + Math.sin(fitted.pitch) * fitted.distance,
        z + Math.cos(view.yaw) * flat);
      camera.lookAt(x + (gaze.x - x) * gaze.share, focus.y, z + (gaze.z - z) * gaze.share);
      for (const { spot, id } of placed) furniture.pieces.get(id).visible = !blocksView(spot, id, camera.position, focus);
    },

    /** 昼と夜で変わるのは窓の外の色だけにする。 */
    setNight(amount) {
      room.setNight(amount);
      unlitShade.value.setRGB(1, 1, 1);
      characters.forEach((c) => c.setNight(0));
    },
  };
}
