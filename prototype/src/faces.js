// 丸いボタンに載せる顔の絵。画像を持つと共有用ファイルが増えるので、読み込んだモデルをその場で描く。
import * as THREE from "three";

const SIZE = 96;

/**
 * キャラごとの正面の顔を、横に並べて1枚に描く。描けなかったキャラの所は透明のまま残る。
 * その場で読み出すと、描き終わりを待って起動が止まる。読み出しは、遊び始めてから readFaces で行う。
 * モデルが初期の向きで、帽子をかぶる前のうちに呼ぶ。後から呼ぶと、かぶり物が絵に残り、外しても消えない。
 */
export function drawFaces(renderer, characters) {
  const sheet = document.createElement("canvas");
  sheet.width = SIZE * characters.length;
  sheet.height = SIZE;
  const size = renderer.getSize(new THREE.Vector2());
  const ratio = renderer.getPixelRatio();
  // 飾りの絵のために、ゲームが起動しなくなるのは避ける
  try {
    const stage = new THREE.Scene();
    stage.background = new THREE.Color("#cfe6f2");
    const sun = new THREE.DirectionalLight("#fff6e6", 1);
    sun.position.set(2, 4, 4);
    stage.add(new THREE.HemisphereLight("#ffffff", "#fbf6ea", 2.35), sun);
    // 画素の読み出しは、WebGPUでは待ちが入り、並びも機器で変わる。描いた直後の画面を写せば、どちらでも同じになる
    renderer.setPixelRatio(1);
    renderer.setSize(SIZE, SIZE, false);
    const camera = new THREE.OrthographicCamera();

    characters.forEach(({ object }, i) => {
      const home = object.parent;
      stage.add(object);
      try {
        object.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(object);
        // 幅だけで決めると、耳の長いうさぎは顔が下に切れる
        const half = Math.max(box.max.x - box.min.x, (box.max.y - box.min.y) * 0.84) / 2;
        const x = (box.min.x + box.max.x) / 2;
        Object.assign(camera, { left: -half, right: half, top: half, bottom: -half, near: 0.1, far: 20 });
        camera.position.set(x, box.max.y - half, box.max.z + 3);
        camera.updateProjectionMatrix();
        renderer.render(stage, camera);
        sheet.getContext("2d").drawImage(renderer.domElement, i * SIZE, 0, SIZE, SIZE);
      } finally {
        home.add(object);
      }
    });
  } catch (error) {
    console.info("顔の絵を描けないので、名前を出します", error);
  } finally {
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.x, size.y, false);
  }
  return sheet;
}

/**
 * 並べた顔を、1人ずつの画像のURLにする。描けなかったキャラは null で、呼ぶ側は名前を出す。
 * 1回読み出すたびに描き終わりを待つので、1人ずつ読まず、まとめて1回にする。
 * 読み出せない端末では、例外になることも、透明のまま返ることもあるので、どちらも null にする。
 */
export function readFaces(sheet) {
  const count = sheet.width / SIZE;
  try {
    const context = sheet.getContext("2d");
    const all = context.getImageData(0, 0, sheet.width, SIZE);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    // 書いた絵をすぐURLにするので、画面の部品に預けず手元に置く
    const single = canvas.getContext("2d", { willReadFrequently: true });
    return Array.from({ length: count }, (_, i) => {
      single.putImageData(all, -i * SIZE, 0);
      const { data } = single.getImageData(0, 0, SIZE, SIZE);
      return data.some((value, at) => at % 4 === 3 && value) ? canvas.toDataURL() : null;
    });
  } catch (error) {
    console.info("顔の絵を読み出せないので、名前を出します", error);
    return Array.from({ length: count }, () => null);
  }
}
