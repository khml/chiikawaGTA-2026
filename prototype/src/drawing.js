// 1コマの描き方。自分で光る物のまわりに、光をにじませる。描き方を変えるときの準備は、数コマに分ける。
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { BlendMode, RenderPipeline } from "three/webgpu";
import * as THREE from "three";
import { mrt, output, pass, uniform, vec4 } from "three/tsl";

const STRENGTH = 0.7;
const RADIUS = 0.45;

// 描き方を変えた物は、描く準備のやり直しに時間がかかる。一度に変えると、町全体の分で画面が止まる
const CHANGES_PER_FRAME = 4;

// 遊びの裏でシェーダーを頼む間。1つ頼むたびに組み立ての計算が入るので、続けて頼むと、遊びが重くなる
const ORDER_GAP_SECONDS = 0.12;
// 頼む物が尽きたあと、増えた物を探し直すまでの間
const LOOK_AGAIN_SECONDS = 2;
// 1回に調べる物の数。違いを調べる計算は、町全体を一度に行うと画面が止まる
const LOOKS_AT_ONCE = 60;

const frustum = new THREE.Frustum();
const matrix = new THREE.Matrix4();

/** 見えている物を CHANGES_PER_FRAME 個まで含むように、rest の後ろから取り出す。見えない物は準備が要らないので数えない。 */
export function takeSome(rest, camera) {
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
  const taken = [];
  for (let seen = 0; rest.length && seen < CHANGES_PER_FRAME;) {
    const mesh = rest.pop();
    taken.push(mesh);
    if (!mesh.frustumCulled || frustum.intersectsObject(mesh)) seen++;
  }
  return taken;
}

/** camera に映らない層の物は、描かないので準備も要らない。 */
const drawablesOf = (scene, camera) => {
  const found = [];
  scene.traverseVisible((o) => (o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.layers.test(camera.layers) && found.push(o));
  return found;
};

/** シェーダーの違いのもと。足りなくても、その物は初めて描くときに作られるだけで、見た目は変わらない。 */
function shaderKeyOf({ type, isInstancedMesh, geometry, material, receiveShadow, instanceColor }) {
  const { side, transparent, vertexColors, fog, map, blending, isNodeMaterial, positionNode } = material;
  return [type, isInstancedMesh, Object.keys(geometry.attributes), Boolean(instanceColor), receiveShadow, material.type, material.customProgramCacheKey(),
    side, transparent, vertexColors, fog, Boolean(map), blending, isNodeMaterial && positionNode ? material.uuid : ""].join();
}

/** camera に見える物から、known に無いシェーダーごとに1つずつ選び、known に足す。 */
export function oneOfEachShader(scene, camera, known) {
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
  const found = [];
  for (const o of drawablesOf(scene, camera)) {
    if (Array.isArray(o.material) || (o.frustumCulled && !frustum.intersectsObject(o))) continue;
    const key = shaderKeyOf(o);
    if (known.has(key)) continue;
    known.add(key);
    found.push(o);
  }
  return found;
}

/** いまは隠してある物も含めて、いつか camera に映る物。夜の飾りや冬の氷は、出すときに初めて描かれる。 */
const everDrawnIn = (scene, camera) => {
  const found = [];
  scene.traverse((o) => (o.isMesh || o.isLine || o.isPoints || o.isSprite) && o.layers.test(camera.layers)
    // 出すときに形を入れる物は、入るまで頼めない
    && o.geometry.attributes.position && !Array.isArray(o.material) && found.push(o));
  return found;
};

/**
 * object の代わりに頼む物。three.js は、どの物も使わなくなったシェーダーを捨てる。
 * 透かしたり素材を替えたりする物をそのまま頼むと、替わったときに捨てられ、戻るたびに作り直しになる。
 * まとめて描く物や骨のある物は、素材が替わらないので、そのまま頼む。
 */
function standInFor(object, fade) {
  if (object.isInstancedMesh || object.isSkinnedMesh || !object.isMesh) return object;
  const material = object.userData.fades ? object.material.clone() : object.material;
  if (object.userData.fades) material.transparent = fade;
  const standIn = new THREE.Mesh(object.geometry, material);
  standIn.receiveShadow = object.receiveShadow;
  standIn.layers.mask = object.layers.mask;
  return standIn;
}

/** 隠してある物も、画面の外の物も、町で描く物として扱わせて act を行う。灯りの素材は昼の間は見えず、そのまま頼むと何も作られない。 */
function shown(object, town, act) {
  const { frustumCulled, material } = object;
  const { visible } = material;
  const joined = !object.parent;
  if (joined) town.add(object);
  const hidden = [];
  for (let o = object; o; o = o.parent) if (!o.visible) hidden.push(o);
  object.frustumCulled = false;
  material.visible = true;
  for (const o of hidden) o.visible = true;
  try {
    return act();
  } finally {
    object.frustumCulled = frustumCulled;
    material.visible = visible;
    for (const o of hidden) o.visible = false;
    if (joined) town.remove(object);
  }
}

/**
 * 1つの描き方について、まだ頼んでいないシェーダーの物を、見えていない所も含めて、camera に近い順に1つずつ選ぶ。known は、頼んだシェーダー。
 * userData.fades が true の物は、途中で透けるので、透けたときの分も選ぶ。
 */
export function createSearch(scene, camera, known) {
  const seen = new WeakSet();
  const at = new THREE.Vector3();
  const farness = (o) => at.setFromMatrixPosition(o.matrixWorld).distanceToSquared(camera.position);
  // 町全体をめぐるのは重いので、一巡りに1回だけ並べる
  let rest;
  /** @returns {{ object?: THREE.Object3D, more: boolean }} more は、調べていない物が残っていること */
  return () => {
    rest ??= everDrawnIn(scene, camera).filter((o) => !seen.has(o)).map((o) => ({ o, far: farness(o) })).sort((a, b) => b.far - a.far);
    for (let looks = 0; rest.length && looks < LOOKS_AT_ONCE; looks++) {
      const { o } = rest.at(-1);
      for (const fade of o.userData.fades ? [false, true] : [false]) {
        const key = o.userData.fades ? `${fade ? "透ける" : "透けない"} ${shaderKeyOf(o)}` : shaderKeyOf(o);
        if (known.has(key)) continue;
        known.add(key);
        return { object: standInFor(o, fade), more: true };
      }
      seen.add(o);
      rest.pop();
    }
    if (rest.length) return { more: true };
    rest = undefined;
    return { more: false };
  };
}

/**
 * 町は glow が true で夜のときだけ、にじみを付けて描く。部屋の中は、いつもそのまま描く。
 * @param {import("three/webgpu").WebGPURenderer} renderer
 * @param {THREE.Scene} town
 * @param {THREE.PerspectiveCamera} camera
 * @param {THREE.DirectionalLight} sun
 */
export function createDrawing(renderer, town, camera, sun) {
  const strength = uniform(0);
  let pipeline;
  /** @type {ReturnType<typeof pass>} */
  let view;
  const prepare = () => {
    view = pass(town, camera);
    const targets = mrt({ output, glow: vec4(0) });
    // 光らない半透明の物が、後ろの光を消さないようにする
    targets.setBlendMode("glow", new BlendMode(THREE.MaterialBlending));
    view.setMRT(targets);
    // 明るさで選ぶと、昼の白いキャラまでにじむ。光る物だけを別の絵に分けて、ぼかす
    const color = view.getTextureNode("output");
    return new RenderPipeline(renderer, vec4(color.rgb.add(bloom(view.getTextureNode("glow"), strength, RADIUS, 0).rgb), 1));
  };
  const plain = () => renderer.render(town, camera);
  const glowing = () => (pipeline ??= prepare()).render();

  /** もう頼んだシェーダー。 */
  const known = new Set();
  let current;
  /** 次の描き方で、まだ準備していない物。 */
  let unready;
  /** 影を受けるのを、これからやめる物と、やめた物。 */
  let shaded = [];
  const unshaded = new Set();

  /** 物が some だけの町で act を行う。visible で隠すと、中に入っている物まで消える。 */
  function withOnly(some, act) {
    const hidden = drawablesOf(town, camera).filter((o) => !some.has(o)).map((o) => /** @type {const} */ ([o, o.layers.mask]));
    for (const [o] of hidden) o.layers.mask = 0;
    try {
      return act();
    } finally {
      for (const [o, mask] of hidden) o.layers.mask = mask;
    }
  }

  /** 裏で頼む描き方ごとの、次に頼む物の選び方と、頼み方。 */
  const ahead = {
    plain: { next: createSearch(town, camera, known), order: (object) => renderer.compileAsync(object, camera, town) },
    // にじみを付ける描き方は描く先が違うので、町の描き方として頼む。物を1つずつ渡す口はない
    glowing: { next: createSearch(town, camera, new Set()), order: (object) => withOnly(new Set([object]), () => {
      pipeline ??= prepare();
      return view.compileAsync(renderer);
    }) },
  };
  let ordering = false;
  let nextOrder = 0;
  let blurOrdered = false;
  /** 頼めなくても、描くときに作られる。 */
  const wait = (ordered) => {
    ordering = true;
    ordered.catch(() => {}).finally(() => { ordering = false; });
  };

  /**
   * 光をぼかして重ねる描き方の分を頼む。ぼかしの材質は、にじみ付きで描く途中で作られ、外から渡せない。
   * そこで一度だけ、描く代わりに頼むだけにして、同じ順に通す。
   */
  function orderBlur() {
    const { render } = renderer;
    const orders = [];
    renderer.render = (scene, camera) => { orders.push(renderer.compileAsync(scene, camera)); };
    try {
      withOnly(new Set(), glowing);
    } finally {
      renderer.render = render;
    }
    return Promise.all(orders);
  }

  /** next で描く準備を、見えない形で少し進める。すぐあとに今の描き方で上から描くので、画面には出ない。 */
  function warm(next) {
    unready ??= drawablesOf(town, camera);
    // 最後の分を描いたコマでは移らない。にじみの元の絵は1コマに1回しか作られず、少しだけ描いた絵が画面に出る
    if (!unready.length) {
      current = next;
      unready = undefined;
      return;
    }
    const some = new Set(takeSome(unready, camera));
    // 影は1コマに1回しか作られない。欠けた影が残らないよう、ここでは作らせない
    const { autoUpdate } = sun.shadow;
    sun.shadow.autoUpdate = false;
    withOnly(some, next);
    sun.shadow.autoUpdate = autoUpdate;
  }

  return {
    glow: true,
    /**
     * 最初の1コマに要るシェーダーを、描く前に頼んでおく。描くときに初めて頼むと、1つ出来上がるのを待ってから次を頼むので、並べて作られない。
     * camera は、最初の1コマの見え方に置いておくこと。もう一度呼ぶと、そのあとに増えた分だけを頼む。
     */
    async order() {
      // にじみを付ける描き方は描く先が違う。頼んでも使われず、二度作りになる
      if (this.glow && strength.value > 0) return;
      town.updateMatrixWorld();
      camera.updateMatrixWorld();
      // compileAsync は、町をまとめて渡すと、少し進めるたびに次のコマまで休む。1つずつ渡せば、すべてをすぐに頼める
      await Promise.all(oneOfEachShader(town, camera, known).map((o) => renderer.compileAsync(o, camera, town)));
    },
    /**
     * まだ見えていない物のシェーダーを、遊びの裏で1つずつ頼む。毎コマ呼ぶ。now は秒。
     * 描くときに初めて頼むと、出来上がるまで画面が止まる。夜の描き方の分も、昼のうちに頼む。
     */
    ahead(now) {
      if (ordering || now < nextOrder) return;
      if (this.glow && !blurOrdered && current !== glowing) {
        blurOrdered = true;
        nextOrder = now + ORDER_GAP_SECONDS;
        wait(orderBlur());
        return;
      }
      const ways = current === glowing ? [ahead.glowing] : this.glow ? [ahead.plain, ahead.glowing] : [ahead.plain];
      for (const { next, order } of ways) {
        const { object, more } = next();
        if (object) {
          wait(shown(object, town, () => order(object)));
          nextOrder = now + ORDER_GAP_SECONDS;
          return;
        }
        if (more) return;
      }
      nextOrder = now + LOOK_AGAIN_SECONDS;
    },
    setNight(amount) {
      strength.value = STRENGTH * amount;
    },
    /** 影の有無。描き始めたあとに消すときは、影をすぐに見えなくし、影を受ける計算は少しずつ外す。 */
    set shadows(on) {
      if (!current) {
        sun.castShadow = on;
        return;
      }
      if (on) {
        sun.castShadow = true;
        for (const mesh of unshaded) mesh.receiveShadow = true;
        unshaded.clear();
        shaded = [];
      } else if (sun.shadow.autoUpdate) town.traverse((o) => /** @type {THREE.Mesh} */ (o).isMesh && o.receiveShadow && shaded.push(o));
      sun.shadow.intensity = on ? 1 : 0;
      sun.shadow.autoUpdate = on;
    },
    /** 描き始めたあとに町へ足す物を、足す前に渡す。影をやめたあとなら、影を受ける計算を始めから外す。 */
    join(object) {
      if (sun.shadow.autoUpdate) return;
      object.traverse((o) => {
        if (!o.isMesh || !o.receiveShadow) return;
        o.receiveShadow = false;
        unshaded.add(o);
      });
    },
    draw(scene) {
      if (scene !== town) return renderer.render(scene, camera);
      // 昼は、にじみを付けても見た目が変わらない。一度付けたら、朝が来ても切り替えの準備をやり直さない
      const next = this.glow && (strength.value > 0 || current === glowing) ? glowing : plain;
      current ??= next;
      if (next !== current) warm(next);
      else unready = undefined;
      for (const mesh of takeSome(shaded, camera)) {
        mesh.receiveShadow = false;
        unshaded.add(mesh);
      }
      current();
    },
  };
}
