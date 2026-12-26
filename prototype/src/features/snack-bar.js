// 海の家で食べ物を買い、海を向くいすに座って休む。決まりは areas/beach/snack-bar.ts、座標は cape.ts。
import { ORDER, SEATS, standSpotOf } from "../areas/beach/cape.ts";
import { snackModel } from "../areas/beach/cape-view.js";
import { Rest, snackRefusal, SNACKS } from "../areas/beach/snack-bar.ts";
import { EFFECTS } from "../meal.ts";
import { applyPose, releasePose } from "../pose.js";
import { createSheet, element } from "../sheet.js";

const ORDER_REACH = 1.1;
const SEAT_HEIGHT = 0.12;
// いすから離れていたら、ほかの遊びが置き直したとみなす
const MOVED = 1;
// いすの後ろ上から、海を向いて映す
const VIEW = { yaw: Math.PI, pitch: 0.38 };
const DISTANCE = 6;

export function create(town) {
  const beach = town.world.areas.find(({ id }) => id === "beach");
  if (!beach) return { id: "snack-bar" };
  const world = ({ x, z }) => ({ x: x + beach.center.x, z: z + beach.center.z });
  const order = world(ORDER);
  const seats = SEATS.map(world);
  const rest = new Rest();
  const sheet = createSheet({ id: "snack-bar", title: "海の家" });
  /** 座っている間の { sitters, back, time }。 */
  let at = null;

  const put = (character, { x, z }, height) => {
    character.position.set(x, height, z);
    character.ground = height;
    character.verticalSpeed = 0;
    character.speed = 0;
    character.following = false;
  };

  function sit(id) {
    const { leader } = town;
    const friends = town.together ? town.characters.filter((c) => c !== leader) : [];
    const sitters = [leader, ...friends].map((character, i) => {
      const food = snackModel(id);
      food.position.set(0, 0.34, 0.44);
      character.object.add(food);
      put(character, seats[i], SEAT_HEIGHT);
      character.object.rotation.y = 0;
      return { character, seat: seats[i], food };
    });
    at = { sitters, back: { yaw: town.view.yaw, pitch: town.view.pitch }, time: 0 };
    Object.assign(town.view, VIEW);
    rest.sit(id);
  }

  /** move が false なら、ほかの遊びが置いた場所を変えない。 */
  function stand(move = true) {
    if (!at) return;
    for (const { character, seat, food } of at.sitters) {
      releasePose(character);
      food.removeFromParent();
      character.ground = 0;
      if (move) put(character, standSpotOf(seat), 0);
    }
    Object.assign(town.view, at.back);
    at = null;
    rest.stand();
  }

  function choose(id) {
    sheet.hide();
    const refused = snackRefusal(id, town.shop.wallet.money, {
      driving: town.driving, mission: town.board.active, concert: town.concert,
      inWater: town.leader.depth > 0, tumbling: town.leader.tumbling > 0,
    });
    if (refused) return town.say(refused);
    sit(id);
  }

  function open() {
    if (town.occupied) return town.say("いまは、注文できないよ");
    sheet.body.replaceChildren();
    for (const [id, { name, price, effect }] of Object.entries(SNACKS)) {
      const button = element("button", `${name}（${price}円） ${EFFECTS[effect].note}`, element("p", "", sheet.body), { type: "button" });
      button.addEventListener("click", () => choose(id));
    }
    sheet.show();
  }

  const leave = () => ({ label: "立つ", use: () => stand() });

  return {
    id: "snack-bar",
    rest,
    get open() { return sheet.open; },
    get box() { return sheet.box; },
    close: () => sheet.hide(),
    get busy() { return at && leave(); },
    /** ジャンプのボタンでも立てるようにし、座ったまま跳ばせない。 */
    get action() { return at && leave(); },
    get shot() {
      if (!at) return null;
      const [first, second] = seats;
      return { focus: { x: (first.x + second.x) / 2, y: 0.8, z: first.z + 1.5 }, distance: DISTANCE };
    },
    target({ x, z, indoors }) {
      if (indoors || at || town.driving) return null;
      const gap = Math.hypot(x - order.x, z - order.z);
      return gap < ORDER_REACH ? { gap, label: "海の家で注文する", use: open } : null;
    },
    drive: (character) => (at?.sitters.some((s) => s.character === character) && character !== town.leader
      ? { direction: { x: 0, z: 0 } } : null),
    step(dt, { indoors, paused }) {
      if (!at || paused) return;
      const [{ character, seat }] = at.sitters;
      if (indoors || town.driving || town.leader !== character
        || Math.hypot(character.position.x - seat.x, character.position.z - seat.z) > MOVED) return stand(false);
      at.time += dt;
      const eaten = rest.update(dt, town.shop);
      if (eaten) {
        for (const { food } of at.sitters) food.removeFromParent();
        const { effect } = SNACKS[eaten.id];
        town.say(eaten.paid ? `ごちそうさま！ ${EFFECTS[effect].note}。海を見てひと休み` : "お金が足りないよ");
      }
      for (const sitter of at.sitters) {
        put(sitter.character, sitter.seat, SEAT_HEIGHT);
        sitter.character.object.rotation.set(0, 0, 0);
        applyPose(sitter.character, "sit", at.time);
      }
    },
  };
}
