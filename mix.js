'use strict'
// Keep the original files outside the serializable settings and undo snapshots.
let originals=[]
function songRow(duration){
 return {duration,start:0,end:duration,rate:S.bpm,anchor:0,vol:100,cross:0}
}
function mixPlan(rows){
 let frames=0
 const plan=rows.map((r,i)=>{
  const overlap=i+1<rows.length?r.cross:0,prev=rows[i-1]?.cross||0
  if(![r.start,r.end,r.duration,r.rate,r.anchor,r.vol,r.cross].every(Number.isFinite)||
   r.start<0||r.end>r.duration+.001||r.end-r.start<.09999||r.vol<0||r.vol>200||
   r.rate<30||r.rate>300||r.anchor<0||r.anchor>r.duration+.001||r.cross<0||
   prev+overlap>r.end-r.start-.05)throw Error((i+1)+'曲目の範囲、音量、BPM、重なりを確認してください。')
  const count=Math.round((r.end-r.start)*48000),from=frames
  frames+=count-Math.round(overlap*48000)
  return {from,count,fadeIn:Math.round(prev*48000),fadeOut:Math.round(overlap*48000)}
 })
 if(!frames||frames>48000*3600)throw Error('音声の合計は1時間以内にしてください。')
 return {plan,frames}
}
async function mixFiles(rows,sources){
 const {plan,frames}=mixPlan(rows)
 const mix=new AudioBuffer({length:frames,sampleRate:48000,numberOfChannels:2})
 for(const [i,r] of rows.entries()){
  $('mixStatus').textContent=(i+1)+' / '+rows.length+' 曲目を処理中…'
  const audio=await decode(sources[i]),offset=Math.round(r.start*48000)
  const {from,count,fadeIn,fadeOut}=plan[i]
  if(offset+count>audio.length+48)throw Error((i+1)+'曲目の終了時刻が音声より長くなっています。')
  for(let c=0;c<2;c++){
   const src=audio.getChannelData(Math.min(c,audio.numberOfChannels-1)),dest=mix.getChannelData(c)
   for(let j=0;j<count;j++)dest[from+j]+=(src[offset+j]||0)*r.vol/100*Math.min(1,fadeIn?j/fadeIn:1,fadeOut?(count-j)/fadeOut:1)
  }
 }
 const chunks=[]
 for(let start=0;start<frames;start+=48000){
  const n=Math.min(48000,frames-start),pcm=new Int16Array(n*2)
  for(let c=0;c<2;c++){
   const data=mix.getChannelData(c)
   for(let j=0;j<n;j++){
    const v=clamp(data[start+j],-1,1)
    pcm[2*j+c]=Math.round(v*32767);data[start+j]=pcm[2*j+c]/32768
   }
  }
  chunks.push(new Blob([pcm]))
 }
 return {file:waveFile(chunks,frames*4),data:mix}
}
function editSongs(){
 stop()
 const src=originals.length?[...originals]:[music]
 const rows=originals.length?S.songRows.map(r=>({...r})):[{...songRow(buffer.duration),start:S.start,end:S.end,anchor:S.anchor}]
 let index=0
 modal('<h3>曲ごとの編集</h3><div id="mixForm"></div><p id="mixStatus" role="status"></p><button id="applyMix" class="primary wide">曲の編集を反映</button>')
 const status=$('mixStatus')
 function summary(){
  try{status.textContent='合計 '+round(mixPlan(rows).frames/48000)+' 秒。写真の長さはそのままです。全体の再生範囲は曲全体に戻ります。'}
  catch(e){status.textContent=e.message}
 }
 function showRow(){
  const area=$('mixForm'),r=rows[index]
  area.replaceChildren()
  const pick=document.createElement('select')
  pick.setAttribute('aria-label','編集する曲')
  src.forEach((f,i)=>pick.add(new Option((i+1)+'　'+f.name,i)))
  pick.selectedIndex=index;pick.onchange=()=>{index=pick.selectedIndex;showRow()}
  area.append(pick)
  const bar=document.createElement('div');bar.className='row';area.append(bar)
  for(const dir of [-1,1]){
   const b=document.createElement('button'),to=index+dir
   b.textContent=dir<0?'前へ移動':'後ろへ移動';b.disabled=!rows[to]
   b.onclick=()=>{for(const list of [src,rows])[list[index],list[to]]=[list[to],list[index]];index=to;showRow()}
   bar.append(b)
  }
  for(const [key,name,max] of [['start','開始（秒）',r.duration],['end','終了（秒）',r.duration],['vol','音量（%）',200],['rate','BPM',300],['anchor','小節の頭（秒）',r.duration],['cross','次の曲と重ねる秒数',r.duration]]){
   if(key==='cross'&&index===rows.length-1)continue
   const label=document.createElement('label'),input=document.createElement('input')
   input.type='number';input.min=key==='rate'?30:0;input.max=max;input.step='any';input.value=r[key];input.dataset.song=key
   input.oninput=()=>{r[key]=input.valueAsNumber;summary()}
   label.append(name,input);area.append(label)
  }
  summary()
 }
 showRow()
 $('applyMix').onclick=()=>run(async()=>{
  mixPlan(rows)
  $('applyMix').disabled=true;$('close').hidden=true;$('mixForm').inert=true
  $('sheet').oncancel=e=>e.preventDefault()
  try{
   const audio=await mixFiles(rows,src)
   edit(()=>{music=audio.file;buffer=audio.data;originals=src;S.songRows=rows;S.start=t=0;S.end=buffer.duration;S.bpm=rows[0].rate;S.anchor=clamp(rows[0].anchor-rows[0].start,0,S.end)})
   $('sheet').close()
  }finally{$('sheet').oncancel=null;$('close').hidden=false;$('mixForm').inert=false;$('applyMix').disabled=false}
 })
}
function beatAt(time){
 let pos=0
 for(const [i,r] of (S.songRows||[]).entries()){
  const next=pos+r.end-r.start-(S.songRows[i+1]?r.cross:0)
  if(time+S.start<next||i===S.songRows.length-1)return {bpm:r.rate,offset:pos+r.anchor-r.start-S.start}
  pos=next
 }
 return {bpm:S.bpm,offset:S.anchor-S.start}
}
function setBeats(n){let pos=0;for(const s of S.slides){s.d=n*60/beatAt(pos).bpm;pos+=s.d}}
