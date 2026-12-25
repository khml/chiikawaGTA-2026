import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import * as AREAS from "../src/areas/index.js";
import { NOOK_TOWNS } from "../src/nook-towns.ts";
import { tourStops } from "../src/tour.ts";
import { createWorld } from "../src/world.ts";

const { areas } = createWorld(Object.values(AREAS));
const nameOf = (id) => areas.find((area) => area.id === id).name;

/** 遊ぶ人の目に入らない文と、曲の名前。 */
const KEPT = ["草原かけっこ", "草原への通路"];
const SOURCES = new URL("../src/", import.meta.url);

test("最初の町の名前は、まんなか町", () => {
  assert.equal(nameOf("meadow"), "まんなか町");
});

test("町めぐりバスの乗り場は、停まる町の名前で始まる", () => {
  for (const { town, name } of tourStops(areas)) assert.ok(name.startsWith(nameOf(town)), `${name}（${nameOf(town)}）`);
});

test("隠れた場所の図鑑は、町を町の名前で呼ぶ", () => {
  for (const { id, name } of NOOK_TOWNS) assert.equal(name, nameOf(id));
});

test("遊ぶ人に見える文に、最初の町の前の名前が残っていない", () => {
  const files = readdirSync(SOURCES, { recursive: true }).filter((file) => /\.(ts|js|html)$/.test(file) && !file.endsWith(".test.js") && file !== "bench-plan.ts");
  const left = files.flatMap((file) => {
    const code = readFileSync(new URL(file, SOURCES), "utf8").replace(/\/\*[\s\S]*?\*\/|(?<![:"'])\/\/.*$/gm, "");
    return code.split("\n").filter((line) => line.includes("草原") && !KEPT.some((name) => line.includes(name))).map((line) => `${file}: ${line.trim()}`);
  });
  assert.deepEqual(left, []);
});
