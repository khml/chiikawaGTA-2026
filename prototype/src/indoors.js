// 部屋への出入りと、部屋の中の時間の進め方。部屋は町とは別の scene にして、町の光と霧を受けないようにする。
import * as THREE from "three";
import { RUN_SPEED, WALK_SPEED } from "./character.js";
import { blocksView, plainRoom } from "./decor.js";
import { followDirection, followSlots } from "./follow.js";
import { inputDirection, square } from "./movement.js";
import { chooseOrder } from "./party.js";
import { applyPose, releasePose } from "./pose.js";
import { createFurniture } from "./props/furniture.js";
import { createPhotoFrames } from "./props/photo-frames.js";
import { buildRoom } from "./props/room.js";
import { unlitShade } from "./materials.js";
import { blockedReason, fitCamera, resolveInRoom } from "./room.js";
import { doorsOf, exitOf, HOME, outsideSpot, restingPose } from "./rooms.js";
import { RUN_TILT } from "./touch.js";

const DOOR_REACH = 1.1;
const ROOM_BOUNDS = [square(10)];
const STILL = 0.05;

/**
 * decorOf(id) はその部屋の飾り、photos() は丸いおうちの壁の写真。
 * obstacles() と bounds は、外へ出た人が町の物にめり込まないようにするため。roomFor(room) は、いま入る部屋の形（広げたおうち）。
 */
export function createIndoors({ areas, characters, camera, view, town, decorOf, photos, obstacles, bounds, roomFor = (room) => room }) {
  const doors = doorsOf(areas);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#e3efd9");
  const sun = new THREE.DirectionalLight("#fff6e6", 1);
  sun.position.set(3, 8, 5);
  scene.add(new THREE.HemisphereLight("#ffffff", "#fbf6ea", 2.35), sun);

  // 部屋の形は、初めて入るときに作る。町を歩いている間の準備と描く量を増やさない
  const built = new Map();
  function buildOnce(room) {
    if (!built.has(room)) {
      const group = new THREE.Group();
      const shape = buildRoom(room);
      group.add(shape.group);
      built.set(room, {
        group, shape, furniture: createFurniture(group),
        showPhotos: room.id === HOME.id ? createPhotoFrames(group, room.decorSpots) : () => {},
      });
    }
    return built.get(room);
  }

  const guests = new Set();
  let order;
  let current = null;
  let door;
  let shown;
  let outside;
  let placed = [];
  /** 呼ばれていないのに、自分の部屋で待っている持ち主。出るときは元の場所へ戻す。 */
  let host = null;
  let still = 0;
  let resting = null;
  let time = 0;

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

  function bringIn(character, spot, turn = Math.PI) {
    guests.add(character);
    scene.add(character.object);
    character.object.visible = true;
    character.position.set(spot.x, 0, spot.z);
    character.object.rotation.y = turn;
    character.speed = 0;
    character.following = false;
    character.setNight(0);
  }

  function nextSpot() {
    return current.standing.find((s) => [...guests].every((c) => Math.hypot(c.position.x - s.x, c.position.z - s.z) > 0.6))
      ?? current.standing[0];
  }

  function takeOut(character, position, turn) {
    town.add(character.object);
    character.position.copy(position);
    character.object.rotation.y = turn;
  }

  const ownerHere = () => {
    const owner = current.owner === null ? null : characters[current.owner];
    return guests.has(owner) ? owner : null;
  };

  const doorAt = ({ x, z }) => doors.find((d) => Math.hypot(x - d.x, z - d.z) < DOOR_REACH);
  const circle = ({ position }) => ({ x: position.x, z: position.z, r: 0.38 });

  /** 飾りを、記録のとおりに置き直す。写真のある壁には、かべの絵を重ねない。 */
  function decorate() {
    if (!current) return;
    const { shape, furniture, showPhotos } = shown;
    const decor = current.decorable ? decorOf(current.id) : plainRoom();
    const walls = current.id === HOME.id ? photos() : {};
    shape.decorate(decor);
    showPhotos(walls);
    placed = current.decorSpots.filter(({ id }) => decor.spots[id] && !walls[id]).map((spot) => ({ spot, id: decor.spots[spot.id] }));
    for (const id of furniture.pieces.keys()) furniture.place(id, placed.find((p) => p.id === id)?.spot);
  }

  return {
    scene,
    decorate,

    get active() { return current !== null; },
    /** 入っている部屋。外では null。 */
    get room() { return current; },
    get decorable() { return Boolean(current?.decorable); },
    spotAt: (id) => current.decorSpots.find((spot) => spot.id === id),
    nearDoor: (position) => !current && Boolean(doorAt(position)),
    doorLabel: (position) => doorAt(position)?.room.enterLabel,
    atExit({ x, z }) {
      if (!current) return false;
      const exit = exitOf(current);
      return Math.hypot(x - exit.x, z - exit.z) < DOOR_REACH;
    },

    /** nearDoor の前で呼ぶ。入れたら null、入れなければ理由を返す。 */
    enter(leader, together, board) {
      const found = doorAt(leader.position);
      const reason = blockedReason(board, found.room);
      if (reason) return reason;
      outside = { yaw: view.yaw, pitch: view.pitch };
      door = found;
      current = roomFor(found.room);
      shown = buildOnce(current);
      scene.add(shown.group);
      decorate();
      for (const [i, c] of (together ? [leader, ...characters.filter((c) => c !== leader)] : [leader]).entries()) {
        bringIn(c, current.standing[i]);
      }
      const owner = current.owner === null ? null : characters[current.owner];
      if (owner && !guests.has(owner)) {
        host = { character: owner, position: owner.position.clone(), turn: owner.object.rotation.y };
        bringIn(owner, current.rest, 0);
      }
      still = 0;
      view.yaw = 0;
      blink();
      return null;
    },

    /** 部屋にいる全員を扉の前へ出す。待っていた持ち主は、入る前の場所へ戻す。 */
    leave(leader) {
      guests.forEach(releasePose);
      resting = null;
      if (host && host.character !== leader) {
        takeOut(host.character, host.position, host.turn);
        guests.delete(host.character);
      }
      host = null;
      const group = [leader, ...[...guests].filter((c) => c !== leader)];
      const walls = obstacles();
      for (const [i, c] of group.entries()) {
        const { x, z } = outsideSpot(door, i, walls, bounds);
        takeOut(c, new THREE.Vector3(x, 0, z), door.face);
      }
      guests.clear();
      scene.remove(shown.group);
      current = null;
      Object.assign(view, outside, { target: null });
      blink();
    },

    /** 交代した相手や呼んだ仲間が外にいれば、部屋へ入れる。 */
    invite(members) {
      for (const c of members) if (!guests.has(c)) bringIn(c, nextSpot());
    },

    /** gaze は { x, z, share }。share の割合だけ、視線を操作中のキャラからその場所へ寄せる。 */
    step(dt, leader, together, input, gaze) {
      // 交代や呼びかけで一緒になった持ち主は、そのあと一緒に外へ出る
      if (host && (together || host.character === leader)) host = null;
      const running = input.run || (input.stick && Math.hypot(input.stick.x, input.stick.y) >= RUN_TILT);
      const present = [...guests];
      const followers = together ? present.filter((c) => c !== leader) : [];
      const walls = current.furniture;
      const slots = followSlots(leader, walls, ROOM_BOUNDS);
      if (together && followers.length === 3) order = chooseOrder(followers.map((f) => f.position), slots, order);
      for (const c of present) {
        const i = followers.indexOf(c);
        const { direction, speed } = c === leader
          ? { direction: inputDirection(input, view.yaw), speed: running ? RUN_SPEED : WALK_SPEED }
          : i < 0 ? { direction: { x: 0, z: 0 }, speed: 0 } : followDirection(c, slots[order?.[i] ?? i]);
        const crowd = c !== leader ? present.filter((o) => o !== c).map(circle) : host ? [circle(host.character)] : [];
        c.update(dt, direction, speed, [...walls, ...crowd], ROOM_BOUNDS);
        const p = resolveInRoom(c.position, current);
        c.position.x = p.x;
        c.position.z = p.z;
      }
      const owner = ownerHere();
      still = owner && owner.speed < STILL && owner.position.y === 0 ? still + dt : 0;
      const { x, y, z } = leader.position;
      const focus = { x, y: y * 0.5 + 0.75, z };
      const fitted = fitCamera(focus, view.yaw, view.pitch, view.distance, current);
      const flat = Math.cos(fitted.pitch) * fitted.distance;
      camera.position.set(x + Math.sin(view.yaw) * flat, focus.y + Math.sin(fitted.pitch) * fitted.distance,
        z + Math.cos(view.yaw) * flat);
      camera.lookAt(x + (gaze.x - x) * gaze.share, focus.y, z + (gaze.z - z) * gaze.share);
      for (const { spot, id } of placed) shown.furniture.pieces.get(id).visible = !blocksView(spot, id, camera.position, focus);
    },

    /**
     * 持ち主のくつろぐ姿。写真の構えより後に呼ぶ。先に呼ぶと、写らない持ち主の姿が構えの側に戻される。
     * posed は、写真の姿を付けている相手かどうか。
     */
    relax(dt, posed) {
      time += dt;
      const owner = ownerHere();
      if (!owner) return;
      const pose = posed(owner) ? null : restingPose(still, owner === host?.character);
      if (pose) applyPose(owner, pose, time);
      // 写真の側が付けた姿は、こちらで戻さない
      else if (resting === owner && !posed(owner)) releasePose(owner);
      resting = pose ? owner : null;
    },

    /** 昼と夜で変わるのは窓の外の色だけにする。 */
    setNight(amount) {
      shown.shape.setNight(amount);
      unlitShade.value.setRGB(1, 1, 1);
      characters.forEach((c) => c.setNight(0));
    },
  };
}
