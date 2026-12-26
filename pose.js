'use strict'
function endpoint(s){
 stop()
 const start={x:s.x,y:s.y,z:s.z},finish=s.to?{...s.to}:{...start}
 let target=start
 modal('<h3>開始と終了の構図</h3><canvas id="poseView"></canvas><div class="row"><button id="firstPose">開始</button><button id="lastPose">終了</button><button id="copyPose">開始をコピー</button></div><div id="poseFields"></div><p>写真をドラッグして位置を調整。指定した2点の間を移動します。PC版では開始位置のみ反映されます。</p><button id="setPose" class="primary wide">構図を決定</button>')
 const cv=$('poseView')
 cv.width=$('view').width;cv.height=$('view').height
 function preview(){
  const g=cv.getContext('2d')
  g.fillStyle='#08080a';g.fillRect(0,0,cv.width,cv.height)
  paintPhoto(g,cv.width,cv.height,{...s,...target,motion:'静止',to:null},0,images,1,0,s.d)
 }
 function controls(){
  $('firstPose').setAttribute('aria-pressed',target===start)
  $('lastPose').setAttribute('aria-pressed',target===finish)
  $('poseFields').replaceChildren()
  for(const [name,key] of [['左右','x'],['上下','y'],['拡大率','z']]){
   const label=document.createElement('label'),input=document.createElement('input'),value=document.createElement('output')
   const scale=key==='z'?1:100
   input.type='range';input.min=key==='z'?50:-100;input.max=key==='z'?300:100;input.value=Math.round(target[key]*scale)
   value.textContent=input.value+'%'
   input.oninput=()=>{target[key]=+input.value/scale;value.textContent=input.value+'%';preview()}
   label.append(name,input,value);$('poseFields').append(label)
  }
  preview()
 }
 $('firstPose').onclick=()=>{target=start;controls()}
 $('lastPose').onclick=()=>{target=finish;controls()}
 $('copyPose').onclick=()=>{target=finish;Object.assign(finish,start);controls()}
 cv.onpointerdown=e=>{
  const r=cv.getBoundingClientRect(),base={...target}
  cv.setPointerCapture(e.pointerId)
  cv.onpointermove=m=>{
   if(!cv.hasPointerCapture(m.pointerId))return
   target.x=clamp(base.x+(m.clientX-e.clientX)/r.width,-1,1)
   target.y=clamp(base.y+(m.clientY-e.clientY)/r.height,-1,1)
   controls()
  }
 }
 $('setPose').onclick=()=>{edit(()=>{Object.assign(s,start,{to:finish,motion:'開始→終了'});t=at(idx)});$('sheet').close()}
 controls()
}
function halfTransition(j,boundary){
 if(!S.fadeBeats||!['クロスフェード','スライド'].includes(S.fade)||j<1||j>=S.slides.length)return 0
 const tempo=beatAt(boundary).bpm
 return Math.min(S.fadeBeats*30/tempo,S.slides[j-1].d/2,S.slides[j].d/2)
}
function paintTimeline(g,w,h,i,local,assets){
 const s=S.slides[i],begin=at(i)
 const left=halfTransition(i,begin),right=halfTransition(i+1,begin+s.d)
 const paint=(j,p,alpha=1,dx=0)=>{
  const slide=S.slides[j],a=at(j),before=halfTransition(j,a),len=before+slide.d+halfTransition(j+1,a+slide.d)
  paintPhoto(g,w,h,slide,clamp((p+before)/len,0,1),assets,alpha,dx,len)
 }
 if(local<left||local>s.d-right){
  const j=local<left?i:i+1,d=local<left?local:local-s.d
  const u=.5+d/(2*(local<left?left:right)),q=u*u*(3-2*u)
  const push=S.fade==='スライド'
  paint(j-1,S.slides[j-1].d+d,1,push?-q*w:0)
  paint(j,d,push?1:q,push?(1-q)*w:0)
 }else paint(i,local)
}
