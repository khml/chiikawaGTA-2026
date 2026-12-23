// 丸いボタンに載せる顔の絵。画像を持つと共有用ファイルが増えるので、読み込んだモデルをその場で描く。
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";

const SIZE = 96;

/** 同じ絵を2か所に置けるよう、写しを作る。 */
export function copyFace(picture) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  canvas.getContext("2d").drawImage(picture, 0, 0, SIZE, SIZE);
  return canvas;
}

/** 顔の絵に使う、動き出す前の姿の写し。動いたあとや帽子をかぶったあとの姿を描くと、初めの向きと素顔に戻せない。 */
export const copyLooks = (characters) => characters.map(({ object }) => clone(object));

/**
 * 正面の顔を1人ずつ描き、写しを show(番号, 絵) に渡す。描けなかったキャラは渡さないので、呼ぶ側は名前を出しておく。
 * 画像のURLにはしない。画素を読み出すと、描き終わりを待って起動や遊び始めが止まる。
 * 画面に描いて写すので、町を描く直前に1つずつ進める。
 * @param {import("three/webgpu").WebGPURenderer} renderer
 * @param {THREE.Object3D[]} looks
 * @param {(i: number, face: HTMLCanvasElement) => void} show
 * @returns {import("./piecemeal.ts").Steps}
 */
export function* drawFaces(renderer, looks, show) {
  const stage = new THREE.Scene();
  stage.background = new THREE.Color("#cfe6f2");
  const sun = new THREE.DirectionalLight("#fff6e6", 1);
  sun.position.set(2, 4, 4);
  stage.add(new THREE.HemisphereLight("#ffffff", "#fbf6ea", 2.35), sun);
  const camera = new THREE.OrthographicCamera();

  for (const [i, look] of looks.entries()) {
    const size = renderer.getSize(new THREE.Vector2());
    const ratio = renderer.getPixelRatio();
    // 飾りの絵のために、ゲームが動かなくなるのは避ける
    try {
      stage.add(look);
      look.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(look);
      // 幅だけで決めると、耳の長いうさぎは顔が下に切れる
      const half = Math.max(box.max.x - box.min.x, (box.max.y - box.min.y) * 0.84) / 2;
      const x = (box.min.x + box.max.x) / 2;
      Object.assign(camera, { left: -half, right: half, top: half, bottom: -half, near: 0.1, far: 20 });
      camera.position.set(x, box.max.y - half, box.max.z + 3);
      camera.updateProjectionMatrix();
      // 画素の読み出しは、WebGPUでは待ちが入り、並びも機器で変わる。描いた直後の画面を写せば、どちらでも同じになる
      renderer.setPixelRatio(1);
      renderer.setSize(SIZE, SIZE, false);
      renderer.render(stage, camera);
      show(i, copyFace(renderer.domElement));
    } catch (error) {
      console.info("顔の絵を描けないので、名前を出します", error);
      return;
    } finally {
      stage.remove(look);
      renderer.setPixelRatio(ratio);
      renderer.setSize(size.x, size.y, false);
    }
    yield;
  }
}
