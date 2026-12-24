// 行動ボタンとジャンプのボタンが、いま何に働くか。
import { footTargetOf, jumpActionOf } from "../action.ts";
import { CAST } from "../cast.js";
import { JUMP_SPEED } from "../character.js";
import { mayFly } from "../flying.ts";
import { DISHES, mealSpotAt, mealSpotsIn } from "../meal.ts";
import { KITCHEN_TITLE } from "../notice-board.ts";
import { jumpSpeedFor, talentOf } from "../talents.ts";

// 演奏を始める場所からの距離。依頼の開始の光と同じ
const STAGE_REACH = 1.5;
const ASK = "依頼をきく";

/**
 * @param {{
 *   crew: import("./crew.js").Crew, around: import("./surroundings.ts").Surroundings, screens: import("./screens.ts").Screens,
 *   features: import("../features.ts").Features, flight: import("../flying.ts").Flight, lending: import("../borrow.ts").Lending,
 *   waterside: ReturnType<typeof import("./water.js").createWaterside>, shop: import("../shop.ts").Shop, listener: import("../sounds.ts").Listener,
 *   counter: { x: number, z: number, r: number }, noticeSpot: { x: number, z: number, r: number }, kitchen: any, say: (text: string) => void,
 * }} parts
 */
export function createActions({ crew, around, screens, features, flight, lending, waterside, shop, listener, counter, noticeSpot, kitchen, say }) {
  const { sea, world } = around;
  const mealSpots = world.areas.flatMap(mealSpotsIn);
  const standsIn = (spot) => {
    const { x, z } = crew.leader.position;
    return !crew.driving && Math.hypot(x - spot.x, z - spot.z) < spot.r;
  };
  const atShop = () => standsIn(counter);
  const atNotice = () => standsIn(noticeSpot);

  /** 依頼を持ち、いま話しかけている住人。 */
  const talkingClient = () => (crew.driving || around.board.active ? undefined
    : around.near.flatMap(({ villagers }) => villagers.list).find((v) => v.post && v.talking && around.board.questOf(v.who)));
  const stageTarget = () => {
    const { position } = crew.leader;
    const spot = !around.board.active && around.board.spot?.start;
    const gap = spot && Math.hypot(position.x - spot.x, position.z - spot.z);
    return spot && gap < STAGE_REACH && { gap };
  };
  /** 歩いているときに行動ボタンが働く相手。停めた車、依頼のある住人、止まった町の車のうち、いちばん近いもの。 */
  const footTarget = () => {
    const { position } = crew.leader;
    const gap = sea.rentalGap(position);
    return footTargetOf(position, { car: crew.nearestCar(), client: talkingClient(), offer: lending.offer(position), ring: gap !== null && { gap }, stage: stageTarget(), meal: mealSpotAt(mealSpots, position), feature: features.target({ x: position.x, z: position.z, indoors: false }) });
  };
  /** @type {any} 行動ボタンに、いま「依頼をきく」と出している住人。 */
  let asked;
  /** 行動ボタンに「依頼をきく」が出る住人。探し直すと、案内の1行がボタンと違う相手を指すことがある。 */
  const askingClient = () => (crew.driving || flight.flyer || screens.indoors.active || around.board.active ? undefined : asked);

  const eat = (spot) => screens.meal.start(spot, crew.leader, crew.companions);

  function useIndoors() {
    const { position } = crew.leader;
    if (screens.indoors.atExit(position)) screens.indoors.leave(crew.leader);
    else features.target({ x: position.x, z: position.z, indoors: true })?.use();
  }

  function talkTo({ who, x, z }) {
    const { board } = around;
    if (who !== kitchen?.who) return board.accept(who);
    screens.notice.started(KITCHEN_TITLE);
    const { name, price } = DISHES[kitchen.dish];
    return screens.ramen.offer({ name: "出前", note: board.questOf(who).title, pick: () => board.accept(who) },
      { name: `${name}を食べる`, note: `${price}円、90秒間足が速くなる`, pick: () => eat({ dish: kitchen.dish, who, look: { x, z } }) });
  }

  /** 行動ボタン。 */
  function use() {
    const { shop: shopPanel, notice, ramen, decor, photo, meal, concert, indoors } = screens;
    if (concert?.active) return;
    if (notice.open) return notice.hide();
    if (features.open) return features.close();
    // 構えている間は、下の画面より写真の画面を先に閉じる
    if (photo.open) return photo.cancel();
    if (features.busy) return features.busy.use();
    if (meal.active) return meal.cancel();
    if (shopPanel.open) return shopPanel.hide();
    if (ramen.open) return ramen.hide();
    if (decor.open) return decor.hide();
    // 乗り物や扉や住人には、下りてから
    if (flight.flyer) return;
    if (indoors.active) return useIndoors();
    const { position } = crew.leader;
    if (!crew.driving && indoors.nearDoor(position)) {
      const reason = indoors.enter(crew.leader, crew.together, around.board);
      if (reason) say(reason);
      return;
    }
    if (atShop()) return shopPanel.show(crew.active, CAST[crew.active].name);
    if (atNotice()) return notice.show();
    // 走行中に押されたら、先に止まってから降りる
    if (crew.driving) {
      crew.leaving = true;
      return;
    }
    const target = footTarget();
    if (target?.client) return talkTo(target.client);
    if (target?.feature) return target.feature.use();
    if (target?.stage) return around.board.begin();
    if (target?.meal) return eat(target.meal);
    if (target?.car) return crew.getIn(target.car);
    if (target?.ring) return waterside.toggleRing();
    if (target?.offer) lending.lend(target.offer, around.obstacles(), crew.bounds, position);
  }

  /** 部屋の中での行動ボタンの言葉。働く相手がなければ undefined。 */
  const labelIndoors = () => {
    const { x, z } = crew.leader.position;
    return features.busy?.label ?? (screens.indoors.atExit({ x, z }) ? "外に出る" : features.target({ x, z, indoors: true })?.label);
  };
  /** 町での行動ボタンの言葉と、出すかどうか。 */
  function labelOutdoors() {
    const { driving } = crew;
    const { meal, indoors } = screens;
    const atHome = !driving && indoors.nearDoor(crew.leader.position);
    const target = !driving && footTarget();
    const label = features.busy ? features.busy.label : meal.active ? "やめる" : driving ? "降りる" : atShop() ? "お店に入る" : atNotice() ? "掲示板を見る" : atHome ? indoors.doorLabel(crew.leader.position)
      : target?.meal ? `${DISHES[target.meal.dish].name}を食べる（${DISHES[target.meal.dish].price}円）`
      : target?.feature ? target.feature.label
      : target?.client ? ASK : target?.stage ? "演奏する" : target?.ring ? (waterside.ringLent ? "うきわを返す" : "うきわを借りる")
        : target?.offer ? "代わってもらう" : "車に乗る";
    asked = label === ASK ? target.client : undefined;
    const works = Boolean(features.busy || meal.active || driving || atShop() || atNotice() || atHome || target);
    return { label, works };
  }

  const jumpAction = () => jumpActionOf(around.board, { driving: crew.driving, indoors: screens.indoors.active }) ?? (crew.driving ? null : features.action);
  const canFly = () => !screens.concert.active && mayFly({
    owned: shop.owned.has("propeller"), driving: crew.driving, indoors: screens.indoors.active, wet: crew.leader.depth > 0,
    action: jumpAction(), stage: around.board.stage,
  });
  /** 空中で押し直したら飛び始める。 */
  const hop = (repeated) => {
    const character = crew.leader;
    if (flight.flyer || features.busy) return;
    if (!repeated && !character.grounded && canFly()) flight.start(character);
    else character.jump(jumpSpeedFor(talentOf(character.name), shop.effect.jumpSpeed ?? JUMP_SPEED));
  };
  // カメラを構えている間の Space はシャッター。押し続けで何枚も撮れないようにする
  const jump = (repeated) => {
    const { shop: shopPanel, notice, ramen, decor, photo, meal, concert } = screens;
    if (photo.open) return repeated || photo.shoot();
    if (meal.active) return repeated || meal.cancel();
    if (crew.driving || shopPanel.open || decor.open || ramen.open || notice.open || features.open) return;
    if (concert?.active && !repeated) listener.emit("drum");
    (jumpAction()?.use ?? hop)(repeated);
  };

  return { use, jump, jumpAction, canFly, askingClient, labelIndoors, labelOutdoors };
}
