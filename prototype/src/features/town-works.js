// 町づくり。草原の箱にお金を入れると町に物が建ち、そばで眺めたり乗ったりできる。
import { TIP } from "../areas/beach/cape.ts";
import { WHEEL_SPEED } from "../areas/festival/view.js";
import { ferris } from "../areas/festival/area.ts";
import { openDrawer } from "../drawer.ts";
import { createBox, SHAPES } from "../props/town-works.js";
import { HOME, WIDE_HOME } from "../rooms.ts";
import { createSheet, element } from "../sheet.js";
import { BOX, give, isBuilt, leftOf, paidOf, restoreWorks, STEP_YEN, WORKS, workOf, worksSolids } from "../town-works.ts";
import { settleCar } from "../vehicle.ts";

const BOX_REACH = 0.9;
const WORK_REACH = 1.3;
const BOOST_SECONDS = 6;
// これより遠い物は描かない。森は描く量の余裕が小さいので、近くだけにする
const SHOWN = { path: 16, default: 45 };

export function create(town) {
  const drawer = openDrawer(town.storage, "works");
  let state = restoreWorks(drawer.read());
  const centerOf = (id) => town.areas.find((area) => area.id === id)?.center;
  /** @type {(place: { area: string, x?: number, z?: number, at?: { x: number, z: number } }) => { x: number, z: number }} */
  const worldOf = ({ area, x, z, at }) => ({ x: centerOf(area).x + (at?.x ?? x), z: centerOf(area).z + (at?.z ?? z) });
  // 作り替えた版でエリアを外しても、残りは建てられる
  const offered = WORKS.filter(({ area }) => centerOf(area));
  let solids = worksSolids(town.areas, state);

  const box = createBox();
  const boxAt = worldOf(BOX);
  box.group.position.set(boxAt.x, 0, boxAt.z);
  town.scene.add(box.group);

  const shapes = new Map();
  function raise(work) {
    if (!work.at || shapes.has(work.id) || !isBuilt(state, work.id)) return;
    const shape = SHAPES[work.id]();
    const { x, z } = worldOf(work);
    shape.group.position.set(x, 0, z);
    town.scene.add(shape.group);
    shapes.set(work.id, shape);
  }
  offered.forEach(raise);

  const sheet = createSheet({ id: "works", title: "町づくりの箱" });
  function show(focus) {
    sheet.body.replaceChildren();
    element("p", `持っているお金：${town.wallet.money}円`, sheet.body);
    const list = element("ul", "", sheet.body);
    for (const work of offered) {
      const item = element("li", "", list);
      item.dataset.work = work.id;
      item.style.cssText = "border-top:1px solid #ddd;padding:6px 0";
      element("b", work.name, item);
      element("small", work.place, item);
      if (isBuilt(state, work.id)) {
        element("small", "できた！", item);
        continue;
      }
      element("small", `${paidOf(state, work.id)} / ${work.cost}円`, item);
      element("progress", "", item, { max: work.cost, value: paidOf(state, work.id) }).style.width = "100%";
      const buttons = element("div", "", item);
      buttons.style.cssText = "display:flex;gap:8px;flex-wrap:wrap";
      for (const [name, label, yen] of /** @type {const} */ ([["some", `${STEP_YEN}円入れる`, STEP_YEN], ["all", "まとめて入れる", work.cost]])) {
        const button = element("button", label, buttons, { type: "button", disabled: !town.wallet.money });
        button.dataset.give = name;
        button.addEventListener("click", () => put(work.id, yen));
      }
    }
    sheet.show();
    // 作り直すと焦点が消え、キーで続けて入れられない
    if (focus) sheet.body.querySelector(`[data-work="${focus.id}"] [data-give="${focus.give}"]`)?.focus();
  }

  function put(id, yen) {
    const { pay, state: next } = give(state, town.wallet.money, id, yen);
    if (!pay) return;
    // 記録が残らないまま払うと、開き直したときにお金だけが減る
    if (!drawer.write(next) && town.storage) return town.say("いまは残せないので、入れられないよ");
    state = next;
    town.wallet.money -= pay;
    town.save();
    if (isBuilt(state, id)) finish(workOf(id));
    show({ id, give: yen === STEP_YEN ? "some" : "all" });
  }

  function finish(work) {
    solids = worksSolids(town.areas, state);
    raise(work);
    // 建った所に停めてあった車は、外へ押し出す
    for (const car of town.cars) {
      if (car === town.driving) continue;
      settleCar(car.state, solids, town.bounds, () => {});
      car.place();
    }
    town.say(work.at ? `${work.name}ができた！ 見に行こう` : "おうちが広くなった！");
  }

  let time = 0;
  let boost = 0;
  let lit = false;
  let ride = null;

  /** 乗り物と眺める所。focus() は、いま映す場所。 */
  const RIDES = {
    wheel() {
      const view = town.views.find(({ area }) => area.id === "festival");
      const { x, z } = centerOf("festival");
      const angleOf = (i) => (view.time ?? 0) * WHEEL_SPEED + (i / ferris.gondolas) * Math.PI * 2;
      // いちばん下にいるゴンドラに乗る
      const [seat] = Array.from({ length: ferris.gondolas }, (_, i) => i).sort((a, b) => Math.cos(angleOf(a)) - Math.cos(angleOf(b)));
      const from = angleOf(seat);
      return {
        yaw: -Math.PI / 2, pitch: 0.1, distance: 9,
        focus: () => ({
          x: x + ferris.x, y: ferris.hub + Math.cos(angleOf(seat)) * ferris.radius - 0.8, z: z + ferris.z + Math.sin(angleOf(seat)) * ferris.radius,
        }),
        over: () => angleOf(seat) - from >= Math.PI * 2,
      };
    },
    lighthouse() {
      const { x, z } = worldOf(workOf("lighthouse"));
      const tip = worldOf({ area: "beach", at: TIP });
      // 岬の先の方を向いて、高い所から見渡す。海を真南に見ると、岬の先は画面の外になる
      return { yaw: Math.atan2(x - tip.x, z - tip.z), pitch: 0.4, distance: 18, focus: () => ({ x, y: 7, z }), over: () => false };
    },
  };

  function board(id) {
    if (town.occupied) return town.say("いまは乗れないよ");
    ride = { ...RIDES[id](), back: { yaw: town.view.yaw, pitch: town.view.pitch } };
    Object.assign(town.view, { yaw: ride.yaw, pitch: ride.pitch });
  }

  function getDown() {
    if (!ride) return;
    Object.assign(town.view, ride.back);
    ride = null;
  }

  const USES = {
    fountain: () => {
      boost = BOOST_SECONDS;
      town.say("水がきらきら！");
    },
    pinwheels: () => {
      boost = BOOST_SECONDS;
      town.say("くるくる回った！");
    },
    path: () => {
      lit = !lit;
      shapes.get("path").light(lit);
    },
    lighthouse: () => board("lighthouse"),
    wheel: () => board("wheel"),
  };

  return {
    id: "works",
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: () => sheet.hide(),
    get solids() { return solids; },
    get busy() { return ride && { label: "おりる", use: getDown }; },
    get shot() { return ride && { focus: ride.focus(), distance: ride.distance }; },
    get state() { return state; },
    /** 建った物の形。画面の確認で、描く量を測る。 */
    get shapes() { return shapes; },
    /** 入る部屋の形。広げる費用を入れ終えると、丸いおうちが広くなる。 */
    roomFor: (room) => (room === HOME && isBuilt(state, "home") ? WIDE_HOME : room),
    target({ x, z, indoors }) {
      if (indoors || town.driving) return null;
      const gapTo = (p, r) => Math.hypot(x - p.x, z - p.z) - r;
      const found = [{ gap: gapTo(boxAt, BOX.r), reach: BOX_REACH, label: "町づくりの箱を見る", use: () => show() }];
      for (const work of offered.filter(({ at, id }) => at && isBuilt(state, id))) {
        const at = worldOf(work);
        const gap = work.id === "path"
          ? Math.hypot(Math.max(0, Math.abs(x - at.x) - 3), z - at.z)
          : Math.max(0, gapTo(at, work.solids(work.at)[0].r));
        found.push({ gap, reach: WORK_REACH, label: work.use, use: USES[work.id] });
      }
      return found.filter(({ gap, reach }) => gap < reach).sort((a, b) => a.gap - b.gap)[0] ?? null;
    },
    step(dt, { indoors, paused }) {
      if (!paused) {
        time += dt;
        boost = Math.max(0, boost - dt);
        if (ride?.over()) getDown();
      }
      const { x, z } = town.leader.position;
      for (const [id, shape] of shapes) {
        const { position } = shape.group;
        shape.group.visible = Math.hypot(position.x - x, position.z - z) < (SHOWN[id] ?? SHOWN.default);
        if (shape.group.visible) shape.tick?.(time, Math.min(1, boost), town.night);
      }
      // 乗っている間は姿を見せない。町のふだんの処理が次の回に戻す
      if (ride && !indoors) for (const c of town.together ? town.characters : [town.leader]) c.object.visible = false;
    },
  };
}
