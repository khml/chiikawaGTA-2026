// 1つのエリアの見た目と、そこで動く住人と車。遠くにいる間は簡略な形だけを見せる。
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TrafficView } from "./car.js";
import { NearbyDetail } from "./coarse.js";
import { DamageLook } from "./props/car-damage.js";
import { createHeadlights } from "./props/night.js";
import { drape, raise, terrainSurface } from "./props/terrain.js";
import { mixedGround, slopeGround, snowLead } from "./snowy-ground.js";
import { evenColor, toon } from "./style.js";
import { Traffic } from "./traffic.ts";
import { VillagerView } from "./villager-view.js";
import { residentsIn, Villagers } from "./villagers.ts";

const TRAFFIC_COLORS = ["#9fd3b0", "#f6b98a", "#c3aee6", "#fbf6ea"];

// 坂に沿わせた地面は三角形が多いので、遠くから見る分は粗く割る
const FAR_DRAPE = { cell: 1.5, lift: 0.15 };

/** 地面の色を1つの形にまとめる。どのエリアの地面も常に描くので、描く回数を減らす。 */
function mergeGround(parts, heightAt, options) {
  if (!parts.length) return new THREE.Group();
  const geometries = parts.map((mesh) => {
    let geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    geometry.deleteAttribute("uv");
    geometry.translate(0, mesh.position.y, 0);
    if (heightAt) geometry = drape(geometry, heightAt, options);
    const snow = new Float32Array(geometry.attributes.position.count).fill(mesh.userData.snow);
    return geometry.setAttribute("color", evenColor(geometry.attributes.position.count, mesh.material.color)).setAttribute("snow", new THREE.BufferAttribute(snow, 1));
  });
  const merged = mergeGeometries(geometries);
  if (heightAt) merged.setAttribute("lead", snowLead(merged.attributes.position));
  const ground = new THREE.Mesh(merged, heightAt ? slopeGround() : mixedGround());
  ground.receiveShadow = true;
  return ground;
}

/** 通路の先に見える、輪郭線も影もない簡略な景色。 */
function simplify(tall) {
  const far = new THREE.Group();
  const blob = new THREE.IcosahedronGeometry(1, 1);
  const pose = new THREE.Object3D();
  for (const kind of new Set(tall.map((o) => o.userData.leaf?.kind).filter(Boolean))) {
    const plants = tall.filter((o) => o.userData.leaf?.kind === kind);
    const mesh = new THREE.InstancedMesh(blob, toon(plants[0].userData.leaf.color), plants.length);
    plants.forEach(({ position, scale: { x: size } }, i) => {
      pose.position.set(position.x, position.y + (kind === "bush" ? size * 0.5 : size * 2.1), position.z);
      pose.scale.set(size, size * 0.8, size);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    far.add(mesh);
  }
  for (const mesh of tall.filter((o) => !o.userData.leaf)) {
    const copy = new THREE.Mesh(mesh.geometry, mesh.material);
    copy.position.copy(mesh.position);
    copy.quaternion.copy(mesh.quaternion);
    copy.scale.copy(mesh.scale);
    far.add(copy);
  }
  return far;
}

/** 隠れている間は、中の物の位置を計算し直さない。描かなくても、町じゅうの分が毎コマかかる。 */
class Sleeper extends THREE.Group {
  updateMatrixWorld(force) {
    if (this.visible || force) super.updateMatrixWorld(force);
  }
}

export class AreaView {
  constructor(area, models, looks, scene) {
    this.area = area;
    const { center: { x, z }, local } = area;
    this.detail = new Sleeper();
    this.occluders = area.build(local, this.detail);
    const { heightAt } = local;
    if (heightAt) raise(this.detail, heightAt);
    this.far = simplify(this.occluders);
    const parts = /** @type {THREE.Mesh[]} */ (this.detail.children.filter((o) => o.userData.ground));
    this.detail.remove(...parts);
    // 平らなエリアの地面は常に描く。坂のあるエリアは、近くと遠くで地面も切り替える
    /** @type {THREE.Object3D} */
    let ground = new THREE.Group();
    if (!heightAt) ground = mergeGround(parts);
    else {
      // mergeGround は渡した形を直接動かすので、先に作る遠景には写しを渡す
      this.far.add(mergeGround(parts.map((mesh) => Object.assign(mesh.clone(), { geometry: mesh.geometry.clone() })), heightAt, FAR_DRAPE));
      this.detail.add(mergeGround(parts, heightAt));
      // 遠くから見ても坂の形が分かるように、簡略な景色にも同じ面を置く
      this.detail.add(terrainSurface(local));
      // 遠くからは形が分かればよいので、粗い1つの面にする
      this.far.add(terrainSurface(local, { cell: 3, chunk: Infinity }));
    }
    for (const group of [this.detail, this.far, ground]) {
      group.position.set(x, 0, z);
      scene.add(group);
    }

    this.nearby = new NearbyDetail(this.detail);

    this.traffic = new Traffic(area, area.traffic);
    this.villagers = new Villagers(area.circuits, area.villagers, residentsIn(area));
    this.cars = this.traffic.cars.map((state, i) => new TrafficView(state, TRAFFIC_COLORS[i % TRAFFIC_COLORS.length]));
    for (const { object } of this.cars) object.add(createHeadlights());
    this.damageLooks = this.cars.map(({ model }) => new DamageLook(model));
    this.people = this.villagers.list.map((state, i) =>
      new VillagerView(state, models[looks[i]], i, area.lines));
    this.movers = new Sleeper();
    this.movers.add(...[...this.cars, ...this.people].map((view) => view.object));
    scene.add(this.movers);
    this.awake = true;
  }

  set awake(awake) {
    this.detail.visible = this.movers.visible = awake;
    this.far.visible = !awake;
  }

  /** エリアは、build で scene.userData.night に夜の飾り方を入れておける。amount は夜の深さ（0〜1）。 */
  setNight(amount) {
    this.night = amount >= 0.5;
    this.detail.userData.night?.(amount);
  }

  /** drivers はプレイヤーが乗れる車、player は操作中のキャラの位置、visitor は住人が話しかける相手。 */
  update(dt, people, drivers, player, visitor, { walls, bounds, debris, seen, scary, quiet = [] }) {
    this.time = (this.time ?? 0) + dt;
    // 波のように動く物があるエリアは、build で scene.userData.tick に動かし方を入れておく
    this.detail.userData.tick?.(this.time);
    this.traffic.quiet = quiet.includes(this.area.id);
    const parked = drivers.flatMap((car) => car.circles);
    this.traffic.update(dt, [...people, ...parked, ...this.villagers.circles], player, walls, bounds, seen);
    for (const car of this.traffic.cars) {
      if (car.jolted) this.villagers.startle(car);
      delete car.jolted;
    }
    const pushed = this.traffic.cars.filter((car) => car.push);
    this.villagers.update(dt, people, [...drivers.map((car) => car.state), ...pushed], visitor, scary);
    for (const { object, state } of this.cars) object.visible = !this.traffic.away.includes(state);
    for (const view of [...this.cars, ...this.people]) view.update(dt, this.night);
    if (debris) {
      this.cars.forEach((view, i) => {
        // 代わってもらっている車は表示の組から外れている。動かすと、借りた場所に煙が残る
        if (view.object.parent) this.damageLooks[i].update(dt, view.state.damage, view, debris, player);
      });
    }
  }
}
