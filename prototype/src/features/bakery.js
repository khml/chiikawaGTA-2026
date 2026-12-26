// 里の畑と粉屋。花と茶葉を摘み、水車で粉をひき、石がまで焼いて食べる。決まりと記録は harvest.ts が持つ。
import * as THREE from "three";
import { BAKE_SPOT, GRIND_SPOT, OVEN, PATCHES } from "../areas/village/farm-plan.ts";
import { openDrawer } from "../drawer.ts";
import { BAKED_IDS, Harvest, MATERIALS, nameOf, recipeText } from "../harvest.ts";
import { EFFECTS, DISHES } from "../meal.ts";
import { rod } from "../props/shapes.js";
import { createSheet, element } from "../sheet.js";
import { Sculpture, toon } from "../style.js";

const REACH = { patch: 1.8, oven: 1.6, mill: 1.3 };
/** これより遠いと、印と煙を描かず、数えるだけにする。 */
const SEEN = 70;
const PUFFS = 3;
const STYLE = `
#bakery li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; border-top: 1px solid #e4e4e4; padding: 8px 0; }
#bakery li b, #bakery li small { width: 100%; }
#bakery li button { flex: 1; }`;
const PICK_LABELS = { flower: "花をつむ", tea: "茶葉をつむ" };

/** 摘める所の印。かごと、足元の輪。 */
function basket() {
  const s = new Sculpture();
  s.add(rod(0.3, 0.22, 0.26, 10), "#c58f5e", [0, 0.6, 0]);
  s.add(new THREE.TorusGeometry(0.24, 0.025, 5, 14, Math.PI), "#a06f47", [0, 0.72, 0]);
  s.add(rod(0.25, 0.25, 0.05, 10), "#ffe9a8", [0, 0.72, 0]);
  s.add(new THREE.RingGeometry(0.75, 0.87, 24).rotateX(-Math.PI / 2), "#ffe27a", [0, 0.06, 0]);
  return s.geometry();
}

function createView(scene, at) {
  const group = new THREE.Group();
  const marks = new THREE.InstancedMesh(basket(), toon({ vertexColors: true }), PATCHES.length);
  const pose = new THREE.Object3D();
  const show = (i, ripe) => {
    pose.position.copy(at(PATCHES[i]));
    pose.scale.setScalar(ripe ? 1 : 0);
    pose.updateMatrix();
    marks.setMatrixAt(i, pose.matrix);
    marks.instanceMatrix.needsUpdate = true;
  };
  PATCHES.forEach((_, i) => show(i, true));
  marks.computeBoundingSphere();
  const smoke = new THREE.Group();
  const look = new THREE.MeshBasicMaterial({ color: "#fffaf0", transparent: true, opacity: 0.7, depthWrite: false });
  const ball = new THREE.SphereGeometry(0.22, 8, 6);
  for (let i = 0; i < PUFFS; i++) smoke.add(new THREE.Mesh(ball, look));
  smoke.position.copy(at(OVEN));
  smoke.visible = false;
  group.add(marks, smoke);
  scene.add(group);
  return { group, show, smoke };
}

export function create(town) {
  const area = town.world.areas.find(({ id }) => id === "village");
  if (!area) return { id: "bakery" };
  const at = ({ x, z }) => new THREE.Vector3(area.center.x + x, 0, area.center.z + z);
  const harvest = new Harvest(openDrawer(town.storage, "harvest"), PATCHES.length);
  const view = createView(town.scene, at);
  const patches = PATCHES.map(at);
  const [oven, bakeSpot, grindSpot] = [OVEN, BAKE_SPOT, GRIND_SPOT].map(at);
  const sheet = createSheet({ id: "bakery", title: "石がまの粉屋" });
  element("style", STYLE, document.head);
  const shown = PATCHES.map(() => true);
  let time = 0;

  const holding = () => Object.entries(MATERIALS).map(([id, name]) => `${name}${harvest.materials[id]}`).join("、");
  const distance = () => Math.hypot(town.leader.position.x - area.center.x, town.leader.position.z - area.center.z);

  function gather(name, got) {
    town.say(got ? `${name}を${got}つ手に入れた（${holding()}）` : `${name}は、もう持てないよ。石がまで焼こう`);
  }

  function eat(id) {
    sheet.hide();
    town.eat({ dish: id, look: { x: oven.x, z: oven.z }, onEaten: () => harvest.eat(id) });
  }

  function bake(id) {
    if (!harvest.bake(id)) return;
    sheet.hide();
    town.say(`${nameOf(id)}を焼いているよ。いいにおい…`);
  }

  function draw() {
    sheet.body.replaceChildren();
    element("p", `持っている物：${holding()}`, sheet.body);
    const list = element("ul", "", sheet.body);
    for (const id of BAKED_IDS) {
      const row = element("li", "", list);
      row.dataset.bake = id;
      element("b", `${nameOf(id)}（${harvest.foods[id]}こ）`, row);
      element("small", `材料：${recipeText(id)}。食べると、${EFFECTS[DISHES[id].effect].note}`, row);
      const lacks = harvest.lacks(id);
      const start = element("button", harvest.baking ? "焼いている途中" : lacks.length ? `${lacks.map((m) => MATERIALS[m]).join("と")}が足りない` : "焼く", row, { type: "button" });
      start.disabled = Boolean(harvest.baking) || lacks.length > 0;
      start.addEventListener("click", () => bake(id));
      const taste = element("button", "食べる", row, { type: "button" });
      taste.disabled = !harvest.foods[id];
      taste.addEventListener("click", () => eat(id));
    }
    element("small", "花は北の花畑、茶葉は西の茶畑で摘める。粉は、水車小屋の横でひける。", sheet.body);
  }

  return {
    id: "bakery",
    harvest,
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: () => sheet.hide(),
    /** 焼いている間の煙だけ、毎刻み動かす。 */
    get every() { return harvest.baking && distance() < SEEN ? 0 : 1 / 5; },
    target({ x, z, indoors }) {
      if (indoors || town.driving || town.here?.id !== "village") return null;
      const gapTo = (p) => Math.hypot(x - p.x, z - p.z);
      const found = patches.map((p, i) => ({
        gap: gapTo(p), reach: REACH.patch, ready: harvest.ripe(i), label: PICK_LABELS[PATCHES[i].crop],
        use: () => gather(MATERIALS[PATCHES[i].crop], harvest.pick(i, PATCHES[i].crop)),
      }));
      found.push(
        { gap: gapTo(bakeSpot), reach: REACH.oven, ready: true, label: "石がまを使う", use() { draw(); sheet.show(); } },
        { gap: gapTo(grindSpot), reach: REACH.mill, ready: true, label: "粉をひく", use: () => gather(MATERIALS.flour, harvest.gain("flour")) },
      );
      return found.filter(({ gap, reach, ready }) => ready && gap < reach).sort((a, b) => a.gap - b.gap)[0] ?? null;
    },
    step(dt, { paused }) {
      if (paused) return;
      const done = harvest.update(dt);
      if (done) town.say(`${nameOf(done)}が焼けた！ 石がまで食べられるよ`);
      view.group.visible = distance() < SEEN;
      if (!view.group.visible) return;
      shown.forEach((before, i) => {
        const ripe = harvest.ripe(i);
        if (ripe !== before) view.show(i, (shown[i] = ripe));
      });
      view.smoke.visible = Boolean(harvest.baking);
      if (!harvest.baking) return;
      time += dt;
      view.smoke.children.forEach((puff, i) => {
        const rise = (time * 0.5 + i / PUFFS) % 1;
        puff.position.set(Math.sin(time + i * 2) * 0.15, 2.6 + rise * 1.6, -0.3);
        puff.scale.setScalar(0.5 + rise);
      });
    },
  };
}
