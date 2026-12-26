// 居場所のある4人の住人。話しかけるたびの吹き出しと、頭や屋根に隠れないかを画面写真で確かめる。
import { NIGHT_TIME } from "../src/daytime.ts";
import { remarksFor, RESIDENT_VOICES } from "../src/voices.ts";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.layout, paths.cast, paths.character, paths.onFoot, paths.streets, paths.residents],
  suites: [{ name: "residents" }],
};

export default async function ({ adv, check, ev, go, shot }) {
  await ev("game.views.forEach(v=>v.traffic.cars.length=0)");
  // 山の住人は予定を持たず、いつも持ち場にいるので、山の確認（area-mountain、mountain-life）で見る
  const posts = await ev("game.views.flatMap((v,a)=>v.people.map((p,k)=>({a,k,...p.state})).filter(p=>p.post&&game.features.get('routine').stateOf(p.who)))");
  check("居場所のある住人が4人いる", posts.length === 4, posts.map((p) => p.who).join());
  const strayed = await ev(`${JSON.stringify(posts.map(({ a, k, who, x, z }) => ({ a, k, who, x, z })))}
    .filter(({a,k,x,z})=>{const s=game.views[a].people[k].state;return Math.hypot(s.x-x,s.z-z)>0.01}).map(p=>p.who)`);
  check("朝は、4人が持ち場にいる", strayed.length === 0, strayed.join());

  for (const { a, k, who, x, z, reach, post: { face } } of posts) {
    const voice = RESIDENT_VOICES[who];
    // 昼になると持ち場を離れるので、1人ごとに朝へ戻す
    await ev("game.clock.set(0)");
    const at = (distance) => ({ x: x + Math.sin(face) * distance, z: z + Math.cos(face) * distance });
    const stand = async (distance) => {
      const p = at(distance);
      await go(p.x, p.z);
      await adv(0.4);
      return ev(`game.views[${a}].people[${k}].bubble.text`);
    };
    await stand(reach + 6);
    const greeted = await stand(reach + 0.8);
    check(`${who}は、近づくと専用のあいさつをする`, greeted === voice.greeting, `${greeted}`);

    const said = [];
    for (let talk = 0; talk < voice.lines.length; talk++) {
      said.push(await stand(reach - 0.15));
      if (talk === 0) {
        // 住人の正面を空けるため、主人公は斜め前へ寄せる。着いた知らせが消えるのも待つ
        // 料理番は店の壁があるので、寄せる角度を浅くする
        const turn = face + (who === "cook" ? 0.65 : 1.1);
        const side = { x: x + Math.sin(turn) * (reach - 0.15), z: z + Math.cos(turn) * (reach - 0.15) };
        await go(side.x, side.z);
        await ev(`Object.assign(game.view,{yaw:${face - 0.1},pitch:0.35,distance:4.5,target:null})`);
        await adv(3);
        // 操作の案内が住人と吹き出しに重なるので、写真の間だけ隠す
        await ev("document.head.insertAdjacentHTML('beforeend','<style id=bare>body>:not(canvas){visibility:hidden!important}</style>')");
        // 手前に停めた車が住人を隠さないように、写真の間は消す
        await ev("game.views.forEach(v=>v.cars.forEach(c=>c.object.visible=false))");
        await adv(0.05);
        const shown = await ev(`game.views[${a}].people[${k}].bubble.text`);
        check(`${who}の写真に吹き出しが出ている`, voice.lines.includes(shown), `${shown}`);
        await shot(who);
        await ev("document.getElementById('bare').remove();game.views.forEach(v=>v.cars.forEach(c=>c.object.visible=true))");
      }
      await stand(reach + 6);
    }
    // せりふが一回りしたあとは、天気と季節の一言を1つはさむ
    const remarks = remarksFor(who, await ev('(({weather,season})=>({weather,season}))(game.features.get("weather"))'));
    const first = voice.lines.indexOf(said[0]);
    const own = said.filter((line, i) => line === voice.lines[(first + i) % voice.lines.length]);
    check(`${who}は、話しかけるたびに専用のせりふを順に話す`,
      first >= 0 && own.length >= said.length - 1 && said.every((line) => own.includes(line) || remarks.includes(line)), said.join(" / "));
  }

  // 夜から朝へ戻すと、持ち場へ歩いて帰る途中になるので、話しかける確認のあとに置く
  await ev(`game.clock.set(${NIGHT_TIME})`);
  // 帰り道の上に立つと、住人が立ち止まって話すので、離れて待つ
  await go(18, 14);
  let night = [];
  for (let i = 0; i < 20 && !(night.length && night.every((p) => p.asleep)); i++) {
    await adv(5);
    night = await ev(`${JSON.stringify(posts.map((p) => p.who))}.map(who=>({who,...game.features.get('routine').stateOf(who)}))`);
  }
  check("夜は、4人が家で眠る", night.every((p) => p.asleep), JSON.stringify(night.map(({ who, asleep, doing }) => ({ who, asleep, doing }))));
}
