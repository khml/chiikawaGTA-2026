// 大きな森の小さな反応。きのこの谷で弾むきのこを踏む、泉の浅瀬で水がはねる、水辺の切り株に座る。
import { DEEP_HALF, SPRING, VALLEY } from "../areas/forest/deep-plan.ts";
import { inShallows, SEAT_HEIGHT, SEATS } from "../areas/forest/spring.ts";
import { GlowPads, PADS } from "../areas/forest/valley.ts";
import { buildPads } from "../areas/forest/pads-view.js";
import { applyPose, releasePose } from "../pose.js";

const SEAT_REACH = 1;
const SPLASH_SECONDS = 0.5;
// 谷は町の角の近くにある。中心からこれより近くで消すと、谷の外れに立ったとき、目の前のきのこが消える
const NEAR = 90;
// 切り株から離れていたら、ほかの遊びが置き直したとみなす
const MOVED = 1;

/** 広げる前は、森の外になるので置かない。 */
function defaultPlace(town) {
  const area = town.world.areas.find(({ id }) => id === "forest");
  return area?.half >= DEEP_HALF ? { x: area.center.x, z: area.center.z } : null;
}

/** place は森の中心。世界の座標で渡す。 */
export function create(town, place = defaultPlace(town)) {
  if (!place) return { id: "forest-touch" };
  const valley = { x: place.x + VALLEY.x, z: place.z + VALLEY.z };
  const spring = { x: place.x + SPRING.x, z: place.z + SPRING.z };
  const pads = new GlowPads(PADS.map((p) => ({ x: valley.x + p.x, z: valley.z + p.z })));
  const view = buildPads(town.scene, pads.pads);
  const seats = SEATS.map((s) => ({ x: spring.x + s.x, z: spring.z + s.z }));
  /** 座っている子。 */
  let seated = [];
  /** 操作中の子が座った切り株。 */
  let chair = null;
  let time = 0;
  let splashed = 0;

  const distance = () => Math.hypot(town.leader.position.x - place.x, town.leader.position.z - place.z);

  function stand() {
    for (const who of seated) {
      releasePose(who);
      who.ground = 0;
      who.position.y = 0;
    }
    seated = [];
  }

  function sit(first) {
    const { leader } = town;
    const sitters = town.together ? [leader, ...town.characters.filter((c) => c !== leader)] : [leader];
    const order = [first, ...seats.map((_, i) => i).filter((i) => i !== first)];
    seated = sitters.slice(0, seats.length);
    chair = seats[first];
    seated.forEach((who, i) => {
      const seat = seats[order[i]];
      who.position.set(seat.x, SEAT_HEIGHT, seat.z);
      who.ground = SEAT_HEIGHT;
      who.speed = 0;
      who.following = false;
      who.object.rotation.y = Math.atan2(spring.x - seat.x, spring.z - seat.z);
    });
    town.crew.strolls.forEach((stroll) => stroll.stop());
    town.say("水の音が、しずかだね");
  }

  return {
    id: "forest-touch",
    pads,
    get every() { return distance() < NEAR ? 0 : 1 / 10; },
    get sitting() { return seated.length > 0; },
    get busy() {
      return seated.length ? { label: "立つ", use: stand } : null;
    },
    drive: (character) => (seated.includes(character) && character !== town.leader ? { direction: { x: 0, z: 0 } } : null),
    target({ x, z, indoors }) {
      if (indoors || town.driving || seated.length) return null;
      const gaps = seats.map((s) => Math.hypot(x - s.x, z - s.z));
      const gap = Math.min(...gaps);
      return gap < SEAT_REACH ? { gap, label: "水辺にすわる", use: () => sit(gaps.indexOf(gap)) } : null;
    },
    step(dt, { indoors, paused }) {
      view.group.visible = distance() < NEAR;
      if (indoors || paused || !dt) return;
      time += dt;
      const { leader } = town;
      const { x, z } = leader.position;
      const walker = { x, z, speed: leader.speed, driving: Boolean(town.driving), flying: leader.flying };
      const pad = pads.update(dt, walker);
      if (pad !== null) town.listener.emit("pop", { at: pads.pads[pad], strength: 0.6 });
      view.show(pads);
      splashed = Math.max(0, splashed - dt);
      if (!splashed && walker.speed > 0.2 && !walker.driving && !walker.flying && inShallows(spring, walker)) {
        town.listener.emit("splash", { at: { x, z }, strength: 0.5 });
        splashed = SPLASH_SECONDS;
      }
      if (seated.length && (leader !== seated[0] || Math.hypot(x - chair.x, z - chair.z) > MOVED)) stand();
      for (const who of seated) {
        // ほかの遊びが地面の高さを決め直しても、切り株の上に座り続ける
        who.ground = who.position.y = SEAT_HEIGHT;
        applyPose(who, "sit", time);
      }
    },
  };
}
