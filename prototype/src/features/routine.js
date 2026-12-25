// 役割のある住人を、時計に合わせて動かす。呼び鈴、依頼の光の移動、掲示板の「いまの居場所」も受け持つ。
// 予定と歩き方は routine.ts、道すじは walk-path.ts が決める。
import { createStoryThing } from "../props/story-things.js";
import { Routine, settle, slotAt, SLOTS, Stroll, WALK_SPEED, walkVia } from "../routine.ts";
import { openDrawer } from "../drawer.ts";
import { element } from "../sheet.js";
import { asks, KEYS, OWNERS, SHOP, STEPS, TALK_SPOTS } from "../stories.ts";
import { createBubble } from "../villager-view.js";
import { RESIDENT_VOICES } from "../voices.ts";
import { TALK_DISTANCE } from "../villagers.ts";
import { createWalkGrid } from "../walk-path.ts";

// これより遠い住人は、道のりの計算だけで時計に合わせる
const SEEN = 35;
const AWAKE_SECONDS = 40;
const AWAKE_REACH = 6;
const BELL_REACH = 1.8;
const SIGN_AHEAD = 1.2;
const LIGHT_ASIDE = 1.5;
// 別のエリアへ移すのは、これより遠いか、描いていないとき
const OUT_OF_SIGHT = 45;

const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function create(town) {
  const found = town.views.flatMap((view) => view.people
    .filter(({ state }) => state.post)
    .map((person) => ({ area: view.area, view, person, v: person.state, who: person.state.who })));
  const routine = new Routine(found.flatMap(({ area }) => (area.local.residents ?? []).map((post) => ({ ...post, area: area.id }))));
  const viewOf = (id) => town.views.find(({ area }) => area.id === id);
  const grids = new Map();
  // 走っているバスも入るので、道すじを作る時によって、よける所が変わらないよう、始めの場所を使う
  let solids = town.features.solids;
  const gridOf = (area) => {
    if (!grids.has(area)) {
      const { x, z } = area.center;
      const added = solids.map((o) => ({ ...o, x: o.x - x, z: o.z - z }));
      const { local } = area;
      grids.set(area, createWalkGrid({ ...local, center: { x: 0, z: 0 }, obstacles: [...local.obstacles, ...added] }));
    }
    return grids.get(area);
  };
  const me = () => (town.driving ? town.driving.state : town.leader.position);
  const toWorld = ({ center }, p) => ({ x: p.x + center.x, z: p.z + center.z });
  const visible = (stop) => {
    const view = viewOf(stop.area);
    return !town.indoors.active && town.near.includes(view) && gap(me(), toWorld(view.area, stop)) < OUT_OF_SIGHT;
  };

  const drawer = openDrawer(town.storage, "routine");
  const saved = drawer.read()?.noons;
  // 探検の地区と店番は、昼を迎えた回数で順に替える。時計は開き直すと朝へ戻るので、回数だけを残す
  let noons = Number.isInteger(saved) && saved >= 0 ? saved : 0;
  let slot = slotAt(town.clock.time);
  const stories = () => town.features.get("stories")?.stories;
  const keeper = () => (stories()?.told(SHOP) && ["evening", "night"].includes(slotAt(town.clock.time)) ? OWNERS[noons % OWNERS.length] : null);

  const residents = found.filter(({ who }) => routine.posts.has(who)).map((resident) => {
    const bell = createStoryThing("bell");
    const bubble = createBubble();
    bubble.sprite.position.y = 1.25;
    bell.add(bubble.sprite);
    bell.visible = false;
    town.scene.add(bell);
    // 依頼の光を住人に付けて動かすので、ほかの依頼と同じ物を動かさないよう写しておく
    const missions = town.boards.flatMap((board) => board.offers.get(resident.who)?.list ?? []);
    for (const mission of missions) {
      mission.post = { ...mission.start };
      mission.start = { ...mission.start };
    }
    const finder = walkVia((from, to, area) => gridOf(viewOf(area).area).find(from, to));
    const stroll = new Stroll(routine, resident.who, finder);
    stroll.mayMove = (from, to) => to.opens || (!visible(from) && !visible(to));
    const call = createStoryThing("bell");
    call.visible = false;
    town.scene.add(call);
    return { ...resident, home: resident.area, stroll, missions, bell, call, bubble, called: false, awake: 0, sign: null, signKey: "" };
  });
  if (stories()) settle(routine, { told: (who) => stories().told(who) === STEPS[who].length, keeper }, () => noons);
  const residentOf = (who) => residents.find((r) => r.who === who);

  /** 話を進めるために、利用者が訪ねに行く相手。 */
  function expected(who) {
    const told = stories();
    return Boolean(told) && KEYS.some((owner) => {
      const step = told.step(owner);
      // 時間の決まった聞き込みは、その時間の持ち場へ行けるように引き止めない
      return (step?.type === "talk" && step.to === who) || (!step?.when && asks(step, who) && !told.progress(owner).got.includes(who));
    });
  }

  /** 依頼の相手、呼び戻した相手、話の相手として待っている。 */
  const held = ({ who, called }) => called || (town.board.active && town.board.mission.from === who) || expected(who);

  const atPost = ({ stroll }) => stroll.stop.post && stroll.arrived;
  const gone = (r) => r.stroll.stop.area !== r.home.id;

  /** 住人の姿と当たり判定を、いまいるエリアの組へ移す。遠いエリアの組は動かないため。 */
  function move(r) {
    const to = viewOf(r.stroll.stop.area);
    const from = r.view;
    if (to === from) return;
    from.people.splice(from.people.indexOf(r.person), 1);
    from.villagers.list.splice(from.villagers.list.indexOf(r.v), 1);
    to.people.push(r.person);
    to.villagers.list.push(r.v);
    to.movers.add(r.person.object);
    r.view = to;
    r.area = to.area;
    r.signKey = "";
  }
  // 話を伝えに行く相手は、夜でも起きて待っている
  const asleep = (r) => Boolean(r.stroll.stop.sleep) && r.stroll.arrived && r.awake <= 0 && !expected(r.who);

  /** 「おはなし」を聞く場所。持ち場にいる間は決まった立て札なので null。 */
  function signFor(r) {
    if (atPost(r)) return null;
    const { stroll, area } = r;
    if (!stroll.arrived) return toWorld(area, stroll.point);
    if (r.signKey !== stroll.stop.key) {
      const { x, z, face } = stroll.stop;
      const around = [0, 1, -1, 2, -2, 3].map((k) => face + (k * Math.PI) / 3)
        .map((a) => ({ x: x + Math.sin(a) * SIGN_AHEAD, z: z + Math.cos(a) * SIGN_AHEAD }));
      r.sign = toWorld(area, around.find((p) => gridOf(area).free(p)) ?? around[0]);
      r.signKey = stroll.stop.key;
    }
    return r.sign;
  }

  /** 依頼の光を立てる所。住人に重ねると姿が光に隠れるので、横に置く。 */
  function besides(r) {
    const { point, heading } = r.stroll;
    const [spot, other] = [1, -1].map((side) => ({
      x: point.x + Math.cos(heading) * LIGHT_ASIDE * side, z: point.z - Math.sin(heading) * LIGHT_ASIDE * side,
    }));
    return toWorld(r.area, gridOf(r.area).free(spot) ? spot : other);
  }

  function apply(r) {
    move(r);
    const { stroll, v, bell, bubble, area } = r;
    const { stop, arrived } = stroll;
    const walking = !arrived;
    Object.assign(v, toWorld(area, stroll.point), {
      strolling: walking, asleep: asleep(r), lift: stroll.lift, pace: WALK_SPEED,
      reach: arrived ? stop.reach : Math.max(TALK_DISTANCE, 1.7), hop: arrived ? stop.hop : undefined,
      pose: arrived ? stop.pose : undefined, doingLine: arrived && !stop.post ? stop.line : undefined,
    });
    v.post.face = stroll.heading;
    // 道のりだけで移した住人は、向きもそこで合わせる
    if (!town.near.includes(r.view)) v.heading = stroll.heading;

    bell.visible = v.asleep;
    bubble.say(v.asleep && gap(me(), v) < 12 ? "ぐっすり…" : null);
    if (v.asleep) bell.position.set(v.x + Math.cos(stop.face) * 0.7, 0, v.z - Math.sin(stop.face) * 0.7);

    // 別のエリアにいる間は、依頼の光は持ち場に残し、そこで呼び戻せるようにする
    const away = !atPost(r) && !gone(r);
    const light = away && besides(r);
    r.call.visible = gone(r);
    if (r.call.visible) r.call.position.set(TALK_SPOTS[r.who].x + r.home.center.x, 0, TALK_SPOTS[r.who].z + r.home.center.z);
    for (const mission of r.missions) {
      mission.away = away;
      const { x, z } = light || mission.post;
      Object.assign(mission.start, { x, z });
    }
  }

  /** 出かけている住人を持ち場へ呼ぶ。そのエリアを出るまで待っていてくれる。 */
  function summon(r) {
    r.called = true;
    r.stroll.stay(routine.homeStop(r.who));
    apply(r);
    r.v.heading = r.stroll.stop.face;
    r.person.update(0, false);
    r.v.cheer = { text: "呼んだ？ 戻ったよ", left: 3 };
    town.say(`${RESIDENT_VOICES[r.who].name}が戻ってきてくれたよ`);
  }

  function ring(r) {
    r.awake = AWAKE_SECONDS;
    r.v.cheer = { text: "ふわぁ…どうしたの？", left: 3 };
    apply(r);
    town.say("ちりんちりん。出てきてくれたよ");
  }

  for (const r of residents) {
    r.stroll.place(town.clock.time);
    apply(r);
    r.v.heading = r.stroll.heading;
  }
  // 次に出かけるときに使う。そのときにまとめて作ると、遊んでいる画面が止まる
  town.later.add((function* () {
    for (const area of new Set(residents.map(({ home }) => home))) {
      gridOf(area);
      yield;
    }
  })());

  let graced = false;
  function step(dt, { paused }) {
    if (town.cooking) {
      // お手伝いの間は町の時間が止まるので、料理番はすぐお店へ戻す
      const cook = residentOf("cook");
      const home = cook && routine.homeStop("cook");
      if (home && !atPost(cook)) {
        cook.stroll.stay(home);
        apply(cook);
        cook.v.heading = home.face;
        cook.person.update(0, false);
      }
      return;
    }
    if (paused) return;
    const now = slotAt(town.clock.time);
    if (now !== slot && now === "day") drawer.write({ noons: ++noons });
    slot = now;
    for (const r of residents) {
      const { v, view } = r;
      const away = gap(me(), v);
      if (r.called && town.here.id !== r.home.id) r.called = false;
      if (r.awake > 0) r.awake = away < AWAKE_REACH ? AWAKE_SECONDS : r.awake - dt;
      r.stroll.update(dt, town.clock.time, {
        seen: !town.indoors.active && town.near.includes(view) && away < SEEN,
        held: held(r),
        waiting: v.talking || Boolean(v.cheer),
      });
      apply(r);
    }
    const waiting = town.board.active && town.board.grace > 0;
    if (waiting && !graced) town.say("いつもの場所に着くまで、時間は減らないよ");
    graced = waiting;
  }

  /** いまの居場所と、していること。 */
  function stateOf(who) {
    const r = residentOf(who);
    if (!r) return null;
    const walking = !r.stroll.arrived;
    const sleeping = asleep(r);
    const doing = walking ? "移動中" : sleeping ? "ねむっている・呼び鈴で会える" : r.stroll.stop.doing;
    return { x: r.v.x, z: r.v.z, walking, asleep: sleeping, doing, slot: r.stroll.stop.slot, area: r.area.name };
  }

  town.notice.addRows((list) => {
    element("li", `住人のいまの居場所（${SLOTS.find(({ slot }) => slot === routine.due(residents[0].who, town.clock.time).stop.slot).name}）`, list, { className: "area" });
    for (const r of residents) {
      const item = element("li", "", list);
      item.dataset.resident = r.who;
      const words = element("div", "", item);
      const name = RESIDENT_VOICES[r.who]?.name ?? "住人";
      element("b", `${name}（${r.area.name}）`, words);
      element("small", stateOf(r.who).doing, words);
      const button = element("button", "案内する", item, { type: "button" });
      button.setAttribute("aria-label", `案内する：${name}`);
      button.addEventListener("click", () => {
        town.notice.hide();
        town.features.get("route")?.guideTo({ id: `resident:${r.who}`, label: name, point: () => r.v });
      });
    }
  });

  return {
    id: "routine",
    // 歩く住人が見える間は減らさない
    get every() { return residents.some(({ v, stroll }) => !stroll.arrived && gap(me(), v) < SEEN) ? 0 : 1 / 15; },
    routine,
    stateOf,
    keeper,
    /** 通れない物が増えたら、道すじを作り直す。 */
    forget() {
      grids.clear();
      solids = town.features.solids;
      for (const r of residents) r.stroll.lines.clear();
    },
    signOf: (who) => {
      const r = residentOf(who);
      return r ? signFor(r) : null;
    },
    /** 話の進み具合などで、予定を差し替える。引数は Routine.change と同じ。 */
    change: (who, slot, entry, when) => routine.change(who, slot, entry, when),
    target({ x, z, indoors }) {
      if (indoors) return null;
      const r = residents.find((o) => o.v.asleep && gap(o.v, { x, z }) < BELL_REACH);
      if (r) return { gap: gap(r.v, { x, z }), label: "呼び鈴を鳴らす", use: () => ring(r) };
      const out = residents.find((o) => o.call.visible && gap(o.call.position, { x, z }) < BELL_REACH);
      return out ? { gap: gap(out.call.position, { x, z }), label: `${RESIDENT_VOICES[out.who].name}を呼ぶ`, use: () => summon(out) } : null;
    },
    step,
  };
}
