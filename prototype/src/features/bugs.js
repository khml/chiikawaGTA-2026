// 虫とり。網を持っていると草木のそばに虫が現れ、近くにいる間だけジャンプのボタンが「網をふる」になる。
import { groundAt } from "../terrain.ts";
import * as THREE from "three";
import { Bugs } from "../bug-catching.ts";
import { WALK_SPEED } from "../character.js";
import { creatureOf } from "../creatures.ts";
import { rod } from "../props/shapes.js";
import { place, Sculpture } from "../style.js";
import { creatureModel } from "./creature-model.js";

const SWING_SECONDS = 0.45;
const FLYING = new Set(["butterfly", "dragonfly", "firefly"]);

function createNet(scene) {
  const s = new Sculpture();
  s.add(rod(0.015, 0.015, 0.7, 5), "#c58f5e", [0, 0.35, 0]);
  s.add(new THREE.TorusGeometry(0.17, 0.014, 4, 14), "#7fa6cf", [0, 0.87, 0]);
  s.add(new THREE.ConeGeometry(0.16, 0.24, 8, 1, true), "#fffaf0", [0, 0.87, -0.11], { rotate: [-Math.PI / 2, 0, 0] });
  const swing = new THREE.Group();
  place(s.geometry(), swing);
  swing.position.set(0.36, 0.25, 0.12);
  const holder = new THREE.Group();
  holder.add(swing);
  holder.visible = false;
  scene.add(holder);
  return { holder, swing };
}

export function create(town) {
  const bugs = new Bugs();
  const views = new Map();
  const net = createNet(town.scene);
  // とまっている場所が見つけやすいよう、足元に輪を置く
  const ringShape = new THREE.RingGeometry(0.2, 0.26, 20).rotateX(-Math.PI / 2);
  const ringLook = new THREE.MeshBasicMaterial({ color: "#fff3a0" });
  let swinging = 0;
  let near = null;
  let time = 0;

  function viewOf(bug) {
    let view = views.get(bug);
    if (view) return view;
    const creature = creatureOf(bug.id);
    const group = new THREE.Group();
    const model = creatureModel(creature);
    model.scale.setScalar(1.3);
    const ring = new THREE.Mesh(ringShape, ringLook);
    ring.position.y = 0.04;
    group.add(model, ring);
    town.scene.add(group);
    view = { group, model, ring, height: FLYING.has(creature.look.shape) ? 0.7 : 0.22 };
    views.set(bug, view);
    return view;
  }

  function show() {
    for (const [bug, view] of views) {
      if (bugs.bugs.includes(bug)) continue;
      town.scene.remove(view.group);
      views.delete(bug);
    }
    bugs.bugs.forEach((bug, i) => {
      const { group, model, ring, height } = viewOf(bug);
      const fled = bug.fled !== null;
      group.position.set(bug.x, groundAt(bug.x, bug.z), bug.z);
      model.position.set(0.08 * Math.sin(time * 1.7 + i * 2), height + 0.06 * Math.sin(time * 4 + i) + (fled ? bug.fled * 1.4 : 0), 0.08 * Math.cos(time * 1.3 + i));
      model.rotation.y = fled ? bug.heading : Math.sin(time * 0.7 + i * 3) * 2;
      ring.visible = !fled;
    });
  }

  function swing(repeated) {
    if (repeated || swinging > 0 || !near) return;
    const book = town.features.get("field-guide");
    const { name } = creatureOf(near.id);
    const isNew = book.record(near.id);
    bugs.remove(near);
    near = null;
    swinging = SWING_SECONDS;
    town.listener.emit("pick");
    town.say(`「${name}」をつかまえた！${isNew ? " 図鑑に増えたよ" : " 逃がしてあげた"}`);
  }

  const action = { label: "網をふる", use: swing };

  return {
    id: "bugs",
    list: bugs.bugs,
    get action() { return near && !town.indoors.active && !town.occupied ? action : null; },
    step(dt, { indoors, paused }) {
      if (paused) return;
      time += dt;
      swinging -= dt;
      const has = town.shop.owned.has("net");
      if (!has || indoors) {
        near = null;
        net.holder.visible = false;
        if (!has) bugs.clear();
        for (const view of views.values()) view.group.visible = false;
        return;
      }
      const who = town.leader;
      const { x, z } = who.position;
      const onFoot = !town.driving && !town.flight.flyer;
      const event = bugs.update(dt, {
        area: town.here, night: town.night, player: { x, z }, movers: town.movers(),
        running: onFoot && who.speed > WALK_SPEED * town.shop.effect.speed * 1.2,
        found: town.features.get("field-guide").guide.found,
      });
      if (event === "fled") town.say("虫が逃げちゃった。そっと歩こう");
      near = onFoot ? bugs.inReach({ x, z }) : null;
      for (const view of views.values()) view.group.visible = true;
      show();

      net.holder.visible = onFoot && (Boolean(near) || swinging > 0);
      net.holder.position.copy(who.position);
      net.holder.rotation.y = who.object.rotation.y;
      net.swing.rotation.x = swinging > 0 ? 0.55 + 1.2 * Math.sin((1 - swinging / SWING_SECONDS) * Math.PI) : 0.55;
    },
  };
}
