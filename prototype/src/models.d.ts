// モデルはビルドが読める形に直して渡すので、型の点検では、ある物として扱う。
declare module "*.glb" {
  const model: any;
  export default model;
}
