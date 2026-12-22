// 丸いボタンに載せる顔の絵。画像を持つと共有用ファイルが増えるので、読み込んだモデルをその場で描く。
import * as THREE from "three";

const SIZE = 96;

/** キャラごとの正面の顔を、画像のURLにして返す。モデルが初期の向きのうちに呼ぶ。 */
export function drawFaces(renderer, characters) {
  const stage = new THREE.Scene();
  stage.background = new THREE.Color("#cfe6f2");
  const sun = new THREE.DirectionalLight("#fff6e6", 1);
  sun.position.set(2, 4, 4);
  stage.add(new THREE.HemisphereLight("#ffffff", "#fbf6ea", 2.35), sun);
  const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4 });
  target.texture.colorSpace = THREE.SRGBColorSpace;
  const camera = new THREE.OrthographicCamera();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext("2d");
  const image = context.createImageData(SIZE, SIZE);
  const row = SIZE * 4;
  const pixels = new Uint8Array(row * SIZE);

  const faces = characters.map(({ object }) => {
    const home = object.parent;
    stage.add(object);
    object.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(object);
    // 幅だけで決めると、耳の長いうさぎは顔が下に切れる
    const half = Math.max(box.max.x - box.min.x, (box.max.y - box.min.y) * 0.84) / 2;
    const x = (box.min.x + box.max.x) / 2;
    Object.assign(camera, { left: -half, right: half, top: half, bottom: -half, near: 0.1, far: 20 });
    camera.position.set(x, box.max.y - half, box.max.z + 3);
    camera.updateProjectionMatrix();
    renderer.setRenderTarget(target);
    renderer.render(stage, camera);
    renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
    home.add(object);
    // 読み出した画素は下の行から並んでいる
    for (let y = 0; y < SIZE; y++) image.data.set(pixels.subarray(y * row, (y + 1) * row), (SIZE - 1 - y) * row);
    context.putImageData(image, 0, 0);
    return canvas.toDataURL();
  });
  renderer.setRenderTarget(null);
  target.dispose();
  return faces;
}
