import { DUSK_TIME } from "../src/daytime.ts";
import { paths } from "./paths.mjs";

export const checks = {
  files: [paths.drawing, paths.settling, paths.frames, paths.camera, paths.build, paths.daylight],
  suites: [{ name: "ahead", phone: [402, 690] }],
};

// 夕方に描き方が替わっても、シェーダーの出来上がりを待って画面が止まらない。昼のうちに、遊びの裏で頼み終えている。
// 裏で頼み終えるのに足りる秒数。1つずつ間を空けて頼むので、物の種類の数だけかかる
const DAY_SECONDS = 25;
const DUSK_SECONDS = 5;
const FRAMES = 60;

export default async function ({ check, ev }) {
  await ev(`(()=>{
    let ahead=0;const request=window.requestAnimationFrame;
    window.requestAnimationFrame=(callback)=>request((now)=>callback(now+ahead));
    Error.stackTraceLimit=60;
    const made=window.__shaders={waited:0,behind:0};
    const context=WebGL2RenderingContext.prototype,create=context.createProgram;
    context.createProgram=function(){made[/compileAsync/.test(new Error().stack)?'behind':'waited']++;return create.call(this)};
    // 数えるのは作った数だけなので、塗らずに早く進める
    for(const draw of ["drawElements","drawArrays","drawElementsInstanced","drawArraysInstanced"])context[draw]=()=>{};
    window.__pass=(frames)=>{for(let i=0;i<frames;i++){ahead+=1000/60;__frame()}};
    game.quality.pin(0,false);game.clock.set(60)})()`);
  // 裏の仕事は、コマとコマの間に進む。続けて描くと、終わる機会がない
  const pass = async (seconds) => {
    for (let i = 0; i < (seconds * FRAMES) / 6; i++) await ev("__pass(6)");
  };
  await pass(DAY_SECONDS);
  const day = await ev("({...__shaders})");
  await ev(`game.clock.set(${DUSK_TIME})`);
  await pass(DUSK_SECONDS);
  const dusk = await ev("({...__shaders})");
  check("昼の間に、まだ見えていない物と夜の描き方のシェーダーを、裏で頼む", day.behind >= 30, `裏 ${day.behind}、待った ${day.waited}`);
  check("夕方に描き方が替わるとき、待って作るシェーダーは5個まで", dusk.waited - day.waited <= 5, `${dusk.waited - day.waited}`);
}
