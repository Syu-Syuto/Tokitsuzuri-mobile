'use strict'
const tag='TKTZ0001',enc=new TextEncoder()
function pack(){
 if(!duration())throw Error('写真を追加してください。')
 let data=music?[music]:[],offset=0
 const slides=S.slides.map(s=>({...s,ids:s.ids.map(id=>{data.push(files[id]);return offset++})}))
 let settings={rate:S.bpm,transition:S.fade==='スライド'?'slide':S.fade==='クロスフェード'?'cross':'cut',fade:'1',ease:'1',volume:68,frame:0,size:'720',fps:'30',quality:'1',snap:true,manual:true,locked:false,titles:[]}
 let pos=0,seconds=0
 settings.titles=S.titles.filter(l=>l.words.trim()).map(l=>({
  words:l.words.slice(0,6000),styleType:l.style==='タイトル'?1:l.style==='エンドロール'?2:0,textLayer:0,vertical:l.style==='縦書き',face:'メイリオ',sizeT:Math.round(19.2*l.size),boldT:true,ink:l.ink,edgeT:'#111111',strokeT:2,shadowT:true,tx:Math.round(((l.x??50)-50)*19.2),ty:Math.round((l.y-50)*10.8),transT:0,start:Math.round(l.start*30),end:Math.max(Math.round(l.start*30)+1,Math.round(l.end*30)),fadeT:.16,outT:.16
 }))
 let tracks=slides.map(s=>{
  let end=Math.max(pos+1,Math.round((seconds+=s.d)*30)),n=s.ids.length
  let track={n:1,m:0,v:[0,0,100,0,0],tone:[0,0,s.light-100,s.contrast-100,s.color-100],when:[pos,end]}
  if(n>1)track.group={style:s.layout==='上下'?'rows':n===4?'grid':'cols',bg:'#000000',gap:0,cells:s.ids.map(()=>({x:.5,y:.5,z:100,fit:s.fit==='全体'})),durations:s.ids.map(()=>1)}
  pos=end;return track
 })
 const index=enc.encode(JSON.stringify({mobile:{...S,slides},files:data.map(f=>({name:f.name,type:f.type,size:f.size})),settings,tracks,song:music?{start:S.start,end:S.end,anchor:S.anchor,linked:false}:null}))
 const h=new Uint8Array(12);h.set(enc.encode(tag));new DataView(h.buffer).setUint32(8,index.length,true)
 return new Blob([h,index,...data],{type:'application/octet-stream'})
}
function download(blob,ext){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=($('name').value.trim().replace(/[\\/:*?"<>|]/g,'_')||'時綴')+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),120000)
}
$('save').onclick=()=>run(async()=>{
 let blob=pack()
 modal('<h2>プロジェクトを保存</h2><p>元の写真・撮影情報と音声を含みます。約 '+(blob.size/1048576).toFixed(1)+' MB</p><p>'+(music&&S.end-S.start>=.1?'PC版では16:9の基本配置と楽曲を引き継ぎます。字幕の装飾・構図・動き・音量・一部の組写真設定はスマホ版専用です。':'音声なし、または0.1秒未満の作品はスマホ版専用です。')+'</p><button class="primary wide" id="dl">.tktz を保存</button>')
 $('dl').onclick=()=>{download(blob,'.tktz');$('sheet').close();backup()}
})
async function openFile(blob,name,key){
 let h=await blob.slice(0,12).arrayBuffer(),pos=12+new DataView(h).getUint32(8,true)
 if(new TextDecoder().decode(h.slice(0,8))!==tag||pos>blob.size||pos>32*1024*1024)throw Error('時綴のファイルを選択してください。')
 let d=JSON.parse(await blob.slice(12,pos).text())
 if(!Array.isArray(d.files)||!d.files.length||!d.tracks?.length)throw Error('素材入りのプロジェクトを選択してください。')
 let list=d.files.map(f=>{
  if(!Number.isSafeInteger(f.size)||f.size<1||pos+f.size>blob.size)throw Error('素材のデータが不足しています。')
  let file=new File([blob.slice(pos,pos+f.size)],f.name,{type:f.type});pos+=f.size;return file
 })
 let song=d.song?list.shift():null
 if(d.song?.rows)list.splice(-d.song.rows.length)
 let state=d.mobile
 if(!state){
  let k=0
  state={...defaults(),titles:(d.settings.titles||[]).map(l=>({words:l.words,start:l.start/30,end:l.end/30,size:clamp(l.sizeT/19.2,2,18),ink:l.ink,x:clamp(50+l.tx/19.2,3,97),y:clamp(50+l.ty/10.8,3,97),style:l.vertical?'縦書き':l.styleType===2?'エンドロール':l.styleType===1?'タイトル':'字幕'})),bpm:d.settings.rate,start:d.song.start,end:d.song.end,anchor:d.song.anchor,slides:d.tracks.map(x=>{
   let ids=Array.from({length:x.group?.cells?.length||1},()=>k++)
   return {...slide(0),ids,d:x.when?(x.when[1]-x.when[0])/30:x.n*240/d.settings.rate}
  })}
 }
 const valid=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max
 if(!['16:9','9:16','1:1','3:4','4:3'].includes(state.ratio)||!valid(state.bpm,30,300)||!valid(state.beats,2,7)||!valid(state.volume,0,100)||!valid(state.anchor,0,86400)||!valid(state.start,0,86400)||!valid(state.end,state.start,86400)||!state.slides.length||!state.slides.every(s=>valid(s.d,.00001,86400)&&valid(s.ids.length,1,4)&&s.ids.every(i=>Number.isInteger(i)&&list[i])&&[s.x,s.y,s.z,s.light,s.contrast,s.color].every(Number.isFinite))||!state.titles.every(l=>typeof l.words==='string'&&[l.start,l.end,l.size,l.y].every(Number.isFinite)))throw Error('編集データの形式を確認してください。')
 reset();modal('<h3>素材を開いています…</h3>');$('close').hidden=true
 try{
 if(song){buffer=await decode(song);music=song}
 for(const f of list)await append(f)
 S=state;project=key||Date.now();$('name').value=name.replace(/\.tktz$/i,'');show()
 msg(d.mobile?'復元しました。':'PC版から写真順・基本の表示時間・音声を読み込みました。動き、空白・重なりは再現しません。別名で保存してください。')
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
 if(!duration())return true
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
 let target=new Mp4Muxer.ArrayBufferTarget(),mux=new Mp4Muxer.Muxer({target,video:{codec:'avc',width:w,height:h,frameRate:fps},...(buffer?{audio:{codec:'aac',sampleRate:48000,numberOfChannels:2}}:{}),fastStart:'in-memory',firstTimestampBehavior:'offset'})
 let error,cancel=false,video,audio
 modal('<h2>MP4を作成中</h2><progress id="meter" value="0" max="1"></progress><p id="percent"></p><button class="wide" id="cancel">中止</button>');$('close').hidden=true
 $('sheet').oncancel=e=>{e.preventDefault();cancel=true};$('cancel').onclick=()=>cancel=true
 const check=()=>{if(error)throw error;if(cancel)throw Error('出力を中止しました。')}
 const wait=()=>new Promise(r=>setTimeout(r,5))
 try{
 video=new VideoEncoder({output:(a,b)=>mux.addVideoChunk(a,b),error:e=>error=e});video.configure(vc)
 if(buffer){
  audio=new AudioEncoder({output:(a,b)=>mux.addAudioChunk(a,b),error:e=>error=e});audio.configure(ac)
  let count=Math.round(Math.min(duration(),S.end-S.start)*48000)
  for(let i=0;i<count;i+=1024){
   check();let n=Math.min(1024,count-i),data=new Float32Array(2*n)
   for(let ch=0;ch<2;ch++){let samples=buffer.getChannelData(Math.min(ch,buffer.numberOfChannels-1)),start=Math.round(S.start*48000)+i
    for(let j=0;j<n;j++)data[ch*n+j]=(samples[start+j]||0)*S.volume/100}
   let block=new AudioData({format:'f32-planar',numberOfChannels:2,numberOfFrames:n,sampleRate:48000,timestamp:Math.round(i*1e6/48000),data});audio.encode(block);block.close()
   while(audio.encodeQueueSize>20){await wait();check()}
  }
  await audio.flush()
 }
 let assets=[],last=-1
 for(let i=0;i<total;i++){
  check();let x=i/fps,k=locate(x)
  if(last!==k){
   let next=[];for(let id of [...(S.slides[k-1]?.ids||[]),...(S.slides[k]?.ids||[])])next[id]=assets[id]||await bitmap(files[id],Math.max(w,h)*1.2)
   assets=next;last=k
  }
  draw(c,x,assets)
  let f=new VideoFrame(c,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)})
  video.encode(f,{keyFrame:i%(fps*2)===0});f.close()
  if(i%5===0){$('meter').value=i/total;$('percent').textContent=Math.floor(i/total*100)+'%';await wait()}
  while(video.encodeQueueSize>5){await wait();check()}
 }
 await video.flush();check();mux.finalize()
 let blob=new Blob([target.buffer],{type:'video/mp4'})
 modal('<h2>動画ができました</h2><video controls playsinline style="width:100%;max-height:40dvh" id="movie"></video><button id="movieSave" class="primary wide">MP4を保存</button>')
 let url=URL.createObjectURL(blob);$('movie').src=url;$('sheet').addEventListener('close',()=>URL.revokeObjectURL(url),{once:true})
 $('movieSave').onclick=()=>download(blob,'.mp4')
 let file=new File([blob],'時綴.mp4',{type:blob.type})
 if(navigator.canShare?.({files:[file]})){let b=document.createElement('button');b.textContent='共有';b.className='wide';b.onclick=()=>navigator.share({files:[file]}).catch(()=>{});$('body').append(b)}
 }finally{if(video?.state==='configured')video.close();if(audio?.state==='configured')audio.close();$('sheet').oncancel=null}
}
if(location.protocol==='https:'&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
