// 写真に写る姿。モデルの動きは歩く、走る、立つだけなので、動きを当てたあとの骨を回して作る。
import * as THREE from "three";

export const POSES = ["wave", "jump", "sit"];
const SIT_DROP = 0.08;

const [X, Y, Z] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const turn = new THREE.Quaternion();
const step = new THREE.Vector3();

// 回す向きと位置はキャラから見た軸で、左手は +X の側、顔は +Z の側
/** 腕は短く、上へ伸ばすと大きな頭に埋まるので、横へ開いて肩を外と前へ出す。side は左手が 1、右手が -1。 */
const raised = (side, swing = 0) => ({ turns: [[Z, side * (1.45 + swing)], [Y, -side * 0.6]], move: [side * 0.07, 0, 0.09] });

const sitting = () => ({
  Body: { move: [0, -SIT_DROP, 0] },
  ArmL: { turns: [[X, -0.7]] },
  ArmR: { turns: [[X, -0.7]] },
  LegL: { move: [0.03, -SIT_DROP, 0.07], turns: [[X, -1.5], [Y, 0.5]] },
  LegR: { move: [-0.03, -SIT_DROP, 0.07], turns: [[X, -1.5], [Y, -0.5]] },
});

const SHAPES = {
  wave: (t) => ({ ArmR: raised(-1, 0.4 * Math.sin(t * 8)), Head: { turns: [[Z, 0.12]] } }),
  // 食事の姿。写真で選ぶ POSES には入れない
  eat: (t) => ({
    ArmL: { turns: [[X, -1 - 0.3 * Math.max(0, Math.sin(t * 7))]] },
    ArmR: { turns: [[X, -1 - 0.3 * Math.max(0, Math.sin(t * 7))]] },
    Head: { turns: [[X, 0.14 * Math.max(0, Math.sin(t * 7))]] },
  }),
  jump: () => ({
    ArmL: raised(1, 0.2),
    ArmR: raised(-1, 0.2),
    LegL: { turns: [[Z, 0.5]] },
    LegR: { turns: [[Z, -0.5]] },
  }),
  sit: () => sitting(),
  // 合図と遊びの姿。写真で選ぶ POSES には入れない
  cheer: (t) => ({
    ArmL: raised(1, 0.3 * Math.sin(t * 9)),
    ArmR: raised(-1, 0.3 * Math.sin(t * 9)),
    Head: { turns: [[X, -0.12]] },
  }),
  dance: (t) => {
    const beat = Math.sin(t * 6);
    return {
      Body: { turns: [[Z, 0.14 * beat]] },
      Head: { turns: [[Z, -0.2 * beat]] },
      ArmL: beat > 0 ? raised(1) : { turns: [[X, -0.9]] },
      ArmR: beat > 0 ? { turns: [[X, -0.9]] } : raised(-1),
    };
  },
  // 部屋でうとうとする姿。写真で選ぶ POSES には入れない
  doze: (t) => ({ ...sitting(), Head: { turns: [[X, 0.3 + 0.1 * Math.sin(t * 1.8)], [Z, 0.18]] } }),
};

const posed = new WeakMap();

/**
 * 骨を元へ戻す。mixer は値が変わらない骨を書き直さないので、戻さずに回すと、コマのたびに回り続ける。
 * mixer が書き直した骨には触れない。
 */
export function releasePose(character) {
  for (const { bone, base, applied } of posed.get(character) ?? []) {
    if (bone.quaternion.equals(applied.quaternion)) bone.quaternion.copy(base.quaternion);
    if (bone.position.equals(applied.position)) bone.position.copy(base.position);
  }
  posed.delete(character);
}

/** character.update のあとに、毎コマ呼ぶ。 */
export function applyPose(character, pose, time) {
  releasePose(character);
  const changed = Object.entries(SHAPES[pose]?.(time) ?? {}).map(([name, { turns = [], move = [0, 0, 0] }]) => {
    const bone = character.object.getObjectByName(name);
    const base = { quaternion: bone.quaternion.clone(), position: bone.position.clone() };
    for (const [axis, angle] of turns) bone.quaternion.premultiply(turn.setFromAxisAngle(axis, angle));
    bone.position.add(step.fromArray(move));
    return { bone, base, applied: { quaternion: bone.quaternion.clone(), position: bone.position.clone() } };
  });
  posed.set(character, changed);
}
