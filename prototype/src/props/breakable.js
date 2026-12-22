// エリアの見た目が作った小物を、壊れる見た目の側から引けるようにする。

/**
 * id（area.js の名所の id）で mesh を引けるようにする。id のない物（壊れない名所）は何もしない。
 * lights は壊れている間に消す、mesh の子でない明かり。straw は、わらが舞う物。
 */
export function breakable(scene, id, mesh, { lights = [], straw = false } = {}) {
  if (id) (scene.userData.props ??= new Map()).set(id, { mesh, lights, straw });
  return mesh;
}
