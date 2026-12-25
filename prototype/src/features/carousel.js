// 回転木馬で遊ぶ。乗り場から無料で乗り、曲に合わせて回り、乗り場の近くへ降りる。決まりは areas/festival/carousel.ts。
import * as THREE from "three";
import {
  audible, boardingSeats, boardingSpot, Carousel, exitSpots, QUICK_STOP_SECONDS, seatAt, SOLID_RADIUS,
} from "../areas/festival/carousel.ts";
import { createCarousel } from "../areas/festival/carousel-view.js";
import { CAROUSEL_TUNE } from "../areas/festival/carousel-tune.ts";
import { CAROUSEL, PARK_HALF } from "../areas/festival/park.ts";
import { landingSpot } from "../flying.ts";
import { createLoopPlayer } from "../loop-music.ts";

const REACH = 1.2;
const SHOW_WITHIN = 95;
const CLOSE_METERS = 45;
const FADE_SECONDS = 0.8;
// これより上から見下ろすと、屋根で乗っている子が隠れる
const ROOF_PITCH = 0.45;

/** 広げる前は、茂みの中になるので置かない。 */
function defaultPlace(town) {
  const area = town.world.areas.find(({ id }) => id === "festival");
  return area?.half >= PARK_HALF ? { x: area.center.x + CAROUSEL.x, z: area.center.z + CAROUSEL.z, face: CAROUSEL.face } : null;
}

/** place は中心の位置と、乗り場の向き face。世界の座標で渡す。 */
export function create(town, place = defaultPlace(town)) {
  if (!place) return { id: "carousel" };
  const ride = new Carousel();
  const model = createCarousel(town.scene, place);
  const stand = boardingSpot(place, place.face);
  const player = createLoopPlayer(town.audio, { carousel: CAROUSEL_TUNE });
  /** 乗っている子と、その席の番号。 */
  let riders = [];
  let leaving = false;
  let sounding = false;

  const distance = () => Math.hypot(town.leader.position.x - place.x, town.leader.position.z - place.z);

  function seatRiders(dt) {
    for (const { who, seat } of riders) {
      const { x, y, z, heading } = seatAt(place, ride.angle, seat);
      who.ride(dt, new THREE.Vector3(x, y, z), heading);
    }
  }

  function join(characters) {
    const taken = riders.map(({ seat }) => seat);
    const free = boardingSeats(Infinity, ride.angle, place.face).filter((seat) => !taken.includes(seat));
    characters.slice(0, free.length).forEach((who, i) => {
      who.startRiding();
      riders.push({ who, seat: free[i] });
    });
  }

  function board() {
    if (town.features.get("friends")?.playing) return town.say("いまの遊びが終わってから、乗ろう");
    if (town.occupied || !ride.start()) return town.say("いまは乗れないよ");
    leaving = false;
    join(town.together ? [town.leader, ...town.characters.filter((c) => c !== town.leader)] : [town.leader]);
    town.say("回転木馬に乗ったよ");
  }

  function alight() {
    const bounds = town.bounds;
    const taken = [];
    const spots = exitSpots(place, place.face, riders.length);
    riders.forEach(({ who }, i) => {
      const spot = landingSpot(spots[i], {
        obstacles: [...town.obstacles(), ...town.movers(), ...town.cars.flatMap((car) => car.circles), ...taken],
        walls: [], bounds, fallback: stand,
      });
      who.getOff(spot);
      who.object.rotation.y = place.face;
      taken.push({ ...spot, r: 0.4 });
    });
    riders = [];
    leaving = false;
    town.crew.strolls.forEach((stroll) => stroll.stop());
    town.view.target = null;
    town.say("回転木馬から降りたよ");
  }

  function leave() {
    if (leaving) return;
    leaving = true;
    ride.stop(QUICK_STOP_SECONDS);
  }

  return {
    id: "carousel",
    player,
    ride,
    get every() { return riders.length || distance() < CLOSE_METERS ? 0 : 1 / 15; },
    get riding() { return riders.length > 0; },
    get aboard() { return riders.length > 0; },
    /** 町の曲は、これが true の間は止める。 */
    get sounding() { return sounding; },
    /** 席の上からは開き直せないので、乗っている間に残す場所は乗り場にする。 */
    get ground() { return riders.length ? stand : null; },
    solids: [{ x: place.x, z: place.z, r: SOLID_RADIUS }],
    moving: model.moving,
    get busy() {
      if (!riders.length) return null;
      return { label: leaving ? "止まったら降りるよ" : "降りる", use: leave };
    },
    get shot() {
      if (!riders.length) return null;
      const { x, y, z } = town.leader.position;
      return { focus: { x, y: y + 0.6, z }, distance: Math.max(7.5, town.view.distance) };
    },
    target({ x, z, indoors }) {
      if (indoors || town.driving || riders.length) return null;
      const gap = Math.hypot(x - stand.x, z - stand.z);
      return gap < REACH ? { gap, label: "回転木馬に乗る", use: board } : null;
    },
    step(dt, { indoors, paused }) {
      const heard = town.features.get("bgm")?.on !== false && town.audio.on;
      sounding = heard && !indoors && ride.phase !== "waiting" && audible(distance(), sounding);
      player.step(sounding ? "carousel" : null, FADE_SECONDS);
      const away = distance();
      model.group.visible = away < SHOW_WITHIN;
      model.roof.visible = !(riders.length && town.view.pitch > ROOF_PITCH);
      if (indoors || paused || !dt) return;
      const event = ride.update(dt);
      model.turn(ride.angle);
      if (!riders.length) return;
      // 乗ったあとに呼ばれた仲間も、空いた席に乗る
      if (town.together && !leaving && riders.length < town.characters.length) {
        join(town.characters.filter((c) => riders.every(({ who }) => who !== c)));
      }
      seatRiders(dt);
      if (event === "stopped") alight();
    },
  };
}
