// 仲間との付き合い。合図と返し、遊びへの誘い、仲間どうしの過ごし方、仲良し度の小さな変化を受け持つ。
import * as THREE from "three";
import { BOND_LEVELS, createBonds, GIFT_BY, GIFTS, GIFTS_FROM, GREETS_FROM } from "../bonds.ts";
import { CAST } from "../cast.js";
import { keepOutOf, makeClear } from "../clearing.ts";
import { openDrawer } from "../drawer.ts";
import { FRIEND_REPLIES, GESTURES, planReplies, postponeReply, stopsToReply } from "../gestures.ts";
import { Pastime } from "../party.ts";
import { GAMES } from "../playtime.ts";
import { applyPose, releasePose } from "../pose.js";
import { ball, rod } from "../props/shapes.js";
import { createBubble } from "../villager-view.js";
import { doorsOf } from "../rooms.ts";
import { openWater } from "../sea.ts";
import { createSheet, element } from "../sheet.js";
import { place, Sculpture } from "../style.js";
import { createPlayground } from "./match.js";

const FRIEND_REACH = 12;
const RESIDENT_REACH = 7;
const STILL = 0.15;
const GREET = { reach: 6, rest: 60 };
const GIFT = { reach: 3, first: 20, rest: 240 };
// 合図を何度も送るだけで、仲良し度が上がりきらないようにする
const GESTURE_REST = 60;

const GIFT_SHAPES = {
  flower(s) {
    s.add(rod(0.012, 0.012, 0.2, 5), "#5aa84a", [0, -0.08, 0]);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      s.add(ball, "#ffb3c8", [Math.cos(a) * 0.07, 0.04 + Math.sin(a) * 0.07, 0], { scale: [0.05, 0.05, 0.02] });
    }
    s.add(ball, "#ffd84d", [0, 0.04, 0.02], { scale: [0.04, 0.04, 0.03] });
  },
  acorn(s) {
    s.add(ball, "#c98f4e", [0, 0, 0], { scale: [0.07, 0.09, 0.07] });
    s.add(ball, "#7a5436", [0, 0.06, 0], { scale: [0.085, 0.045, 0.085] });
  },
  berry(s) {
    for (const [x, y] of [[-0.05, 0], [0.05, 0], [0, 0.07]]) s.add(ball, "#d6486a", [x, y, 0], { scale: [0.055, 0.055, 0.055] });
    s.add(ball, "#5aa84a", [0, 0.13, 0], { scale: [0.05, 0.015, 0.03] });
  },
};

function createGift(kind) {
  const s = new Sculpture();
  GIFT_SHAPES[kind](s);
  const group = new THREE.Group();
  place(s.geometry(), group);
  return group;
}

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const headingTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

export function create(town) {
  const names = CAST.map(({ name }) => name);
  const bonds = createBonds(openDrawer(town.storage, "bonds"), names);
  const doors = doorsOf(town.areas);
  // 住人と食事の場所は、世界の座標へ移す前の形で持たれている
  const areas = town.areas.map((area) => ({ ...area, residents: area.local.residents, meals: area.local.meals }));
  // 遠くの物まで比べると、遊び場を探すのに時間がかかる
  const clearNow = () => {
    const { x, z } = town.leader.position;
    return makeClear({
      world: town.world, keepOut: keepOutOf({ areas, doors, cars: town.cars }),
      obstacles: town.obstacles().filter((o) => Math.abs((o.x ?? o.minX) - x) < 36 && Math.abs((o.z ?? o.minZ) - z) < 36),
    });
  };
  let isClear = clearNow();
  let fresh = 0;
  const pastime = new Pastime();
  let pastimes = new Map();
  const sheet = createSheet({ id: "signals", title: "あいず" });
  const playground = createPlayground(town, {
    isClear: clearNow,
    onFinish: (friends) => friends.forEach((name) => bonds.add(name, 4)),
  });

  const bubbles = new Map();
  const bubbleOf = (c) => {
    if (!bubbles.has(c)) {
      const bubble = createBubble();
      bubble.sprite.position.y = CAST.find((o) => o.name === c.name).top + 0.05;
      c.object.add(bubble.sprite);
      bubbles.set(c, bubble);
    }
    return bubbles.get(c);
  };

  /** これからする、または、している短い動き。仲間は character、住人は villager と view。 */
  let acts = [];
  let time = 0;
  /** このコマで姿を付けた相手。付けていない相手の姿は、写真や食事のものなので戻さない。 */
  let posed = new Set();
  let own = null;
  const rested = new Map();
  let giftAt = GIFT.first;
  let gift = null;

  const friendsNear = (reach) => town.characters.filter((c) => c !== town.leader && c.object.visible && !c.riding
    && gap(c.position, town.leader.position) < reach);
  const actOf = (character) => acts.find((a) => a.character === character);

  function end(act) {
    if (act.character) bubbles.get(act.character)?.say(null);
    else if (act.villager.cheer === act.cheer) act.villager.cheer = null;
  }

  function cancel() {
    acts.forEach(end);
    acts = [];
    own = null;
  }

  function send(id) {
    const gesture = GESTURES.find((g) => g.id === id);
    const reason = town.driving ? "車を降りてから送ろう" : town.indoors.active ? "外に出てから送ろう"
      : town.concert ? "演奏が終わってから送ろう" : town.flight.flyer || town.leader.depth > 0 ? "足がつく所で送ろう"
        : town.occupied ? "いまの用事が済んでから送ろう" : null;
    if (reason) return town.say(reason);
    playground.stop("");
    cancel();
    own = { pose: gesture.pose, left: gesture.seconds, character: town.leader };
    const friends = friendsNear(FRIEND_REACH);
    const residents = town.near.flatMap((view) => view.people)
      .filter(({ state }) => !state.audience && !state.scared && !state.asleep && gap(state, town.leader.position) < RESIDENT_REACH)
      .slice(0, 4);
    for (const plan of planReplies(id, friends.map((c) => c.name), residents)) {
      const times = { pose: plan.pose, word: plan.word, hop: plan.hop, spin: plan.spin, at: time + plan.at, until: time + plan.at + plan.seconds };
      if (typeof plan.who === "string") acts.push({ ...times, character: friends.find((c) => c.name === plan.who) });
      else acts.push({ ...times, villager: plan.who.state, view: plan.who });
    }
    for (const c of friends) {
      if (time - (rested.get(c.name) ?? -Infinity) < GESTURE_REST) continue;
      rested.set(c.name, time);
      bonds.add(c.name, 1);
    }
    town.say(`${gesture.label}！`);
  }

  const greeted = new Map();
  /** 仲良しの仲間は、呼ぶ前に気づいて手をふる。もっと仲良しだと、ときどき小さな贈り物をくれる。 */
  function notice() {
    if (town.together || playground.active || town.indoors.active || town.occupied) return;
    for (const c of friendsNear(GREET.reach)) {
      if (actOf(c) || pastimes.has(c)) continue;
      const level = bonds.level(c.name);
      if (level >= GIFTS_FROM && time >= giftAt && !gift && gap(c.position, town.leader.position) < GIFT.reach) {
        giftAt = time + GIFT.rest;
        const kind = GIFT_BY[c.name];
        bonds.receive(kind);
        gift = { item: createGift(kind), left: 3.5 };
        gift.item.position.set(0, 0.55, 0.45);
        c.object.add(gift.item);
        acts.push({ character: c, pose: "cheer", word: "これあげる！", at: time, until: time + 3.5 });
        town.say(`${c.name}から${GIFTS[kind]}をもらったよ`);
      } else if (level >= GREETS_FROM && time - (greeted.get(c.name) ?? -Infinity) > GREET.rest) {
        greeted.set(c.name, time);
        const at = time + FRIEND_REPLIES[c.name].delay;
        acts.push({ character: c, pose: "wave", word: "おーい！", at, until: at + 2.2 });
      }
    }
  }

  function pose(character, name) {
    applyPose(character, name, time);
    posed.add(character);
  }

  function step(dt, { indoors, paused }) {
    if (paused) return;
    time += dt;
    fresh -= dt;
    // 物が壊れたり車が動いたりするので、ときどき作り直す
    if (fresh <= 0) {
      isClear = clearNow();
      fresh = 2;
    }
    const before = posed;
    posed = new Set();
    if (gift && (gift.left -= dt) <= 0) {
      gift.item.removeFromParent();
      gift = null;
    }
    const busy = indoors || town.driving || town.concert || town.flight.flyer || town.occupied;
    if (busy) cancel();
    playground.step(dt);
    stepPastime(dt, busy);
    notice();

    const leader = town.leader;
    if (own) {
      own.left -= dt;
      if (own.left <= 0 || own.character !== leader || leader.speed > STILL * 2 || leader.tumbling > 0) own = null;
      else if (leader.speed < STILL) {
        pose(leader, own.pose);
        if (own.pose === "cheer") leader.jump(2);
      }
    }
    for (const act of acts) {
      if (time < act.at) continue;
      if (!act.character) stepResident(act);
      else if (!postponeReply(act, { time, dt, moving: act.character.speed > STILL, others: acts.filter((o) => o !== act) })) stepFriend(act, dt);
    }
    acts = acts.filter((act) => {
      if (time < act.until) return true;
      end(act);
      return false;
    });
    for (const c of town.characters) {
      const move = playground.moveOf(c);
      if (move) {
        if (move.heading !== undefined && move.speed === 0) c.object.rotation.y = move.heading;
        if (move.pose && c.speed < STILL) pose(c, move.pose);
      }
      const way = pastimes.get(c);
      if (way?.pose && c.speed < STILL) pose(c, way.pose);
    }
    for (const c of before) if (!posed.has(c)) releasePose(c);
  }

  function stepFriend(act, dt) {
    const c = act.character;
    if (c === town.leader || c.speed > STILL || c.tumbling > 0 || c.swimming) return bubbleOf(c).say(null);
    const to = headingTo(c.position, town.leader.position);
    c.object.rotation.y = act.spin ? c.object.rotation.y + dt * 6 : to;
    pose(c, act.pose);
    if (act.hop) c.jump(2.4);
    bubbleOf(c).say(act.word);
  }

  function stepResident(act) {
    const { villager: v, view } = act;
    if (v.scared || v.dodging || v.audience) return;
    if (!act.cheer) {
      act.cheer = { text: act.word, hop: 0, left: act.until - time + 1 };
      v.cheer = act.cheer;
      if (!v.post) {
        // 立ち止まって相手を向く。終わると向きを返すので、先に返しておく
        v.way *= -1;
        Object.assign(v, { greeting: act.until - time, friend: town.leader.position });
      }
    }
    v.heading = headingTo(v, town.leader.position);
    pose(view.character, act.pose);
  }

  function stepPastime(dt, busy) {
    if (busy || town.together || playground.active) {
      pastime.stop();
      pastimes = new Map();
      return;
    }
    const free = town.characters.filter((c) => c !== town.leader && !c.riding && c.object.visible && !c.swimming && !actOf(c));
    // 仲間が動き出すときにしか使わないので、そのときだけ集める
    let walls = null;
    pastimes = pastime.update(dt, free.map((c) => ({ id: c, x: c.position.x, z: c.position.z })), {
      isClear, canWalk: (from, to) => town.world.canWalk(from, to, (walls ??= openWater(town.obstacles(), "wade"))),
    });
  }

  const button = (text, parent, action) => {
    const item = element("button", text, parent, { type: "button" });
    item.addEventListener("click", () => {
      sheet.hide();
      action();
    });
    return item;
  };
  const group = (title, columns) => {
    element("p", title, sheet.body);
    const box = element("div", "", sheet.body);
    box.style.cssText = `display:grid;grid-template-columns:${columns};gap:6px`;
    return box;
  };

  function open() {
    sheet.body.replaceChildren();
    const signs = group("あいずを送る", "1fr 1fr");
    for (const g of GESTURES) button(g.label, signs, () => send(g.id)).dataset.gesture = g.id;
    const games = group("あそびにさそう", "1fr");
    if (playground.active) button("あそびをやめる", games, () => playground.stop("あそびはおしまい。楽しかったね")).dataset.game = "stop";
    else for (const g of GAMES) button(g.title, games, () => playground.start(g.id)).dataset.game = g.id;
    element("p", "なかよし", sheet.body);
    const list = element("ul", "", sheet.body);
    for (const name of names.filter((n) => n !== town.leader.name)) {
      const level = bonds.level(name);
      element("li", `${name}　${"♥".repeat(level + 1)} ${BOND_LEVELS[level].name}`, list);
    }
    const got = Object.entries(bonds.gifts).filter(([, n]) => n).map(([kind, n]) => `${GIFTS[kind]}${n}こ`);
    if (got.length) element("small", `もらった物：${got.join("、")}`, sheet.body);
    sheet.show();
  }
  town.addMenu("あいず", open);

  return {
    id: "friends",
    bonds,
    send,
    play: playground.start,
    get playing() { return playground.match; },
    get acts() { return acts; },
    get pastimes() { return pastimes; },
    isClear: (p) => isClear(p),
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: () => sheet.hide(),
    /** PCには「☰」が無いので、呼んでいない仲間に向き合うと、行動ボタンから開ける。 */
    target({ x, z, indoors }) {
      if (indoors || town.together || playground.active) return null;
      const facing = town.leader.object.rotation.y;
      const friend = friendsNear(1.7).find((c) => {
        const d = gap(c.position, { x, z });
        return (Math.sin(facing) * (c.position.x - x) + Math.cos(facing) * (c.position.z - z)) / d > 0.8;
      });
      return friend ? { gap: gap(friend.position, { x, z }) + 0.8, label: "あいず・あそび", use: open } : null;
    },
    mayRest: (p) => isClear(p),
    drive(character) {
      const move = playground.moveOf(character);
      if (move) return move;
      const act = actOf(character);
      // 道の上では、なるべく止まらず、ふだんどおり歩いて、空いた所へ出てから返す
      if (act && stopsToReply(act, time, isClear(character.position))) return { direction: { x: 0, z: 0 } };
      return pastimes.get(character) ?? null;
    },
    step,
  };
}
