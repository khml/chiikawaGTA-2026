// 1コマの描き方。自分で光る物のまわりに、光をにじませる。
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { BlendMode, RenderPipeline } from "three/webgpu";
import * as THREE from "three";
import { mrt, output, pass, uniform, vec4 } from "three/tsl";

const STRENGTH = 0.7;
const RADIUS = 0.45;

/** 町は glow が true のときだけ、にじみを付けて描く。部屋の中は、いつもそのまま描く。 */
export function createDrawing(renderer, town, camera) {
  const strength = uniform(0);
  let pipeline;
  // 画質を下げた機器では使わないので、要るときに作る
  const prepare = () => {
    const view = pass(town, camera);
    const targets = mrt({ output, glow: vec4(0) });
    // 光らない半透明の物が、後ろの光を消さないようにする
    targets.setBlendMode("glow", new BlendMode(THREE.MaterialBlending));
    view.setMRT(targets);
    // 明るさで選ぶと、昼の白いキャラまでにじむ。光る物だけを別の絵に分けて、ぼかす
    const color = view.getTextureNode("output");
    return new RenderPipeline(renderer, vec4(color.rgb.add(bloom(view.getTextureNode("glow"), strength, RADIUS, 0).rgb), 1));
  };
  return {
    glow: true,
    setNight(amount) {
      strength.value = STRENGTH * amount;
    },
    draw(scene) {
      if (!this.glow || scene !== town) return renderer.render(scene, camera);
      pipeline ??= prepare();
      pipeline.render();
    },
  };
}
