'use strict';

const fs = require('node:fs'), path = require('node:path');
const {checkSolution} = require('../dev/bench.cjs');
const min = require('../vendor/min2phase.cjs');
const {CubieCube, moveCube} = min.internals;
const t = require('../phase-database.cjs').initialize(9);
const {makeCornerGate} = require('../corner-gate.cjs');
const bank = require('../coset-bank.cjs').makeSymmetricBank(t, 7, makeCornerGate());
const {extendCoset} = require('../extend-coset.cjs');
const {makeDetourBank} = require('./phase-detours.cjs');
const raw = require('../coset-join.cjs').makeRaw(t, 5);
const rawSlots = new Map();
for (let i=1;i<=raw.nrows;i++) rawSlots.set((raw.twists[i]*2048+raw.flips[i])*495+raw.slices[i],i);
const names = [...'URFDLB'].flatMap(f => [f, f+'2', f+"'"]);
const inv = m => m + 2 - 2 * (m % 3);
const inverse = w => w.slice().reverse().map(inv);
const same = (a,b) => a.length===b.length && a.every((x,i)=>x===b[i]);
const subgroup = m => (m/3|0)%3 === 0 || m%3 === 1;
const legal = word => word.every((m,i) => i===0 || ((m/3|0)!==(word[i-1]/3|0) && (m/3|0)!==(word[i-1]/3|0)-3));
function commute(word) {
  let alternatives = [[]];
  for (let i=0;i<word.length;i++) {
    if (i+1<word.length && (word[i]/3|0)%3===(word[i+1]/3|0)%3) {
      if ((word[i]/3|0)===(word[i+1]/3|0)) throw Error('Non-geodesic adjacent face turns');
      alternatives=alternatives.flatMap(w=>[w.concat(word[i],word[i+1]),w.concat(word[i+1],word[i])]); i++;
    } else for (const w of alternatives) w.push(word[i]);
  }
  return alternatives;
}
function coords(word) {
  let tw=0,fl=0,sl=0;
  for(const m of word){tw=t.twist.moves[tw*18+m];fl=t.flip.moves[fl*18+m];sl=t.slice.moves[sl*18+m];}
  return [tw,fl,sl];
}
const perm=Array.from({length:3},(_,axis)=>moveCube.map(c=>{
  const v=new CubieCube().init(c.ca,c.ea);
  for(let k=0;k<axis;k++)v.URFConjugate();
  return moveCube.findIndex(s=>s.isEqual(v));
}));
const rankMemo=new Map(),extMemo=new Map();
const detourMemo=new Map(),detours=new Map();
function detourRank(word, depth) {
  if (word.length<8 ||word.length>10||depth<word.length-3) return 0;
  const key=word.join(',');
  if(detourMemo.has(key))return detourMemo.get(key);
  let rank=0,n=0;const id=word.length*19+depth;
  if(!detours.has(id))detours.set(id,makeDetourBank(t,bank,{radius:word.length,min:depth,max:depth,tailLimit:Infinity}));
  detours.get(id).lookup(...coords(inverse(word)),word.length,w=>{
    ++n;if(same(w,word)){rank=n;return true;}return false;
  });
  detourMemo.set(key,rank);return rank;
}
function wordRank(word) {
  const cacheKey=word.join(',');
  if(rankMemo.has(cacheKey))return rankMemo.get(cacheKey);
  const c=coords(inverse(word));let k=0,rank=0;
  bank.lookup(...c,word.length,ans=>{k++;if(same(ans,word)){rank=k;return true;}return false;});
  rankMemo.set(cacheKey,rank);return rank;
}
function extendedRank(B,radius) {
  const key=radius+'#'+B.join(',');if(extMemo.has(key))return extMemo.get(key);
  const co=coords(inverse(B));
  let k=0,rank=0;
  extendCoset(t,bank,radius,Infinity,radius===9?9:0).lookup(...co,radius,w=>{
    k++;if(same(w,B)){rank=k;return true;}return false;
  });extMemo.set(key,rank);return rank;
}
const source=process.argv[2], stages=process.argv[3];
const pass=(stage,name)=>stage?.some(s=>s.stage===name);
const result=[];
for(const item of JSON.parse(fs.readFileSync(source))) {
  const stageFile=stages&&path.join(stages,item.set+'.json');
  const stage=stageFile&&fs.existsSync(stageFile)?JSON.parse(fs.readFileSync(stageFile))[item.i].stages:null;
  const opts=[];
  for(const [wordId,tokens] of item.words.entries()) {
    const verdict=checkSolution(item.cube,item.par,Buffer.from(tokens.join(' ')));
    if(!verdict.solved||verdict.length!==item.optimal)throw Error('Incorrect optimal witness');
    const physical=tokens.map(x=>names.indexOf(x));
    for(let axis=0;axis<3;axis++)for(let direction=0;direction<2;direction++){
      const view=axis+3*direction,ss=(direction?inverse(physical):physical).map(m=>perm[axis][m]);
      for(const word of commute(ss))for(let lo=0;lo<=word.length;lo++) {
        if(lo>0&&subgroup(word[lo-1]))continue;
        let hi=lo;while(hi<word.length&&subgroup(word[hi]))hi++;
        const B=word.slice(0,lo),A=word.slice(hi),h=A.length,k=B.length,center=hi-lo;
        if(Math.min(h,k)>9||Math.max(h,k)>12)continue;
        const lco=coords(A),rco=coords(inverse(B)),dl=t.h(...lco),dr=t.h(...rco);
        const lowRow=rawSlots.get((lco[0]*2048+lco[1])*495+lco[2])??0;
        const leftRaw=h<=5&&legal(A),bankL=h<=7?wordRank(inverse(A)):0,bankR=k<=7?wordRank(B):0;
        const quickR=k<=8?extendedRank(B,8):0,nineR=k===9?extendedRank(B,9):0;
        const q=stage?.find(s=>s.stage==='quick')?.limits.rightDepth;
        const quick=leftRaw&&k<=(q??8)&&((k<=7&&bankR>0)||(dr===8&&quickR>0&&quickR<=6));
        const deep=view<3&&h<=7&&k<=7&&h<=dl+1&&k<=dr+1&&bankL&&bankR;
        const nine=leftRaw&&dr===9&&nineR>0&&nineR<=4;
        const perimeter=h===6&&k===8&&dl===6&&dr===8&&bankL&&quickR>0&&quickR<=8;
        const detour=leftRaw?detourRank(B,dr):0;
        opts.push({wordId,view,left:h,right:k,center,dl,dr,lowRow,leftRaw,bankL,bankR,quickR,nineR,detour,quick:!!quick,deep:!!deep,nine:!!nine,perimeter:!!perimeter});
      }
    }
  }
  const flags=name=>opts.some(x=>x[name]);
  const categories=['quick','deep','nine','perimeter'];
  const actual={};for(const name of categories)actual[name]={any:flags(name),selected:stage?
    (name==='deep'?pass(stage,'balanced7'):name==='nine'?stage.some(s=>s.stage==='quick'&&s.limits.rightDepth===9):pass(stage,name)):null};
  const sorted=opts.filter(x=>x.center>0).sort((a,b)=>Math.max(a.left,a.right)-Math.max(b.left,b.right)||b.center-a.center);
  const near=sorted[0];
  console.log(item.index,item.words.length,near.left+'/'+near.right+'/'+near.center,'h='+near.dl+'/'+near.dr,categories.map(name=>[name,actual[name].any,actual[name].selected]).join(' '));
  result.push({index:item.index,paths:item.words.length,actual,near,alternatives:opts});
}
if(process.argv[4])fs.writeFileSync(process.argv[4],JSON.stringify(result));
