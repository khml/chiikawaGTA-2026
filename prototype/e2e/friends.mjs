// 仲間への合図と返し、3つの遊びを始めて終えるまで、一覧の収まり。
import { REPLY_PATIENCE } from "../src/gestures.ts";
import { createPilot } from "./pilot.mjs";

export default async function (tools) {
  const { adv, check, cmd, ev, middleOf, ok, phone, shot, tap, wait } = tools;
  const pilot = createPilot(tools);
  const me = "game.characters[game.active]";
  const friends = "game.features.get('friends')";
  const small = phone && Math.min(...phone) < 390;

  const press = async (selector) => {
    await ev(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'nearest'})`);
    const [x, y] = await middleOf(selector);
    if (phone) {
      await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 7, x, y }] });
      await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    } else {
      for (const type of ["mousePressed", "mouseReleased"]) await cmd("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    }
    await wait(80);
  };

  // スマートフォンでキーを押すと、キーボードの画面に替わって「☰」が消える
  const useAction = () => (phone ? press("#prompt") : tap("KeyE", "e"));

  /** スマートフォンは「☰」から、PCは仲間に向き合って行動ボタンから、一覧を開く。 */
  const openList = async () => {
    if (phone) {
      await press("#menu-button");
      await ev("[...document.querySelectorAll('#menu button')].find(b=>b.textContent==='あいず').id='aizu'");
      await press("#aizu");
    } else {
      if (await ev("game.together")) await tap("KeyF", "f");
      // 解散した仲間は歩き回り、合図の届く12mの外へ出ることがある。1体は目の前、2体は届く所に置く
      await ev(`(()=>{const l=${me},r=l.object.rotation.y;game.characters.filter(c=>c!==l).forEach((c,i)=>{const a=r+i*2.1,d=1.2+i*1.5;c.position.set(l.position.x+Math.sin(a)*d,0,l.position.z+Math.cos(a)*d)})})()`);
      await adv(0.05);
      await ok("呼んでいない仲間に向き合うと、行動ボタンに「あいず・あそび」が出る", "!document.getElementById('prompt').hidden&&document.getElementById('prompt').textContent.includes('あいず')");
      await tap("KeyE", "e");
    }
    await adv(0.1);
  };

  const fits = `(()=>{const s=document.getElementById('signals'),r=s.getBoundingClientRect();
    return !s.hidden&&r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&s.scrollWidth<=s.clientWidth+1
      &&[...s.querySelectorAll('button')].every(b=>{const q=b.getBoundingClientRect();return q.height>=40&&b.scrollWidth<=b.clientWidth+1})})()`;
  /** 一覧の枠に重なって見えている、ほかの部品。 */
  const overlapping = `[...document.querySelectorAll('body > *, #side, #left, #buttons, #stick-zone, #prompt, #toast, #who, #play-status')]
    .filter(e=>e.id!=='signals'&&!['CANVAS','SCRIPT','STYLE'].includes(e.tagName)&&e.id!=='message'&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).opacity!=='0')
    .filter(e=>{const a=e.getBoundingClientRect(),b=document.getElementById('signals').getBoundingClientRect();return a.width>0&&a.height>0&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top})
    .map(e=>e.id||e.tagName)`;

  await adv(1);
  await openList();
  await ok("合図と遊びの一覧が、画面に収まり、押す所は40px以上", fits);
  const over = await ev(overlapping);
  check("一覧が、ほかの部品と重ならない", over.length === 0, over.join());
  await shot("1list");
  await press("#signals header button");
  // 小さい画面では、一覧の収まりだけを見る
  if (small) return;

  // 合図。歩いている住人のそばへ行き、仲間を呼んでから送る
  await ev(`(()=>{const v=game.villagers.list.find(v=>!v.post);${me}.position.set(v.x+1.6,0,v.z+1.2)})()`);
  await tools.together();
  await adv(6);
  for (const [id, label] of [["wave", "手をふる"], ["cheer", "よろこぶ"], ["sit", "すわる"], ["dance", "おどる"]]) {
    await ev(`(()=>{game.traffic.cars.length=0;const vs=game.villagers.list.filter(v=>!v.post).slice(0,2);const p=${me}.position;vs.forEach((v,i)=>{let best=0,gap=1e9;for(let d=0;d<v.circuit.length;d+=.5){v.distance=d;const q=v.circuit.points[Math.floor(d/v.circuit.length*(v.circuit.points.length-1))];const g=Math.hypot(q.x-p.x,q.z-p.z);if(g<gap){gap=g;best=d}}v.distance=best+i*1.2})})()`);
    await adv(0.3);
    await openList();
    await press(`#signals [data-gesture=${id}]`);
    if (!phone) await adv(0.05);
    const log = await ev(`(()=>{const first={friends:{},residents:{}};
      for(let t=1;t<=70;t++){game.advance(.1);
        game.characters.forEach((c,i)=>{if(i!==game.active&&c.object.children.some(o=>o.isSprite&&o.visible))first.friends[c.name]??=t/10});
        game.villagers.list.forEach((v,i)=>{if(v.cheer)first.residents[i]??=t/10})}
      return first})()`);
    const starts = [...Object.values(log.friends), ...Object.values(log.residents)];
    check(`「${label}」に、仲間3体が返す`, Object.keys(log.friends).length === 3, JSON.stringify(log));
    check(`「${label}」に、近くの住人が返す`, Object.keys(log.residents).length >= 1, JSON.stringify(log));
    check(`「${label}」の返しは、一斉には始まらない`, new Set(starts).size === starts.length, JSON.stringify(starts));
  }
  await openList();
  await press("#signals [data-gesture=dance]");
  await adv(2.6);
  await shot("2dance");
  // 歩いている仲間は、立ち止まるまで返しを先へ送るので、終わる時刻は決まらない
  await ok("返しが終わると、吹き出しは消える", `(()=>{for(let t=0;t<${REPLY_PATIENCE + 5};t+=.5){game.advance(.5);
    if(game.characters.every(c=>!c.object.children.some(o=>o.isSprite&&o.visible)))return true}return false})()`);

  // 解散した仲間が、道や印や扉の前で立ち止まり続けない
  if (await ev("game.together")) await ev("document.getElementById('gather').click()");
  const stopped = await ev(`(()=>{const f=${friends},still=new Map();let worst=0,where='',passed=0;
    for(let t=0;t<900;t++){game.advance(.1);if(t<100)continue;
      for(const [i,c] of game.characters.entries()){if(i===game.active)continue;
        const bad=c.speed<.05&&c.position.y===0&&!f.isClear(c.position);
        still.set(c,bad?(still.get(c)??0)+1:0);
        if(still.get(c)>worst){worst=still.get(c);where=c.name+' '+c.position.x.toFixed(1)+','+c.position.z.toFixed(1)}}}
    return {worst,where}})()`);
  check("解散した仲間は、道や印や扉の前に立ち止まり続けない", stopped.worst <= 20, JSON.stringify(stopped));

  // 遊び。草の原へ移って、3つを始めから終わりまで
  await ev(`${me}.position.set(0,0,-80)`);
  await adv(1);
  const match = `${friends}.playing`;
  const status = "document.getElementById('play-status')";
  const nearestFriend = () => ev(`(()=>{const p=${me}.position;const [f]=game.characters.filter((c,i)=>i!==game.active).sort((a,b)=>a.position.distanceTo(p)-b.position.distanceTo(p));return {x:f.position.x,z:f.position.z}})()`);
  const goalOf = (along) => ev(`(()=>{const f=${match}?.field;return f&&{x:f.x+f.dir.x*${along}*f.length/2,z:f.z+f.dir.z*${along}*f.length/2}})()`);
  for (const [id, title, limit] of [["tag", "おにごっこ", 75], ["daruma", "だるまさんがころんだ", 80], ["race", "かけっこ", 70]]) {
    await openList();
    await press(`#signals [data-game=${id}]`);
    await adv(0.2);
    await ok(`「${title}」が始まり、残り時間が出る`, `!!${match}&&!${status}.hidden&&${status}.textContent.includes('${title}')`);
    await ok(`「${title}」の残り時間の札が、画面に収まる`, `(()=>{const r=${status}.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth})()`);
    await adv(1.5);
    const begin = await ev(`${me}.position.clone()`);
    let shown = false;
    // かけっこは往復するので、終わりの位置だけを見ると、出発点へ戻ったときに動いていないことになる
    let moved = 0;
    for (let n = 0; n < 24 && await ev(`!!${match}`); n++) {
      const target = id === "tag" ? await nearestFriend() : await goalOf(id === "race" && n % 2 ? -1 : 1);
      if (!target) break;
      await pilot.go(target, { until: `!${match}||Math.hypot(${me}.position.x-(${target.x}),${me}.position.z-(${target.z}))<.8`, seconds: 3 });
      moved = Math.max(moved, await ev(`${me}.position.distanceTo({x:${begin.x},y:0,z:${begin.z}})`));
      if (!shown && n >= 1) {
        await shot(`3${id}`);
        shown = true;
      }
      await adv(1);
      if (n > 5) break;
    }
    check(`「${title}」の間、操作で動ける`, moved > 0.3, `${moved}`);
    // 知らせは後のもので上書きされるので、時間を刻んで進めながら集める
    const said = await ev(`(()=>{const said=[];for(let t=0;t<${limit * 2};t++){game.advance(.5);said.push(document.getElementById('toast').textContent)}return [...new Set(said)]})()`);
    await ok(`「${title}」が時間で終わり、残り時間が消える`, `!${match}&&${status}.hidden`);
    // 昼と夜の知らせが後から出ることがあるので、終わりの言葉は通った中から探す
    check(`「${title}」は、楽しい言葉で終わる`, said.some((t) => /にこにこ|走ったね|楽しかった|大笑い|汗かいた/.test(t)) && !said.some((t) => /負け|失敗/.test(t)), said.slice(-4).join());
    await shot(`4${id}-end`);
  }
  await ok("いっしょに遊ぶと、仲良し度が上がる", `['ちいかわ','ハチワレ','うさぎ','モモンガ'].filter(n=>${friends}.bonds.level(n)>=1).length>=3`);
  await openList();
  await ok("一覧に、なかよしの段と、もらえる印が出る", "document.getElementById('signals').textContent.includes('なかよし')");
  await shot("5bonds");
  await press("#signals header button");

  // 途中で乗り物に乗ると、静かに終わる
  await openList();
  await press("#signals [data-game=tag]");
  await adv(1);
  await ev(`(()=>{const s=game.cars[0].state,p=${me}.position;Object.assign(s,{x:p.x+1.2,z:p.z,speed:0});})()`);
  await adv(0.1);
  await useAction();
  await adv(0.5);
  await ok("遊びの途中で車に乗ると、遊びは終わる", `game.driving>=0&&!${match}&&${status}.hidden`);
  if (phone) {
    await openList();
    await press("#signals [data-game=race]");
    const refused = await ev(`[!${match},game.driving,document.getElementById('toast').textContent]`);
    check("乗車中は始められず、理由が出る", refused[0] && refused[2].includes("車を降りて"), JSON.stringify(refused));
  }
  await useAction();
  await adv(2);

  // 仲良しの仲間は、呼ぶ前に手をふり、贈り物をくれる
  await ev(`(()=>{const f=${friends};for(const n of ['ちいかわ','ハチワレ','うさぎ','モモンガ'])f.bonds.add(n,30)})()`);
  if (await ev("game.together")) await ev("document.getElementById('gather').click()");
  await ev(`(()=>{const l=${me}.position;game.characters.forEach((c,i)=>{if(i!==game.active)c.position.set(l.x+(i-1.5)*1.4,0,l.z-1.8)})})()`);
  const gifted = await ev(`(()=>{const f=${friends};let n=0;for(let t=0;t<400&&!n;t++){game.advance(.1);n=Object.values(f.bonds.gifts).reduce((a,b)=>a+b,0)
    ;if(t%20===0){const l=${me}.position;game.characters.forEach((c,i)=>{if(i!==game.active)c.position.set(l.x+(i-1.5)*1.2,0,l.z-1.6)})}}return n})()`);
  check("だいのなかよしの仲間は、贈り物をくれる", gifted >= 1, `${gifted}`);
  await adv(0.5);
  await shot("6gift");
}
