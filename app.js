'use strict'
const $=id=>document.getElementById(id),clamp=(n,l,h)=>Math.min(h,Math.max(l,n)),round=x=>Math.round(x*1000)/1000
const defaults=()=>({ratio:'16:9',bpm:120,beats:4,start:0,end:0,anchor:0,fade:'カット',ease:'弱',fadeBeats:1,snap:'なし',volume:100,slides:[],titles:[]})
const slide=id=>({ids:[id],d:2,x:0,y:0,z:100,fit:'全面',motion:'静止',power:1,light:100,color:100,contrast:100,layout:'自動'})
let tapIndex=null,metro=false,beatIndex=-1,grid=false
let S=defaults(),files=[],images=[],music,buffer,ctx,player,t=0,idx=0,tab=0,zoom=1,log=[],future=[],playing=false,origin=0,clock=0,timer,project,dirty=false,busy=false
const current=()=>S.slides[idx],at=i=>sumBefore(i),duration=()=>at(S.slides.length),locate=x=>{let end=0;return S.slides.findIndex(s=>(end+=s.d)>x)}
function sumBefore(i){
 let end=0
 for(let j=0;j<i&&j<S.slides.length;j++)end+=S.slides[j].d
 return end
}
const msg=x=>$('status').textContent=practice&&x==='編集中'?'練習中　自動保存はお休みです':x
function modal(html){$('body').innerHTML=html;$('close').hidden=false;if(!$('sheet').open)$('sheet').showModal()}
$('close').onclick=()=>$('sheet').close()
$('help').onclick=()=>modal('<h2>時綴の使い方</h2><p>① 写真を追加し、音楽から端末内の音声を選択します。音楽なしでも編集できます。</p><p>② 音楽の開始と終了を指定し、「切替時間」で均等配置、または小節単位の配置を選びます。「タップ編集を始める」で再生し、「ここで次の写真へ」で区切りを記録できます。</p><p>③ 波形を指でなぞって移動。2本指で拡大できます。写真を選び、画面上でドラッグして構図を調整できます。</p><p>④ 「作品保存」で素材入りの .tktz を作成します。動画は「MP4出力」から。利用権のある素材をお使いください。</p><a href="LICENSE.txt">利用規約</a>')
// Keep the source file, not one decoded audio buffer per undo entry.
function snapshot(){return {state:JSON.stringify(S),music,originals,time:t}}
function remember(){log.push(snapshot());if(log.length>40)log.shift();future=[]}
function edit(fn){stop();remember();fn();changed()}
function changed(){dirty=true;clearTimeout(timer);timer=setTimeout(backup,15000);refresh();msg('編集中')}
function historyMove(a,b){
 if(!a.length)return
 return run(async()=>{
  const item=a.at(-1)
  let restored=buffer
  if(music!==item.music){
   if(item.music){
    modal('<h3>音声を復元中…</h3>');$('close').hidden=true
    try{restored=await decode(item.music)}finally{$('sheet').close()}
   }else restored=null
  }
  b.push(snapshot());a.pop()
  S=JSON.parse(item.state);music=item.music;originals=item.originals||[];buffer=restored;t=item.time
  changed()
 })
}
$('undo').onclick=()=>historyMove(log,future);$('redo').onclick=()=>historyMove(future,log)
$('name').onchange=changed
function reset(){
 endLesson()
 grid=metro=false;peaks=prevBuffer=null;
 stop();clearTimeout(timer);releasePreviews();images.forEach(disposeCanvas);images=[];files=[];S=defaults();originals=[];buffer=music=null;idx=t=tab=0;zoom=1;highlight();log=[];future=[];dirty=false;project=Date.now();$('name').value='無題の作品';msg('')
}
function show(){document.body.classList.add('edit');$('home').hidden=true;$('editor').hidden=false;refresh();msg('写真を選んで始めます')}
$('back').onclick=async()=>{stop();if(dirty&&!await backup()&&!confirm('自動保存できませんでした。保存せずに戻りますか？'))return;reset();document.body.classList.remove('edit');$('home').hidden=false;$('editor').hidden=true;recent()}
$('new').onclick=()=>{reset();modal('<h2>画面の比率</h2><p>編集中にも変更できます。</p><div class="row">'+['16:9','9:16','1:1','4:3','3:4'].map(a=>'<button>'+a+'</button>').join('')+'</div>');$('body').querySelectorAll('button').forEach(b=>b.onclick=()=>{S.ratio=b.textContent;$('sheet').close();show()})}
function dimensions(h){let [a,b]=S.ratio.split(':').map(Number);return a>=b?[Math.round(h*a/b/2)*2,h]:[h,Math.round(h*b/a/2)*2]}
async function bitmap(f,max=1280){
 const url=URL.createObjectURL(f),im=new Image();try{im.src=url;await im.decode()
 let scale=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*scale));c.height=Math.max(1,Math.round(im.height*scale));c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c
 }finally{URL.revokeObjectURL(url)}
}
// Only retain small proxies for the entire timeline. Decode visible photos on demand.
const previews=new Map()
let requested=new Set(),loadingPreview=false
function disposeCanvas(c){if(c){c.width=c.height=1}}
function releasePreviews(){
 requested.clear()
 for(const c of previews.values())disposeCanvas(c)
 previews.clear()
}
async function preparePreview(){
 if(loadingPreview)return
 loadingPreview=true
 try{
  while(true){
   const id=[...requested].find(k=>!previews.has(k))
   if(id===undefined)break
   const source=files[id]
   let canvas
   try{canvas=await bitmap(source,960)}catch{requested.delete(id);break}
   if(source!==files[id]||!requested.has(id)){disposeCanvas(canvas);continue}
   previews.set(id,canvas)
   if(!playing&&!busy)frame()
  }
 }finally{loadingPreview=false}
}
function previewAssets(i){
 let wanted=new Set()
 for(const j of [i,i-1,i+1])for(const id of S.slides[j]?.ids||[])wanted.add(id)
 for(const [id,c] of previews)if(!wanted.has(id)){disposeCanvas(c);previews.delete(id)}
 requested=wanted
 if(previews.size<wanted.size)preparePreview()
}
async function append(f){
 const im=await bitmap(f,224),thumb=document.createElement('canvas')
 thumb.width=88;thumb.height=68;let k=Math.max(88/im.width,68/im.height)
 thumb.getContext('2d').drawImage(im,(88-im.width*k)/2,(68-im.height*k)/2,im.width*k,im.height*k)
 im.thumb=thumb.toDataURL('image/jpeg',.72);disposeCanvas(thumb);images.push(im);return files.push(f)-1
}
async function run(fn){if(busy)return;busy=true;stop();try{await fn()}catch(e){alert(e.message||'処理を完了できませんでした。')}finally{busy=false}}
$('photos').onchange=e=>{const list=Array.from(e.target.files);e.target.value='';run(async()=>{
 const add=[];let bad=0;modal('<h3 id="progress">写真を準備中</h3>');$('close').hidden=true
 try{for(let f of list){$('progress').textContent='写真を準備中　'+(add.length+bad+1)+' / '+list.length;try{add.push(slide(await append(f)))}catch{bad++}}
 if(add.length)edit(()=>{const first=!S.slides.length;S.slides.push(...add);if(buffer&&first)equal()});msg('追加 '+add.length+'枚'+(bad?' ／ 読み込めない写真 '+bad+'枚':''))}finally{$('sheet').close()}
})}
async function decode(f){return new OfflineAudioContext(2,1,48000).decodeAudioData(await f.arrayBuffer())}
$('audio').onchange=e=>{let songs=Array.from(e.target.files);e.target.value='';if(songs.length)run(async()=>{
 if(songs.length>1&&!confirm('選択順につなぎます。あとで「曲ごとの編集」から順番と再生範囲を変更できます。'))return
 modal('<h3>音声を解析中…</h3>');$('close').hidden=true
 let audio
 try{audio=await combine(songs)}finally{$('sheet').close()}
 const replacing=!!music
 edit(()=>{
  originals=audio.rows?songs:[];S.songRows=audio.rows;music=audio.file;buffer=audio.data;S.start=S.anchor=0;S.end=buffer.duration
  if(!replacing){t=0;if(!S.slides.some(s=>s.d!==2)||confirm('すでに表示時間を調整しています。曲の長さに合わせて均等に並べ直しますか？ キャンセルすると今の配分を保ちます。'))equal()}
 })
 if(replacing)msg('写真の表示時間を保って曲を変更しました。「曲に合わせる」で均等に配置できます。')
})}
function equal(){if(S.end>S.start&&S.slides.length)S.slides.forEach(s=>s.d=(S.end-S.start)/S.slides.length)}
// Store each photo's settings by position. The project file remaps the outer ids.
function splitPhotos(s){
 if(s.ids.length===1)return [s]
 const parts=s.parts
 const valid=Array.isArray(parts)&&parts.length===s.ids.length&&parts.every(p=>p&&Number.isFinite(p.d)&&p.d>0)
 const total=valid?parts.reduce((sum,p)=>sum+p.d,0):s.ids.length
 return s.ids.map((id,i)=>{
  const photo=slide(id)
  if(valid){
   for(const key of Object.keys(photo)){
    const value=parts[i][key]
    if(key!=='ids'&&typeof value===typeof photo[key])photo[key]=value
   }
   if(parts[i].to)photo.to={...parts[i].to}
  }else photo.d=1
  photo.d*=s.d/total
  return photo
 })
}
function pairPhotos(a,b){
 a.parts=[...splitPhotos(a),...splitPhotos(b)].map(({ids,...settings})=>settings)
 a.ids.push(...b.ids);a.d+=b.d
}
const pcMoves=['静止','ズームイン','ズームアウト','右へ','左へ','右下へ','左上へ','下へ','上へ','右上へ','左下へ','右へズームイン','左へズームアウト','弧を描いて右へ','弧を描いて左へ','弧を描いて下へ','弧を描いて上へ','右上に寄る','左下に引く','S字に右へ','S字に左へ']
function slideMotion(s,p,span=s.d){
 const m=pcMoves.indexOf(s.motion)
 if(m<=0||s.power===0)return {dx:0,dy:0,k:1}
 // 旧Mobile作品は、強さが指定されるまで従来の構図を維持する。
 if(s.power==null){
  const d=(p-.5)*.18
  return {dx:m===3?d:m===4?-d:0,dy:m===8?-d:0,k:m===1?1+.14*p:m===2?1.14-.14*p:1.2}
 }
 const a=s.power,b=a*Math.min(1,span/2.4)
 if(m>=13){
  const sign=m%2?1:-1,u=p+sign*.17*Math.sin(Math.PI*p),d=sign*(u-.5)*b
  if(m<=16){
   const along=d*.074,bend=-sign*(Math.sin(Math.PI*u)-.5)*.032*b
   return {dx:m<=14?along:bend,dy:m<=14?bend:along,k:1+.087*a}
  }
  if(m<=18)return {dx:d*.05,dy:-d*.04,k:1+.057*a+.085*(m===17?u:1-u)*b}
  return {dx:d*.068,dy:sign*Math.sin(2*Math.PI*u)*.0115*b,k:1+.079*a}
 }
 if(m===11||m===12){
  const u=m===11?p:1-p
  return {dx:(u-.5)*.05*b,dy:0,k:1+.06*a+.09*u*b}
 }
 return {
  dx:([3,5,9].includes(m)?1:[4,6,10].includes(m)?-1:0)*(p-.5)*.08*b,
  dy:([5,7,10].includes(m)?1:[6,8,9].includes(m)?-1:0)*(p-.5)*.06*b,
  k:m===1?1+.08*p*b:m===2?1+.08*a-.08*p*b:1+.1*a
 }
}
function paintPhoto(g,w,h,s,p,assets,alpha=1,dx=0,span=s.d){
  if(!s)return
  g.save();g.globalAlpha=alpha;g.translate(dx,0)
  const weight=S.ease==='強'?.44:S.ease==='弱'?.22:0
  const u=p+weight*p*(1-p)*(2*p-1)
  const move=s.motion==='開始→終了'&&s.to
   ?{dx:(s.to.x-s.x)*u,dy:(s.to.y-s.y)*u,k:1+(s.to.z/s.z-1)*u}
   :slideMotion(s,u,span)
  let n=s.ids.length,cols=s.layout==='上下'?1:s.layout==='左右'?n:n===4?2:w>=h?n:1,rows=Math.ceil(n/cols)
  s.ids.forEach((id,j)=>{
   let im=assets===images?(previews.get(id)||images[id]):assets[id],W=w/cols,H=h/rows,X=j%cols*W,Y=Math.floor(j/cols)*H
   g.save();g.beginPath();g.rect(X,Y,W,H);g.clip()
   let k=(s.fit==='全体'?Math.min:Math.max)(W/im.width,H/im.height)*s.z/100
   let a=k*move.k*im.width,b=k*move.k*im.height
   if(s.light!==100||s.color!==100||s.contrast!==100)g.filter='brightness('+s.light+'%) saturate('+s.color+'%) contrast('+s.contrast+'%)'
   g.drawImage(im,X+(W-a)/2+W*(s.x+move.dx),Y+(H-b)/2+H*(s.y+move.dy),a,b);g.restore()
  });g.restore()
 }
function draw(c,x,assets=images){
 const g=c.getContext('2d'),w=c.width,h=c.height
 g.fillStyle='#08080a';g.fillRect(0,0,w,h)
 let i=playing&&tapIndex!==null&&c===$('view')?tapIndex:locate(x);if(i<0)i=S.slides.length-1
 if(assets===images)previewAssets(i)
 const paint=(s,p,a,x)=>paintPhoto(g,w,h,s,p,assets,a,x)
 let s=S.slides[i];if(!s)return
 let local=x-at(i),p=clamp(local/s.d,0,1),a=clamp(local/Math.min(.45,s.d/2),0,1)
 if(S.fadeBeats&&['スライド','クロスフェード'].includes(S.fade))paintTimeline(g,w,h,i,local,assets)
 else if(i>0&&a<1&&S.fade!=='カット'){
  paint(S.slides[i-1],1);if(S.fade==='スライド')paint(s,p,1,w*(1-a));else if(S.fade.endsWith('暗転')||S.fade==='白フェード'){g.fillStyle=S.fade==='白フェード'?'white':'black';g.globalAlpha=Math.min(1,a*2);g.fillRect(0,0,w,h);g.globalAlpha=1;if(a>.5)paint(s,p,2*a-1)}else paint(s,p,a)
 }else paint(s,p)
 for(let l of S.titles)if(x>=l.start&&x<l.end){
  g.save();g.globalAlpha=clamp(Math.min(x-l.start,l.end-x)*6,0,1);let size=w*l.size/100
  g.font='bold '+size+'px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillStyle=l.ink;g.shadowColor='black';g.shadowBlur=size*.17
  let lines=l.style==='縦書き'?Array.from(l.words):l.words.split('\n')
  let y=l.style==='エンドロール'?h+size-(h+size*(2+lines.length*1.2))*(x-l.start)/(l.end-l.start):h*l.y/100
  if(l.style==='タイトル')g.font='bold '+size*1.3+'px serif'
  lines.forEach((v,j)=>g.fillText(v,w*(l.x??50)/100,y+(j-(l.style==='エンドロール'?0:(lines.length-1)/2))*size*1.2,w*.94));g.restore()
 }
}
let peaks=null,prevBuffer
function wave(){
 let c=$('wave'),g=c.getContext('2d'),w=900,h=108
 if(c.width!==w||c.height!==h){c.width=w;c.height=h}else g.clearRect(0,0,w,h)
 let d=Math.max(duration(),S.end-S.start,.1),len=d/zoom,left=clamp(t-len/2,0,d-len)
 c.left=left;c.len=len
 if(buffer!==prevBuffer){prevBuffer=buffer;peaks=null;if(buffer){let a=buffer.getChannelData(0);peaks=new Float32Array(6000);for(let i=0;i<a.length;i+=8){let j=Math.floor(i*6000/a.length);peaks[j]=Math.max(peaks[j],Math.abs(a[i]))}}}
 for(let j=0;j<w;j+=4){let sec=left+j*len/w,v=peaks&&sec+S.start<S.end?peaks[Math.floor((sec+S.start)*6000/buffer.duration)]||0:0;g.fillStyle=sec<=t?'#acdce6':'#67808b';g.fillRect(j,54-v*46,3,2+92*v)}
 g.fillStyle='#82aeb9'
 let pos=-S.start
 const rows=S.songRows||[{rate:S.bpm,anchor:S.anchor,start:0,end:d+S.start,cross:0}]
 rows.forEach((r,i)=>{
  const step=60*S.beats/r.rate,start=pos+r.anchor-r.start,next=i===rows.length-1?left+len:pos+r.end-r.start-r.cross
  for(let x=start+Math.ceil((Math.max(left,pos)-start)/step)*step;x<Math.min(left+len,next);x+=step)g.fillRect((x-left)/len*w,0,2,h)
  pos=next
 })
 g.fillStyle='#ffd166';g.fillRect(Math.min(w-4,(t-left)/len*w),0,4,h)
}
function frame(){
 draw($('view'),t)
 if(grid){let c=$('view'),g=c.getContext('2d');g.fillStyle='#ffffff80';for(let k of [1,2]){g.fillRect(c.width*k/3,0,1,c.height);g.fillRect(0,c.height*k/3,c.width,1)}}
 wave();updatePosition()
}
function seek(x){stop();t=clamp(x,0,duration());const i=locate(t);idx=i<0?Math.max(0,S.slides.length-1):i;selectFrame();frame();tools()}
function lockTimeFields(){if(tab===1)for(const input of $('tools').querySelectorAll('input[type=number]'))input.disabled=playing}
function stop(){tapIndex=null;playing=false;lockTimeFields();if(player){try{player.stop()}catch{}player=null}cancelAnimationFrame(clock);$('play').textContent='▶'}
function play(){
 if(playing){stop();seek(t);return}
 if(!duration())return msg('写真を追加してください。')
 if(t>=duration())t=0
 ctx??=new AudioContext();ctx.resume();origin=ctx.currentTime-t
 if(buffer&&t+S.start<S.end){player=ctx.createBufferSource();player.buffer=buffer;let gain=ctx.createGain();gain.gain.value=S.volume/100;player.connect(gain).connect(ctx.destination);player.start(0,t+S.start,S.end-S.start-t)}
 beatIndex=-1;playing=true;lockTimeFields();$('play').textContent='Ⅱ'
 function tick(){t=Math.min(duration(),ctx.currentTime-origin);if(metro){
  const {offset,bpm}=beatAt(t),beat=Math.floor((t-offset)*bpm/60)
  if(beat!==beatIndex){beatIndex=beat;let osc=ctx.createOscillator(),gain=ctx.createGain()
   osc.frequency.value=beat%S.beats?680:980;gain.gain.value=.08;gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.035);osc.connect(gain).connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.04)}
 }
 let i=tapIndex??locate(t);if(i>=0&&i!==idx){idx=i;selectFrame();tools()}
 frame();if(t>=duration()){stop();seek(t);return}clock=requestAnimationFrame(tick)}tick()
}
$('play').onclick=play
$('prev').onclick=()=>seek(at(Math.max(0,idx-1)))
$('next').onclick=()=>seek(at(idx+1))
function strip(){
 $('strip').replaceChildren()
 S.slides.forEach((s,i)=>{let b=document.createElement('button');b.innerHTML='<img alt="写真'+(i+1)+'" src="'+images[s.ids[0]].thumb+'"><span>'+(i+1)+' · '+round(s.d).toFixed(1)+'s</span>';b.onclick=()=>seek(at(i));if(i===idx)b.className='active';$('strip').append(b)})
 selectFrame()
}
function selectFrame(){
 const old=$('strip').querySelector('.active')
 if(old)old.classList.remove('active')
 let b=$('strip').children[idx];if(b)b.classList.add('active')
 if(b)$('strip').scrollLeft=b.offsetLeft-$('strip').offsetLeft-$('strip').clientWidth/2+30
}
function refresh(){
 t=clamp(t,0,duration())
 const active=locate(t)
 idx=active<0?Math.max(0,S.slides.length-1):active
 $('empty').hidden=!!duration();$('navstrip').hidden=!duration()
 let c=$('view'),[width,height]=dimensions(540);if(c.width!==width||c.height!==height){c.width=width;c.height=height}strip();frame();tools();$('undo').disabled=!log.length;$('redo').disabled=!future.length
}
let taps=[]
function tools(){
 const s=current(),box=$('tools');box.replaceChildren()
 let row
 const group=()=>{row=document.createElement('div');row.className='row';box.append(row)}
 const btn=(name,f,id)=>{let b=document.createElement('button');b.textContent=name;b.onclick=f;if(id)b.id=id;row.append(b);return b}
 const info=text=>{let p=document.createElement('p');p.textContent=text;box.append(p)}
 function field(text,obj,key,opts){
  let label=document.createElement('label'),select=typeof opts?.[0]==='string',e=document.createElement(select?'select':key==='words'?'textarea':'input')
  label.append(text,e);box.append(label)
  if(select)for(let v of opts)e.add(new Option(v,v))
  else if(opts){e.type=opts[3]||'range';e.min=opts[0];e.max=opts[1];e.step=opts[2]}
  e.value=obj[key]??(key==='ease'?'一定':key==='power'?1:'');let out=document.createElement('output')
  if(e.type==='range'){label.append(out);out.textContent=round(+e.value)}
  let saved=false
  e.oninput=()=>{if(obj!==S&&key==='start')e.max=obj.end-.01;if(obj!==S&&key==='end')e.min=obj.start+.01;if(key==='start'&&obj===S)e.max=Math.max(0,S.end-.05);if(key==='end'&&obj===S)e.min=S.start+.05;if(!saved){stop();remember();saved=true;dirty=true;clearTimeout(timer);timer=setTimeout(backup,15000)}if(key==='motion'&&obj.motion!==e.value&&obj.power==null)obj.power=1;obj[key]=key==='fadeBeats'?Number(e.value):select||!opts?e.value:clamp(+e.value,+e.min,+e.max);out.textContent=e.value;if(obj===S&&key==='ratio')return;if(key==='d')t=at(idx);frame()}
  e.onchange=()=>{e.oninput();if(!opts||opts[3]==='number'){saved=false;e.value=obj[key];dirty=true;clearTimeout(timer);timer=setTimeout(backup,15000);$('undo').disabled=false;strip();frame()}else changed()}
 }
 group()
 if(tab===0){
  btn('＋ 写真を追加',()=>$('photos').click(),'add').className='primary'
  btn('名前順',()=>edit(()=>{S.slides.sort((a,b)=>files[a.ids[0]].name.localeCompare(files[b.ids[0]].name,'ja',{numeric:true}));t=idx=0}))
  field('動画の比率',S,'ratio',['16:9','9:16','1:1','4:3','3:4'])
  if(!s)return info('写真は複数選択できます。音楽なしでも作れます。')
  group()
  for(let d of [-1,1])btn(d<0?'← 前へ':'後ろへ →',()=>edit(()=>{S.slides.splice(idx,1);idx+=d;S.slides.splice(idx,0,s);t=at(idx)})).disabled=!S.slides[idx+d]
  btn('削除',()=>edit(()=>{S.slides.splice(idx,1);idx=Math.min(idx,S.slides.length-1);t=at(Math.max(0,idx))}))
  group()
  if(s.ids.length>1){btn('組写真を解除',()=>edit(()=>S.slides.splice(idx,1,...splitPhotos(s))));field('配置',s,'layout',['自動','左右','上下'])}
  if(S.slides[idx+1]&&s.ids.length+S.slides[idx+1].ids.length<=4)btn('次と組む',()=>edit(()=>pairPhotos(s,S.slides.splice(idx+1,1)[0])))
  group()
  btn('縦写真をペアに',()=>edit(()=>{
   let vertical=b=>b.ids.length===1&&images[b.ids[0]].height>images[b.ids[0]].width
   for(let i=0;i<S.slides.length-1;i++){let a=S.slides[i],b=S.slides[i+1];if(vertical(a)&&vertical(b)){pairPhotos(a,b);a.layout='左右';S.slides.splice(i+1,1)}}
   t=idx=0
  }))
  btn('順番を指定',()=>orderPhotos())
  group()
  btn('撮影日時順',()=>run(async()=>{
   let dates=await Promise.all(files.map(photoDate))
   if(!S.slides.some(s=>dates[s.ids[0]]))return msg('撮影日時を読み取れるJPEGがありません。現在の順番を維持します。')
   edit(()=>{S.slides.sort((a,b)=>(dates[a.ids[0]]||'z').localeCompare(dates[b.ids[0]]||'z'));t=idx=0})
   msg('撮影日時が不明の写真は最後に並べました。')
  }))
  btn('写真を差し替え',()=>{
   let f=document.createElement('input');f.type='file';f.accept='image/*';f.onchange=()=>run(async()=>{if(f.files[0]){let id=await append(f.files[0]);edit(()=>s.ids[0]=id)}});f.click()
  }).disabled=s.ids.length>1
  info('写真を選んで並べ替え。最大4枚まで組み合わせられます。')
 }else if(tab===1){
  btn(playing?'ここで次の写真へ':'タップ編集を始める',()=>{
   if(!playing){if(S.slides.length<2)return msg('写真を2枚以上追加してください。');if(idx>=S.slides.length-1)return msg('最後のコマです。「先頭へ」で戻れます。');seek(at(idx));play();tapIndex=idx;msg('次の写真に切り替える瞬間にタップ');return}
   const {bpm,offset}=beatAt(t),step=S.snap==='小節'?60*S.beats/bpm:S.snap==='拍'?60/bpm:0
   let x=step?Math.round((t-offset)/step)*step+offset:t
   let cursor=tapIndex??idx
   if(cursor>=S.slides.length-1||x<at(cursor)+.04||x>duration()-.05*(S.slides.length-cursor-1))return msg('この位置には区切りを置けません。')
   remember();let rem=(duration()-x)/(S.slides.length-cursor-1);S.slides[cursor].d=x-at(cursor);for(let j=cursor+1;j<S.slides.length;j++)S.slides[j].d=rem;tapIndex=cursor+1
   dirty=true;clearTimeout(timer);timer=setTimeout(backup,15000);strip();$('undo').disabled=false;msg('切り替え '+round(x)+' 秒')
  },'tap').className='primary'

  btn('均等配置',()=>edit(equal)).disabled=!buffer
  group();btn('先頭へ',()=>seek(0));info('選んだコマの頭から開始。切り替えると、その後の写真だけを残り時間に均等に配分します。')
  group();btn(metro?'メトロノーム ON':'メトロノーム OFF',()=>{metro=!metro;tools()})
  btn('全て1拍',()=>edit(()=>setBeats(1)))
  btn('全て2拍',()=>edit(()=>setBeats(2)))
  field('吸着',S,'snap',['なし','拍','小節'])
  if(!S.songRows)field('BPM',S,'bpm',[30,300,1,'number'])
  field('拍子',S,'beats',[2,7,1,'number'])
  group();if(S.songRows)info('BPMと小節の頭は「音楽」→「曲ごとの編集」で設定します。');else btn('リズムをタップ',()=>{let x=performance.now();if(x-taps.at(-1)>2100)taps=[];taps.push(x);taps=taps.slice(-8);if(taps.length>1)edit(()=>S.bpm=clamp(Math.round(60000*(taps.length-1)/(x-taps[0])),30,300))})
  btn('全て1小節',()=>edit(()=>setBeats(S.beats)))
  if(s){field('表示秒数',s,'d',[.04,3600,.01,'number']);group();for(let n of [.5,1,2,4])btn(n+'小節',()=>edit(()=>{s.d=n*60*S.beats/beatAt(at(idx)).bpm;t=at(idx)}))}
  lockTimeFields()
 }else if(tab===2){
  btn(music?'曲を変更':'＋ 楽曲を選ぶ',()=>$('audio').click(),'song')
  info('曲を選んだ後も、順番・音量・使う区間を変更できます。')
  if(!buffer)return info('端末にある音声ファイルを選択してください。')
  info(music.name+' ・ '+round(buffer.duration)+'秒')
  group();btn('曲ごとの編集',editSongs,'mixSongs')
  if(originals.length)info(originals.map((f,i)=>(i+1)+'曲目 '+f.name).join(' ／ '))
  field('音量',S,'volume',[0,100,1])
  field('開始 秒',S,'start',[0,Math.max(0,S.end-.05),.001,'number'])
  field('終了 秒',S,'end',[S.start+.05,buffer.duration,.001,'number'])
  if(!S.songRows)field('小節の頭',S,'anchor',[0,buffer.duration,.001,'number'])
  group();if(!S.songRows)btn('今を小節の頭に',()=>edit(()=>S.anchor=Math.min(S.end,S.start+t)));btn('曲に合わせる',()=>edit(equal))
  group()
  btn('今を開始に',()=>edit(()=>{S.start=Math.max(0,Math.min(S.end-.05,S.start+t));t=idx=0}))
  btn('今を終了に',()=>edit(()=>S.end=Math.min(buffer.duration,S.start+Math.max(.05,t))))
  info('波形をドラッグで移動、2本指で拡大。写真の総時間を超えた音声は出力されません。')
 }else if(tab===3){
  if(!s)return info('写真を追加してください。')
  btn(grid?'ガイドを隠す':'三分割ガイド',()=>{grid=!grid;tools();frame()})
  btn('補正を全てに適用',()=>edit(()=>S.slides.forEach(q=>Object.assign(q,{light:s.light,color:s.color,contrast:s.contrast}))))
  field('切替（全体）',S,'fade',['カット','クロスフェード','スライド','暗転','白フェード'])
  if(['クロスフェード','スライド'].includes(S.fade)){
   if(S.fadeBeats)field('切替の長さ（拍）',S,'fadeBeats',['0.5','1','2'])
   else btn('PC版と同じ切替にする',()=>edit(()=>S.fadeBeats=1))
  }
  group();btn('開始と終了の構図',()=>endpoint(s),'pose')
  field('動き',s,'motion',s.to?[...pcMoves,'開始→終了']:pcMoves)
  field('緩急（全体）',S,'ease',['一定','弱','強'])
  if(s.motion!=='静止'&&s.motion!=='開始→終了')field('動きの強さ',s,'power',[0,2,.05])
  field('表示',s,'fit',['全面','全体']);field('拡大率',s,'z',[50,300,1])
  field('明るさ',s,'light',[0,200,1]);field('彩度',s,'color',[0,200,1]);field('コントラスト',s,'contrast',[0,200,1])
  group();btn('構図を戻す',()=>edit(()=>Object.assign(s,{x:0,y:0,z:100,to:null,motion:s.motion==='開始→終了'?'静止':s.motion})));btn('全てに動きを適用',()=>edit(()=>S.slides.forEach(q=>Object.assign(q,{motion:s.motion,power:s.power,...(s.motion==='開始→終了'?{x:s.x,y:s.y,z:s.z,to:{...s.to}}:{})}))))
 }else{
  btn('＋ 字幕',()=>edit(()=>S.titles.push({words:'タイトル',style:'字幕',x:50,start:t,end:Math.max(t+.1,Math.min(duration(),t+3)),size:6,y:80,ink:'#ffffff'}))).disabled=!s
  S.titles.forEach((l,j)=>{field('文字 '+(j+1),l,'words');field('形式',l,'style',['字幕','タイトル','エンドロール','縦書き']);field('左右',l,'x',[3,97,1]);field('大きさ',l,'size',[2,18,1]);field('上下',l,'y',[3,97,1]);field('色',l,'ink',['#ffffff','#000000','#ffd166','#c4aeff']);field('開始 秒',l,'start',[0,Math.max(0,l.end-.01),.01,'number']);field('終了 秒',l,'end',[l.start+.01,Math.max(duration(),l.start+.01),.01,'number']);group();btn('この字幕を削除',()=>edit(()=>S.titles.splice(j,1)))})
 }
}
;['写真','切替時間','音楽','動き・色','文字'].forEach((v,i)=>{let b=document.createElement('button');b.textContent=v;b.onclick=()=>{tab=i;tools();highlight()};$('tabs').append(b)})
function highlight(){Array.from($('tabs').children).forEach((b,i)=>b.classList.toggle('active',i===tab))}
highlight()
for(let id of ['view','wave']){
 let c=$(id),pts=new Map(),base,scale,dist
 const distance=()=>{let [a,b]=Array.from(pts.values());return Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))}
 c.onpointerdown=e=>{
  if(!current())return
  stop();c.setPointerCapture(e.pointerId);pts.set(e.pointerId,e)
  if(pts.size===2){dist=distance();scale=id==='view'?current().z:zoom;return}
  if(id==='view')remember()
  base={x:e.clientX,y:e.clientY,u:current().x,v:current().y,left:c.left,len:c.len}
  if(id==='wave')c.onpointermove(e)
 }
 c.onpointermove=e=>{
  if(!pts.has(e.pointerId)||!base)return
  pts.set(e.pointerId,e);let r=c.getBoundingClientRect()
  if(pts.size===2){let value=scale*distance()/dist;if(id==='wave')zoom=clamp(value,1,100);else current().z=clamp(value,50,300)}
  else if(id==='wave')t=clamp(base.left+base.len*(e.clientX-r.left)/r.width,0,duration())
  else{current().x=clamp(base.u+(e.clientX-base.x)/r.width,-1,1);current().y=clamp(base.v+(e.clientY-base.y)/r.height,-1,1)}
  frame()
 }
 c.onpointerup=c.onpointercancel=()=>{pts.clear();base=null;if(id==='wave')seek(t);else changed()}
}
function orderPhotos(){
 stop()
 modal('<h3>先頭から順番に選択</h3><p>もう一度押すと解除。選ばなかった写真は後ろに残ります。</p><div id="choices"></div><button class="primary wide" id="applyOrder">決定</button>')
 let ordered=[],buttons=[]
 S.slides.forEach((s,i)=>{
  let b=document.createElement('button');buttons.push(b)
  b.style.backgroundImage='url('+images[s.ids[0]].thumb+')'
  b.onclick=()=>{if(ordered.includes(i))ordered.splice(ordered.indexOf(i),1);else ordered.push(i);buttons.forEach((b,j)=>b.textContent=ordered.includes(j)?ordered.indexOf(j)+1:'')}
  $('choices').append(b)
 })
 $('applyOrder').onclick=()=>{edit(()=>{S.slides=ordered.map(i=>S.slides[i]).concat(S.slides.filter((s,i)=>!ordered.includes(i)));idx=t=0});$('sheet').close()}
}
async function combine(songs){
 if(songs.length===1)return {data:await decode(songs[0]),file:songs[0]}
 const chunks=[],rows=[];let bytes=0
 for(let f of songs){
  let a=await decode(f),l=a.getChannelData(0),r=a.getChannelData(a.numberOfChannels>1?1:0)
  rows.push(songRow(a.duration));mixPlan(rows)
  let pcm=new Int16Array(a.length*2)
  for(let j=0;j<a.length;j++){pcm[j*2]=clamp(l[j],-1,1)*32767;pcm[j*2+1]=clamp(r[j],-1,1)*32767}
  chunks.push(new Blob([pcm]));bytes+=pcm.byteLength
 }
 const file=waveFile(chunks,bytes)
 return {data:await decode(file),file,rows}
}
function waveFile(chunks,bytes){
 const header=new ArrayBuffer(44),v=new DataView(header)
 for(let [pos,txt] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])new Uint8Array(header,pos,txt.length).set(enc.encode(txt))
 for(let [pos,n] of [[4,bytes+36],[16,16],[24,48000],[28,192000],[40,bytes]])v.setUint32(pos,n,true)
 for(let [pos,n] of [[20,1],[22,2],[32,4],[34,16]])v.setUint16(pos,n,true)
 let file=new File([header,...chunks],'連結した楽曲.wav',{type:'audio/wav'})
 return file
}
async function photoDate(file){
 try{
  const v=new DataView(await file.slice(0,131072).arrayBuffer())
  if(v.getUint16(0)!==0xffd8)return
  for(let i=2;i+12<v.byteLength;){
   let marker=v.getUint16(i),len=v.getUint16(i+2)
   if(len<2||marker===0xffda)return
   if(marker===0xffe1&&v.getUint32(i+4)===0x45786966){
    const base=i+10,little=v.getUint16(base)===0x4949,u16=k=>v.getUint16(k,little),u32=k=>v.getUint32(k,little)
    function entry(offset,tag){const start=base+offset;for(let j=0;j<u16(start);j++){let at=start+2+j*12;if(u16(at)===tag)return u32(at+8)}}
    const exif=entry(u32(base+4),0x8769)
    if(!exif)return
    const date=entry(exif,0x9003)
    if(!date)return
    let text=new TextDecoder().decode(new Uint8Array(v.buffer,base+date,19))
    if(/^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}$/.test(text))return text
    return
   }
   i+=len+2
  }
 }catch{return}
}
