// 広げた草原。#town=120 と 160 で、4つのエリアと読み込みなしで行き来できることと、描く量、1コマの時間を確かめる。
import { PASSAGE_LENGTH, SIDES, TOWN_HALF, trialHalf } from "../src/layout.js";
import { BASELINE } from "./budget.mjs";

// いまの草原の中の4か所と、外側の道の上の4か所。広さごとの違いは、外側の4か所に出る
const inner = [[0, 0, 0.5, 0.32], [-9, -3, 3.4, 0.3], [12, 0, 0, 0.3], [-10, 16, 0, 0.4]];
const outer = (half) => {
  const d = half > TOWN_HALF ? half - 14 : 20;
  return [[1, -d, Math.PI / 2, 0.28], [d, 1, 0, 0.28], [-d * 0.85, d * 0.85, 0.8, 0.28], [d * 0.85, -d * 0.85, -2.4, 0.28]];
};

export default async function ({ adv, check, down, draw, ev, ok, phone, reload, shot, tap, up, wait }) {
  const open = async (town) => {
    await ev(`history.replaceState(null,'',location.pathname+'${town ? `#town=${town}` : ""}')`);
    await reload();
  };

  /** 前へ進むキーを押し続け、中心線の上を along まで走る。 */
  async function drive(side, along, sign) {
    const { x, z } = SIDES[side];
    await ev(`game.view.yaw=${Math.atan2(-x * sign, -z * sign)};game.cars[0].state.heading=${Math.atan2(x * sign, z * sign)};game.cars[0].damage.repair()`);
    await down("KeyW", "w");
    let done = false;
    for (let i = 0; i < 80 && !done; i++) {
      await adv(0.5);
      done = await ev(`(game.cars[0].state.x*${x}+game.cars[0].state.z*${z}-${along})*${sign}>0`);
    }
    await up("KeyW", "w");
    await down("Space", " ");
    await adv(1.5);
    await up("Space", " ");
    return done;
  }

  for (const town of [120, 160]) {
    await open(town);
    const half = trialHalf(`#town=${town}`);
    const label = `${town}m`;
    await ok(`${label}：草原だけが広がる`, `game.areas.every(a=>a.half===(a.side?30:${half}))`);
    await ev("window.__opened=true;game.views.forEach(v=>v.traffic.cars.length=0)");
    const sides = await ev("game.areas.filter(a=>a.side).map(({id,name,side})=>({id,name,side}))");
    for (const { id, name, side } of sides) {
      const { x, z, at } = SIDES[side];
      const start = { x: x * 23 + Math.abs(z) * at, z: z * 23 + Math.abs(x) * at };
      await ev(`(()=>{if(game.driving===-1){Object.assign(game.cars[0].state,{x:${start.x},z:${start.z},speed:0,steer:0,heading:${Math.atan2(x, z)}});
        const s=game.cars[0].state;game.characters[game.active].position.set(s.x+Math.cos(s.heading)*1.4,0,s.z-Math.sin(s.heading)*1.4)}
        else Object.assign(game.cars[0].state,{x:${start.x},z:${start.z},speed:0,steer:0});game.view.target=null})()`);
      await adv(0.1);
      if ((await ev("game.driving")) === -1) {
        await tap("KeyE", "e");
        await adv(0.8);
      }
      const pitch = half + PASSAGE_LENGTH + 30;
      const there = await drive(side, pitch - 16, 1);
      check(`${label}：${name}へ車で行ける`, there && (await ev("game.area.id")) === id, await ev("game.area.id"));
      await shot(`${town}-${id}`);
      const back = await drive(side, 24, -1);
      check(`${label}：${name}から車で草原へ戻れる`, back && (await ev("game.area.id")) === "meadow", await ev("game.area.id"));
    }
    await ok(`${label}：行き来の間、読み込み直していない`, "window.__opened===true");
    await ev("game.board.wait()");
    await down("Space", " ");
    await adv(1);
    await up("Space", " ");
    await tap("KeyE", "e");
    await adv(0.5);
    for (const [i, [px, pz, yaw, pitch]] of outer(half).entries()) {
      await ev(`game.characters.forEach((c,i)=>c.position.set(${px}+(i%2)*0.9,0,${pz}+(i>>1)*0.9));Object.assign(game.view,{yaw:${yaw},pitch:${pitch},distance:8,target:null})`);
      await adv(0.3);
      await shot(`${town}-outer-${i}`);
    }
    await adv(0.1);
    await shot(`${town}-map`);
    await ev("document.getElementById('map').click()");
    await adv(0.1);
    await shot(`${town}-map-wide`);
  }

  const rows = [];
  for (const town of [null, 120, 160]) {
    await open(town);
    const half = trialHalf(town ? `#town=${town}` : "");
    await ev("game.quality.pin(0);if(!game.together)document.getElementById('gather').click()");
    const row = { town: town ?? 60 };
    for (const [place, views] of [["inner", inner], ["outer", outer(half)]]) {
      let triangles = 0;
      let calls = 0;
      let milliseconds = 0;
      for (const [x, z, yaw, pitch] of views) {
        await ev(`game.clock.set(0);game.characters.forEach((c,i)=>c.position.set(${x}+(i%2)*0.9,0,${z}+(i>>1)*0.9));Object.assign(game.view,{yaw:${yaw},pitch:${pitch},distance:${phone ? 8.7 : 7},target:null})`);
        await adv(0.3);
        await draw();
        const [drawn, count] = await ev("[game.drawn.triangles,game.drawn.calls]");
        triangles += drawn / views.length;
        calls = Math.max(calls, count);
        // 時間で区切ると、遅い機器では1コマも数えられないので、コマ数がそろうまで待つ
        await ev("__resume();window.__n=0;window.__since=performance.now();(function f(){if(!window.__render||__n>5)return;__n++;requestAnimationFrame(f)})()");
        while ((await ev("__n")) <= 5) await wait(200);
        milliseconds += (await ev("window.__render=false;(performance.now()-__since)/(__n-1)")) / views.length;
        // 止める前に予約されたコマが手元に届くまで待つ。届く前に次を描こうとすると、描けないと判定される
        await wait(3000);
      }
      row[place] = { triangles: Math.round(triangles), ratio: +(triangles / BASELINE).toFixed(2), calls, milliseconds: Math.round(milliseconds) };
    }
    rows.push(row);
  }
  for (const row of rows) console.log(`  測定 ${phone?.join("x") ?? "PC"} ${JSON.stringify(row)}`);
  check("3つの広さで、三角形の数と1コマの時間を測れた", rows.every(({ inner, outer }) => inner.milliseconds > 0 && outer.triangles > 0));
}
