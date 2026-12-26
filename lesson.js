'use strict'
const fmtTime=x=>Math.floor(x/60)+':'+String(Math.floor(x%60)).padStart(2,'0')
function updatePosition(){
 const length=duration()
 $('time').textContent=length>=60?fmtTime(t)+' / '+fmtTime(length):t.toFixed(1)+' / '+length.toFixed(1)+'s'
 const position=(idx+1)+' / '+S.slides.length+' コマ ▾'
 if($('jump').textContent!==position)$('jump').textContent=position
 const zoomLabel='波形 '+round(zoom)+'倍　全体表示'
 if($('fitwave').textContent!==zoomLabel)$('fitwave').textContent=zoomLabel
}
$('fitwave').onclick=()=>{zoom=1;frame()}
$('jump').onclick=()=>{
 stop()
 modal('<h2>コマ番号で移動</h2><form id="jumpForm"><label>番号<input type="number" inputmode="numeric" id="number" required min="1" max="'+S.slides.length+'"></label><button class="primary wide">移動する</button></form>')
 $('number').value=idx+1;$('number').select()
 $('jumpForm').onsubmit=e=>{e.preventDefault();seek(at(Number($('number').value)-1));$('sheet').close()}
}
const steps=[
 ['写真を並べる','見本の3コマを用意しました。下の写真を選んで、上のプレビューが変わるのを確かめてみましょう。','写真'],
 ['切り替えを決める','「タップ編集を始める」を押し、鳥の姿を変えたい瞬間に「ここで次の写真へ」を押します。残りのコマは均等に並びます。','切替時間'],
 ['音楽を選ぶ','今回は音なしでも進めます。自分の曲を使うなら「楽曲を選ぶ」から。配置を変えたくない場合は、均等に並べ直す確認でキャンセルしてください。','音楽'],
 ['写真を動かす','「動き」でズームインを選び、再生ボタンで確認します。写真の位置はプレビュー上で指で動かせます。','動き・色'],
 ['字幕を入れる','「＋ 字幕」で好きな言葉を入れます。字幕は再生位置から始まります。','文字'],
 ['作品を残す','編集を続けるときは「作品保存」、動画を共有するときは「MP4出力」。練習は自動保存されません。終了後もそのまま編集できます。','写真']
]
let lesson=-1,practice=false
function endLesson(){lesson=-1;practice=false;$('lesson').hidden=true}
function teach(n){
 stop()
 if(n===steps.length){
  const demo=practice;endLesson();if(demo)changed();msg(demo?'練習完了。ホームへ戻ると、この作品が端末に保存されます。':'案内を終了しました。');return
 }
 lesson=n
 let [heading,copy,tabName]=steps[n]
 if(practice&&duration())seek(0)
 Array.from($('tabs').children).find(b=>b.textContent===tabName)?.click()
 const box=$('lesson');box.hidden=false
 if(!practice&&n===0)copy='写真を追加し、下の写真を選ぶとプレビューが変わります。'
 if(!practice&&n===5)copy='「作品保存」は再編集用の .tktz ファイル、「MP4出力」は共有用の動画です。'
 box.innerHTML='<div><b>'+(n+1)+' / '+steps.length+'　'+heading+'</b><button id="exitLesson">案内を閉じる</button></div><p>'+copy+'</p><div><button id="prior">前へ</button><button id="advance">'+(n===steps.length-1?(practice?'練習を終える':'完了'):'次へ')+'</button></div>'
 $('exitLesson').onclick=()=>{const demo=practice;endLesson();if(demo)changed();msg('案内を閉じました。編集は続けられます。')}
 $('advance').onclick=()=>teach(n+1);$('prior').disabled=!n;$('prior').onclick=()=>teach(n-1)
 window.scrollTo(0,0)
}
$('tutorial').onclick=()=>run(async()=>{
 reset();practice=true;$('name').value='練習　海を飛ぶ鳥'
 try{
  for(let svg of document.querySelectorAll('.film svg')){
   const file=new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'})
   const image=new Image(),url=URL.createObjectURL(file)
   let png
   try{
    image.src=url;await image.decode()
    const c=document.createElement('canvas');c.width=928;c.height=1184
    c.getContext('2d').drawImage(image,0,0,c.width,c.height)
    png=await new Promise(resolve=>c.toBlob(resolve));disposeCanvas(c)
   }finally{URL.revokeObjectURL(url)}
   const id=await append(new File([png],'海辺'+(files.length+1)+'.png',{type:'image/png'}))
   S.slides.push(slide(id))
  }
  S.ratio='3:4';show();teach(0);msg('練習中　自動保存はお休みです')
 }catch(e){reset();throw e}
})
const backHome=$('back').onclick
$('back').onclick=()=>{
 if(practice){
  if(!confirm('練習を終了しますか？ 未保存の練習内容は破棄されます。'))return
  endLesson();dirty=false
 }
 return backHome()
}
const oldHelp=$('help').onclick
$('help').onclick=()=>{
 oldHelp()
 const btn=document.createElement('button')
 btn.className='primary wide'
 btn.textContent=$('editor').hidden?'見本で練習する':'この作品で操作ガイドを見る'
 btn.onclick=()=>{
  $('sheet').close()
  if($('editor').hidden)$('tutorial').click()
  else teach(Math.max(0,lesson))
 }
 $('body').prepend(btn)
}
