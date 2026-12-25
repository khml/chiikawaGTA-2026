// 木の上の家で遊ぶ。はしごから昇り、上を歩き、縁側に座り、望遠鏡で森を見渡し、ボタンで降りる。
// 昇り降りと見渡しは lookout.js、寸法は areas/forest/treehouse.ts。
import { DEEP_HALF, TREEHOUSE } from "../areas/forest/deep-plan.ts";
import { benchSpots, groundSpots, ladderFoot, TREE_DECK_HEIGHT } from "../areas/forest/treehouse.ts";
import { applyPose, releasePose } from "../pose.js";
import { createLookout } from "./lookout.js";

/** 広げる前は、森の外になるので置かない。 */
function defaultPlace(town) {
  const area = town.world.areas.find(({ id }) => id === "forest");
  return area?.half >= DEEP_HALF ? { x: area.center.x + TREEHOUSE.x, z: area.center.z + TREEHOUSE.z, face: TREEHOUSE.face } : null;
}

/** place は幹の位置と、正面の向き face。世界の座標で渡す。 */
export function create(town, place = defaultPlace(town)) {
  if (!place) return { id: "treehouse" };
  const { face } = place;
  let sitting = false;
  let time = 0;

  function stand() {
    if (!sitting) return;
    sitting = false;
    town.characters.forEach(releasePose);
  }

  function sit() {
    sitting = true;
    const seats = benchSpots(place, face, town.characters.length);
    deck.moveAll(seats, TREE_DECK_HEIGHT, (seat) => Math.atan2(seat.x - place.x, seat.z - place.z));
    town.view.yaw = face;
    town.say("ひと休み。森がよく見えるね");
  }

  const deck = createLookout(town, {
    center: place, height: TREE_DECK_HEIGHT, face, door: ladderFoot(place, face), exits: () => groundSpots(place, face),
    words: { climb: "はしごで木の家にのぼる", down: "はしごを降りる", arrived: "木の上の家に着いたよ" },
    role: {
      action: () => (sitting ? null : { label: "すわる", use: (repeated) => repeated || sit() }),
      busy: () => (sitting ? { label: "立つ", use: stand } : null),
      left: stand,
    },
  });

  return Object.defineProperties({
    id: "treehouse",
    finish(dt, now) {
      deck.settle(dt, now);
      if (!sitting || !deck.aloft) return;
      time += dt;
      town.characters.forEach((c) => applyPose(c, "sit", time));
    },
    get sitting() { return sitting; },
  }, Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(deck)).filter(([key]) => !["settle", "up"].includes(key))));
}

/** 天気が霧を、置き物の遊びがキャラクターの地面を決めるので、仕上げはその後に並べる。 */
export function createSettle(town) {
  return { id: "treehouse-settle", step: (dt, now) => town.features.get("treehouse").finish?.(dt, now) };
}
