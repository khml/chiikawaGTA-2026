// エリアの見た目が作った小物を、壊れる見た目の側から引けるようにする。
import type { Object3D } from "three";

/**
 * id（area.ts の名所の id）で mesh を引けるようにする。id のない物（壊れない名所）は何もしない。
 * lights は壊れている間に消す、mesh の子でない明かり。straw は、わらが舞う物。
 */
export function breakable<Mesh extends Object3D>(scene: Object3D, id: string | undefined, mesh: Mesh, { lights = [], straw = false }: { lights?: Object3D[]; straw?: boolean } = {}) {
  if (id) (scene.userData.props ??= new Map()).set(id, { mesh, lights, straw });
  return mesh;
}
