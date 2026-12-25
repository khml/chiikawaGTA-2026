import assert from "node:assert/strict";
import { test } from "node:test";
import { POOLS } from "../src/areas/beach/cape.ts";
import * as AREAS from "../src/areas/index.js";
import { bugSpots, BUG_LIMIT } from "../src/bug-catching.ts";
import { ART_SHAPES, creatureSvg } from "../src/creature-art.ts";
import { availableAt, CREATURES, KINDS, pickCreature, PLACES, TIMES } from "../src/creatures.ts";
import { SHELL_MISSIONS } from "../src/field-guide.ts";
import { BANKS, fishingSpot } from "../src/fishing.ts";
import { BODY_RADIUS, resolvePosition } from "../src/movement.ts";
import { gapToRiver, LANDINGS } from "../src/river.ts";
import { createWorld } from "../src/world.ts";

const { areas, bounds } = createWorld(Object.values(AREAS));
const areaOf = (id) => areas.find((area) => area.id === id);
const DAY = 0;
const NIGHT = 1;

/** 町のどこかに、その場所が実際にあるか。 */
function exists(place) {
  const meadow = areaOf("meadow");
  const beach = areaOf("beach");
  const [pond] = meadow.ponds;
  const at = (x, z) => fishingSpot({ x: x + beach.center.x, z: z + beach.center.z }, areas)?.place;
  const { pier, shoreAt } = beach.sea;
  if (place === "pond") return fishingSpot({ x: pond.x + pond.rx + 0.4, z: pond.z }, areas)?.place === "pond";
  if (place === "tarn") {
    const [tarn] = areaOf("mountain").ponds;
    return fishingSpot({ x: tarn.x, z: tarn.z + tarn.rz + 0.4 }, areas)?.place === "tarn";
  }
  if (place === "sea") return at(0, shoreAt(0) - 0.6) === "sea";
  if (place === "pier") return at(pier.x, pier.to - 0.5) === "pier";
  if (place === "river") return BANKS.every((bank) => fishingSpot(bank, areas)?.place === "river");
  if (place === "riverside") return bugSpots(areaOf("village")).length >= 5;
  if (place === "tidepool") return POOLS.every(({ x, z, r }) => z + r < beach.sea.shoreAt(x));
  if (BUG_LIMIT[place]) return bugSpots(areaOf(place)).length >= 5;
  return Object.entries(SHELL_MISSIONS).some(([title, p]) => p === place && beach.missions.some((m) => m.title === title));
}

test("図鑑は、魚と虫と貝と磯の生き物を合わせた56種類", () => {
  assert.equal(CREATURES.length, 56);
  assert.equal(new Set(CREATURES.map(({ id }) => id)).size, 56);
  assert.equal(new Set(CREATURES.map(({ name }) => name)).size, 56);
  for (const kind of Object.keys(KINDS)) assert.ok(CREATURES.some((c) => c.kind === kind), kind);
});

test("56種類すべてに、町にある場所と、出会える時間があり、選ばれることがある", () => {
  for (const creature of CREATURES) {
    const { id, place, time } = creature;
    assert.ok(PLACES[place] && TIMES[time], id);
    assert.ok(exists(place), `${id}: ${place} が町にない`);
    const night = time === "night" ? NIGHT : DAY;
    const picked = Array.from({ length: 100 }, (_, i) => pickCreature(place, night, new Set(), () => i / 100)?.id);
    assert.ok(picked.includes(id), id);
  }
});

test("昼だけの生き物は夜に出ず、夜だけの生き物は昼に出ない", () => {
  for (const place of Object.keys(PLACES)) {
    assert.ok(availableAt(place, DAY).every(({ time }) => time !== "night"), place);
    assert.ok(availableAt(place, NIGHT).every(({ time }) => time !== "day"), place);
  }
});

test("まだ見つけていない生き物ほど出やすい", () => {
  const [first, ...rest] = availableAt("pond", DAY);
  const found = new Set(rest.map(({ id }) => id));
  const hits = Array.from({ length: 100 }, (_, i) => pickCreature("pond", DAY, found, () => i / 100)).filter((c) => c === first);
  assert.ok(hits.length > 100 / (rest.length + 1));
});

test("すべての種類に、図鑑の絵がある", () => {
  for (const creature of CREATURES) {
    assert.ok(ART_SHAPES.includes(creature.look.shape), creature.id);
    assert.doesNotMatch(creatureSvg(creature), /undefined|NaN/);
  }
});

test("山の池と林に、山だけの魚と虫が5種類ずついて、昼にも夜にも出会える", () => {
  for (const [place, kind] of [["tarn", "fish"], ["mountain", "bug"]]) {
    const here = CREATURES.filter((c) => c.place === place);
    assert.deepEqual(here.map((c) => c.kind), Array(5).fill(kind), place);
    for (const night of [DAY, NIGHT]) assert.ok(availableAt(place, night).length >= 2, `${place} ${night}`);
  }
});

test("川の魚と水辺の虫が5種類ずついて、昼にも夜にも出会える", () => {
  for (const [place, kind] of [["river", "fish"], ["riverside", "bug"]]) {
    const here = CREATURES.filter((c) => c.place === place);
    assert.deepEqual(here.map((c) => c.kind), Array(5).fill(kind), place);
    for (const night of [DAY, NIGHT]) assert.ok(availableAt(place, night).length >= 2, `${place} ${night}`);
  }
});

test("川の釣り場は、歩いて立てる所にあり、浮きは水の上に出る", () => {
  const obstacles = areas.flatMap((area) => area.obstacles);
  for (const bank of BANKS) {
    const free = resolvePosition(bank, obstacles, bounds, BODY_RADIUS);
    assert.ok(Math.hypot(free.x - bank.x, free.z - bank.z) < 1e-9, JSON.stringify(bank));
    assert.ok(gapToRiver(bank.float) < 0, JSON.stringify(bank));
  }
});

test("舟を借りる所に立つ人には、川の釣りを出さない", () => {
  for (const { from } of LANDINGS) assert.equal(fishingSpot(from, areas), null, JSON.stringify(from));
});

test("山の虫は、頂上の広場から離れた東の林にだけ出る", () => {
  const mountain = areaOf("mountain");
  const { x, z } = mountain.center;
  for (const spot of bugSpots(mountain)) assert.ok(spot.x - x > 10 && spot.z - z < -10, JSON.stringify(spot));
});
