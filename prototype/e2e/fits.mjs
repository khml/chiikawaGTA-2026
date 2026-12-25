/** 見えている部品のうち、画面からはみ出すものと、互いに重なるもの。なければ空の文字。 */
export const crowding = (selector) => `(()=>{const shown=[...document.querySelectorAll('${selector}')].filter(b=>b.getClientRects().length);
  const rects=shown.map(b=>[b.getAttribute('aria-label')||b.id||b.textContent,b.getBoundingClientRect()]);
  return [...rects.filter(([,r])=>r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5).map(([n])=>n+'がはみ出す'),
    ...rects.flatMap(([n,a],i)=>rects.slice(i+1).filter(([,b])=>a.left<b.right-.5&&b.left<a.right-.5&&a.top<b.bottom-.5&&b.top<a.bottom-.5).map(([m])=>n+'と'+m))].join()})()`;

/**
 * 上下に送れる画面で、送っても、はみ出したり、ほかの部品に隠れたりして押せないボタン。なければ空の文字。
 * 送る前の四角どうしは、見えない所で重なっていてよいので、crowding では見られない。
 */
export const covered = (selector) => `(()=>{const buttons=[...document.querySelectorAll('${selector}')].filter(b=>b.getClientRects().length);
  const at=new Map(buttons.flatMap(b=>{const up=[];for(let e=b.parentElement;e;e=e.parentElement)up.push([e,e.scrollTop]);return up}));
  const bad=buttons.filter(b=>{
  b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  return r.left<-.5||r.right>innerWidth+.5||[[x,y],[r.left+4,y],[r.right-4,y],[x,r.top+4],[x,r.bottom-4]].some(([px,py])=>!b.contains(document.elementFromPoint(px,py)))})
  .map(b=>b.getAttribute('aria-label')||b.textContent).join();
  at.forEach((top,e)=>{e.scrollTop=top});return bad})()`;

/** 見えている部品のうち、文字が自分の枠の横からはみ出しているもの。なければ空の文字。わざと「…」で略す部品は数えない。 */
export const spilled = (root) => `[...document.querySelectorAll('${root},${root} *')].filter(e=>e.getClientRects().length&&e.clientWidth
  &&[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim())&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).textOverflow!=='ellipsis').map(e=>(e.id||e.className||e.tagName)+'「'+e.textContent.trim().slice(0,20)+'」').join()`;
