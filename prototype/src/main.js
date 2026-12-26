// 町の部品を作る順に組み立てて、つなぐ。動きの中身は town/ の各ファイルにある。
import * as AREAS from "./areas/index.js";
import { slope } from "./areas/_slope/index.js";
import { createAudio } from "./audio.ts";
import { createBench } from "./bench.js";
import { PLANS } from "./bench-plan.ts";
import { Lending } from "./borrow.ts";
import { BorrowView } from "./borrow-view.js";
import { placeCamera, TOUCH_START_DISTANCE } from "./camera.js";
import { ConcertView } from "./concert-view.js";
import { createInput } from "./controls.js";
import { DayClock } from "./daytime.ts";
import { Destruction } from "./destruction.ts";
import { openDrawer } from "./drawer.ts";
import { createDrawing } from "./drawing.js";
import { copyLooks, drawFaces } from "./faces.js";
import { Features } from "./features.ts";
import { FEATURES } from "./features/index.js";
import { Flight } from "./flying.ts";
import { createGuide } from "./guide.js";
import { MissionHud } from "./hud.js";
import { HuntView } from "./hunt-view.js";
import { fail, finish, reach } from "./loading.js";
import { createNoticeBoard, createShopfront, Markers } from "./markers.js";
import { Minimap } from "./minimap.js";
import { MissionBoard } from "./missions.ts";
import { createNotice } from "./notice-panel.js";
import { Album } from "./photos.ts";
import { Later } from "./piecemeal.ts";
import { DamageLook } from "./props/car-damage.js";
import { Debris } from "./props/debris.js";
import { PlantBreak } from "./props/plant-break.js";
import { PropBreak } from "./props/prop-break.js";
import { WaterMarks } from "./props/water.js";
import { LevelMemory, LEVELS, Quality } from "./quality.ts";
import { createRepair } from "./repair.js";
import { ScareView } from "./scare-view.js";
import { Shake } from "./shake.ts";
import { openStorage } from "./shop.ts";
import { Listener } from "./sounds.ts";
import { createTouchControls, isTouchMode, startsWithTouch } from "./touch.js";
import { TICK_SECONDS } from "./ticks.ts";
import { createActions } from "./town/actions.js";
import { buildTown, createSpareCar } from "./town/build.js";
import { Crew } from "./town/crew.js";
import { BOARD_DISTANCE } from "./vehicle.ts";
import { createDaylight } from "./town/daylight.js";
import { createDriving } from "./town/driving.js";
import { createErrands, createQuitting } from "./town/errands.js";
import { startFrames } from "./town/frames.js";
import { createHome } from "./town/home.js";
import { createCooking, findKitchen } from "./town/kitchen.js";
import { createLeisure } from "./town/leisure.js";
import { createWalking } from "./town/on-foot.js";
import { Screens } from "./town/screens.ts";
import { createShopping, createShoppingShot } from "./town/shopping.js";
import { createSound } from "./town/sound.js";
import { createStatus } from "./town/status.js";
import { createSteps } from "./town/steps.js";
import { createStreets } from "./town/streets.js";
import { Surroundings } from "./town/surroundings.ts";
import { createSwitching } from "./town/switching.js";
import { createWaterside } from "./town/water.js";
import { openGame, openTown } from "./town/windows.js";
import { Trailing } from "./walk-feel.ts";

/** 作りかけのエリアを試せるよう、#areas=meadow,beach で入れるエリアを、#area=beach で始める場所を選べる。 */
const chosen = (name) => new URLSearchParams(location.hash.slice(1)).get(name);
function chosenAreas() {
  // 試しの坂は、草原の北へ1つだけつなぐ。室内の座標は草原の原点の近くなので、草原は外さない
  if (chosen("slope") !== null) return [AREAS.meadow, slope];
  const names = chosen("areas")?.split(",");
  return Object.values(AREAS).filter((/** @type {{ id: string, side?: string }} */ { id, side }) => !side || !names || names.includes(id));
}

/**
 * @param {string | null} id
 * @param {{ areas: any[], characters: import("./character.js").Character[], around: Surroundings }} parts
 */
function startAt(id, { areas, characters, around }) {
  const first = areas.find((area) => area.id === id);
  if (!first?.side) return;
  around.here = areas.indexOf(first);
  const spot = first.roadside(first.entry, first.roads.find((r) => r.from === first.entry).to, 0.15);
  characters.forEach((c, i) => c.position.set(spot.x + c.position.x * 0.5, 0, spot.z + (i ? 0.6 : 0)));
}

async function start() {
  // 記録を開く前に呼ぶ
  const bench = Object.hasOwn(PLANS, chosen("bench") ?? "") ? createBench(chosen("bench"), Number(chosen("benchseconds"))) : null;
  const startsIn = chosen("slope") === null ? chosen("area") : slope.id;
  const built = await buildTown({ forceWebGL: chosen("renderer") === "webgl", chosenAreas: chosenAreas(), startsIn });
  performance.mark("town");
  const { renderer, scene, camera, sun, world, areas, bounds, sea, load, characters, cars, villagerModels, views } = built;
  await reach(0.8, "お店をひらいています…");
  const counter = areas.find((area) => area.shop).shop;
  const noticeSpot = areas.find((area) => area.notice).notice;
  const { kitchen, guestSpot } = findKitchen(areas);

  const wallet = { money: 0, done: {}, rank: 0 };
  const boards = areas.map((area) => new MissionBoard(area.missions, wallet));
  const destruction = new Destruction();
  const debris = new Debris(scene);
  const waterMarks = new WaterMarks(scene, debris);
  const plantBreak = new PlantBreak(destruction, [], debris);
  const propBreak = new PropBreak(destruction, [], debris);
  for (const view of views) {
    view.whenBuilt((area) => {
      plantBreak.add([area.detail]);
      propBreak.add([area]);
    });
  }
  const spare = createSpareCar();
  // 借りている間だけ cars に加わるので、傷みの見た目はその番号に置く
  const damageLooks = [...cars, spare].map((car) => new DamageLook(car.model));
  // 遊びは町の部品がそろってから作る。それまでに押されたキーが読めるよう、空の一覧を先に置く
  const features = new Features();
  const screens = new Screens();
  const markers = new Markers(scene, Object.assign({}, ...areas.map((area) => area.markers)));
  const hud = new MissionHud();
  const say = (text) => hud.say(text);
  const minimap = new Minimap(document.getElementById("map"), world);
  /** @type {import("./town/build.js").View} */
  const view = { yaw: 0.5, pitch: 0.32, distance: 4.2, sinceDrag: 0 };
  const clock = new DayClock();
  const listener = new Listener();
  const flight = new Flight();
  const album = new Album(openStorage());

  const { shop, garage, applyPurchases } = createShopping({ wallet, screens, cars, spare, characters, leader: () => crew.active });
  scene.add(createShopfront(counter), createNoticeBoard(noticeSpot));
  const notice = createNotice({
    areas, boards, wallet, say,
    // 空の文字は、何も言わずに開かない
    refusal: () => (screens.indoors.active ? "外に出てから、掲示板を見よう" : screens.concert.active || screens.shop.open || screens.ramen.open || screens.photo.open || screens.decor.open || features.open || features.busy ? "" : null),
  });
  screens.notice = notice;
  const borrowView = new BorrowView(scene, views, spare, villagerModels, shop);
  const lending = new Lending(cars, spare, views.map(({ area, traffic }) => ({ area, traffic })), borrowView);
  const around = new Surroundings({ world, views, sea, boards, characters, destruction, features, lending, hud });
  const crew = new Crew({ characters, cars, around, bounds });

  // PCの起動は変えないので、描くのはタッチで始まる画面だけ。途中でタッチに替えた画面は名前を出す
  const looks = startsWithTouch() ? copyLooks(characters) : [];
  // 顔の絵に帽子が入らないよう、写したあとに着せる
  applyPurchases();

  const { select, toggleTogether, touchMenu } = createSwitching({ crew, screens, features, flight, view, hud, toggleNight: () => clock.toggle() });
  startAt(startsIn, { areas, characters, around });

  const waterside = createWaterside({ crew, sea, marks: waterMarks, clock, listener, say });
  const actions = createActions({ crew, around, screens, features, flight, lending, waterside, shop, listener, counter, noticeSpot, kitchen, say });
  const repair = createRepair({
    cars, shop, say,
    reach: (car, position) => car.distanceTo(position) < BOARD_DISTANCE,
    now: () => ({ driving: crew.driving, position: crew.leader.position, busy: screens.shop.open || screens.ramen.open || screens.indoors.active || screens.photo.open || notice.open || features.open || Boolean(features.busy) || Boolean(flight.flyer) }),
  });
  const closePanels = () => {
    screens.shop.hide();
    screens.decor.hide();
    screens.photo.cancel();
    screens.ramen.hide();
    notice.hide();
    features.close();
    screens.meal.cancel();
  };
  const home = createHome({ town: built, screens, features, around, crew, view, shop, album });

  const held = createInput(renderer.domElement, view, actions.jump, select, actions.use, toggleTogether, closePanels, () => repair.use(), home.decorate, () => screens.photo.toggle());
  createTouchControls(held, actions.jump);
  // 「☰」の項目は足した順に並ぶ。「操作の説明」までの並びは変えず、音の入り切りより前に置く
  const { addItem } = touchMenu;
  const trailing = new Trailing(openDrawer(openStorage(), "controls"));
  const guide = createGuide(renderer.domElement, addItem, trailing);
  const showQuitting = createQuitting({ around, notice, hud, addItem });
  addItem(() => screens.photo.toggle()).textContent = "写真を撮る";
  if (isTouchMode()) view.distance = TOUCH_START_DISTANCE;

  await reach(0.85, "明かりをつけています…");
  const drawing = createDrawing(renderer, scene, camera, sun);
  const levels = new LevelMemory(openDrawer(openStorage(), "quality"));
  const quality = new Quality(({ pixelRatio, shadows, glow }) => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, pixelRatio));
    drawing.shadows = shadows;
    drawing.glow = glow;
  }, levels.read(), (settled) => levels.write(settled));
  for (const view of views) {
    view.whenBuilt(({ detail, ground, herd, clusters }) => [detail, ground, herd.object, clusters.object].forEach((o) => drawing.join(o)));
    view.whenWhole((far) => drawing.join(far));
  }
  if (LEVELS[chosen("quality")]) quality.pin(Number(chosen("quality")));

  const stepCooking = createCooking({ screens, scene, looks: villagerModels, guestSpot, wallet, shop, view, clock, characters, say });
  createLeisure({ town: built, drawing, crew, around, screens, features, flight, view, album, shop, menuOpen: () => touchMenu.open, redecorate: home.redecorate, say });
  const day = createDaylight({ town: built, clock, boards, drawing, hud, touchMenu, screens });
  // 出来上がりを待つ間に、残りの用意を進める。カメラを置くのは、見える物だけを頼むため
  const { x, y, z } = crew.leader.position;
  placeCamera(camera, { ...view }, { x, y: y + 0.75, z }, view.distance, 0);
  // 頼めなくても、描くときに作られるので、起動は止めない
  const order = async () => document.hidden || drawing.order().catch(() => {});
  const ordered = order();
  const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const shake = new Shake(() => lessMotion.matches);

  const audio = createAudio({
    Context: window.AudioContext, storage: openStorage(), isHidden: () => document.hidden,
  });
  const huntView = await HuntView.load(load, scene, characters, listener);
  const scareView = new ScareView(scene, huntView.models);
  screens.concert = new ConcertView({
    characters, audio, scene, bounds, walls: () => around.obstacles(), villagersAt: (p) => views[areas.indexOf(world.areaAt(p))].villagers,
  });

  const errands = createErrands({
    crew, around, screens, scene, camera, clock, shop, hud, markers, minimap, guide, held, huntView, scareView,
    askingClient: actions.askingClient, holdNight: day.hold, showQuitting,
  });
  const hear = createSound({ audio, listener, crew, around, screens, lending, view, wallet, addItem, takeNews: errands.takeNews });
  addItem(() => notice.show()).textContent = "依頼の掲示板";

  const walking = createWalking({ crew, around, screens, features, flight, shop, view, held, canFly: actions.canFly, trailing });
  const step = createSteps({
    crew, around, screens, features, camera, view, held, shake, hud, clock, guide, touchMenu, walking, home, waterside, day, errands, stepCooking, hear,
    stepDriving: createDriving({ crew, around, spare, destruction, shake, listener, hud, view, held }),
    stepShopping: createShoppingShot({ crew, view, stepOnFoot: walking.stepOnFoot }),
    stepStreets: createStreets({ crew, around, spare, lending, borrowView, destruction, debris, plantBreak, propBreak, damageLooks, shop, clock, camera, listener }),
  });
  const later = new Later();
  later.add(around.buildRest());
  later.add(drawFaces(renderer, looks, touchMenu.showFace));
  await reach(0.9, "遊びを用意しています…");

  const shared = { characters, cars, view, views, areas, bounds, flight, shop, album, destruction, debris, held, quality, camera, audio, listener, features };
  const { daylight, sky } = built;
  const town = openTown({
    crew, around, screens, features, clock, flight, hud, shop, touchMenu,
    parts: {
      ...shared, scene, world, sea, wallet, markers, minimap, propBreak, load, villagerModels, boards, daylight, sun, sky, garage, later,
      applyPurchases, shopPanel: screens.shop, redecorate: home.redecorate, toggleTogether, select, crew, around,
    },
  });
  features.add(createStatus({ crew, screens, flight, shop, repair, actions, features }));
  for (const create of FEATURES) features.add(await create(town));

  around.visit(crew.leader.position);
  await reach(0.96, "もうすぐ始まります…");
  // 物理の初めての計算は長い。遊び始めてから行うと、最初の数歩が止まって見える
  step(TICK_SECONDS);
  // 遊びが足した物の分も、ここで頼む
  await Promise.all([ordered, order()]);
  // 遊びがそろう前に描き始めたり、描いたコマの外で消したりすると、隠れて見えない重いコマが起動に余分に入る
  const frames = startFrames({ town: built, around, screens, features, parcel: errands.parcel, step, quality, drawing, later, measuring: Boolean(chosen("meter")), bench });
  // 1コマも描かないうちに消すと、最初の絵の支度の間、何もない画面で止まって見える。
  // 裏に回したタブでは描く機会が来ないので待たない
  if (!document.hidden) await frames.next();
  finish();
  performance.mark("ready");
  const game = openGame({ crew, around, screens, clock, frames, parts: { ...shared, lending } });
  /** @type {Window & { game?: object }} */ (window).game = game;
  await bench?.run(game, crew, frames);
}

start().catch((error) => {
  console.error(error);
  fail(error.message);
});
