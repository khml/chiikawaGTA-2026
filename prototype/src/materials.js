// 光に反応しない素材、輪郭線、風にゆれる草の描き方。WebGPUとWebGL 2の両方で同じ式を使えるよう、TSLで書く。
import { MeshBasicNodeMaterial, PointsNodeMaterial } from "three/webgpu";
import * as THREE from "three";
import { float, Fn, instancedBufferAttribute, instancedDynamicBufferAttribute, mrt, normalLocal, output, positionLocal, texture, transformNormalToView, uniform, vec2, vec3, vec4 } from "three/tsl";

/** 光に反応しない素材の明るさ。これを掛けないと、夜に線や波だけが浮いて見える。昼は白（変化なし）。 */
export const unlitShade = uniform(new THREE.Color(1, 1, 1));

/** いまの空の色。水面に映す。 */
export const skyColor = uniform(new THREE.Color());

// 光の足し算を、画面の色ではなく実際の光の量で行うようになり、同じ色では灯りが弱く見える
const GLOW_BOOST = 3;
// 影の縁をならす幅。影の絵の画素の数
const SHADOW_SPREAD = 1.5;

/** 光のにじみ（drawing.js）のもとになる絵へも描く。 */
const glowing = () => mrt({ glow: output });

/** 自分で光る物は userData.glow = true にする。 */
export class ShadedBasicMaterial extends MeshBasicNodeMaterial {
  static get type() {
    return "ShadedBasicMaterial";
  }

  setup(builder) {
    // 光の柱や、地面にこぼれる明かりは、もう広がった光なので、さらににじませない
    if (this.userData.glow && !this.transparent) this.mrtNode = glowing();
    super.setup(builder);
  }

  // 霧より前に掛ける。後に掛けると、遠くの物が夜空より暗く沈む
  setupOutput(builder, output) {
    const color = this.userData.glow ? output.rgb : output.rgb.mul(unlitShade);
    const strength = this.blending === THREE.AdditiveBlending ? GLOW_BOOST : 1;
    return super.setupOutput(builder, vec4(color.mul(strength), output.a));
  }
}

/** 裏返した少し大きい形を重ねて線に見せる。線の太さは、遠くでも消えず近くでも太すぎない範囲で変える。 */
export class InkMaterial extends ShadedBasicMaterial {
  static get type() {
    return "InkMaterial";
  }

  // 複製するときは、色を渡さずに作られ、あとから写される
  constructor(color = "#000") {
    super({ color, side: THREE.BackSide });
  }

  setupPositionView(builder) {
    const position = /** @type {any} */ (super.setupPositionView(builder)).toVar();
    const width = position.z.negate().mul(0.0032).clamp(0.008, 0.05);
    return position.add(transformNormalToView(normalLocal).normalize().mul(width));
  }
}

/** 草は数が多いので、揺れは形を動かさずに描画の側で付ける。places は、草ごとの x と z。 */
export function swayingMaterial(places, wind) {
  const material = new ShadedBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const place = /** @type {any} */ (instancedBufferAttribute)(new THREE.InstancedBufferAttribute(places, 2), "vec2");
  const gust = wind.mul(1.8).add(place.x.mul(0.33)).add(place.y.mul(0.21)).sin();
  const height = positionLocal.y;
  material.positionNode = positionLocal.add(vec3(gust.mul(0.22).add(0.06).mul(height).mul(height).mul(1.6), 0, 0));
  return material;
}

/** ほたるや星のような、いつもこちらを向く小さな光の集まり。places は、光ごとの x、y、z。書き換えたら needsUpdate を立てる。 */
export function glints(places, options) {
  const attribute = new THREE.InstancedBufferAttribute(places, 3);
  // この素材は、指定しないと透明扱いになり、空の星が町の手前に描かれる
  const material = new PointsNodeMaterial({ transparent: false, depthWrite: false, blending: THREE.AdditiveBlending, ...options });
  // 加算の素材と同じ理由で明るくする。星は元から白に近く、強めると昼と夜の移り変わりが急になる
  if (material.map) {
    material.color.multiplyScalar(GLOW_BOOST);
    material.mrtNode = glowing();
  }
  material.positionNode = instancedDynamicBufferAttribute(attribute, "vec3");
  // THREE.Points は使わない。WebGPUの点は、大きさを指定しても1ピクセルにしかならない
  const sprite = new THREE.Sprite(material);
  sprite.count = attribute.count;
  // 1枚分の大きさしか見ずに、画面の外だと判断されるのを防ぐ
  sprite.frustumCulled = false;
  // 視線をさえぎる物に数えない
  sprite.raycast = () => {};
  return { sprite, attribute };
}

/** エリアが素材を作るたびに指定しなくて済むよう、MeshBasicMaterial すべてに夜の暗さを効かせる。 */
export function shadeUnlit(renderer) {
  // addMaterial は、登録済みの素材を置き換えられない
  renderer.library.materialNodes.set("MeshBasicMaterial", ShadedBasicMaterial);
  // three.js は、動かず変わらない物の更新を省く。元の素材に印がないと、夜になっても昼の明るさのまま残る
  /** @type {any} */ (THREE.MeshBasicMaterial.prototype).shadeNode = unlitShade;
  /** @type {any} */ (InkMaterial.prototype).shadeNode = unlitShade;
  // userData の違いは見分けられず、光る看板と光らない看板が同じ描き方になる
  THREE.MeshBasicMaterial.prototype.customProgramCacheKey = function () {
    return this.userData.glow ? "glow" : "shaded";
  };
}

/** 影の縁をならす。three.js の既定は、点の数を減らす代わりに散らすので、広げるとざらつく。 */
export const softShadow = Fn((/** @type {any} */ { depthTexture, shadowCoord, shadow }) => {
  const texel = float(SHADOW_SPREAD / shadow.mapSize.x);
  const at = (x, y) => texture(depthTexture, shadowCoord.xy.add(vec2(x, y).mul(texel))).compare(shadowCoord.z);
  const edges = at(-1, 0).add(at(1, 0)).add(at(0, -1)).add(at(0, 1));
  const corners = at(-1, -1).add(at(1, -1)).add(at(-1, 1)).add(at(1, 1));
  return at(0, 0).mul(4).add(edges.mul(2)).add(corners).div(16);
});
