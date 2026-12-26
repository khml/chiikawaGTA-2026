// 季節のお祭り。4つの遊びを始めから終わりまで行い、飾りの入れ替わりと、もらった品が残ることを確かめる。
import { FESTIVALS, LANTERNS, STALL, STAND, SQUIRT, VENUE } from "../src/areas/festival/seasons.ts";
import { paths } from "./paths.mjs";
import { byScreen, PHONES } from "./screens.mjs";

export const checks = {
  files: [paths.drawing, paths.sheet, paths.daylight, paths.screens, paths.seasonFestival, paths.park,
    paths.welcomeFeature],
  suites: byScreen("season-festival", [undefined, PHONES[0]], { hash: "#area=festival" }),
};

const feature = "game.features.get('season-festival')";
const SEASONS = ["spring", "summer", "autumn", "winter"];

export default async function ({ adv, check, draw, ev, go, look, ok, phone, press, reload, shot, tap }) {
  const center = await ev("game.area.center");
  const world = ({ x, z }) => ({ x: x + center.x, z: z + center.z });
  const act = () => (phone ? press("#prompt") : tap("KeyE", "e"));
  const jump = () => (phone ? press("#jump") : tap("Space", " "));
  const standAt = async (point) => {
    const { x, z } = world(point);
    await go(x, z);
    await adv(0.1);
  };
  const owned = (season) => `game.shop.owned.has('${FESTIVALS[season].reward.id}')`;
  const faceStall = () => look(Math.atan2(VENUE.x - STALL.x, STALL.z - VENUE.z), 0.5, 8);

  async function spring() {
    let hidden = false;
    await adv(3);
    await shot("spring-play");
    for (let i = 0; i < 400 && (await ev(`Boolean(${feature}.playing)`)); i++) {
      hidden ||= await ev(`(() => {
        const [status, card] = ["season-status", "welcome"].map((id) => document.getElementById(id));
        return !status.hidden && !card.hidden;
      })()`);
      const petal = await ev(`(() => { const p = ${feature}.playing.game.petals[0]; return p && { x: p.x, z: p.z }; })()`);
      if (petal) await standAt(petal);
      else await adv(0.2);
    }
    check("始めの案内が、遊びの残り数を隠さない", !hidden);
  }
  async function summer() {
    await shot("summer-play");
    for (let i = 0; i < 600 && (await ev(`Boolean(${feature}.playing)`)); i++) {
      const onTarget = await ev(`(() => { const g = ${feature}.playing.game;
        return g.rest <= 0 && ${JSON.stringify(SQUIRT.targets)}.some((x, n) => !g.hit[n] && Math.abs(g.aim - x) < 0.1); })()`);
      if (onTarget) await jump();
      else await adv(1 / 30);
    }
  }
  async function autumn() {
    await shot("autumn-order");
    while (await ev(`Boolean(${feature}.playing)`)) {
      const order = await ev(`${feature}.playing.game.order`);
      await ev("document.querySelector('#season-market button[type=button]:not(header button)').click()");
      await shot("autumn-pick");
      for (const item of order) await ev(`document.querySelectorAll('#season-market div button')[${item}].click()`);
    }
  }
  async function winter() {
    await shot("winter-play");
    const lit = await ev(`[...${feature}.playing.game.lit]`);
    const mask = Array.from({ length: 32 }, (_, m) => m).find((m) => {
      const now = [...lit];
      for (let i = 0; i < 5; i++) if (m & (1 << i)) for (const d of [4, 0, 1]) now[(i + d) % 5] = !now[(i + d) % 5];
      return now.every(Boolean);
    });
    check("灯りの解き方がある", mask !== undefined);
    for (let i = 0; i < 5; i++) {
      if (!(mask & (1 << i))) continue;
      await standAt(LANTERNS[i]);
      await act();
      await adv(0.1);
    }
  }

  const PLAY = { spring, summer, autumn, winter };

  await ev("game.traffic.cars.length=0");
  const calls = {};
  for (const [n, season] of SEASONS.entries()) {
    await ev(`game.features.get('weather').choose('${season}')`);
    await standAt(STAND);
    await faceStall();
    await adv(6);
    await ok(`${season}の飾りと屋台だけがある`, `${feature}.dressed === '${season}' && (() => {
      const names = [];
      game.views.find((v) => v.area.id === 'festival').detail.traverse((o) => o.name.startsWith('season-') && names.push(o.name));
      return names.join() === 'season-${season}';
    })()`);
    await draw();
    calls[season] = await ev("game.drawn.calls");
    await shot(`${n + 1}${season}`);
    await act();
    await adv(0.1);
    await ok(`${season}の遊びが始まる`, `${feature}.playing?.season === '${season}'`);
    await PLAY[season]();
    await adv(0.5);
    await ok(`${season}の飾りをもらえる`, `!${feature}.playing && ${owned(season)}`);
  }
  console.log("描く回数", JSON.stringify(calls));
  await reload();
  await ok("開き直しても、4つの飾りが残る", SEASONS.map(owned).join(" && "));

}
