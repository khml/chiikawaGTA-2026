// 依頼を進め、案内、地図、荷物に写す。
import { CAST } from "../cast.js";
import { createParcel } from "../markers.js";
import { sightOf } from "../sight.ts";
import { watchPicks } from "../sounds.ts";
import { talentOf } from "../talents.ts";
import { onPress } from "../touch.js";
import { groundAt } from "../terrain.ts";

/**
 * 依頼をやめるボタンと、「☰」の項目。依頼の途中でなければ、同じボタンは掲示板の案内をやめる。
 * @param {{
 *   around: import("./surroundings.js").Surroundings, notice: ReturnType<typeof import("../notice-panel.js").createNotice>,
 *   hud: import("../hud.js").MissionHud, addItem: (action: () => void) => HTMLElement,
 * }} parts
 */
export function createQuitting({ around, notice, hud, addItem }) {
  function quit() {
    if (!around.board.active) return notice.cancel();
    const event = around.board.cancel();
    if (event) hud.announce(event);
  }
  const button = document.getElementById("quit");
  onPress(button, quit);
  const item = addItem(quit);
  item.textContent = "依頼をやめる";

  return function showQuitting() {
    const { active } = around.board;
    button.hidden = item.hidden = !active && !notice.picked;
    const text = active ? "依頼をやめる" : "案内をやめる";
    if (item.textContent !== text) button.textContent = item.textContent = text;
  };
}

// 小さな地図の印は、毎秒20回動けば滑らかに見える。1刻みごとに描き直すと、動きの計算の5%を占める
const MAP_SECONDS = 1 / 20 - 0.001;

/**
 * @param {{
 *   crew: import("./crew.js").Crew, around: import("./surroundings.js").Surroundings, screens: import("./screens.js").Screens,
 *   scene: import("three").Scene, camera: any, clock: import("../daytime.ts").DayClock, shop: import("../shop.ts").Shop,
 *   hud: import("../hud.js").MissionHud, markers: import("../markers.js").Markers, minimap: import("../minimap.js").Minimap,
 *   guide: ReturnType<typeof import("../guide.js").createGuide>, held: any,
 *   huntView: import("../hunt-view.js").HuntView, scareView: import("../scare-view.js").ScareView,
 *   askingClient: () => any, holdNight: (held: boolean) => void, showQuitting: () => void,
 * }} parts
 */
export function createErrands({ crew, around, screens, scene, camera, clock, shop, hud, markers, minimap, guide, held, huntView, scareView, askingClient, holdNight, showQuitting }) {
  let sinceMap = 0;
  const { characters, cars } = crew;
  const { notice, ramen, concert } = screens;
  const parcel = createParcel();
  const secondParcel = createParcel();
  secondParcel.visible = false;
  scene.add(parcel, secondParcel);
  let time = 0;
  let happened = {};

  const playerNow = (friends) => {
    const { driving, leader } = crew;
    const place = driving ? driving.state : leader.position;
    return {
      x: place.x, z: place.z, driving: Boolean(driving), friends: friends.map((c) => c.position), reach: shop.effect.reach,
      talent: talentOf(CAST[crew.active].name), height: driving ? 0 : leader.position.y,
      cargo: driving?.traits.cargo ?? 1,
      aboard: around.features.aboard,
      // 大きな相手が跳び越える物と、画面に映る所か
      others: [...crew.parked.map((car) => car.state), ...around.near.flatMap(({ traffic }) => traffic.cars)], seen: (p) => sightOf(camera)(p),
    };
  };

  function showParcels(board) {
    const { driving } = crew;
    const { position, object } = crew.leader;
    // 荷物の数を数える依頼は、積んでいる分だけ見せる
    const loaded = board.play?.carrying ?? (board.stage?.carry ? 1 : 0);
    parcel.visible = loaded > 0;
    secondParcel.visible = loaded > 1;
    if (driving) {
      // 車では頭上だと視界の邪魔なので、ボンネットに載せる
      const spot = driving.local(0, 1);
      parcel.position.set(spot.x, groundAt(spot.x, spot.z) + 0.89, spot.z);
      parcel.rotation.y = driving.state.heading;
    } else {
      parcel.position.set(position.x, position.y + CAST[crew.active].top, position.z);
      parcel.rotation.y = object.rotation.y;
    }
    secondParcel.position.copy(parcel.position).y += 0.42;
    secondParcel.rotation.y = parcel.rotation.y + 0.4;
  }

  return {
    parcel,
    /** 前に聞いてから起きたこと。音を鳴らす側が、1度だけ受け取る。 */
    takeNews() {
      const news = happened;
      happened = {};
      return news;
    },
    step(dt) {
      time += dt;
      const { driving, leader } = crew;
      const { board } = around;
      guide.update(dt, held, driving);
      const friends = driving ? [] : crew.companions;
      const player = playerNow(friends);
      const pickedBy = watchPicks(board);
      const event = board.update(dt, player);
      characters.forEach((c, i) => (c.dive = i === crew.active ? board.play?.dive ?? 0 : 0));
      happened = { event, picked: pickedBy(event) };
      if (event) hud.announce(event);
      concert.watch(board.play);
      huntView.update(dt, board.play, leader, friends, clock.night);
      scareView.update(dt, board.play, leader, CAST[crew.active].top, clock.night);
      holdNight(Boolean(board.play?.guards));
      if (event?.gift) shop.receive(event.gift);
      if (event?.type === "completed") shop.save();
      if (event?.type === "started") notice.started(event.title);
      const shown = notice.view(board);
      hud.update(dt, shown, player, askingClient()?.who);
      showQuitting();
      // 開始の光がお客さんに重なると、姿が見分けにくい
      markers.update(ramen.open ? { targets: [] } : shown, time);
      showParcels(board);
      sinceMap += dt;
      if (dt && sinceMap < MAP_SECONDS) return;
      sinceMap = 0;
      minimap.draw({
        player, heading: driving ? driving.state.heading : leader.object.rotation.y,
        friends: characters.filter((c, i) => i !== crew.active && !c.riding).map((c) => c.position),
        parked: cars.filter((car) => car !== driving), traffic: around.near.flatMap(({ traffic }) => traffic.cars), board: shown,
      });
    },
  };
}
