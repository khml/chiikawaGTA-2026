// 容量と、描く量の上限。測るエリアは #to= で受け取る。いちばん重い、4体が着ぐるみで集まった姿で測る。
import { statSync } from "node:fs";
import { LEVELS } from "../src/quality.js";

const { PAGE = "index" } = process.env;
const KIB_LIMIT = 850;
// エリアを分ける前の草原を、下の6か所から見たときに描いていた三角形の数の平均
export const BASELINE = 745_774;
export const GROWTH = 1.2;
/** 描く三角形がいちばん多い服。 */
const HEAVIEST = "pajama";
const PC_DISTANCES = [7];
// スマートフォンの始めの距離と、その1.5倍になる運転中の距離
const PHONE_DISTANCES = [5.8, 8.7];
const MEADOW_VIEWS = [[0, 0, 0.5, 0.32], [-9, -3, 3.4, 0.3], [12, 0, 0, 0.3], [1, -10, 3.1, 0.25], [-10, 16, 0, 0.4], [15, 14, 0.8, 0.9]];

export default async function ({ adv, check, draw, ev, phone, shot, together }) {
  const kib = statSync(new URL(`../dist/${PAGE}.packed.html`, import.meta.url)).size / 1024;
  check(`共有用のファイルが${KIB_LIMIT}KiB以下（${kib.toFixed(0)}KiB）`, kib <= KIB_LIMIT);

  const areas = await ev(`game.areas.filter(({id})=>location.hash.endsWith('='+id)).map(({id,name,side,center,roads})=>({id,name,side,center,spots:[0,1,2,3,4,5].map(i=>{
    const {points}=roads[Math.floor(i*roads.length/6)];return points[20]})}))`);
  // 混んだ機械では描画が遅いと影が切られ、影の分だけ少なく数えて通ってしまうので、影を付けたまま固定する
  await ev(`game.quality.level=${LEVELS.length - 1};game.quality.apply(${JSON.stringify(LEVELS[0])})`);
  await together();
  await ev(`game.shop.clothes.fill("${HEAVIEST}");game.characters.forEach((c,i)=>c.wear(game.shop.outfit(i)))`);
  check("4体が着ぐるみで集まっている", await ev(`game.together&&game.characters.every(c=>c.clothesId==="${HEAVIEST}")`));
  for (const { id, name, side, center, spots } of areas) {
    const views = side
      ? spots.map(({ x, z }, i) => [x, z, Math.atan2(x - center.x, z - center.z) + (i % 3 - 1) * 0.7, 0.3])
      : MEADOW_VIEWS;
    for (const distance of phone ? PHONE_DISTANCES : PC_DISTANCES) {
      for (const [time, clock] of [["昼", 0], ["夜", 300]]) {
        let total = 0;
        let calls = 0;
        for (const [i, [x, z, yaw, pitch]] of views.entries()) {
          await ev(`game.clock.set(${clock});game.characters.forEach((c,i)=>c.position.set(${x}+(i%2)*0.9,0,${z}+(i>>1)*0.9));Object.assign(game.view,{yaw:${yaw},pitch:${pitch},distance:${distance},target:null})`);
          await adv(0.1);
          await draw();
          await shot(`${id}-${distance}-${clock ? "night" : "day"}-${i}`);
          const [triangles, count] = await ev("[game.drawn.triangles,game.drawn.calls]");
          total += triangles;
          calls = Math.max(calls, count);
        }
        const ratio = total / views.length / BASELINE;
        const where = phone ? `${phone.join("x")}、距離${distance}の` : "";
        check(`${where}${time}の${name}で描く三角形が、元の草原の${GROWTH}倍以下（${ratio.toFixed(2)}倍、描画${calls}回）`, ratio <= GROWTH);
        console.log(`  ${where}${time}の${name}: ${ratio.toFixed(2)}倍、描画は最大${calls}回`);
      }
    }
  }
  console.log(`  ${PAGE}.packed.html: ${kib.toFixed(0)}KiB`);
}
