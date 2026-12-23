// 配るプログラムとモデルの、何がどれだけ占めるか。
import { gzipSync } from "node:zlib";

const GLB_HEADER = 12;
const CHUNK_HEADER = 8;

/** GLBを、どのモデルでも似ている説明（JSON）と、中身に分ける。 */
function split(glb) {
  const bytes = Buffer.from(glb);
  const end = GLB_HEADER + CHUNK_HEADER + bytes.readUInt32LE(GLB_HEADER);
  return { json: bytes.subarray(GLB_HEADER + CHUNK_HEADER, end), bin: bytes.subarray(end + CHUNK_HEADER) };
}

const kib = (parts) => gzipSync(Buffer.concat(parts), { level: 9 }).length / 1024;

/** 圧縮して送る大きさ（KiB）で返す。種類ごとに圧縮するので、合計は全体と少しずれる。 */
export function breakdown(code, models) {
  const parts = { "モデルの形": [], "モデルの動き": [], "モデルの絵": [], "モデルの説明": [] };
  for (const glb of models.values()) {
    const { json, bin } = split(glb);
    const { accessors = [], animations = [], bufferViews = [], images = [] } = JSON.parse(json);
    const pictures = new Set(images.map((image) => image.bufferView));
    const motions = new Set(animations.flatMap(({ samplers }) =>
      samplers.flatMap(({ input, output }) => [accessors[input].bufferView, accessors[output].bufferView])));
    parts["モデルの説明"].push(json);
    bufferViews.forEach((view, i) => {
      const { byteOffset = 0, byteLength } = view.extensions?.EXT_meshopt_compression ?? view;
      const kind = pictures.has(i) ? "モデルの絵" : motions.has(i) ? "モデルの動き" : "モデルの形";
      parts[kind].push(bin.subarray(byteOffset, byteOffset + byteLength));
    });
  }
  return { "プログラム": kib([Buffer.from(code)]), ...Object.fromEntries(Object.entries(parts).map(([kind, list]) => [kind, kib(list)])) };
}
