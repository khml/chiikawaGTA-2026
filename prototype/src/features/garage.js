// 車の種類、色、飾りを選ぶガレージ。選んでいる間は、その車を車庫の前に映す。
import * as THREE from "three";
import { placeCamera } from "../camera.js";
import { CAR_TYPES, COLORS, GARAGE_CARS, SLOTS, topSpeedOf } from "../car-types.ts";
import { createSheet, element } from "../sheet.js";
import { place, Sculpture, signTexture } from "../style.js";

/**
 * 草原の西、道のそば。x と z は車を映す所で、建物はその東に建ち、道のある西を向く。
 * reach は行動ボタンが働く近さ。solids は通れない壁。
 */
export const GARAGE = {
  x: -16.4, z: 4.8, reach: 2.4, heading: -0.35,
  solids: [-1.2, -0.4, 0.4, 1.2].map((dz) => ({ x: -14.5, z: 4.8 + dz, r: 0.42 })),
};

// 車を西側の道の上から見る。縦長の画面は上の狭い所に映るので、少し引く
const LOOK = { yaw: -Math.PI / 2, pitch: 0.46 };
const DISTANCE = 6.4;
// 車を映す所にほかの車があると重なって見えるので、この近さの車は隠す
const CROWDED = 3.4;
const SIGHT = 8;

function building() {
  const s = new Sculpture();
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  s.add(box(3.8, 0.04, 3.2), "#d8cdb8", [0, 0.02, 0]);
  s.add(box(0.3, 2.2, 3.2), "#f3e2c0", [1.9, 1.1, 0]);
  for (const z of [-1.5, 1.5]) {
    s.add(box(1.0, 1.5, 0.2), "#f3e2c0", [1.45, 0.75, z]);
    s.add(box(0.14, 2.2, 0.14), "#8a6242", [0.95, 1.1, z]);
  }
  s.add(box(1.5, 0.16, 3.6), "#62a8c5", [1.5, 2.3, 0]);
  const tire = new THREE.TorusGeometry(0.24, 0.1, 8, 14);
  for (const y of [0.12, 0.34, 0.56]) s.add(tire, "#4a4540", [1.4, y, 1.05], { rotate: [Math.PI / 2, 0, 0] });
  s.add(box(0.5, 0.36, 0.7), "#e98a7a", [1.45, 0.2, -0.9]);
  return s.geometry();
}

export function create(town) {
  const { garage, shop, wallet } = town;
  const own = town.cars.slice(0, GARAGE_CARS);
  const { center } = town.areas[0];
  const bay = { x: GARAGE.x + center.x, z: GARAGE.z + center.z };

  place(building(), town.scene, bay);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.5), new THREE.MeshBasicMaterial({ map: signTexture("ガレージ") }));
  sign.position.set(bay.x + 0.74, 2.3, bay.z);
  sign.rotation.y = -Math.PI / 2;
  town.scene.add(sign);

  let selected = 0;
  let parked = null;
  let hidden = [];
  /** @type {typeof LOOK & { target?: object }} */
  const view = { ...LOOK };

  const sheet = createSheet({ id: "garage", title: "ガレージ", onClose: restore });
  const money = element("p", "", sheet.body);
  const carTabs = element("div", "", sheet.body, { className: "choices" });
  const tabs = own.map((_, i) => {
    const tab = element("button", `${i + 1}台目`, carTabs, { type: "button" });
    tab.addEventListener("click", () => {
      selected = i;
      preview();
      render();
    });
    return tab;
  });
  const about = element("small", "", sheet.body);
  const rows = Object.entries(SLOTS).flatMap(([slot, { name, items }]) => {
    element("b", name, sheet.body);
    const choices = element("div", "", sheet.body, { className: "choices" });
    return items.map((item) => {
      const button = element("button", "", choices, { type: "button" });
      button.addEventListener("click", () => {
        if (!garage.choose(selected, slot, item.id, (id) => shop.owned.has(id))) return;
        town.save();
        town.applyPurchases();
        render();
      });
      return { slot, item, button };
    });
  });

  /** 画面の車の性能を、いつもの車と比べる言葉にする。 */
  function describe(type) {
    const { note, cargo } = CAR_TYPES[type];
    const speed = Math.round(topSpeedOf(CAR_TYPES[type], shop.isOn("turbo")) * 3.6);
    return `${note}。最高 ${speed} km/h、荷物 ${cargo}つ`;
  }

  function render() {
    const style = garage.styleOf(selected);
    money.textContent = `持っているお金 ${wallet.money}円（買った物は3台で使える）`;
    tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", i === selected));
    about.textContent = describe(style.type);
    const goldOn = shop.isOn("gold");
    for (const { slot, item, button } of rows) {
      // 何も選んでいない色は、いま塗っている色を押した形にする
      const current = slot === "color" && style.color === null
        ? COLORS.find(({ hex }) => hex === garage.paintOf(selected, { goldOn, goldOwned: shop.owned.has("gold") })).id
        : style[slot];
      const locked = item.needs && !shop.owned.has(item.needs);
      const price = locked ? "お店で買う" : garage.has(slot, item) ? "" : `${item.price}円`;
      button.textContent = item.name;
      if (price) element("small", price, button);
      button.setAttribute("aria-label", `${SLOTS[slot].name}：${item.name}${price && `（${price}）`}`);
      button.setAttribute("aria-pressed", current === item.id);
      button.disabled = locked || (!garage.has(slot, item) && wallet.money < item.price);
      if (slot === "color") button.style.setProperty("--swatch", item.hex);
    }
  }

  /** 選んでいる車の見た目だけを車庫の前へ移す。車の場所と状態は変えない。 */
  function preview() {
    showAll();
    parked = own[selected];
    for (const car of town.cars) {
      if (car !== parked && car.distanceTo(bay) < CROWDED) hide(car.object);
    }
    town.characters.forEach(({ object }) => hide(object));
    // カメラと車の間に立つ木は、町が止まっていて透けないので、隠す
    const at = new THREE.Vector3();
    for (const object of town.near.flatMap((v) => v.occluders)) {
      object.localToWorld(at.copy(object.geometry.boundingSphere.center));
      if (at.x < bay.x + 0.5 && Math.hypot(at.x - bay.x, at.z - bay.z) < SIGHT) hide(object);
    }
    parked.object.position.set(bay.x, 0.04, bay.z);
    parked.object.rotation.y = GARAGE.heading;
  }

  function hide(object) {
    if (!object.visible) return;
    object.visible = false;
    hidden.push(object);
  }

  function showAll() {
    parked?.place();
    hidden.forEach((object) => (object.visible = true));
    hidden = [];
  }

  function restore() {
    showAll();
    parked = null;
  }

  function open() {
    // 近くに停めた車があれば、その車から選び始める
    const distances = own.map((car) => car.distanceTo(town.leader.position));
    selected = distances.indexOf(Math.min(...distances));
    preview();
    view.target = null;
    render();
    sheet.show();
  }

  return {
    id: "garage",
    solids: GARAGE.solids.map((o) => ({ ...o, x: o.x + center.x, z: o.z + center.z })),
    get open() {
      return sheet.open;
    },
    get box() {
      return sheet.box;
    },
    close: sheet.hide,
    target({ x, z, indoors }) {
      const gap = Math.hypot(x - bay.x, z - bay.z);
      return !indoors && gap < GARAGE.reach ? { gap, label: "ガレージを使う", use: open } : null;
    },
    step(dt) {
      // 開いている間は町が止まり、カメラを置く人がいないので、ここで置く
      if (!sheet.open) return;
      placeCamera(town.camera, view, { ...bay, y: 0.7 }, DISTANCE, dt);
    },
  };
}
