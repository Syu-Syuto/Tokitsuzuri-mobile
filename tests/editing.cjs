// node tests/editing.cjs
const vm=require('node:vm')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const context=vm.createContext({S:{bpm:120,start:0,anchor:0,slides:[{d:2},{d:2}],fadeBeats:1,fade:'スライド'}})
for(const f of ['mix.js','pose.js']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),context)
}
const {mixPlan,songRow,beatAt,halfTransition,paintTimeline,S}=context
S.songRows=[{...songRow(2),cross:.3},{...songRow(2),start:.2,rate:90}]
assert.equal(mixPlan(S.songRows).frames,168000)
assert.equal(beatAt(1.699).bpm,120)
assert.equal(beatAt(1.7).bpm,90)
assert.equal(beatAt(2).offset,1.5)
assert.throws(()=>mixPlan([{...songRow(1),cross:1},songRow(3)]))
assert.throws(()=>mixPlan([{...songRow(2),start:2}]))
assert.equal(halfTransition(0,0),0)
assert.equal(halfTransition(1,2),1/3)
context.at=i=>i*2
context.clamp=(x,l,h)=>Math.min(h,Math.max(l,x))
const drawn=[]
context.paintPhoto=(g,w,h,s,p,assets,a,x)=>drawn.push([S.slides.indexOf(s),a,x])
paintTimeline(null,100,100,1,0,[])
assert.deepEqual(drawn,[[0,1,-50],[1,1,50]])
drawn.length=0
S.fade='クロスフェード'
paintTimeline(null,100,100,1,0,[])
assert.equal(drawn[1][1],.5)
S.fade='カット'
assert.equal(halfTransition(1,2),0)
console.log('編集設定のテスト完了')
