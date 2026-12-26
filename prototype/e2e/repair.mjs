// 修理キットを買い、傷んだ車と傷みきった車を直す。車の具合の棒と、修理のボタンの置き場所。
import { meadow } from "../src/areas/meadow/area.ts";
import { COVERED, OVERLAPS } from "./compact.mjs";
import { door } from "./spots.mjs";
import { paths } from "./paths.mjs";
import { PHONES, SCREENS } from "./screens.mjs";

export const checks = {
  files: [paths.spots, paths.actions, paths.shopping, paths.streets, paths.hud, paths.tuning, paths.action, paths.repair,
    paths.clothes],
  suites: [undefined, ...PHONES, ...SCREENS].map((phone) => ({ name: `repair-${phone?.join("x") ?? "pc"}`, file: "repair", phone })),
};

const { roadside, shop: SHOP } = meadow;

/** PCの画面で同時に出る部品。 */
const PC_OVERLAPS = `(()=>{const boxes=['mission','help','side','characters','turn','prompt','repair','speed']
    .map(i=>document.getElementById(i)).filter(e=>e&&e.getClientRects().length).map(e=>[e.id,e.getBoundingClientRect()]);const bad=[];
  for(const [i,[a,r]] of boxes.entries()){if(r.left<0||r.top<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5)bad.push(a+' はみ出し');
    for(const [b,q] of boxes.slice(i+1))if(r.left<q.right-.5&&q.left<r.right-.5&&r.top<q.bottom-.5&&q.top<r.bottom-.5)bad.push(a+' と '+b)}
  return bad.join('、')})()`;

const BAR = "document.querySelector('#condition i').getBoundingClientRect().width";

export default async function ({ adv, check, ev, ok, phone, press, shot, tap }) {
  const use = () => (phone ? press("#prompt") : tap("KeyE", "e"));
  const repair = () => (phone ? press("#repair") : tap("KeyC", "c"));
  const shown = () => ev("document.getElementById('repair').getClientRects().length>0");
  const fits = async (name, limit) => {
    const bad = await ev(phone ? OVERLAPS : PC_OVERLAPS);
    check(`${name}：部品が重ならず画面に収まる`, !bad, bad);
    if (!phone || ![390, 750].includes(phone[0])) return;
    const covered = await ev(COVERED);
    check(`${name}：覆う広さが${limit}%以下（実測${covered.toFixed(1)}%）`, covered <= limit, covered);
  };
  const stand = async (x, z) => {
    await ev(`game.characters[game.active].position.set(${x},0,${z})`);
    await adv(0.3);
  };

  await ev("game.traffic.cars.length=0;game.villagers.list.forEach(v=>Object.assign(v,{greeting:1e9,friend:{x:v.x,z:v.z+1}}))");
  await adv(13);
  await ev("game.board.money=400");
  await stand(SHOP.x, SHOP.z);
  await use();
  await adv(1);
  // 修理キットは「車」の棚にある
  const shelf = "[...document.querySelectorAll('#shop-shelves button')].findIndex(b=>b.textContent==='車')";
  const buy = "[...document.querySelectorAll('#shop-items button')].find(b=>b.getAttribute('aria-label').startsWith('修理キット'))";
  await ok("お店が開く", "document.getElementById('shop').getClientRects().length>0");
  for (let i = 0; i < 3; i++) {
    if (!phone) await ev(`${buy}.click()`);
    else {
      // 小さな画面では、商品の一覧を送らないと下の品に指が届かない
      if (!i) await press("#shop-shelves button", await ev(shelf));
      const index = await ev(`(()=>{const b=${buy};b.scrollIntoView({block:'center'});return [...document.querySelectorAll('#shop-items button')].indexOf(b)})()`);
      await press("#shop-items button", index);
    }
  }
  await ok("修理キットは80円で、3つ買うとそれ以上は買えない", `game.shop.kits===3&&game.board.money===160&&${buy}.disabled`);
  await ev("document.getElementById('shop-close').click()");
  await adv(0.2);

  await stand(door.x, door.z);
  await use();
  await adv(1);
  const road = roadside("E", "F", 0.3);
  await ev(`(()=>{Object.assign(game.cars[0].state,{x:${road.x},z:${road.z},heading:${road.heading},speed:0,steer:0});game.view.yaw=${road.heading}+Math.PI})()`);
  await adv(3);
  await ok("傷んでいない車では、具合の棒が出て、修理のボタンは出ない",
    "game.driving===0&&document.getElementById('condition').getClientRects().length>0&&!document.getElementById('repair').getClientRects().length");
  const full = await ev(BAR);
  await ev("game.cars[0].damage.amount=60");
  await adv(0.2);
  const hurt = await ev(BAR);
  check("傷むと棒が短くなる", hurt < full * 0.5 && hurt > full * 0.3, `${full} -> ${hurt}`);
  await ok("傷んだ車に乗って止まっていると、修理のボタンが出る", "document.getElementById('repair').getClientRects().length>0");
  await ev("game.cars[0].state.speed=5");
  await adv(1 / 60);
  check("走っている間は、修理のボタンが出ない", !(await shown()));
  await ev("game.cars[0].state.speed=0");
  await adv(0.2);
  await ev("game.shop.snackLeft=60;game.board.active=true;game.board.enterStage(0);game.board.timeLeft=90");
  await adv(0.2);
  await fits("傷んだ車で止まっている", 15);
  await shot("1drive");
  await repair();
  await adv(0.2);
  await ok("キットを使うと傷みがすべて直り、1つ減る", "game.cars[0].damage.amount===0&&game.shop.kits===2");
  check("直ると、棒は元の長さに戻り、ボタンは消える", Math.abs((await ev(BAR)) - full) < 0.5 && !(await shown()));

  await ev("game.cars[0].damage.amount=100");
  await adv(1);
  await ok("傷みきった車からは降りる", "game.driving===-1");
  await ok("傷みきった車のそばに立つと、修理のボタンが出る", "document.getElementById('repair').getClientRects().length>0");
  await fits("傷みきった車のそば", 12);
  await shot("2wrecked");
  await repair();
  await adv(0.2);
  await ok("傷みきった車も直り、また乗れる",
    "!game.cars[0].damage.wrecked&&game.shop.kits===1&&document.getElementById('prompt').textContent.includes('車に乗る')");

  await ev("game.cars[0].damage.amount=60");
  await adv(0.2);
  check("途中まで傷んだ車は、降りていると直せない", !(await shown()));

  await stand("game.cars[0].state.x+1.4", "game.cars[0].state.z");
  await use();
  await adv(2);
  await repair();
  await adv(0.2);
  await ok("最後のキットを使う", "game.driving===0&&game.shop.kits===0&&game.cars[0].damage.amount===0");
  await ev("game.cars[0].damage.amount=60");
  await adv(0.2);
  check("キットを使い切ると、傷んだ車でも「直す」は出ない", !(await shown()));
}
