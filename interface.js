'use strict'
$('guide').onclick=()=>{stop();$('help').click()}
$('empty').onclick=()=>$('photos').click()
const symbols={
 prev:'M5 5v14M18 5L8 12l10 7Z',next:'M19 5v14M6 5l10 7-10 7Z',
 undo:'M9 5L3 11l6 6M3 11h11q6 0 6 7',redo:'M15 5l6 6-6 6m6-6H10q-6 0-6 7'
}
function icon(path){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true')
 const line=document.createElementNS(svg.namespaceURI,'path')
 line.setAttribute('d',path);svg.append(line);return svg
}
for(let [k,v] of Object.entries(symbols))$(k).replaceChildren(icon(v))
const tabIcons=['M3 4H21V20H3ZM3 17l6-7 5 6 3-3 4 4M16 8h.3','M2 7v10M7 4v16M12 9v6M17 3v18M22 7v10','M9 16V6l11-3v12M9 16a3 3 0 1 0-6 0 3 3 0 1 0 6 0M20 15a3 3 0 1 0-6 0 3 3 0 1 0 6 0','M2 6h10M2 12h6M2 18h10M14 8l6 4-6 4Z','M4 7V4h16v3M12 4v16M8 20h8']
Array.from($('tabs').children).forEach((b,i)=>{b.prepend(icon(tabIcons[i]))})
const setup=()=>{
 const buttons=$('body').querySelectorAll('.row button')
 if(buttons.length===5&&buttons[0].textContent==='16:9'){
  buttons.forEach((b,i)=>{let [w,h]=b.textContent.split(':').map(Number)
   let shape=document.createElement('i')
   shape.style.width=32*w/Math.max(w,h)+'px';shape.style.height=32*h/Math.max(w,h)+'px'
   b.prepend(shape);b.className='shape';b.dataset.use=['横動画','スマホ縦','正方形','横写真','縦写真'][i];b.setAttribute('aria-label',b.textContent+' '+b.dataset.use)
  })
 }
}
new MutationObserver(setup).observe($('body'),{childList:true})
const syncTools=()=>{
 let btn=$('tap')
 if(btn)btn.textContent=playing?'ここで次の写真へ':'タップ編集を始める'
}
new MutationObserver(syncTools).observe($('play'),{childList:true})
