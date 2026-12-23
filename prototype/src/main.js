import * as THREE from "three";
// WASMを使わない版。共有先のCSPではWASMが禁止されていることがある
import { MeshoptDecoder } from "../node_modules/meshoptimizer/meshopt_decoder_reference.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import * as AREAS from "./areas/index.js";
import { footTargetOf, jumpActionOf } from "./action.js";
import { AreaView } from "./area-view.js";
import { createAudio, listenButtons } from "./audio.js";
import { Lending } from "./borrow.js";
import { BorrowView } from "./borrow-view.js";
import { createScene, fadeOccluders, placeCamera, TOUCH_START_DISTANCE } from "./camera.js";
import { Car } from "./car.js";
import { CAR_TYPES, COLORS, Garage, GARAGE_CARS, topSpeedOf } from "./car-types.js";
import { CAST, VILLAGERS } from "./cast.js";
import { Character, DODGE_JUMP, JUMP_SPEED, RUN_SPEED, WALK_SPEED } from "./character.js";
import { ConcertView } from "./concert-view.js";
import { createInput, createSelector } from "./controls.js";
import { DayClock } from "./daytime.js";
import { Destruction } from "./destruction.js";
import { exitSpots } from "./exit.js";
import { Flight, flightWalls, FLY_SPEED, mayFly, overhead } from "./flying.js";
import { drawFaces } from "./faces.js";
import { Features } from "./features.js";
import { FEATURES } from "./features/index.js";
import { FOLLOW_LOST, followDirection, followSlots } from "./follow.js";
import { inputDirection, turnToward } from "./movement.js";
import { MissionHud } from "./hud.js";
import { HuntView } from "./hunt-view.js";
import { DecorPanel } from "./decor-panel.js";
import { createIndoors } from "./indoors.js";
import { openDrawer } from "./drawer.js";
import { RoomDecor } from "./room-decor.js";
import { createNoticeBoard, createParcel, createShopfront, Markers } from "./markers.js";
import { DISHES, mealSpotAt, mealSpotsIn } from "./meal.js";
import { MealView } from "./meal-view.js";
import { Minimap } from "./minimap.js";
import { createMeter } from "./meter.js";
import { MissionBoard } from "./missions.js";
import { countDone, KITCHEN_TITLE } from "./notice-board.js";
import { createNotice } from "./notice-panel.js";
import { createDrawing } from "./drawing.js";
import { LEVELS, Quality } from "./quality.js";
import { RamenPanel } from "./ramen-panel.js";
import { chooseOrder, Stroll } from "./party.js";
import { createPhotoMode } from "./photo-mode.js";
import { Album } from "./photos.js";
import { createHills, createSky } from "./props/backdrop.js";
import { DamageLook } from "./props/car-damage.js";
import { Debris } from "./props/debris.js";
import { PlantBreak } from "./props/plant-break.js";
import { createPropeller } from "./props/propeller.js";
import { PropBreak } from "./props/prop-break.js";
import { createHeadlights, setLamps } from "./props/night.js";
import { createSwimRing, WaterMarks } from "./props/water.js";
import { flowWater } from "./water-surface.js";
import { createSea, openWater, SwimRing } from "./sea.js";
import { Shake } from "./shake.js";
import { ShopPanel } from "./shop-panel.js";
import { ScareView } from "./scare-view.js";
import { sightOf } from "./sight.js";
import { openStorage, Shop } from "./shop.js";
import { poseOf, shove, slide } from "./shove.js";
import { heardAt, Listener, watchPicks } from "./sounds.js";
import { createDamageSounds, hitSounds } from "./impact-sounds.js";
import { toon } from "./style.js";
import { jumpSpeedFor, runSpeedFor, talentOf } from "./talents.js";
import { Between, Ticker, TICK_SECONDS } from "./ticks.js";
import { createTouchControls, drivingInput, isTouchMode, onPress, RUN_TILT, startsWithTouch } from "./touch.js";
import { createTouchMenu } from "./touch-menu.js";
import { createGuide } from "./guide.js";
import { createRepair } from "./repair.js";
import { MAX_SPEED } from "./vehicle.js";
import { passable, threatsTo, villagerLooks } from "./villagers.js";
import { createWorld } from "./world.js";
import { ROAD_WIDTH } from "./layout.js";

const GROUND_SIZE = 420;
const BOARD_DISTANCE = 1.1;
// 演奏を始める場所からの距離。依頼の開始の光と同じ
const STAGE_REACH = 1.5;
const CAMERA_CLEARANCE = 2.6;
// 視点を手で動かした直後は、カメラを勝手に車の後ろへ戻さない
const CAMERA_REST_SECONDS = 1.5;
// 1周に約2.6秒
const TURN_SPEED = 2.4;

const PERSONAL_SPACE = 0.38;
// これより遠いキャラへ交代するときは、カメラを滑らせずに切り替える
const CAMERA_CUT_DISTANCE = 5;

const message = document.getElementById("message");
const prompt = document.getElementById("prompt");
const speedometer = document.getElementById("speed");
const help = document.getElementById("help");
const snack = document.getElementById("snack");

/** 作りかけのエリアを試せるよう、#areas=meadow,beach で入れるエリアを、#area=beach で始める場所を選べる。 */
const chosen = (name) => new URLSearchParams(location.hash.slice(1)).get(name);
function chosenAreas() {
  const names = chosen("areas")?.split(",");
  return Object.values(AREAS).filter((/** @type {{ id: string, side?: string }} */ { id, side }) => !side || !names || names.includes(id));
}

async function start() {
  const { renderer, scene, camera, sun, daylight } = await createScene({ forceWebGL: chosen("renderer") === "webgl" });
  const world = createWorld(chosenAreas());
  const { areas, bounds } = world;
  const counter = areas.find((area) => area.shop).shop;
  const sea = createSea(areas);
  const mealSpots = areas.flatMap(mealSpotsIn);
  scene.add(new THREE.Mesh(new THREE.CircleGeometry(GROUND_SIZE, 48).rotateX(-Math.PI / 2), toon("#cbe0a2")));
  createHills(scene);
  const sky = createSky(scene);

  const loader = new GLTFLoader().setMeshoptDecoder({ ...MeshoptDecoder, supported: true, ready: Promise.resolve() });
  const load = (data) =>
    loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), "");
  const characters = await Promise.all(CAST.map(async ({ name, data, x, z }) => {
    const gltf = await load(data);
    scene.add(gltf.scene);
    return Object.assign(new Character(name, gltf, x, z), { sea });
  }));

  const cars = areas.flatMap((area) => area.parking).map(({ x, z, heading }, i) => {
    const car = new Car(COLORS[i % GARAGE_CARS].hex, x, z, heading);
    car.object.add(createHeadlights());
    scene.add(car.object);
    return car;
  });

  const villagerModels = await Promise.all(
    VILLAGERS.map(async ({ data, ...look }) => ({ ...look, gltf: await load(data) })));
  const looks = villagerLooks(areas);
  const views = areas.map((area, i) => new AreaView(area, villagerModels, looks[i], scene));
  const wallet = { money: 0, done: {}, rank: 0 };
  const boards = areas.map((area) => new MissionBoard(area.missions, wallet));
  // 今いるエリア。通路にいる間は、最後にいたエリアのまま
  let here = 0;
  let board = boards[here];
  let near = views;
  const destruction = new Destruction();
  const debris = new Debris(scene);
  const waterMarks = new WaterMarks(scene, debris);
  const swimRing = new SwimRing(sea);
  const swimRingLook = createSwimRing();
  const plantBreak = new PlantBreak(destruction, views.map((v) => v.detail), debris);
  const propBreak = new PropBreak(destruction, views, debris);
  const damageLooks = cars.map((car) => new DamageLook(car.model));
  // 代わってもらった町の車。借りている間だけ cars に加わるので、傷みの見た目はその番号に置く
  const spare = new Car(COLORS[0].hex, 0, 0, 0, true);
  spare.object.add(createHeadlights());
  damageLooks.push(new DamageLook(spare.model));
  // 遊びは町の部品がそろってから作る。それまでに押されたキーが読めるよう、空の一覧を先に置く
  const features = new Features();
  const obstacles = () => [...destruction.standing(near.flatMap(({ area }) => area.obstacles)), ...features.solids];
  let crowd;
  // 町の車と住人は stepTraffic でしか動かないので、同じコマでは使い回す
  const movers = () => (crowd ??= near.flatMap(({ traffic, villagers }) => [...traffic.circles, ...villagers.circles]).concat(lending.circles));

  /** 操作中のキャラの近くだけを動かし、依頼と案内を今いるエリアのものにする。 */
  function visit(position) {
    near = views.filter(({ area }) => world.near(position).includes(area));
    views.forEach((view) => (view.awake = near.includes(view)));
    characters.forEach((c) => (c.object.visible = near.some(({ area }) => world.near(c.position).includes(area))));
    const now = areas.indexOf(world.areaAt(position));
    if (now >= 0 && now !== here) {
      here = now;
      hud.announce({ type: "arrived", name: areas[here].name });
    }
    // 受けた依頼は、よそのエリアへ行っても続ける
    if (!board.active) board = boards[here];
  }

  const markers = new Markers(scene, Object.assign({}, ...areas.map((area) => area.markers)));
  const hud = new MissionHud();
  const minimap = new Minimap(document.getElementById("map"), world);
  const parcel = createParcel();
  const secondParcel = createParcel();
  secondParcel.visible = false;
  scene.add(parcel, secondParcel);
  let time = 0;
  /** @type {{ yaw: number, pitch: number, distance: number, sinceDrag: number, target?: THREE.Vector3 }} */
  const view = { yaw: 0.5, pitch: 0.32, distance: 4.2, sinceDrag: 0 };

  let active = 0;
  const shop = new Shop(wallet, CAST.length, openStorage());
  const shopPanel = new ShopPanel(shop, { onChange: applyPurchases, onClose: () => shopPanel.hide() });
  const garage = new Garage(wallet, openDrawer(openStorage(), "garage"));
  scene.add(createShopfront(counter));
  const noticeSpot = areas.find((area) => area.notice).notice;
  scene.add(createNoticeBoard(noticeSpot));
  const notice = createNotice({
    areas, boards, wallet, say: (text) => hud.say(text),
    // 空の文字は、何も言わずに開かない
    refusal: () => (indoors.active ? "外に出てから、掲示板を見よう" : concert.active || shopPanel.open || ramen.open || photo.open || decorPanel.open || features.open || features.busy ? "" : null),
  });
  function applyPurchases() {
    characters.forEach((character, i) => character.wear(shop.outfit(i, i === active ? shopPanel.trying : null)));
    garage.syncGold(shop.isOn("gold"));
    cars.forEach((car, i) => {
      // 代わってもらった車は、ガレージで飾った姿にも金色にもしない
      if (car !== spare) {
        car.setStyle(garage.styleOf(i));
        car.setColor(garage.paintOf(i, { goldOn: shop.isOn("gold"), goldOwned: shop.owned.has("gold") }));
      }
      car.topSpeed = topSpeedOf(car.traits, shop.isOn("turbo"));
    });
  }
  // PCの起動は変えないので、描くのはタッチで始まる画面だけ。途中でタッチに替えた画面は名前を出す
  const faces = startsWithTouch() ? drawFaces(renderer, characters) : [];
  applyPurchases();
  const borrowView = new BorrowView(scene, views, spare, villagerModels, shop);
  const lending = new Lending(cars, spare, views.map(({ area, traffic }) => ({ area, traffic })), borrowView);

  const strolls = CAST.map(({ mood }) => new Stroll(mood));
  let together = false;
  let riders = [];
  let indoors = null;
  let decorPanel = null;
  let photo = null;
  const album = new Album(openStorage());
  const roomDecor = new RoomDecor(shop, openDrawer(openStorage(), "rooms"));
  const redecorate = () => indoors.decorate();
  let ramen = null;
  // 読み込みの途中に押されたキーが、作る前の演奏会を読まないようにする
  let concert = null;
  let meal = null;
  let driving = null;
  let leaving = false;
  const flight = new Flight();
  const propellers = characters.map((c) => createPropeller(c.head, c.headFromModel));
  const showActive = createSelector(CAST, select);
  const touchMenu = createTouchMenu(CAST, faces,
    { select, gather: toggleTogether, toggleNight: () => clock.toggle() });
  function select(index) {
    if (ramen?.open) return ramen.press(index);
    if (notice.open || features.open || features.busy) return;
    if (decorPanel?.open || photo?.open) return;
    // 車に乗っていないキャラへ交代したら、車が無人で走り続けないよう全員降ろす
    if (driving && !characters[index].riding) {
      driving.state.speed = 0;
      // 止まる前に降ろすと、走行中の知らせを出す機会がない
      if (driving.damage.wrecked) hud.announce({ type: "wrecked" });
      getOff();
    }
    if (characters[active].position.distanceTo(characters[index].position) > CAMERA_CUT_DISTANCE) view.target = null;
    strolls[active].stop();
    if (flight.flyer && flight.flyer !== characters[index]) flight.drop(flightWorld());
    if (indoors?.active) indoors.invite([characters[index]]);
    active = index;
    showActive(index);
    touchMenu.showActive(index);
    if (shopPanel.open) shopPanel.show(index, CAST[index].name);
  }
  select(0);
  const first = areas.find(({ id }) => id === chosen("area"));
  if (first?.side) {
    here = areas.indexOf(first);
    const spot = first.roadside(first.entry, first.roads.find((r) => r.from === first.entry).to, 0.15);
    characters.forEach((c, i) => c.position.set(spot.x + c.position.x * 0.5, 0, spot.z + (i ? 0.6 : 0)));
  }

  const othersOf = (leader) => characters.filter((c) => c !== leader);
  const circleOf = ({ position }) => ({ x: position.x, z: position.z, r: PERSONAL_SPACE });
  const walkers = () => characters.filter((c) => !c.riding && !overhead(c)).map(circleOf);
  /** 飛んでいるキャラが下りる所をふさぐもの。 */
  const flightWorld = () => ({
    obstacles: obstacles(), bounds,
    others: [...cars.flatMap((c) => c.circles), ...movers(), ...characters.filter((c) => !c.riding && !c.flying).map(circleOf)],
  });
  /** 乗っている順。運転手が先頭。 */
  const seated = () => [characters[active], ...riders.filter((c) => c !== characters[active])];
  const nearestCar = (leader) => {
    const [car] = cars.filter((c) => !c.damage.wrecked).sort((a, b) => a.distanceTo(leader.position) - b.distanceTo(leader.position));
    return car && car.distanceTo(leader.position) < BOARD_DISTANCE ? car : null;
  };

  function getIn(car) {
    driving = car;
    leaving = false;
    riders = together ? characters : [characters[active]];
    riders.forEach((c) => c.startRiding());
  }

  const gather = document.getElementById("gather");
  function showGather() {
    const key = document.createElement("span");
    key.className = "key";
    key.textContent = "（F）";
    gather.replaceChildren(together ? "解散する" : "みんなを呼ぶ", key);
    touchMenu.showTogether(together);
  }
  function toggleTogether() {
    if (shopPanel.open || decorPanel.open || ramen.open || photo.open || notice.open || features.open) return;
    together = !together;
    strolls.forEach((stroll) => stroll.stop());
    characters.forEach((c) => (c.following = false));
    if (together && driving) {
      const [door] = driving.exits();
      const waiting = characters.filter((c) => !c.riding);
      // 町の反対側から飛んでこないよう、車のそばから乗せる
      waiting.filter((c) => driving.distanceTo(c.position) > FOLLOW_LOST).forEach((c) => c.position.set(door.x, 0, door.z));
      waiting.forEach((c) => c.startRiding());
      riders = characters;
    }
    if (together && indoors.active) indoors.invite(characters);
    showGather();
    hud.announce({ type: together ? "together" : "free" });
  }
  showGather();
  onPress(gather, toggleTogether);

  function getOff() {
    const riding = seated();
    const spots = exitSpots(driving, riding.length, {
      walls: obstacles(), others: [...cars.flatMap((c) => c.circles), ...movers(), ...walkers()], bounds, space: PERSONAL_SPACE,
    });
    riding.forEach((character, i) => character.getOff(spots[i]));
    driving = null;
    riders = [];
    leaving = false;
  }

  const atShop = () => {
    const { x, z } = characters[active].position;
    return !driving && Math.hypot(x - counter.x, z - counter.z) < counter.r;
  };

  const atNotice = () => {
    const { x, z } = characters[active].position;
    return !driving && Math.hypot(x - noticeSpot.x, z - noticeSpot.z) < noticeSpot.r;
  };

  /** 依頼を持ち、いま話しかけている住人。 */
  const talkingClient = () => (driving || board.active ? undefined
    : near.flatMap(({ villagers }) => villagers.list).find((v) => v.post && v.talking && board.questOf(v.who)));
  /** 歩いているときに行動ボタンが働く相手。停めた車、依頼のある住人、止まった町の車のうち、いちばん近いもの。 */
  const footTarget = () => {
    const { position } = characters[active];
    const gap = sea.rentalGap(position);
    return footTargetOf(position, { car: nearestCar(characters[active]), client: talkingClient(), offer: lending.offer(position), ring: gap !== null && { gap }, stage: stageTarget(), meal: mealSpotAt(mealSpots, position), feature: features.target({ x: position.x, z: position.z, indoors: false }) });
  };
  const stageTarget = () => {
    const { position } = characters[active];
    const spot = !board.active && board.spot?.start;
    const gap = spot && Math.hypot(position.x - spot.x, position.z - spot.z);
    return spot && gap < STAGE_REACH && { gap };
  };
  /** 行動ボタンに「依頼をきく」が出る住人。案内の1行が、ボタンと違う相手を指さないようにする。 */
  const askingClient = () => (driving || flight.flyer || indoors.active || atShop() || atNotice() || indoors.nearDoor(characters[active].position)
    ? undefined : footTarget()?.client);

  function quit() {
    // 依頼の途中でなければ、同じボタンは掲示板の案内をやめる
    if (!board.active) return notice.cancel();
    const event = board.cancel();
    if (event) hud.announce(event);
  }
  const quitButton = document.getElementById("quit");
  onPress(quitButton, quit);

  function use() {
    if (concert?.active) return;
    if (notice.open) return notice.hide();
    if (features.open) return features.close();
    if (features.busy) return features.busy.use();
    if (meal.active) return meal.cancel();
    if (shopPanel.open) return shopPanel.hide();
    if (ramen.open) return ramen.hide();
    if (decorPanel.open) return decorPanel.hide();
    if (photo.open) return photo.cancel();
    // 乗り物や扉や住人には、下りてから
    if (flight.flyer) return;
    const { position } = characters[active];
    if (indoors.active) {
      if (indoors.atExit(position)) indoors.leave(characters[active]);
      else features.target({ x: position.x, z: position.z, indoors: true })?.use();
      return;
    }
    if (!driving && indoors.nearDoor(position)) {
      const reason = indoors.enter(characters[active], together, board);
      if (reason) hud.say(reason);
      return;
    }
    if (atShop()) return shopPanel.show(active, CAST[active].name);
    if (atNotice()) return notice.show();
    // 走行中に押されたら、先に止まってから降りる
    if (driving) {
      leaving = true;
      return;
    }
    const target = footTarget();
    if (target?.client) {
      const { who } = target.client;
      if (who !== kitchen?.who) return board.accept(who);
      notice.started(KITCHEN_TITLE);
      const { x, z } = target.client;
      const { name, price } = DISHES[kitchen.dish];
      return ramen.offer({ name: "出前", note: board.questOf(who).title, pick: () => board.accept(who) },
        { name: `${name}を食べる`, note: `${price}円、90秒間足が速くなる`, pick: () => eat({ dish: kitchen.dish, who, look: { x, z } }) });
    }
    if (target?.feature) return target.feature.use();
    if (target?.stage) return board.begin();
    if (target?.meal) return eat(target.meal);
    if (target?.car) return getIn(target.car);
    if (target?.ring) {
      hud.say(swimRing.toggle(active) ? "うきわを借りたよ！" : "うきわを返したよ");
      return wearRing();
    }
    if (target?.offer) lending.lend(target.offer, obstacles(), bounds, position);
  }
  onPress(prompt, use);
  const eat = (spot) => meal.start(spot, characters[active], together ? othersOf(characters[active]) : []);
  function wearRing() {
    characters.forEach((c, i) => (c.floating = i === swimRing.wearer));
    swimRingLook.removeFromParent();
    if (swimRing.wearer !== null) characters[swimRing.wearer].object.add(swimRingLook);
  }
  const repair = createRepair({
    cars, shop,
    reach: (car, position) => car.distanceTo(position) < BOARD_DISTANCE,
    say: (text) => hud.say(text),
    now: () => ({ driving, position: characters[active].position, busy: shopPanel.open || ramen.open || indoors.active || photo.open || notice.open || features.open || Boolean(features.busy) || Boolean(flight.flyer) }),
  });

  const closePanels = () => {
    shopPanel.hide();
    decorPanel.hide();
    photo.cancel();
    ramen.hide();
    notice.hide();
    features.close();
    meal.cancel();
  };
  const decorateButton = document.getElementById("decorate");
  function decorate() {
    if (photo.open || features.open) return;
    if (decorPanel.open) decorPanel.hide();
    else if (indoors.decorable) decorPanel.show();
  }
  onPress(decorateButton, decorate);

  const jumpAction = () => jumpActionOf(board, { driving, indoors: indoors.active }) ?? (driving ? null : features.action);
  const canFly = () => !concert.active && mayFly({
    owned: shop.owned.has("propeller"), driving, indoors: indoors.active, wet: characters[active].depth > 0,
    action: jumpAction(), stage: board.stage,
  });
  /** 空中で押し直したら飛び始める。 */
  const hop = (repeated) => {
    const character = characters[active];
    if (flight.flyer || features.busy) return;
    if (!repeated && !character.grounded && canFly()) flight.start(character);
    else character.jump(jumpSpeedFor(talentOf(character.name), shop.effect.jumpSpeed ?? JUMP_SPEED));
  };
  // カメラを構えている間の Space はシャッター。押し続けで何枚も撮れないようにする
  const jump = (repeated) => {
    if (photo.open) return repeated || photo.shoot();
    if (meal.active) return repeated || meal.cancel();
    if (driving || shopPanel.open || decorPanel.open || ramen.open || notice.open || features.open) return;
    if (concert?.active && !repeated) listener.emit("drum");
    (jumpAction()?.use ?? hop)(repeated);
  };
  const jumpButtons = ["jump", "space-does"].map((id) => document.getElementById(id));
  const held = createInput(renderer.domElement, view, jump, select, use, toggleTogether, () => closePanels(), () => repair.use(), decorate, () => photo.toggle());
  createTouchControls(held, jump);
  const guide = createGuide(renderer.domElement, touchMenu.addItem);
  // 「☰」の項目は足した順に並ぶ。「操作の説明」までの並びは変えず、音の入り切りより前に置く
  const quitItem = touchMenu.addItem(quit);
  quitItem.textContent = "依頼をやめる";
  touchMenu.addItem(() => photo.toggle()).textContent = "写真を撮る";
  if (isTouchMode()) view.distance = TOUCH_START_DISTANCE;
  const drawing = createDrawing(renderer, scene, camera);
  const quality = new Quality(({ pixelRatio, shadows, glow }) => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, pixelRatio));
    sun.castShadow = shadows;
    drawing.glow = glow;
  });
  if (LEVELS[chosen("quality")]) quality.pin(Number(chosen("quality")));
  let order;
  const cookingArea = areas.find((area) => area.kitchen);
  const kitchen = cookingArea?.kitchen;
  const guestSpot = kitchen && { x: kitchen.guest.x + cookingArea.center.x, z: kitchen.guest.z + cookingArea.center.z };
  ramen = new RamenPanel({
    scene, looks: villagerModels, spot: guestSpot, wallet,
    onPay: () => shop.save(), onClose: () => ramen.hide(), say: (text) => hud.say(text),
    onFinish: () => {
      countDone(wallet, KITCHEN_TITLE);
      shop.save();
    },
  });
  indoors = createIndoors({
    areas, characters, camera, view, town: scene, obstacles, bounds,
    decorOf: (id) => roomDecor.of(id), photos: () => album.onWalls(),
    roomFor: (room) => features.get("works")?.roomFor(room) ?? room,
  });
  let lookAt = null;
  const gaze = { x: 0, z: 0, share: 0 };
  decorPanel = new DecorPanel(shop, album, {
    decor: roomDecor,
    roomId: () => indoors.room.id,
    spots: () => indoors.room.decorSpots,
    onChange: redecorate,
    onLook({ id }) {
      const spot = indoors.spotAt(id);
      const { x, z } = characters[active].position;
      lookAt = spot.fits === "rug" ? { yaw: view.yaw, pitch: 0.7 } : { yaw: Math.atan2(x - spot.x, z - spot.z), pitch: 0.3 };
      Object.assign(gaze, { x: spot.x, z: spot.z });
      view.sinceDrag = 1;
    },
    onClose: () => decorPanel.hide(),
  });

  photo = createPhotoMode({
    album, view, characters,
    together: () => together,
    // 空の文字は、何も言わずに構えない
    refusal: () => (driving ? "運転中は、写真を撮れないよ" : concert.active ? "演奏が終わってから撮ろう" : flight.flyer ? "下りてから撮ろう" : shopPanel.open || decorPanel.open || ramen.open || notice.open || features.open || features.busy || meal.active || touchMenu.open ? "" : null),
    say: (text) => text && hud.say(text),
    render() {
      drawing.draw(indoors.active ? indoors.scene : scene);
      return renderer.domElement;
    },
    onAlbumChange: redecorate,
  });

  meal = new MealView({
    shop, view, bounds,
    walls: (character) => [...wallsFor(character), ...cars.flatMap((car) => car.circles), ...movers()],
    resident: (who) => views.flatMap(({ villagers }) => villagers.list).find((v) => v.who === who),
    state: () => ({
      driving: Boolean(driving), mission: board.active, concert: concert.active, photo: photo.open,
      panel: shopPanel.open || ramen.open || decorPanel.open || features.open || Boolean(features.busy), indoors: indoors.active,
      inWater: characters[active].depth > 0, tumbling: characters[active].tumbling > 0,
    }),
    say: (text) => hud.say(text),
  });

  /** 選んだ場所へ視点を向ける。途中で利用者が視点を動かしたら、そちらを優先する。 */
  function lookAtSpot(dt) {
    if (!decorPanel.open || view.sinceDrag === 0) lookAt = null;
    // 縦持ちでは画面の下半分が隠れるので、キャラを中心に映すと、奥の場所が上に切れる
    gaze.share = THREE.MathUtils.damp(gaze.share, lookAt ? 0.6 : 0, 5, dt);
    if (!lookAt) return;
    view.yaw = turnToward(view.yaw, lookAt.yaw, dt * 4);
    view.pitch = THREE.MathUtils.damp(view.pitch, lookAt.pitch, 5, dt);
  }

  /** そのキャラから見た町の物。荷物を運ぶ間は、海の浅い所までにする。 */
  const wallsFor = (character, wants = board.active && board.stage?.carry ? "wade" : "swim") =>
    openWater(obstacles(), sea.reachOf(character.position, wants));

  function stepWater(dt) {
    flowWater(dt);
    if (swimRing.update({ who: active, position: characters[active].position, driving: Boolean(driving) })) {
      wearRing();
      hud.say("うきわは、海の家にもどしたよ");
    }
    for (const { position } of waterMarks.update(dt, characters.filter((c) => c.object.visible), clock.night)) listener.emit("splash", { at: position });
  }

  function stepOnFoot(dt, input = held) {
    const boost = shop.effect.speed;
    const running = input.run || (input.stick && Math.hypot(input.stick.x, input.stick.y) >= RUN_TILT);
    const leader = characters[active];
    const others = [...cars.flatMap((car) => car.circles), ...movers()];
    const aloft = leader === flight.flyer;
    const solid = [...wallsFor(leader), ...others];
    const followers = together ? othersOf(leader) : [];
    const slots = followSlots(leader, solid, bounds);
    if (together) order = chooseOrder(followers.map((f) => f.position), slots, order);
    const slotOf = new Map(followers.map((f, i) => [f, slots[order[i]]]));
    for (const character of [leader, ...followers]) {
      const flown = aloft && character === leader;
      const talent = talentOf(character.name);
      const glide = character === leader && !flown && Boolean(talent.glide && (input.jump || input.brake));
      const { direction, speed } = character === leader
        ? {
          direction: inputDirection(flown && flight.sliding ? {} : input, view.yaw),
          speed: flown ? FLY_SPEED : (running ? runSpeedFor(talent, RUN_SPEED) : WALK_SPEED) * boost,
        }
        : followDirection(character, slotOf.get(character));
      // 操作中のキャラは仲間に道をふさがれないよう、仲間の側だけがよける
      const crowd = character === leader ? [] : othersOf(character).filter((c) => !overhead(c)).map(circleOf);
      const around = flown ? flightWalls(obstacles()) : character === leader ? solid : [...wallsFor(character), ...others];
      character.update(dt, direction, character === leader ? speed : speed * boost, [...crowd, ...around], bounds, glide);
    }
    const { x, y, z } = leader.position;
    // 跳ぶ間は景色を揺らさず半分だけ追い、飛ぶ間は画面の上に切れないよう全部追う
    return { focus: { x, y: (aloft ? y : y * 0.5) + 0.75, z }, distance: view.distance };
  }

  /** 呼ばれていない仲間は、それぞれ好きに過ごす。 */
  function stepStrolling(dt) {
    if (together) return;
    // 舞台から降ろした子は、客席の前を歩き回らせない
    if (concert.active) return;
    const parked = cars.filter((car) => car !== driving).flatMap((car) => car.circles);
    const canWalk = (from, to) => features.mayRest(to) && world.canWalk(from, to, [...openWater(obstacles(), "wade"), ...parked]);
    characters.forEach((character, i) => {
      if (i === active || character.riding || !character.object.visible) return;
      // 沖や小島に置き去りにせず、浅い所まで泳いで戻らせる
      const { direction, run, hop, speed } = features.drive(character) ?? (sea.isLeftBehind(character.position, characters[active].position)
        ? { direction: sea.homeward(character.position) } : strolls[i].update(dt, character.position, canWalk, (p) => features.mayRest(p)));
      // 壁のように車を止めると運転の邪魔になるので、住人と同じく跳び上がって下を通す
      const threats = threatsTo(character.position, [driving?.state, ...pushedCars()]);
      if (threats.length) character.jump(DODGE_JUMP);
      else if (hop) character.jump();
      // よけている車は、下を通す
      const solid = [...wallsFor(character, "wade"), ...passable([...parked, ...movers()], threats),
        ...characters.filter((c) => c !== character && !c.riding && !overhead(c)).map(circleOf)];
      character.update(dt, direction, speed ?? (run ? RUN_SPEED : WALK_SPEED), solid, bounds);
    });
  }

  function stepDriving(dt) {
    const solid = [...obstacles(), ...cars.filter((c) => c !== driving).flatMap((c) => c.circles),
      ...near.flatMap(({ traffic }) => traffic.circles)];
    const walls = obstacles();
    const roadGap = (p) => world.areaAt(p)?.distanceToRoad(p) ?? 0;
    const yields = (contact, mover) => contact.target.owner && shove(contact, mover,
      { walls, bounds, roadGap, others: solid.filter((o) => o.owner && o.owner !== contact.target.owner) });
    driving.onRough = roadGap(driving.state) > ROAD_WIDTH / 2;
    driving.update(dt, leaving ? { brake: true } : drivingInput(held), solid, bounds, destruction.fragilityOf, yields);
    destruction.apply(driving.state.hits, solid);
    shake.hit(driving.state.hits);
    for (const { name, ...sound } of hitSounds(driving.state.hits)) listener.emit(name, sound);
    seated().forEach((c, i) => c.ride(dt, driving.seat(i), driving.state.heading, driving.tilt));
    // 屋根つきの車は頭が屋根を突き抜けるので、町の車と同じく乗っている姿を見せない
    if (driving === spare) seated().forEach((c) => (c.object.visible = false));

    const { x, z, heading, speed } = driving.state;
    view.sinceDrag += dt;
    if (view.sinceDrag > CAMERA_REST_SECONDS && speed > 0.5) {
      view.yaw = turnToward(view.yaw, heading + Math.PI, dt * 2.5);
    }
    const wrecked = driving.damage.wrecked;
    if (wrecked && speed === 0) hud.announce({ type: "wrecked" });
    if ((leaving || wrecked) && speed === 0) getOff();
    return { focus: { x, y: 0.9, z }, distance: view.distance * 1.5 };
  }

  /** 移動のあとに呼ぶ。飛んでいるキャラの高さは、ここで上書きする。 */
  function stepFlight(dt) {
    flight.update(dt, { lift: held.brake || held.jump, allowed: Boolean(flight.flyer) && canFly(), ...(flight.flyer && flightWorld()) });
    propellers.forEach((propeller, i) => propeller.show(characters[i].flying, dt));
  }

  function showStatus() {
    decorateButton.hidden = !indoors.decorable || decorPanel.open;
    const does = jumpAction()?.label ?? (flight.flyer ? "上がる" : "ジャンプ");
    if (jumpButtons[0].textContent !== does) jumpButtons.forEach((o) => (o.textContent = does));
    decorateButton.firstElementChild.textContent = isTouchMode() ? "もようがえ" : "G：もようがえ";
    document.getElementById("map").style.visibility = indoors.active ? "hidden" : "";
    document.getElementById("mission").style.visibility = indoors.active ? "hidden" : "";
    document.body.classList.toggle("indoors", indoors.active);
    repair.show();
    const flightLine = document.getElementById("flight");
    flightLine.hidden = !flight.label;
    flightLine.textContent = flight.label;
    if (indoors.active) {
      const { x, z } = characters[active].position;
      const label = features.busy?.label ?? (indoors.atExit({ x, z }) ? "外に出る" : features.target({ x, z, indoors: true })?.label);
      prompt.hidden = decorPanel.open || !label;
      prompt.textContent = isTouchMode() ? label : `E：${label}`;
      return;
    }
    const atHome = !driving && indoors.nearDoor(characters[active].position);
    const target = !driving && footTarget();
    prompt.hidden = shopPanel.open || concert.active || Boolean(flight.flyer) || !(features.busy || meal.active || driving || atShop() || atNotice() || atHome || target);
    const action = features.busy ? features.busy.label : meal.active ? "やめる" : driving ? "降りる" : atShop() ? "お店に入る" : atNotice() ? "掲示板を見る" : atHome ? indoors.doorLabel(characters[active].position)
      : target?.meal ? `${DISHES[target.meal.dish].name}を食べる（${DISHES[target.meal.dish].price}円）`
      : target?.feature ? target.feature.label
      : target?.client ? "依頼をきく" : target?.stage ? "演奏する" : target?.ring ? (swimRing.wearer === null ? "うきわを借りる" : "うきわを返す")
        : target?.offer ? "代わってもらう" : "車に乗る";
    prompt.textContent = isTouchMode() ? action : `E：${action}`;
    snack.hidden = shop.effect.left === 0;
    snack.textContent = `${shop.effect.label} 残り${Math.ceil(shop.effect.left)}秒`;
    speedometer.hidden = !driving;
    if (driving) document.getElementById("speed-value").textContent = `${Math.round(Math.abs(driving.state.speed) * 3.6)} km/h`;
    document.body.dataset.mode = help.dataset.mode = driving ? "car" : "foot";
  }

  function stepTraffic(dt) {
    // 代わった車の住人は車道を歩くことがあるので、町の車に避けさせる
    const people = [...walkers(), ...lending.circles];
    const { position } = characters[active];
    const town = { walls: obstacles(), bounds, debris, seen: sightOf(camera), scary: board.play?.foes ?? [], quiet: board.active ? board.mission.clears : undefined };
    for (const view of near) view.update(dt, people, cars, position, driving ? null : position, town);
  }

  const parkedCars = () => cars.filter((car) => car !== driving);
  const pushedCars = () => [...parkedCars().map((car) => car.state),
    ...near.flatMap(({ traffic }) => traffic.cars)].filter((pose) => pose.push);

  function stepShoved(dt) {
    const owners = [...parkedCars(), ...near.flatMap(({ traffic }) => traffic.cars)];
    if (!owners.some((owner) => poseOf(owner).push)) return;
    slide(owners, dt, [...obstacles(), ...(driving?.circles ?? [])], bounds);
    parkedCars().forEach((car) => car.place());
  }

  function stepLending(dt) {
    const { position } = characters[active];
    lending.update(dt, { player: driving?.state ?? position, driving: driving === spare, visitor: driving ? null : position, seen: sightOf(camera) });
    borrowView.update(dt, lending.loan, clock.night);
  }

  const hearDamage = createDamageSounds((name, at) => listener.emit(name, { at }));

  function stepDamage(dt) {
    cars.forEach((car, i) => {
      car.damage.update(dt);
      hearDamage(car.damage, car.state);
      damageLooks[i].update(dt, car.damage, car, debris, characters[active].position);
    });
    // 町の車は見えない所へ移すときにも直るので、直った音は鳴らさない
    for (const { traffic } of near) for (const car of traffic.cars) hearDamage(car.damage, car, false);
  }

  function stepDestruction(dt) {
    if (!destruction.hasBroken) return;
    destruction.update(dt, characters[active].position, [...walkers(), ...cars.flatMap((car) => car.circles),
      ...views.flatMap(({ traffic, villagers }) => [...traffic.circles, ...villagers.passingCircles]), ...lending.circles]);
  }

  function stepMission(dt) {
    time += dt;
    guide.update(dt, held, driving);
    const { position, object } = characters[active];
    const place = driving ? driving.state : position;
    const friends = together && !driving ? othersOf(characters[active]) : [];
    const player = {
      x: place.x, z: place.z, driving: Boolean(driving), friends: friends.map((c) => c.position), reach: shop.effect.reach,
      talent: talentOf(CAST[active].name), height: driving ? 0 : position.y,
      cargo: driving?.traits.cargo ?? 1,
      // 大きな相手が跳び越える物と、画面に映る所か
      others: [...parkedCars().map((car) => car.state), ...near.flatMap(({ traffic }) => traffic.cars)], seen: (p) => sightOf(camera)(p),
    };
    const pickedBy = watchPicks(board);
    const event = board.update(dt, player);
    characters.forEach((c, i) => (c.dive = i === active ? board.play?.dive ?? 0 : 0));
    happened = { event, picked: pickedBy(event) };
    if (event) hud.announce(event);
    concert.watch(board.play);
    huntView.update(dt, board.play, characters[active], friends, clock.night);
    scareView.update(dt, board.play, characters[active], CAST[active].top, clock.night);
    clock.holdNight(Boolean(board.play?.guards));
    dayButton.hidden = clock.held;
    touchMenu.holdNight(clock.held);
    if (event?.gift) shop.receive(event.gift);
    if (event?.type === "completed") shop.save();
    if (event?.type === "started") notice.started(event.title);
    const shown = notice.view(board);
    hud.update(dt, shown, player, askingClient()?.who);
    quitButton.hidden = quitItem.hidden = !board.active && !notice.picked;
    const quitText = board.active ? "依頼をやめる" : "案内をやめる";
    if (quitItem.textContent !== quitText) quitButton.textContent = quitItem.textContent = quitText;
    // 開始の光がお客さんに重なると、姿が見分けにくい
    markers.update(ramen.open ? { targets: [] } : shown, time);

    // 荷物の数を数える依頼は、積んでいる分だけ見せる
    const loaded = board.play?.carrying ?? (board.stage?.carry ? 1 : 0);
    parcel.visible = loaded > 0;
    secondParcel.visible = loaded > 1;
    if (driving) {
      // 車では頭上だと視界の邪魔なので、ボンネットに載せる
      const spot = driving.local(0, 1);
      parcel.position.set(spot.x, 0.89, spot.z);
      parcel.rotation.y = driving.state.heading;
    } else {
      parcel.position.set(position.x, position.y + CAST[active].top, position.z);
      parcel.rotation.y = object.rotation.y;
    }
    secondParcel.position.copy(parcel.position).y += 0.42;
    secondParcel.rotation.y = parcel.rotation.y + 0.4;
    minimap.draw({
      player, heading: driving ? driving.state.heading : object.rotation.y,
      friends: characters.filter((c, i) => i !== active && !c.riding).map((c) => c.position),
      parked: cars.filter((car) => car !== driving), traffic: near.flatMap(({ traffic }) => traffic.cars), board: shown,
    });
  }

  /** 買い物中は時間を止め、着けた物が見えるよう正面から映す。 */
  function stepShopping(dt) {
    const { object } = characters[active];
    object.rotation.y = turnToward(object.rotation.y, Math.PI, dt * 8);
    view.yaw = turnToward(view.yaw, Math.PI, dt * 4);
    view.pitch = THREE.MathUtils.damp(view.pitch, 0.25, 5, dt);
    return { ...stepOnFoot(dt, {}), distance: 3.4 };
  }

  /** お手伝い中は町の時間を止め、カウンターの前のお客さんを斜め前から映す。 */
  function stepCooking(dt) {
    ramen.update(dt, clock.night);
    // 操作中のキャラと仲間がお客さんに重ならないようにする
    characters.forEach((c) => (c.object.visible &&= Math.hypot(c.position.x - guestSpot.x, c.position.z - guestSpot.z) > 4));
    view.yaw = turnToward(view.yaw, 0.7, dt * 4);
    view.pitch = THREE.MathUtils.damp(view.pitch, 0.2, 5, dt);
    return { focus: { x: guestSpot.x, y: 0.8, z: guestSpot.z }, distance: 3.6 };
  }

  const clock = new DayClock();
  const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const shake = new Shake(() => lessMotion.matches);
  const dayButton = document.getElementById("daynight");
  onPress(dayButton, () => clock.toggle());
  addEventListener("keydown", (event) => {
    if (event.code === "KeyN" && !(event.repeat || event.metaKey || event.ctrlKey || event.altKey || decorPanel.open)) clock.toggle();
  });

  function stepDaylight(dt, focus) {
    const event = clock.update(dt);
    if (event) hud.notice(event);
    const amount = clock.night;
    boards.forEach((b) => b.setNight(amount >= 0.5));
    const offset = daylight(amount);
    sun.target.position.set(focus.x, 0, focus.z);
    sun.position.copy(sun.target.position).add(offset);
    sky.position.set(focus.x, 0, focus.z);
    sky.userData.night(amount);
    setLamps(amount);
    drawing.setNight(amount);
    views.forEach((v) => v.setNight(amount));
    characters.forEach((c) => c.setNight(amount));
    showDayButton(amount);
  }

  function showDayButton(amount) {
    // 押すとどうなるかを書く
    const to = amount < 0.5 ? "よる" : "ひる";
    if (dayButton.textContent !== to) {
      dayButton.textContent = to;
      touchMenu.showNightToggle(to);
      dayButton.setAttribute("aria-label", `${to}にする（N）`);
      dayButton.title = `${to}にする（N）`;
    }
  }

  const audio = createAudio({
    Context: window.AudioContext, storage: openStorage(), isHidden: () => document.hidden,
  });
  const listener = new Listener();
  const huntView = await HuntView.load(load, scene, characters, listener);
  const scareView = new ScareView(scene, huntView.models);
  concert = new ConcertView({
    characters, audio, scene, bounds, walls: () => obstacles(), villagersAt: (p) => views[areas.indexOf(world.areaAt(p))].villagers,
  });
  const talkers = views.flatMap(({ villagers }) => villagers.list);
  let happened = {};
  // 指を置いただけでは操作と認めないブラウザがある。認められる前に始めると警告が出るので、離したときにも試す
  const startSound = () => navigator.userActivation?.hasBeenActive !== false && audio.start();
  for (const type of ["pointerdown", "pointerup", "keydown", "click"]) addEventListener(type, startSound, true);
  document.addEventListener("visibilitychange", audio.showHidden);
  listenButtons(() => listener.emit("tap"));

  const soundButton = document.getElementById("sound");
  const soundItem = touchMenu.addItem(toggleSound);
  function showSound() {
    // 押すとどうなるかを書く
    const to = audio.on ? "音を消す" : "音を鳴らす";
    soundItem.textContent = to;
    soundButton.textContent = audio.on ? "消音" : "鳴らす";
    soundButton.setAttribute("aria-label", `${to}（M）`);
    soundButton.title = `${to}（M）`;
  }
  function toggleSound() {
    audio.toggle();
    showSound();
  }
  showSound();
  touchMenu.addItem(() => notice.show()).textContent = "依頼の掲示板";
  onPress(soundButton, toggleSound);
  addEventListener("keydown", (event) => {
    if (event.code === "KeyM" && !(event.repeat || event.metaKey || event.ctrlKey || event.altKey || decorPanel.open)) toggleSound();
  });

  function hear(dt) {
    const { position, speed, depth } = characters[active];
    const sounds = listener.update(dt, {
      // 舞台の床の高さを、跳んだと数えない
      who: active, position: concert.active ? { x: position.x, y: 0, z: position.z } : position, speed: characters[active].flying ? 0 : speed, wet: depth > 0, driving: Boolean(driving), indoors: indoors.active, money: wallet.money,
      // 車を貸して待つ住人は、借りている間だけいる
      talkers: lending.loan ? [...talkers, lending.loan.resident] : talkers, ...happened,
    });
    happened = {};
    for (const { name, at, strength } of sounds) {
      const { volume, pan } = heardAt(at, position, view.yaw);
      audio.play(name, { volume: volume * strength, pan });
    }
    audio.engine(driving ? Math.abs(driving.state.speed) / MAX_SPEED : null, driving?.damage.stage > 0);
  }

  /** 部屋の中では、町の車、住人、仲間の散歩、依頼の時間を止める。 */
  function stepIndoors(dt) {
    const turn = (held.turnLeft ? 1 : 0) - (held.turnRight ? 1 : 0);
    if (turn) view.sinceDrag = 0;
    view.yaw += turn * TURN_SPEED * dt;
    lookAtSpot(dt);
    indoors.step(dt, characters[active], together, decorPanel.open || photo.open || features.busy ? {} : held, gaze);
    photo.step(dt, characters[active], together ? othersOf(characters[active]) : []);
    indoors.relax(dt, (c) => photo.open && (together || c === characters[active]));
    stepFlight(dt);
    const event = clock.update(dt);
    if (event) hud.notice(event);
    indoors.setNight(clock.night);
    guide.update(dt, held, null);
    showDayButton(clock.night);
    hud.tick(dt);
    showStatus();
  }

  const stepWorld = (dt) => {
    // 遊びの画面を読む間は、部屋の中でも町ごと止める
    if (features.open) return hud.tick(dt);
    if (indoors.active) return stepIndoors(dt);
    // 掲示板を読む間は町ごと止める。依頼の残り時間も減らさない
    if (notice.open) return hud.tick(dt);
    const shopping = shopPanel.open;
    const cooking = ramen.open;
    visit(characters[active].position);
    if (!shopping && !cooking) {
      stepShoved(dt);
      stepTraffic(dt);
      stepLending(dt);
      shop.update(dt);
      stepDestruction(dt);
      stepDamage(dt);
      plantBreak.update(dt);
      propBreak.update(dt);
      debris.update(dt);
      const turn = (held.turnLeft ? 1 : 0) - (held.turnRight ? 1 : 0);
      if (turn) {
        view.yaw += turn * TURN_SPEED * dt;
        view.sinceDrag = 0;
      }
    }
    crowd = null;
    const playing = concert.active;
    const look = playing ? concert.view : view;
    const usual = playing ? concert.step(dt, together ? [characters[active], ...othersOf(characters[active])] : [characters[active]])
      : shopping ? stepShopping(dt) : cooking ? stepCooking(dt) : driving ? stepDriving(dt)
        : meal.active ? meal.step(dt, characters[active], together ? othersOf(characters[active]) : [], held) : stepOnFoot(dt, photo.open || features.busy ? {} : held);
    const { focus, distance } = features.shot ?? usual;
    // 舞台から降りたら、見ていた場所へ滑らずに切り替える
    if (playing && !concert.active) view.target = null;
    if (!shopping) stepFlight(dt);
    stepStrolling(dt);
    photo.step(dt, characters[active], together ? othersOf(characters[active]) : []);
    stepWater(shopping ? 0 : dt);
    placeCamera(camera, look, focus, distance, dt);
    fadeOccluders(near.flatMap((v) => v.occluders), camera, look, dt);
    // view は動かさないので、視点を回す操作には響かない
    const jolt = shake.update(dt, shopping || photo.open || touchMenu.open);
    camera.translateX(jolt.x);
    camera.translateY(jolt.y);
    stepDaylight(dt, focus);
    stepMission(shopping || cooking ? 0 : dt);
    showStatus();
  };

  const step = (dt) => {
    stepWorld(dt);
    features.step(dt, { indoors: indoors.active, paused: features.open || shopPanel.open || ramen.open || notice.open });
    hear(dt);
  };

  const rendererName = /** @type {{ isWebGPUBackend?: boolean }} */ (renderer.backend).isWebGPUBackend ? "webgpu" : "webgl";
  const drawn = { get calls() { return renderer.info.render.drawCalls; }, get triangles() { return renderer.info.render.triangles; } };
  const meter = chosen("meter") ? createMeter(rendererName, drawn) : () => {};
  const ticker = new Ticker();
  const between = new Between();
  const movingObjects = () => [camera, sun, sun.target, sky, parcel, ...characters.map(({ object }) => object), ...cars.map(({ object }) => object),
    ...near.flatMap((v) => [...v.cars, ...v.people].map(({ object }) => object)), ...features.moving];
  const tick = () => {
    between.remember(movingObjects());
    step(TICK_SECONDS);
  };
  let previous;
  renderer.setAnimationLoop((now) => {
    const elapsed = (now - (previous ?? now)) / 1000;
    quality.frame(elapsed);
    previous = now;
    if (elapsed > 0) for (let ticks = ticker.take(elapsed); ticks > 0; ticks--) tick();
    else {
      // 時間を止めて描く確認では、置き直したキャラにカメラを合わせるだけにする
      between.forget();
      step(0);
    }
    between.show(ticker.progress);
    // 走る車がカメラの目の前を通ると画面全体がふさがるので、その間だけ隠す
    for (const { object } of near.flatMap((v) => v.cars)) {
      object.visible = Math.hypot(object.position.x - camera.position.x, object.position.z - camera.position.z) > CAMERA_CLEARANCE;
    }
    // お店やもようがえの画面に隠れない場所へ、キャラを寄せる
    const panel = [shopPanel, decorPanel, ramen, notice, features.panel].find((o) => o?.open);
    if (panel) {
      const { left, top } = panel.box;
      const below = left < innerWidth * 0.2;
      camera.setViewOffset(innerWidth, innerHeight,
        below ? 0 : (innerWidth - left) / 2, below ? (innerHeight - top) / 2 : 0, innerWidth, innerHeight);
    } else if (camera.view?.enabled) camera.clearViewOffset();
    drawing.draw(indoors.active ? indoors.scene : scene);
    between.restore();
    meter(elapsed);
  });

  /** 足した遊びに渡す、町の窓口。 */
  const town = {
    scene, camera, view, areas, world, views, characters, cars, sea, clock, wallet, shop, album, hud, markers, minimap, debris, destruction, propBreak,
    audio, listener, held, load, indoors, villagerModels, boards, notice, faces, bounds, flight, daylight, sun, sky, garage, quality,
    storage: openStorage(),
    get active() { return active; },
    get leader() { return characters[active]; },
    get together() { return together; },
    get driving() { return driving; },
    /** 運転中の車に乗っているキャラ。先頭が運転手。 */
    get seated() { return driving ? seated() : []; },
    get board() { return board; },
    get here() { return areas[here]; },
    get near() { return near; },
    get night() { return clock.night; },
    get concert() { return concert.active; },
    /** 遊びが足した、通れない物。 */
    get solids() { return features.solids; },
    /** ほかの遊びや画面の途中で、新しい遊びを始められない間は true。 */
    get occupied() {
      return Boolean(driving || board.active || concert.active || meal.active || flight.flyer || photo.open
        || shopPanel.open || decorPanel.open || ramen.open || notice.open || features.open || features.busy);
    },
    obstacles, movers, applyPurchases, redecorate, toggleTogether,
    /** ほかの遊びは features.get(id) で呼ぶ。 */
    features,
    say: (text) => hud.say(text),
    /** お金と買った物を残す。遊びの記録は drawer.js に残す。 */
    save: () => shop.save(),
    /** 「☰」に項目を足し、ボタンを返す。PCには「☰」がないので、addKey も使う。 */
    addMenu(label, action) {
      const item = touchMenu.addItem(action);
      item.textContent = label;
      return item;
    },
    addKey(code, action) {
      addEventListener("keydown", (event) => {
        if (event.code === code && !(event.repeat || event.metaKey || event.ctrlKey || event.altKey)) action();
      });
    },
  };
  for (const create of FEATURES) features.add(await create(town));

  visit(characters[active].position);
  message.hidden = true;
  // 開発者ツールと自動テストから状態を確かめるための窓口
  /** @type {Window & { game?: object }} */ (window).game = {
    characters, cars, view, views, areas, bounds, flight, lending, shop, meal, album, destruction, debris, held, quality, camera, clock, audio, listener, concert,
    drawn, notice, features,
    renderer: rendererName,
    get night() { return clock.night; },
    get indoors() { return indoors.active; },
    get room() { return indoors.room?.id ?? null; },
    // 描画の速さに左右されずに検査できるよう、時間だけを進める
    advance(seconds) { for (let t = 0; t < seconds; t += TICK_SECONDS) step(TICK_SECONDS); between.forget(); },
    get area() { return areas[here]; },
    get board() { return board; },
    get obstacles() { return obstacles(); },
    get traffic() { return views[here].traffic; },
    get villagers() { return views[here].villagers; },
    get active() { return active; },
    get together() { return together; },
    get driving() { return cars.indexOf(driving); },
  };
}

start().catch((error) => {
  console.error(error);
  message.hidden = false;
  message.textContent = `起動できませんでした: ${error.message}`;
});
