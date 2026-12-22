// スマートフォンの案内、地図、運転のボタン。景色を覆う広さと、歩き・依頼中・運転中の収まり、1行の案内。
import { meadow } from "../src/areas/meadow/area.js";
import { door } from "./spots.mjs";

/** 覆う広さの上限を約束している、基準の画面の幅。 */
const BASE_WIDTHS = [390, 750];

/** 同時に出る部品。お金だけは地図に重ねて出す。 */
const PARTS = "#who-button,#menu-button,#map,#money,#mission-line>span,#stick,#jump,#gas,#pedal,#prompt,#speed,#snack,#guide";

/**
 * 画面のうち、背景色のある部品と地図が重なる割合。丸い部品は円で数える。
 * 12秒で消える操作説明、開いた一覧と依頼の文、数秒の知らせは除く。
 */
const COVERED = `(()=>{const shapes=[...document.querySelectorAll('body *')].filter(e=>{
    if(e.closest('#help,#guide,#guide-all,.popup,#mission-detail,#toast,#message')||e.parentElement===document.body&&e.tagName==='CANVAS')return false;
    const s=getComputedStyle(e);return e.getClientRects().length&&s.visibility!=='hidden'&&s.opacity!=='0'&&(e.id==='map'||s.backgroundColor!=='rgba(0, 0, 0, 0)')})
    .map(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e).borderTopLeftRadius;
      return {r,round:c.endsWith('%')?parseFloat(c)>=50:parseFloat(c)>=Math.min(r.width,r.height)/2&&Math.abs(r.width-r.height)<1}});
  let hit=0,all=0;
  for(let y=1;y<innerHeight;y+=2)for(let x=1;x<innerWidth;x+=2){all++;
    if(shapes.some(({r,round})=>round?((x-r.x-r.width/2)/(r.width/2))**2+((y-r.y-r.height/2)/(r.height/2))**2<=1
      :x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom))hit++}
  return 100*hit/all})()`;

const OVERLAPS = `(()=>{const boxes=[...document.querySelectorAll('${PARTS}')].filter(e=>e.getClientRects().length)
    .map(e=>[e.id||'mission',e.getBoundingClientRect()]);const bad=[];
  for(const [i,[a,r]] of boxes.entries()){if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)bad.push(a+' はみ出し');
    for(const [b,q] of boxes.slice(i+1))if(a+b!=='mapmoney'&&r.left<q.right-.5&&q.left<r.right-.5&&r.top<q.bottom-.5&&q.top<r.bottom-.5)bad.push(a+' と '+b)}
  return bad.join('、')})()`;

/** 運転中の車が映る範囲と重なる部品。 */
const OVER_CAR = `(()=>{const car=game.cars[0],o=car.object,at=[];
  for(const x of [-.8,.8])for(const z of [-1.2,1.2])for(const y of [0,1.5]){
    const spot=car.local(x,z),p=o.position.clone().set(spot.x,y,spot.z).project(game.camera);
    at.push([(p.x+1)/2*innerWidth,(1-p.y)/2*innerHeight])}
  const [xs,ys]=[at.map(p=>p[0]),at.map(p=>p[1])];
  return ['prompt','speed','gas','pedal'].filter(id=>{const r=document.getElementById(id).getBoundingClientRect();
    return r.left<Math.max(...xs)&&Math.min(...xs)<r.right&&r.top<Math.max(...ys)&&Math.min(...ys)<r.bottom}).join()})()`;

export default async function ({ adv, check, cmd, ev, middleOf, ok, phone, shot, wait }) {
  const press = async (selector) => {
    const [x, y] = await middleOf(selector);
    await cmd("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ id: 7, x, y }] });
    await cmd("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await wait(80);
  };
  const scene = async (name, limit) => {
    const covered = await ev(COVERED);
    const bad = await ev(OVERLAPS);
    const label = `${name}：覆う広さが${limit}%以下（実測${covered.toFixed(1)}%）`;
    if (BASE_WIDTHS.includes(phone[0])) check(label, covered <= limit, covered);
    else console.log(`  ${phone.join("x")} ${name}の覆う広さ ${covered.toFixed(1)}%`);
    check(`${name}：部品が重ならず画面に収まる`, !bad, bad);
  };
  const visible = (ids) => ok(`${ids.join("、")}が見える`,
    `${JSON.stringify(ids)}.every(i=>document.getElementById(i).getClientRects().length&&document.getElementById(i).textContent)`);

  await ev("game.traffic.cars.length=0;game.villagers.list.forEach(v=>Object.assign(v,{greeting:1e9,friend:{x:v.x,z:v.z+1}}))");
  await adv(13);
  await scene("歩き", 12);
  await shot("1walk");

  await ev(`game.characters[game.active].position.set(${door.x},0,${door.z})`);
  await adv(0.3);
  await scene("車のそば", 12);

  await ev("game.shop.snackLeft=60;game.board.active=true;game.board.enterStage(0);game.board.timeLeft=90");
  await adv(0.3);
  await visible(["timer-short", "money", "snack"]);
  await scene("依頼中の歩き（食べ物の効き目あり）", 12);
  await shot("2mission");
  await ev("game.shop.snackLeft=0");

  await press("#mission-line");
  await ok("1行の案内を押すと、依頼の名前と元の文が開く",
    "document.getElementById('mission-detail').getClientRects().length&&document.getElementById('mission-text').textContent.includes(game.board.text)");
  await shot("3detail");
  await press("#mission-line");
  await ok("もう一度押すと閉じる", "!document.getElementById('mission-detail').getClientRects().length");

  await press("#prompt");
  await adv(1);
  const road = meadow.roadside("E", "F", 0.12);
  await ev(`(()=>{Object.assign(game.cars[0].state,{x:${road.x},z:${road.z},heading:${road.heading},speed:0,steer:0});game.view.yaw=${road.heading}+Math.PI})()`);
  await adv(4);
  await ok("運転している", "game.driving===0");
  await visible(["timer-short", "money", "speed", "prompt"]);
  await scene("運転中", 15);
  const over = await ev(OVER_CAR);
  check("「降りる」と速度と運転のボタンが、車に重ならない", !over, over);
  await shot("4drive");

  // 全部のエリアの依頼を、この画面の1行に順に出す
  const cut = await ev(`(()=>{const bad=[],board=game.board,missions=game.areas.flatMap(a=>a.missions);
    for(const m of missions)for(let s=0;s<m.stages.length;s++){
      board.special=m;board.active=true;board.enterStage(s);board.timeLeft=100;game.advance(1/60);
      const next=document.getElementById('mission-next');
      if(!next.textContent||next.scrollWidth>next.clientWidth)bad.push(m.title+'「'+next.textContent+'」');
      if(!document.getElementById('mission-text').textContent.includes(board.text))bad.push(m.title+' の元の文が無い')}
    return [bad.join('、'),missions.length]})()`);
  check(`${cut[1]}個の依頼の全段階で、次にすることが略されず1行に出る`, !cut[0], cut[0]);
}
