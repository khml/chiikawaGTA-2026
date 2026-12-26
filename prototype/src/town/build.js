// 起動のときに町を作る。地面、空、キャラ、停めた車、住人までを置き、動かす物は持たない。
import * as THREE from "three";
import { MeshoptDecoder } from "meshoptimizer/decoder";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { AreaView } from "../area-view.js";
import { createScene } from "../camera.js";
import { Car } from "../car.js";
import { COLORS, GARAGE_CARS } from "../car-types.ts";
import { CAST, VILLAGERS } from "../cast.js";
import { Character } from "../character.js";
import { createHills, createSky } from "../props/backdrop.js";
import { createHeadlights } from "../props/night.js";
import { createSea } from "../sea.ts";
import { useGround } from "../terrain.ts";
import { reach } from "../loading.js";
import { plainGround } from "../snowy-ground.js";
import { villagerLooks } from "../villagers.ts";
import { createWorld } from "../world.ts";

const GROUND_SIZE = 420;

/** @typedef {{ yaw: number, pitch: number, distance: number, sinceDrag: number, target?: THREE.Vector3 }} View 視点 */
/** @typedef {Awaited<ReturnType<typeof buildTown>>} BuiltTown */

/**
 * 景色は、id が startsIn のエリアの、町の中で見える分だけを作る。無ければ中心のエリア。残りは Surroundings の buildRest が作る。
 * @param {{ forceWebGL: boolean, chosenAreas: any[], startsIn?: string | null }} options
 */
export async function buildTown({ forceWebGL, chosenAreas, startsIn }) {
  const { renderer, scene, camera, sun, daylight } = await createScene({ forceWebGL });
  await reach(0.25, "空と海を用意しています…");
  const world = createWorld(chosenAreas);
  // 町の物を作る前に決める。キャラと車は、作るときに高さを読む
  useGround(world.heightAt);
  const { areas, bounds } = world;
  const sea = createSea(areas);
  scene.add(new THREE.Mesh(new THREE.CircleGeometry(GROUND_SIZE, 48).rotateX(-Math.PI / 2), plainGround("#cbe0a2")));
  createHills(scene, areas);
  const sky = createSky(scene);

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const load = (data) =>
    loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), "");
  await reach(0.3, "みんなを呼んでいます…");
  const characters = await Promise.all(CAST.map(async ({ name, data, x, z }) => {
    const gltf = await load(data);
    scene.add(gltf.scene);
    return Object.assign(new Character(name, gltf, x, z), { sea });
  }));

  const cars = areas.flatMap((area) => area.parking).map(({ x, z, heading }, i) => {
    const car = new Car(COLORS[i % GARAGE_CARS].hex, x, z, heading);
    car.object.add(createHeadlights());
    scene.add(car.object);
    return car;
  });

  const villagerModels = await Promise.all(
    VILLAGERS.map(async ({ data, ...look }) => ({ ...look, gltf: await load(data) })));
  const looks = villagerLooks(areas);
  await reach(0.4, "町を組み立てています…");
  const views = areas.map((area, i) => new AreaView(area, villagerModels, looks[i], scene));
  await reach(0.5, "町を組み立てています…");
  (views.find(({ area }) => area.id === startsIn) ?? views[0]).finishInside();
  return { renderer, scene, camera, sun, daylight, sky, world, areas, bounds, sea, load, characters, cars, villagerModels, views };
}

/** 代わってもらった町の車。借りている間だけ、町の車の並びに加わる。 */
export function createSpareCar() {
  const spare = new Car(COLORS[0].hex, 0, 0, 0, true);
  spare.object.add(createHeadlights());
  return spare;
}
