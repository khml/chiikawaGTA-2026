// 仲間との遊びを、町で進める。動きと勝ち負けは playtime.ts、遊び場は clearing.ts が決める。
import * as THREE from "three";
import { findField, pointIn } from "../clearing.ts";
import { createMatch, GAMES, playRefusal } from "../playtime.ts";
import { rod } from "../props/shapes.js";
import { element } from "../sheet.js";
import { place, Sculpture } from "../style.js";
import { isTouchMode } from "../touch.js";
import { groundAt } from "../terrain.ts";

// 遊び場からこれだけ離れたら、おしまいにする
const LEAVE = 7;

function createFlag(color) {
  const s = new Sculpture();
  s.add(rod(0.03, 0.03, 1.1, 6), "#8a6242", [0, 0.55, 0]);
  s.add(new THREE.BoxGeometry(0.4, 0.26, 0.03), color, [0.21, 0.95, 0]);
  const group = new THREE.Group();
  place(s.geometry(), group);
  return group;
}

/** 遊び場の端に立てる旗。手前の端は青、奥の端は赤。 */
function createFlags(scene, field) {
  const flags = [-1, 1].flatMap((end) => [-1, 1].map((side) => {
    const flag = createFlag(end < 0 ? "#5d9fd0" : "#f0708a");
    const p = pointIn(field, (end * field.length) / 2, side * field.half);
    flag.position.set(p.x, groundAt(p.x, p.z), p.z);
    scene.add(flag);
    return flag;
  }));
  return () => flags.forEach((flag) => flag.removeFromParent());
}

/** onFinish は、時間いっぱい遊べたときに、遊んだ仲間の名前を受け取る。 */
export function createPlayground(town, { isClear, onFinish }) {
  const status = element("div", "", document.body, { id: "play-status", className: "panel", hidden: true });
  let now = null;

  const refusal = () => playRefusal({
    driving: town.driving, indoors: town.indoors.active, concert: town.concert, mission: town.board.active,
    flying: town.flight.flyer, wet: town.leader.depth > 0, busy: town.occupied,
  });

  function start(id) {
    // 遊び場は地上なので、上から始めると仲間だけが引き戻される
    const reason = ["tower", "treehouse"].some((id) => town.features.get(id)?.aloft) ? "高い所を降りてから遊ぼう" : refusal();
    if (reason) return town.say(reason);
    const leader = town.leader;
    const shapes = GAMES.find((g) => g.id === id).shapes;
    const field = findField(isClear(), leader.position, shapes, leader.object.rotation.y);
    if (!field) return town.say("ここはせまいね。ひろい所で遊ぼう");
    const gathered = town.together;
    if (gathered) town.toggleTogether();
    const friends = town.characters.filter((c) => c !== leader);
    const match = createMatch(id, { field, friends: friends.map((c) => c.name) });
    const put = (c, { x, z }) => {
      c.position.set(x, groundAt(x, z), z);
      c.object.rotation.y = Math.atan2(field.x - x, field.z - z);
      c.object.visible = true;
    };
    put(leader, match.setup.player);
    friends.forEach((c, i) => put(c, match.setup.friends[i]));
    // 遊び場の奥が見える向きに、カメラを置く
    Object.assign(town.view, { yaw: Math.atan2(-field.dir.x, -field.dir.z), target: null });
    now = { match, field, leader, friends, gathered, moves: [], removeFlags: createFlags(town.scene, field) };
    town.say(match.intro);
  }

  /**
   * message が null なら、ほかの用事が始まったものとして、呼んでいた仲間も集め直さない。部屋へ呼び込むなど、その用事に割り込むため。
   * 空の文字は、何も言わずに遊ぶ前の状態へ戻す。
   */
  function stop(message) {
    if (!now) return;
    const { gathered, removeFlags } = now;
    now = null;
    removeFlags();
    status.hidden = true;
    if (message !== null && gathered && !town.together) town.toggleTogether();
    if (message) town.say(message);
  }

  return {
    start,
    stop,
    get active() { return now !== null; },
    get match() { return now; },
    moveOf: (character) => now?.moves[now.friends.indexOf(character)],
    step(dt) {
      if (!now) return;
      const { match, field, leader, friends } = now;
      const interrupted = town.leader !== leader || town.together || town.driving || town.indoors.active || town.board.active
        || town.concert || town.flight.flyer || town.occupied || leader.depth > 0;
      if (interrupted || Math.hypot(leader.position.x - field.x, leader.position.z - field.z) > field.length / 2 + LEAVE) {
        return stop(interrupted ? null : "遠くまで来たので、遊びはおしまい");
      }
      const out = match.update(dt, leader.position, friends.map((c) => c.position));
      now.moves = out.moves;
      if (out.playerTo) leader.position.set(out.playerTo.x, groundAt(out.playerTo.x, out.playerTo.z), out.playerTo.z);
      out.places?.forEach((p, i) => p && friends[i].position.set(p.x, groundAt(p.x, p.z), p.z));
      if (out.say) town.say(out.say);
      const text = `${match.game.title} 残り${Math.ceil(out.left)}秒 ${out.status}${isTouchMode() ? "" : "（Fでやめる）"}`;
      if (status.textContent !== text) status.textContent = text;
      status.hidden = false;
      if (out.done) {
        const names = friends.map((c) => c.name);
        stop(out.ending);
        onFinish(names);
      }
    },
  };
}
