import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const model = async (name) => {
  const glb = await readFile(new URL(`../../assets/models/${name}.glb`, import.meta.url));
  return JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8"));
};
// glTF は Y が上
const heightOf = ({ meshes, accessors }) =>
  Math.max(...meshes.flatMap((m) => m.primitives.map((p) => accessors[p.attributes.POSITION].max[1])));

test("甲冑の住人は、町の住人として動くための動きと骨を持つ", async () => {
  const { animations, nodes } = await model("villager_armor");
  assert.deepEqual(animations.map((a) => a.name).sort(), ["Idle", "Run", "Walk"]);
  for (const bone of ["Head", "Tail"]) assert.ok(nodes.some((n) => n.name === bone), bone);
});

test("甲冑の住人は、丸い住人のどれよりも背が高い", async () => {
  const armor = heightOf(await model("villager_armor"));
  for (const name of ["villager_ears", "villager_horn", "villager_plain", "villager_pajama"])
    assert.ok(armor > heightOf(await model(name)) + 0.2, name);
});

for (const name of ["gourmet", "cook", "explorer", "bookseller"]) {
  test(`${name}は、町の住人として動くための動きと骨を持つ`, async () => {
    const { animations, nodes } = await model(`villager_${name}`);
    assert.deepEqual(animations.map((a) => a.name).sort(), ["Idle", "Run", "Walk"]);
    for (const bone of ["Head", "Tail"]) assert.ok(nodes.some((n) => n.name === bone), bone);
  });
}
