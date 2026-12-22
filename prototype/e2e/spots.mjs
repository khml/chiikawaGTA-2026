// 確認で何度も使う場所と、めり込みを調べる式（式はゲームの画面の中で評価する）。
import { meadow } from "../src/areas/meadow/area.js";

const { parking: PARKING } = meadow;

const [parked] = PARKING;
/** 1台目の車に乗れる場所。 */
export const door = {
  x: parked.x - Math.cos(parked.heading) * 1.4,
  z: parked.z + Math.sin(parked.heading) * 1.4,
};

/** キャラの誰かが、物や車の中にいるか。 */
export const inside = `game.characters.some(c=>[...game.obstacles,...game.cars.flatMap(k=>k.circles)].some(o=>'r' in o?Math.hypot(c.position.x-o.x,c.position.z-o.z)<o.r:c.position.x>o.minX&&c.position.x<o.maxX&&c.position.z>o.minZ&&c.position.z<o.maxZ))`;

/** 1台目の車が、物やほかの車にめり込んでいるか。 */
export const overlap = `game.cars[0].circles.some(k=>[...game.obstacles,...game.cars.slice(1).flatMap(x=>x.circles)].some(o=>{const x='r' in o?o.x:Math.max(o.minX,Math.min(k.x,o.maxX)),z='r' in o?o.z:Math.max(o.minZ,Math.min(k.z,o.maxZ));return Math.hypot(k.x-x,k.z-z)<k.r+(o.r||0)-.02}))`;
