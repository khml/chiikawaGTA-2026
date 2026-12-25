// 釣り。岸で行動ボタンを押すと竿を出し、浮きが沈んだらジャンプのボタンで引く。
import * as THREE from "three";
import { creatureOf, pickCreature } from "../creatures.ts";
import { Angling, fishingSpot } from "../fishing.ts";
import { nearestOnRiver } from "../river.ts";
import { bead, rod } from "../props/shapes.js";
import { place, Sculpture } from "../style.js";
import { creatureModel } from "./creature-model.js";

const SHOW_SECONDS = 1.8;
const TIP = { x: 0, y: 1.05, z: 0.75 };
const HAND = { x: 0, y: 0.45, z: 0.2 };
// 舟の上からは、舟の横の、川の真ん中の側へ浮きを出す
const BOAT_CAST = 2.2;

/** 竿、糸、浮き。浮きだけは、水の上の位置に置く。 */
function createTackle(scene) {
  const pole = new Sculpture();
  const grip = new THREE.Vector3(HAND.x, HAND.y, HAND.z);
  const reach = new THREE.Vector3(TIP.x, TIP.y, TIP.z).sub(grip);
  const turn = new THREE.Euler().setFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), reach.clone().normalize()));
  const middle = grip.clone().addScaledVector(reach, 0.5);
  pole.add(rod(0.012, 0.025, reach.length(), 5), "#c58f5e", middle.toArray(), { rotate: [turn.x, turn.y, turn.z] });
  const holder = new THREE.Group();
  place(pole.geometry(), holder);

  const float = new THREE.Group();
  const top = new Sculpture();
  top.add(bead, "#f0503c", [0, 0.07, 0], { scale: [0.09, 0.08, 0.09] });
  top.add(bead, "#fffaf0", [0, 0.01, 0], { scale: [0.09, 0.06, 0.09] });
  place(top.geometry(), float);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.21, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffffff" }));
  ring.position.y = 0.03;
  float.add(ring);

  const string = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineBasicMaterial({ color: "#ffffff" }));
  string.frustumCulled = false;
  scene.add(holder, float, string);
  const show = (on) => [holder, float, string].forEach((o) => (o.visible = on));
  show(false);

  return {
    float, ring, show,
    put(character, spot, toward = character.object.rotation.y) {
      holder.position.copy(character.position);
      holder.rotation.y = toward;
      float.position.set(spot.x, float.position.y, spot.z);
      holder.updateMatrixWorld();
      const tip = holder.localToWorld(new THREE.Vector3(TIP.x, TIP.y, TIP.z));
      string.geometry.setFromPoints([tip, float.position.clone().setY(float.position.y + 0.1)]);
    },
  };
}

export function create(town) {
  const tackle = createTackle(town.scene);
  const shown = [];
  let now = null;
  let time = 0;

  const book = () => town.features.get("field-guide");

  function stop() {
    now = null;
    tackle.show(false);
  }

  function start(spot, boat = null) {
    const who = town.leader;
    now = { spot, who, boat, from: who.position.clone(), angling: new Angling() };
    if (!boat) who.object.rotation.y = headingTo(spot.float);
    tackle.show(true);
    tackle.float.position.y = 0;
    placeTackle();
    town.listener.emit("splash", { at: spot.float });
    town.say("浮きが沈んだら「引く」だよ");
  }

  const headingTo = ({ x, z }) => Math.atan2(x - town.leader.position.x, z - town.leader.position.z);
  // 舟の上では向きを舟が決めるので、竿だけを浮きの方へ向ける
  const placeTackle = () => tackle.put(now.who, now.spot.float, now.boat ? headingTo(now.spot.float) : undefined);

  /** 止まった舟の横の水面。舟が流されるのに合わせて呼び直す。 */
  function besideBoat({ x, z, heading }) {
    const left = { x: Math.cos(heading), z: -Math.sin(heading) };
    const middle = nearestOnRiver({ x, z });
    const side = (middle.x - x) * left.x + (middle.z - z) * left.z >= 0 ? BOAT_CAST : -BOAT_CAST;
    return { place: "river", gap: 0, float: { x: x + left.x * side, z: z + left.z * side } };
  }

  function boatCast() {
    const boat = town.features.get("boat");
    if (!town.shop.owned.has("rod") || !boat?.still || town.features.get("river-play")?.playing) return null;
    if (town.board.active && !town.board.play?.fishing) return null;
    return { label: "釣りをする", use: (repeated) => !repeated && start(besideBoat(boat.boat), boat) };
  }

  function pull(repeated) {
    if (repeated || !now) return;
    const result = now.angling.pull();
    if (result === "early") town.say("まだだったみたい。もう少し待とう");
  }

  function catchFish() {
    const { guide } = book();
    const fish = pickCreature(now.spot.place, town.night, guide.found);
    const isNew = book().record(fish.id);
    const model = creatureModel(fish);
    model.scale.setScalar(1.6);
    town.scene.add(model);
    shown.push({ model, who: now.who, left: SHOW_SECONDS });
    town.listener.emit("pick");
    town.say(`「${creatureOf(fish.id).name}」が釣れた！${isNew ? " 図鑑に増えたよ" : " 逃がしてあげた"}`);
    town.board.play?.caught?.(now.who.position);
    stop();
  }

  const action = { label: "引く", use: pull };
  const busy = { label: "やめる", use: stop };

  return {
    id: "fishing",
    get busy() { return now && busy; },
    get action() { return now ? action : boatCast(); },
    get phase() { return now?.angling.phase ?? null; },
    target(at) {
      // 釣りの依頼の途中だけは、ほかの用事がなければ竿を出せる
      const busy = town.board.play?.fishing ? town.driving || town.concert || town.flight.flyer || town.features.busy : town.occupied;
      if (at.indoors || !town.shop.owned.has("rod") || busy) return null;
      const spot = fishingSpot(at, town.areas);
      return spot && { gap: spot.gap, label: "釣りをする", use: () => start(spot) };
    },
    step(dt, { indoors, paused }) {
      if (paused) return;
      time += dt;
      for (const item of [...shown]) {
        item.left -= dt;
        const { x, y, z } = item.who.position;
        item.model.position.set(x, y + 1.25 + 0.05 * Math.sin(time * 6), z);
        item.model.rotation.y = time * 3;
        if (item.left > 0) continue;
        town.scene.remove(item.model);
        shown.splice(shown.indexOf(item), 1);
      }
      if (!now) return;
      // 交代、ぶつかって飛ばされた、依頼が始まった、などで岸を離れたら竿をしまう
      const left = now.boat ? !now.boat.still : now.who.position.distanceTo(now.from) > 0.5;
      if (indoors || town.driving || (town.board.active && !town.board.play?.fishing) || town.leader !== now.who || left) return stop();
      if (now.boat) now.spot.float = besideBoat(now.boat.boat).float;
      const event = now.angling.update(dt);
      if (event === "bite") {
        town.listener.emit("splash", { at: now.spot.float });
        town.say("いまだ！「引く」");
      }
      if (event === "escaped") town.say("にげられちゃった。また待とう");
      if (event === "caught") return catchFish();
      const { phase } = now.angling;
      tackle.float.position.y = phase === "waiting" ? 0.015 * Math.sin(time * 3) : -0.09 + 0.03 * Math.sin(time * 25);
      tackle.ring.scale.setScalar(phase === "waiting" ? 1 + 0.15 * Math.sin(time * 3) : 1 + (time * 3) % 1.6);
      placeTackle();
    },
  };
}
