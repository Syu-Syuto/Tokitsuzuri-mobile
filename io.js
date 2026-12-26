'use strict'
const tag='TKTZ0001',enc=new TextEncoder()
const pcFades={cut:'カット',slide:'スライド',cross:'クロスフェード'}
function fitScale(im){
 const aspect=im.width/im.height*9/16
 return Math.min(aspect,1/aspect)
}
// PC版では写真を含むプロジェクトに音声ファイルが必要。自動保存には追加しない。
function silentTrack(seconds){
 const samples=Math.ceil(seconds*8000),bytes=samples*2
 const h=new Uint8Array(44),v=new DataView(h.buffer)
 for(const [at,str] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])h.set(enc.encode(str),at)
 for(const [at,n] of [[4,bytes+36],[16,16],[24,8000],[28,16000],[40,bytes]])v.setUint32(at,n,true)
 for(const [at,n] of [[20,1],[22,1],[32,2],[34,16]])v.setUint16(at,n,true)
 const block=new Blob([new Uint8Array(16000)])
 return new File([h,...Array(Math.floor(bytes/16000)).fill(block),block.slice(0,bytes%16000)],'無音.wav',{type:'audio/wav'})
}
function pack(forPC=false){
 const length=duration()
 if(!length)throw Error('写真を追加してください。')
 const pad=forPC===true&&!music
 const soundtrack=pad?silentTrack(Math.max(.1,length)):music
 const data=soundtrack?[soundtrack]:[]
 let offset=0
 const slides=S.slides.map(s=>({...s,ids:s.ids.map(id=>{data.push(files[id]);return offset++})}))
 const settings={rate:S.bpm,transition:S.fade==='スライド'?'slide':S.fade==='クロスフェード'?'cross':'cut',fade:String(S.fadeBeats||1),ease:S.ease==='強'?'2':S.ease==='弱'?'1':'0',volume:68,frame:0,size:'720',fps:'30',quality:'1',snap:S.snap!=='なし',manual:true,locked:false,titles:[]}
 let pos=0,seconds=0
 settings.titles=S.titles.filter(l=>l.words.trim()).map(l=>({
  words:l.words.slice(0,6000),styleType:l.style==='タイトル'?1:l.style==='エンドロール'?2:0,textLayer:0,vertical:l.style==='縦書き',face:'メイリオ',sizeT:Math.round(19.2*l.size),boldT:true,ink:l.ink,edgeT:'#111111',strokeT:2,shadowT:true,tx:Math.round(((l.x??50)-50)*19.2),ty:Math.round((l.y-50)*10.8),transT:0,start:Math.round(l.start*30),end:Math.max(Math.round(l.start*30)+1,Math.round(l.end*30)),fadeT:.16,outT:.16
 }))
 const tracks=S.slides.map(s=>{
  const end=Math.max(pos+1,Math.round((seconds+=s.d)*30)),n=s.ids.length
  const m=Math.max(0,pcMoves.indexOf(s.motion))
  const scale=s.fit==='全体'?fitScale(images[s.ids[0]]):1
  const track={n:1,m,power:s.power??(m>2?2:m?1.75:1),v:[s.x*1920,s.y*1080,s.z*scale,0,0],tone:[0,0,s.light-100,s.contrast-100,s.color-100],when:[pos,end]}
  if(n>1){
   const rows=s.layout==='上下'||(s.layout==='自動'&&n!==4&&['9:16','3:4'].includes(S.ratio))
   const style=rows?'rows':n===4&&s.layout!=='左右'?'grid':'cols'
   track.v=[0,0,100,0,0]
   track.group={style,bg:'#000000',gap:0,cells:s.ids.map(()=>({x:.5,y:.5,z:s.z,fit:s.fit==='全体',px:1920*s.x,py:1080*s.y})),durations:s.ids.map(()=>1)}
  }
  pos=end;return track
 })
 const song=pad?{start:0,end:Math.max(.1,length),anchor:0,linked:true}:music?{start:S.start,end:S.end,anchor:Math.min(S.anchor,buffer.duration),linked:false}:null
 if(song&&originals.length){song.rows=S.songRows;data.push(...originals)}
 const index=enc.encode(JSON.stringify({mobile:{...S,slides},silentPad:pad,files:data.map(f=>({name:f.name,type:f.type,size:f.size})),settings,tracks,song}))
 const h=new Uint8Array(12);h.set(enc.encode(tag));new DataView(h.buffer).setUint32(8,index.length,true)
 return new Blob([h,index,...data],{type:'application/octet-stream'})
}
function download(blob,ext){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=($('name').value.trim().replace(/[\\/:*?"<>|]/g,'_')||'時綴')+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),120000)
}
$('save').onclick=()=>run(async()=>{
 const blob=pack(),canPad=!music&&duration()<=86400
 let tip=music&&S.end-S.start>=.1?'PC版へは写真、楽曲、字幕、基本の動き・色調・構図を渡します。':canPad?'通常保存はスマホ用です。PCでも開くには無音の音声を付けて保存してください。':'この作品はスマホ版で開いてください。'
 if(originals.length)tip+=' 保存ファイルには切り取った範囲の外も含めて元の音声を収録します。'
 if(S.slides.some(s=>s.motion==='開始→終了'))tip+=' 手動の開始・終了構図はPC版では開始位置の静止画になります。'
 if(canPad||music&&S.end-S.start>=.1)tip+=' PC版は横16:9・30フレーム基準です。縦構図、動きの強さ、音量、文字装飾、組写真の配置は変わる場合があります。'
 if(music&&Math.abs(S.end-S.start-duration())>.04)tip+=' 写真と音声の長さが違うため、PC版では末尾の再生時間が変わる場合があります。'
 modal('<h2>プロジェクトを保存</h2><p>元の写真・撮影情報と音声を含みます。約 '+(blob.size/1048576).toFixed(1)+' MB</p><p>'+tip+'</p><button class="primary wide" id="dl">.tktz を保存</button>'+(canPad?'<button class="wide" id="dlPC">PC用に無音を付けて保存</button>':''))
 function save(pc){download(pc?pack(true):blob,pc?'-PC.tktz':'.tktz');$('sheet').close();backup()}
 $('dl').onclick=()=>save(false)
 if(canPad)$('dlPC').onclick=()=>save(true)
})
function checkProject(ok){if(!ok)throw Error('作品データが不完全か、形式が異なります。元のファイルをもう一度選択してください。')}
const inRange=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi
// PC版と同じく、手動設定のない切替位置は小節の累計を30fpsに丸める。
function pcTimes(d){
 const a=d.song,step=240/d.settings.rate
 function lead(start,anchor,unit){
  const r=anchor-start-Math.floor((anchor-start)/unit)*unit
  return Math.min(r,unit-r)<.00051?0:r
 }
 let time=0,bars=0
 const plan=(a.rows||[]).map((r,i)=>{
  checkProject(inRange(r.rate,30,300)&&inRange(r.start,0,86400)&&inRange(r.end,r.start+.09999,86400)&&inRange(r.anchor,0,86400)&&inRange(r.cross,0,r.end-r.start))
  const dt=r.end-r.start-(i+1<a.rows.length?r.cross:0),unit=240/r.rate,pickup=lead(r.start,r.anchor,unit)
  const count=Math.max(1,Math.floor((dt-pickup+.00051)/unit))
  const row={time,bars,count,unit,pickup,dt}
  time+=dt;bars+=count;return row
 })
 const pickup=lead(a.start,a.anchor,step)
 function frame(n,last){
  if(plan.length){
   const row=plan.find(q=>n<q.bars+q.count)
   if(!row)return Math.round(30*(time+(n-bars)*plan.at(-1).unit))
   const j=n-row.bars
   return Math.round(30*(row.time+(!j?0:row.count===1&&row.dt<row.unit+row.pickup?row.dt*j:row.pickup+j*row.unit)))
  }
  if(!n)return 0
  if(last){
   const full=a.end-a.start,capacity=Math.max(.5,Math.floor((full-pickup+.00051)/step*2)/2)
   if(n===capacity||n===Math.floor(capacity)||capacity<1&&n===1)return Math.round(full*30)
  }
  return Math.round((pickup+n*step)*30+1e-8)
 }
 let count=0
 return d.tracks.map((x,i)=>{
  checkProject([.5,1,2,3,4].includes(x.n))
  const start=frame(count,false);count+=x.n
  const range=x.when||[start,frame(count,i===d.tracks.length-1)]
  checkProject(Array.isArray(range)&&range.length===2&&range.every(Number.isInteger)&&range[0]>=0&&range[1]>range[0]&&range[1]<=3000000)
  return range
 })
}
function fromPC(d){
 const a=d.song,o=d.settings
 checkProject(a&&o&&inRange(o.rate,30,300)&&Array.isArray(o.titles||[]))
 const ranges=pcTimes(d)
 let k=0
 const state={ ...defaults(),fadeBeats:[.5,1,2].includes(+o.fade)?+o.fade:1,ease:['一定','弱','強'][o.ease]||'一定',fade:pcFades[o.transition]||'カット',snap:o.snap?'小節':'なし',titles:(o.titles||[]).map(l=>({words:l.words,start:l.start/30,end:l.end/30,size:clamp(l.sizeT/19.2,2,18),ink:l.ink,x:clamp(50+l.tx/19.2,3,97),y:clamp(50+l.ty/10.8,3,97),style:l.vertical?'縦書き':l.styleType===2?'エンドロール':l.styleType===1?'タイトル':'字幕'})),bpm:o.rate,start:a.start,end:a.end,anchor:a.anchor,slides:d.tracks.map((x,i)=>{
  const g=x.group,ids=Array.from({length:g?.cells.length||1},()=>k++),cell=g?.cells[0]
  checkProject(Array.isArray(x.v)&&x.v.length===5&&x.v.every(Number.isFinite)&&Array.isArray(x.tone)&&x.tone.length===5&&x.tone.every(n=>inRange(n,-100,100)))
  const px=cell?.px??x.v[0],py=cell?.py??x.v[1]
  return {...slide(0),ids,d:(ranges[i][1]-ranges[i][0])/30,x:clamp(px/1920,-1,1),y:clamp(py/1080,-1,1),z:clamp(cell?.z??x.v[2],50,300),fit:cell?.fit?'全体':'全面',layout:g?.style==='rows'?'上下':g?.style==='cols'?'左右':'自動',motion:pcMoves[x.m]||'静止',power:inRange(x.power,0,2)?x.power:1,light:x.tone[2]+100,contrast:x.tone[3]+100,color:x.tone[4]+100}
 })}
 return {state,irregular:ranges.some((r,i)=>r[0]!== (i?ranges[i-1][1]:0))}
}
function verifyMobile(state,count){
 const s=state
 checkProject(s&&(s.fadeBeats==null||[.5,1,2].includes(s.fadeBeats)))
 checkProject(s&&['16:9','9:16','1:1','3:4','4:3'].includes(s.ratio)&&inRange(s.bpm,30,300)&&inRange(s.beats,2,7)&&inRange(s.volume,0,100)&&inRange(s.anchor,0,86400)&&inRange(s.start,0,86400)&&inRange(s.end,s.start,86400)&&Array.isArray(s.slides)&&s.slides.length>0&&Array.isArray(s.titles)&&typeof s.fade==='string')
 let expected=0
 for(const x of s.slides){
  if(x?.to)checkProject(inRange(x.to.x,-1,1)&&inRange(x.to.y,-1,1)&&inRange(x.to.z,50,300)&&x.z>0)
  checkProject(x&&(x.power==null||inRange(x.power,0,2))&&inRange(x.d,.00001,100000)&&Array.isArray(x.ids)&&inRange(x.ids.length,1,4)&&x.ids.every(i=>i===expected++)&&inRange(x.x,-1,1)&&inRange(x.y,-1,1)&&inRange(x.z,0,300)&&[x.light,x.contrast,x.color].every(n=>inRange(n,0,200)))
 }
 checkProject(expected===count&&s.titles.every(l=>l&&typeof l.words==='string'&&[l.start,l.end,l.size,l.y].every(Number.isFinite)&&inRange(l.size,2,18)&&typeof l.ink==='string'))
}
async function openFile(blob,name,key){
 checkProject(blob.size>=12)
 const h=await blob.slice(0,12).arrayBuffer()
 let pos=12+new DataView(h).getUint32(8,true)
 if(new TextDecoder().decode(h.slice(0,8))!==tag||pos>blob.size||pos>32*1024*1024)throw Error('時綴のファイルを選択してください。')
 let d
 try{d=JSON.parse(await blob.slice(12,pos).text())}catch{checkProject(false)}
 if(!Array.isArray(d?.files)||!d.files.length||!Array.isArray(d.tracks)||!inRange(d.tracks.length,1,20000))throw Error('素材入りのプロジェクトを選択してください。')
 if(d.song)checkProject(inRange(d.song.start,0,86400)&&inRange(d.song.end,d.song.start,86400)&&inRange(d.song.anchor,0,86400)&&(!d.song.rows||Array.isArray(d.song.rows)&&d.song.rows.length>0))
 const expected=d.tracks.reduce((n,x)=>{
  checkProject(x&&(!x.group||Array.isArray(x.group.cells)&&inRange(x.group.cells.length,2,4)))
  return n+(x.group?.cells.length||1)
 },0)
 checkProject(expected+(d.song?1:0)+(d.song?.rows?.length||0)===d.files.length)
 const list=d.files.map(f=>{
  checkProject(f&&Number.isSafeInteger(f.size)&&f.size>0&&pos+f.size<=blob.size&&typeof f.name==='string'&&typeof f.type==='string')
  const file=new File([blob.slice(pos,pos+f.size)],f.name,{type:f.type});pos+=f.size;return file
 })
 checkProject(pos===blob.size)
 let song=d.song?list.shift():null
 if(d.silentPad&&d.mobile)song=null
 const rows=d.song?.rows
 const src=rows?.length?list.splice(-rows.length):[]
 if(src.length){checkProject(!!song);mixPlan(rows)}
 const {state,irregular}=d.mobile?{state:d.mobile}:fromPC(d)
 state.songRows=src.length?rows:undefined
 verifyMobile(state,list.length)
 modal('<h3 id="loadingFiles">素材を開いています…</h3>');$('close').hidden=true
 try{
  const audio=song?await decode(song):null
  if(audio)checkProject(state.end<=audio.duration+.15)
  reset()
  buffer=audio;music=song;originals=src
  for(let i=0;i<list.length;i++){
   $('loadingFiles').textContent='写真を開いています　'+(i+1)+' / '+list.length
   await append(list[i])
  }
  if(!d.mobile)state.slides.forEach((s,i)=>{
   if(s.ids.length!==1)return
   const z=d.tracks[i].v[2],fit=fitScale(images[s.ids[0]])
   if(z<100&&(z<50||Math.abs(z-100*fit)<.35)){s.fit='全体';s.z=clamp(z/fit,50,300)}
  })
  S=state;project=key||Date.now();$('name').value=name.replace(/\.tktz$/i,'');show()
  msg(d.mobile?'復元しました。':(irregular?'空白と重なりは詰めて配置しました。':'')+'PC版から読み込みました。構図・効果は近似です。元ファイルは残してください。')
 }finally{$('sheet').close()}
}
$('open').onclick=()=>$('file').click()
$('file').onchange=e=>{let f=e.target.files[0];e.target.value='';if(f)run(()=>openFile(f,f.name))}
const db=new Promise((yes,no)=>{let r=indexedDB.open('tokitsuzuri-mobile',1);r.onupgradeneeded=()=>r.result.createObjectStore('projects',{keyPath:'id'});r.onsuccess=()=>yes(r.result);r.onerror=no})
async function storage(fn){
 let conn=await db
 return new Promise((resolve,reject)=>{let tr=conn.transaction('projects','readwrite'),st=tr.objectStore('projects'),q=fn(st);tr.oncomplete=()=>resolve(q?.result);tr.onabort=tr.onerror=reject})
}
async function backup(){
 if(practice||!duration())return true
 let key=project,stamp=Date.now()
 try{
 let blob=pack();let name=$('name').value
 await storage(st=>st.put({id:key,stamp,name,blob,thumb:images[S.slides[0].ids[0]].thumb,ratio:S.ratio,length:duration()}))
 if(key===project)msg('端末に自動保存しました。')
 return true
 }catch{msg('自動保存できません。ファイルに保存してください。');return false}
}
async function recent(){
 let box=$('recent')
 try{
 let items=await storage(st=>st.getAll());box.textContent=items.length?'':'写真を追加すると、約15秒後にここに保存されます。'
 for(let item of items.sort((a,b)=>b.stamp-a.stamp)){
  let row=document.createElement('div');row.className='row'
  let b=document.createElement('button');if(item.thumb){let im=document.createElement('img');im.src=item.thumb;im.alt='';b.append(im)}
  let text=document.createElement('span'),date=document.createElement('small')
  text.textContent=item.name||'無題の作品';date.textContent=new Date(item.stamp).toLocaleDateString('ja-JP')+(item.ratio?'　'+item.ratio+'　'+item.length.toFixed(1)+'秒':'');text.append(date);b.append(text);b.onclick=()=>run(()=>openFile(item.blob,item.name,item.id))
  let del=document.createElement('button');del.textContent='削除';del.onclick=async()=>{if(confirm('端末の保存データを削除しますか？')){await storage(st=>st.delete(item.id));recent()}}
  row.append(b,del);box.append(row)
 }
 }catch{box.textContent='この環境では自動保存を利用できません。'}
}
recent()
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();if(dirty&&!busy)backup()}})
$('output').onclick=()=>{
 stop();if(!duration())return msg('先に写真を追加してください。')
 modal('<h2>動画を書き出す</h2><label>解像度<select id="size"><option>540</option><option selected>720</option><option>1080</option></select></label><label>フレーム数<select id="fps"><option>30</option><option>60</option></select></label><label>画質<select id="quality"><option value="1">標準</option><option value="0.6">軽量</option><option value="1.6">高画質</option></select></label><p id="estimate"></p><button class="primary wide" id="begin">MP4 書き出し</button>')
 function estimate(){let [w,h]=dimensions(+$('size').value);$('estimate').textContent=w+' × '+h+'　'+duration().toFixed(1)+' 秒 ／ 出力中はこの画面を開いたままにしてください。'}
 $('size').onchange=estimate;estimate()
 $('begin').onclick=()=>run(async()=>{try{await renderMovie(+$('size').value,+$('fps').value,+$('quality').value)}catch(e){modal('<h2>出力できませんでした</h2><p id="reason"></p><p>540p・30fpsを試すか、素材を保存してPCに移してください。</p>');$('reason').textContent=e.message}})
}
async function renderMovie(size,fps,q){
 if(!window.VideoEncoder||buffer&&!window.AudioEncoder)throw Error('このブラウザでは必要な動画・音声変換機能を使えません。')
 const c=document.createElement('canvas'),[w,h]=dimensions(size),total=Math.ceil(duration()*fps)
 c.width=w;c.height=h
 let vc={codec:w*h>1250000||fps===60?'avc1.42002a':'avc1.42001f',width:w,height:h,framerate:fps,bitrate:Math.round(w*h*fps*.15*q),avc:{format:'avc'}}
 let ac={codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:2,bitrate:160000}
 if(!(await VideoEncoder.isConfigSupported(vc)).supported||buffer&&!(await AudioEncoder.isConfigSupported(ac)).supported)throw Error('指定したH.264またはAAC設定を利用できません。')
 // Store MP4 data in Blob segments and support the muxer's late header patches.
 const blocks=[],blockSize=2**20
 const target=new Mp4Muxer.StreamTarget({chunked:true,chunkSize:blockSize,onData(bytes,position){
  let i=0
  while(i<bytes.length){
   const k=Math.floor(position/blockSize),offset=position%blockSize
   const old=blocks[k]||new Blob(),n=Math.min(bytes.length-i,blockSize-offset)
   blocks[k]=new Blob([old.slice(0,offset),...(old.size<offset?[new Uint8Array(offset-old.size)]:[]),bytes.subarray(i,i+n),old.slice(offset+n)])
   position+=n;i+=n
  }
 }})
 const mux=new Mp4Muxer.Muxer({target,video:{codec:'avc',width:w,height:h,frameRate:fps},...(buffer?{audio:{codec:'aac',sampleRate:48000,numberOfChannels:2}}:{}),fastStart:{expectedVideoChunks:total+4,expectedAudioChunks:Math.ceil(duration()*48000/1024)+10},firstTimestampBehavior:'offset'})
 let error,cancel=false,video,audio
 modal('<h2>MP4を作成中</h2><progress id="meter" value="0" max="1"></progress><p id="percent"></p><button class="wide" id="cancel">中止</button>');$('close').hidden=true
 $('sheet').oncancel=e=>{e.preventDefault();cancel=true};$('cancel').onclick=()=>cancel=true
 const check=()=>{if(error)throw error;if(cancel)throw Error('出力を中止しました。')}
 const wait=()=>new Promise(r=>setTimeout(r,0))
 const started=performance.now()
 let updated=0,assets=[],wake
 function progress(ratio,phase){
  const elapsed=performance.now()-started
  if(elapsed-updated<200)return
  updated=elapsed
  $('meter').value=ratio
  const eta=elapsed>2500&&ratio>.04?'　残り約 '+Math.max(1,Math.round(elapsed*(1-ratio)/ratio/1000))+' 秒':''
  $('percent').textContent=phase+'　'+Math.floor(ratio*100)+'%'+eta
 }
 releasePreviews()
 try{
 try{wake=await navigator.wakeLock?.request('screen')}catch{}
 video=new VideoEncoder({output:(a,b)=>{try{mux.addVideoChunk(a,b)}catch(e){error=e}},error:e=>error=e});video.configure(vc)
 if(buffer){
  audio=new AudioEncoder({output:(a,b)=>{try{mux.addAudioChunk(a,b)}catch(e){error=e}},error:e=>error=e});audio.configure(ac)
  let count=Math.round(Math.min(duration(),S.end-S.start)*48000)
  for(let i=0;i<count;i+=1024){
   check();progress(.05*i/count,'音声を処理中');let n=Math.min(1024,count-i),data=new Float32Array(2*n)
   for(let ch=0;ch<2;ch++){let samples=buffer.getChannelData(Math.min(ch,buffer.numberOfChannels-1)),start=Math.round(S.start*48000)+i
    for(let j=0;j<n;j++)data[ch*n+j]=(samples[start+j]||0)*S.volume/100}
   let block=new AudioData({format:'f32-planar',numberOfChannels:2,numberOfFrames:n,sampleRate:48000,timestamp:Math.round(i*1e6/48000),data});audio.encode(block);block.close()
   while(audio.encodeQueueSize>20){await wait();check()}
  }
  await audio.flush()
 }
 let last=-1,slideStart=0,previousFrame
 for(let i=0;i<total;i++){
  check();let x=i/fps,k=locate(x);if(k<0)k=S.slides.length-1
  if(last!==k){
   let next=[]
   for(let id of [...(S.fade==='カット'?[]:S.slides[k-1]?.ids||[]),...S.slides[k].ids,...(S.fadeBeats&&['スライド','クロスフェード'].includes(S.fade)?S.slides[k+1]?.ids||[]:[])]){
    check();next[id]=assets[id]||await bitmap(files[id],Math.max(w,h)*1.2)
   }
   assets.forEach((c,id)=>{if(!next[id])disposeCanvas(c)})
   slideStart=at(k);previousFrame=false
   assets=next;last=k
  }
  const stationary=!(S.fadeBeats&&['クロスフェード','スライド'].includes(S.fade))&&S.slides[k].motion==='静止'&&(k===0||S.fade==='カット'||x-slideStart>=Math.min(.45,S.slides[k].d/2))&&!S.titles.some(l=>x>=l.start&&x<l.end)
  if(!previousFrame||!stationary)draw(c,x,assets)
  previousFrame=stationary
  let f=new VideoFrame(c,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)})
  video.encode(f,{keyFrame:i%(fps*2)===0});f.close()
  progress((buffer ? .05 : 0)+(buffer ? .95 : 1)*i/total,'映像を処理中')
  if(i%30===0)await wait()
  while(video.encodeQueueSize>5){await wait();check()}
 }
 await video.flush();check();mux.finalize();check()
 let blob=new Blob(blocks,{type:'video/mp4'})
 modal('<h2>動画ができました</h2><video controls playsinline style="width:100%;max-height:40dvh" id="movie"></video><button id="movieSave" class="primary wide">MP4を保存</button>')
 let url=URL.createObjectURL(blob);$('movie').src=url;$('sheet').addEventListener('close',()=>URL.revokeObjectURL(url),{once:true})
 $('movieSave').onclick=()=>download(blob,'.mp4')
 let file=new File([blob],'時綴.mp4',{type:blob.type})
 if(navigator.canShare?.({files:[file]})){let b=document.createElement('button');b.textContent='共有';b.className='wide';b.onclick=()=>navigator.share({files:[file]}).catch(()=>{});$('body').append(b)}
 }finally{assets.forEach(disposeCanvas);disposeCanvas(c);wake?.release().catch(()=>{});if(video?.state==='configured')video.close();if(audio?.state==='configured')audio.close();$('sheet').oncancel=null}
}
if(location.protocol==='https:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
