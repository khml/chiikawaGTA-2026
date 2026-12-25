import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import * as THREE from "three";

/** 画面の部品の代わり。看板の絵と、遊びの画面を作れるだけの物。 */
class Element {
  children = [];
  listeners = {};
  style = {};
  dataset = {};
  hidden = false;
  classList = { add() {}, remove() {}, toggle() {} };
  getContext = () => new Proxy({}, { get: (_, name) => (name === "measureText" ? () => ({ width: 10 }) : () => {}), set: () => true });
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  setAttribute() {}
  addEventListener(type, use) { this.listeners[type] = use; }
  /** 題が text で始まるボタンを、ページの中から探して押す。 */
  press(text) {
    const find = (item) => (item.children?.some((child) => typeof child === "string" && child.startsWith(text)) && item.listeners.click ? item
      : item.children?.map(find).find(Boolean));
    find(this).listeners.click();
  }
}
const page = () => Object.assign(new Element(), { head: new Element(), body: new Element(), createElement: () => new Element(), activeElement: null });
globalThis.document = /** @type {any} */ (page());
globalThis.addEventListener = () => {};

const AREAS = await import("../src/areas/index.js");
const { AreaView } = await import("../src/area-view.js");
const { coarseOf } = await import("../src/coarse.js");
const { DayClock, DUSK_TIME } = await import("../src/daytime.ts");
const { Destruction } = await import("../src/destruction.ts");
const { Features } = await import("../src/features.ts");
const bus = await import("../src/features/bus.js");
const mountain = await import("../src/features/mountain.js");
const resume = await import("../src/features/resume.js");
const routine = await import("../src/features/routine.js");
const { MissionBoard } = await import("../src/missions.ts");
const { createPainter } = await import("../src/props/weather.js");
const { missionsOf, RunLog, Tracker } = await import("../src/resume.ts");
const { Later } = await import("../src/piecemeal.ts");
const { openDrawer } = await import("../src/drawer.ts");
const { useGround } = await import("../src/terrain.ts");
const { Surroundings } = await import("../src/town/surroundings.ts");
const { VILLAGER_LOOKS, villagerLooks } = await import("../src/villagers.ts");
const { createWorld } = await import("../src/world.ts");

/** 住人の代わり。骨の名前と動きの名前だけを持つ。 */
function figure() {
  const scene = new THREE.Group();
  for (const name of ["Head", "Tail", "Body", "ArmL", "ArmR", "LegL", "LegR"]) scene.add(Object.assign(new THREE.Bone(), { name }));
  return { gltf: { scene, animations: ["Idle", "Walk", "Run"].map((name) => new THREE.AnimationClip(name, 1, [])) } };
}

function townOf(areas = Object.values(AREAS)) {
  const world = createWorld(areas);
  useGround(world.heightAt);
  const scene = new THREE.Scene();
  const villagerModels = VILLAGER_LOOKS.map(figure);
  const looks = villagerLooks(world.areas);
  const views = world.areas.map((area, i) => new AreaView(area, villagerModels, looks[i], scene));
  const viewOf = (id) => views.find(({ area }) => area.id === id);
  return { world, scene, villagerModels, views, viewOf };
}

const print = (values) => createHash("md5").update(Buffer.from(values.buffer, values.byteOffset, values.byteLength)).digest("hex");
/** 置き場所、形、色を、1つの物につき1行で書き出す。 */
function linesOf({ detail, far, ground }) {
  const lines = [];
  for (const root of [detail, far, ground]) {
    root.updateMatrixWorld(true);
    root.traverse((o) => lines.push([
      o.type, print(new Float64Array(o.matrixWorld.elements)), o.material?.color?.getHexString(), o.count, o.instanceMatrix && print(o.instanceMatrix.array),
      ...Object.entries(o.geometry?.attributes ?? {}).map(([name, { array }]) => name + print(array)), o.geometry?.index && print(o.geometry.index.array),
    ].join(" ")));
  }
  return lines;
}

test("少しずつ作った景色は、順番が違っても、一度に作った景色と同じ物、場所、色になる", () => {
  const [whole, slow] = [townOf(), townOf()];
  whole.views.forEach((view) => view.finish());
  const paint = createPainter(whole.views.flatMap(({ detail, far }) => [detail, far]));
  paint("autumn", 0.5);

  const paintLate = createPainter([]);
  paintLate("autumn", 0.5);
  for (const view of slow.views) {
    view.whenBuilt(({ detail }) => paintLate.add(detail));
    view.whenWhole(paintLate.add);
  }
  for (const view of [...slow.views].reverse()) while (view.advance());
  whole.views.forEach((view, i) => assert.deepEqual(linesOf(slow.views[i]), linesOf(view), view.area.id));
});

test("遠くの建物は、エリアごとに1つの形で描き、場所と大きさと、秋の雪の日の色が、建物と同じで、三角形は合計で6割以下になる", () => {
  const { views } = townOf();
  views.forEach((view) => view.finish());
  createPainter(views.flatMap(({ detail, far }) => [detail, far]))("autumn", 0.5);
  const total = { near: 0, far: 0 };
  for (const { area, occluders, far } of views) {
    const drawn = far.children.filter((o) => !o.isInstancedMesh && o.geometry?.attributes.color && !o.geometry.attributes.snow && !o.geometry.attributes.lead);
    assert.equal(drawn.length, 1, area.id);
    const places = new Set();
    const colors = new Set();
    const box = new THREE.Box3();
    const p = new THREE.Vector3();
    const placeOf = () => p.toArray().map(Math.fround).join();
    const colorOf = ({ color }, i) => [color.getX(i), color.getY(i), color.getZ(i)].map((v) => v.toFixed(4)).join();
    for (const mesh of occluders.filter(({ userData, material, geometry }) => !userData.leaf && material.vertexColors && geometry.attributes.color)) {
      const { attributes } = coarseOf(mesh.geometry) ?? mesh.geometry;
      const place = new THREE.Matrix4().compose(mesh.position, mesh.quaternion, mesh.scale);
      total.near += attributes.position.count;
      for (let i = 0; i < attributes.position.count; i++) {
        box.expandByPoint(p.fromBufferAttribute(attributes.position, i).applyMatrix4(place));
        places.add(placeOf());
        colors.add(colorOf(attributes, i));
      }
    }
    const { attributes } = drawn[0].geometry;
    total.far += attributes.position.count;
    const seen = new THREE.Box3().setFromBufferAttribute(attributes.position);
    for (const end of ["min", "max"]) assert.ok(seen[end].distanceTo(box[end]) < 0.35, `${area.id} ${end} ${seen[end].distanceTo(box[end])}`);
    for (let i = 0; i < attributes.position.count; i++) {
      p.fromBufferAttribute(attributes.position, i);
      assert.ok(places.has(placeOf()), `${area.id} 場所 ${i} ${p.toArray()}`);
      assert.ok(colors.has(colorOf(attributes, i)), `${area.id} 色 ${i} ${colorOf(attributes, i)}`);
    }
  }
  assert.ok(total.far <= total.near * 0.6, `${total.far}/${total.near}`);
});

test("町の中の景色だけを見せてから、季節や見え方が変わったあとに作っても、簡略な景色は、先に作ったときと同じになる", () => {
  const [whole, late] = [townOf(), townOf()];
  const paints = [whole, late].map(() => createPainter([]));
  [whole, late].forEach(({ views }, i) => {
    paints[i]("spring", 0);
    for (const view of views) {
      view.whenBuilt(({ detail }) => paints[i].add(detail));
      view.whenWhole(paints[i].add);
    }
  });
  whole.views.forEach((view) => view.finish());
  for (const view of late.views) {
    view.finishInside();
    // 近くを通ると建物は透け、離れると粗い形に替わる
    for (const { material } of view.occluders) if (material) Object.assign(material, { transparent: true });
    view.nearby.look(new THREE.Vector3(1000, 0, 1000));
    for (const { material } of view.occluders) if (material) Object.assign(material, { transparent: false });
  }
  paints.forEach((paint) => paint("autumn", 0.5));
  late.views.forEach((view) => view.finish());
  const shapes = ({ far }) => linesOf({ detail: new THREE.Group(), far, ground: new THREE.Group() });
  whole.views.forEach((view, i) => assert.deepEqual(shapes(late.views[i]), shapes(view), view.area.id));
  paints.forEach((paint) => paint("winter", 1));
  whole.views.forEach((view, i) => assert.deepEqual(shapes(late.views[i]), shapes(view), `${view.area.id} 冬`));
});

test("景色は、1つの仕事が短くなるよう、エリアごとに10回より多く分けて作り、簡略な景色だけでも10回より多く分ける", () => {
  for (const view of townOf().views) {
    let steps = 1;
    while (view.advance()) steps++;
    assert.ok(steps > 10, `${view.area.id} ${steps}`);
  }
  for (const view of townOf().views) {
    view.finishInside();
    let steps = 1;
    while (view.advance()) steps++;
    assert.ok(steps > 10, `${view.area.id} 簡略な景色 ${steps}`);
  }
});

test("いる町の簡略な景色は、町の中の景色を見せるときには作らず、町を離れるときに残っていれば、その場で作って見せる", () => {
  for (const view of townOf().views) {
    view.awake = true;
    const { detail, far } = view.parts;
    assert.deepEqual([view.built, view.whole, far.children.length, detail.visible], [true, false, 0, true], view.area.id);
    view.advance();
    view.awake = false;
    assert.deepEqual([view.whole, far.visible, detail.visible], [true, true, false], view.area.id);
    assert.ok(far.children.length && far.children.every(({ visible }) => visible), view.area.id);
  }
});

test("まだ無い景色に触ると、その場で作り終える", () => {
  const { views: [view] } = townOf([AREAS.meadow]);
  view.advance();
  assert.equal(view.built, false);
  assert.ok(view.detail.userData.plants.size > 0);
  assert.ok(view.nearby.rest.length > 0);
  assert.equal(view.whole, false);
  assert.ok(view.far.children.length > 0);
  assert.equal(view.advance(), false);
});

test("作りかけの景色は見せず、できたら、遠くのエリアは簡略な形で見せる", () => {
  const { views: [view] } = townOf([AREAS.meadow]);
  view.awake = false;
  const { detail, far } = view.parts;
  while (!view.built) {
    assert.deepEqual([detail.visible, far.visible], [false, false]);
    view.advance();
  }
  while (view.advance());
  assert.deepEqual([detail.visible, far.visible, far.children.every(({ visible }) => visible)], [false, true, true]);
});

test("夜になってからできた景色も、夜の飾りになる", () => {
  const { viewOf } = townOf([AREAS.meadow, AREAS.forest]);
  const view = viewOf("forest");
  view.setNight(1);
  const seen = [];
  view.finish();
  view.detail.userData.night = (amount) => seen.push(amount);
  view.setNight(0.5);
  assert.deepEqual(seen, [0.5]);

  const late = townOf([AREAS.meadow, AREAS.forest]).viewOf("forest");
  const early = townOf([AREAS.meadow, AREAS.forest]).viewOf("forest");
  late.setNight(1);
  early.finish();
  early.setNight(1);
  const lit = ({ detail }) => detail.children.map(({ visible }) => visible);
  assert.deepEqual(lit(late), lit(early));
});

/** 遊びを試すための、起動したばかりのように、草原の中の景色だけを作った町。 */
function playground() {
  const town = townOf();
  town.viewOf("meadow").finishInside();
  const memory = new Map();
  const wallet = { money: 0, done: {}, rank: 0 };
  const boards = town.world.areas.map((area) => new MissionBoard(area.missions, wallet));
  const characters = [0, 1, 2, 3].map((x) => {
    const position = new THREE.Vector3(x, 0, 0);
    return { name: `${x}`, position, object: { position, visible: true }, startRiding() {}, getOff({ x: to, z }) { position.set(to, 0, z); } };
  });
  const said = [];
  const features = new Features();
  const hud = { announce() {} };
  const around = new Surroundings({
    ...town, sea: null, boards, characters, destruction: new Destruction(), features, lending: { circles: [] }, hud,
  });
  around.visit(characters[0].position);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 220);
  const view = { yaw: 0, pitch: 0.3, distance: 4, target: null };
  const options = {
    ...town, areas: town.world.areas, bounds: town.world.bounds, boards, characters, cars: [], camera, view, features, around, hud,
    clock: new DayClock(), later: new Later(), leader: characters[0], active: 0, together: false, driving: null, indoors: { active: false }, flight: { flyer: null },
    crew: { walkers: [] }, notice: { addRows() {}, hide() {} }, say: (text) => said.push(text), select() {}, toggleTogether() {},
    storage: { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) },
    get near() { return around.near; },
    get here() { return around.area; },
    get board() { return around.board; },
    get night() { return this.clock.night; },
    obstacles: () => around.obstacles(), movers: () => around.movers(),
  };
  return { ...options, options, said };
}
const builtOf = ({ views }) => views.filter(({ built }) => built).map(({ area }) => area.id);
const [HOME] = createWorld(Object.values(AREAS)).areas.map(({ id }) => id);

test("近くだけを作って始め、別のエリアへ近づくと、そのエリアの景色がその場でそろう", () => {
  const { around, viewOf, world, views } = playground();
  assert.deepEqual(builtOf({ views }), [HOME]);
  for (const area of world.areas) {
    around.visit(area.center);
    assert.deepEqual([viewOf(area.id).built, viewOf(area.id).detail.visible, viewOf(area.id).movers.visible], [true, true, true], area.id);
  }
});

test("後回しにした景色は、いまいる所から近い順にできる", () => {
  const { around, viewOf, views } = playground();
  const { center, half } = viewOf("beach").area;
  around.position = { x: center.x, z: center.z + half };
  const steps = around.buildRest();
  while (builtOf({ views }).length === 1) steps.next();
  assert.deepEqual(builtOf({ views }).sort(), ["beach", HOME].sort());
  while (!steps.next().done);
  assert.equal(builtOf({ views }).length, views.length);
});

test("住人は、景色がまだ無いエリアへも時計どおりに出かけ、景色を作らせない", () => {
  const [late, early] = [playground(), playground()];
  early.views.forEach((view) => view.finish());
  const placesOf = ({ options }) => {
    const play = routine.create(options);
    // 別のエリアに店を出す予定を、夕方に足す
    play.change("cook", "evening", { area: "beach", x: 0, z: -6, face: 0, doing: "海を見ている" });
    return [0, 120, DUSK_TIME, 300].map((time) => {
      options.clock.set(time);
      play.step(1 / 60, { paused: false });
      return play.routine.residents.map((who) => play.stateOf(who));
    });
  };
  const places = placesOf(late);
  assert.deepEqual(places, placesOf(early));
  assert.ok(places[2].some(({ area }) => area === late.viewOf("beach").area.name));
  assert.deepEqual(builtOf(late), [HOME]);
});

test("バスは、ほかのエリアの景色が無くても、同じ時刻に同じ所を走る", () => {
  const [late, early] = [playground(), playground()];
  early.views.forEach((view) => view.finish());
  const runOf = ({ options }) => {
    const play = bus.create(options);
    return Array.from({ length: 20 }, () => {
      for (let i = 0; i < 60; i++) play.step(1 / 60, { indoors: false, paused: false });
      return play.bus.pose();
    });
  };
  assert.deepEqual(runOf(late), runOf(early));
  assert.deepEqual(builtOf(late), [HOME]);
});

test("別のエリアの依頼を開き直して続けると、そのエリアの景色がそろった所から始まる", () => {
  const town = playground();
  const index = town.world.areas.findIndex(({ id }) => id === "forest");
  const { center } = town.world.areas[index];
  const board = town.boards[index];
  const mission = missionsOf(board).find(({ stages, night }) => !night && !stages[0].play);
  board.current = mission;
  board.active = true;
  board.enterStage(0);
  board.timeLeft = mission.seconds ?? Infinity;
  const tracker = new Tracker(new RunLog(openDrawer(town.options.storage, "resume")));
  tracker.sync(board);
  tracker.write("forest", { x: center.x, z: center.z, who: 0, together: false, car: null });
  board.active = false;

  const body = (document.body = new Element());
  const play = resume.create(town.options);
  assert.equal(play.open, true);
  assert.equal(town.viewOf("forest").built, false);
  body.press("続きから");
  assert.equal(town.around.area.id, "forest");
  assert.ok(town.around.board === board && board.active);
  assert.deepEqual([town.viewOf("forest").built, town.viewOf("forest").detail.visible], [true, true]);
});

test("山の望遠鏡をのぞくと、町じゅうの景色がそろっている", () => {
  const town = playground();
  const play = mountain.create(town.options);
  const { center, local } = town.viewOf("mountain").area;
  const scope = local.landmarks.find(({ kind }) => kind === "scope");
  assert.ok(builtOf(town).length < town.views.length);
  play.target({ x: center.x + scope.x, z: center.z + scope.z, indoors: false }).use();
  assert.equal(builtOf(town).length, town.views.length);
  // 夜の窓明かりの点は、灯すときまで隠しておく
  assert.ok(town.views.every(({ whole }) => whole));
  for (const { far } of town.views.filter(({ area }) => area.id !== "mountain")) assert.ok(far.children.filter(({ isSprite }) => !isSprite).every(({ visible }) => visible));
});
