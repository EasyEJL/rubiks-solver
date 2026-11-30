'use strict';
const min=require('../vendor/min2phase.cjs'),{CubieCube,moveCube,SymMove}=min.internals;
const {names,inv}=require('./policy-search.cjs'),{createChecker}=require('../coset-join.cjs'),{rightAction}=require('../right-action.cjs');
function raw(t,omit,depth=6){
 const count=1<<20,keys=new Uint32Array(count),slots=new Uint32Array(count),heads=new Uint32Array(count);
 const tw=new Uint16Array(count),fl=new Uint16Array(count),sl=new Uint16Array(count),word=new Uint32Array(2200000),next=new Uint32Array(word.length);
 const tm=t.twist.moves,fm=t.flip.moves,sm=t.slice.moves;let used=0,rows=0;
 const moves=Array.from({length:7},(_,last)=>Array.from({length:18},(_,m)=>m).filter(m=>(m/3|0)!==omit&&(last===6?!(m<3||m>=9&&m<12||m%3===1):(m/3|0)!==last&&(m/3|0)!==last-3)));
 function dfs(a,b,c,code,last,d){
  if(d){for(const m of moves[last])dfs(tm[a*18+m],fm[b*18+m],sm[c*18+m],18*code+m,m/3|0,d-1);return;}
  const key=(a*2048+b)*495+c+1;let i=Math.imul(key^(key>>>16),0x85ebca6b)>>>12;
  while(keys[i]&&keys[i]!==key)i=(i+1)&(count-1);
  let row=slots[i];if(!keys[i]){keys[i]=key;row=slots[i]=++rows;tw[row]=a;fl[row]=b;sl[row]=c;}
  if(++used>=word.length||rows+1>=count)throw Error('raw missing bank capacity');
  word[used]=code;next[used]=heads[row];heads[row]=used;
 }
 dfs(0,0,0,1,6,depth);
 return {heads,tw,fl,sl,word,next,rows,used};
}
function build(t,p,opt){
 const {numOmit=1,rd=8,tails=8,minr=7,cap=300000,filter=17,restrictRight=true,shape='star,pair,opstar,oppair',views=6}=opt;
 const phys=require('./policy-omit.cjs').build(shape),bank=require('../coset-bank.cjs').makeSymmetricBank(t,7);
 const right=rd===7?bank:require('../extend-coset.cjs').extendCoset(t,bank,rd,tails,minr);
 const banks=[raw(t,3),raw(t,1)];const cmap=[];
 for(let src=0;src<6;src++){
  const target=src%3===0?3:1;
  let g=0;while((SymMove[g][3*target]/3|0)!==src)g++;
  cmap[src]={target,g,bank:banks[Number(target===1)]};
 }
 function refine(facelets,inc){
  if(inc.length<=filter)return inc;
  let best=inc;
  const s0=new min.Search();s0.cc.fromFacelet(facelets);s0.initSearch();
  for(let view=0;view<views;view++){
   const root=s0.urfCubieCube[view],order=[0,1,2,3,4,5],r=phys(root,17);order.sort((a,b)=>r[b]-r[a]);
   for(const omit of order.slice(0,numOmit)){
    const {target,g,bank:left}=cmap[omit],s=new min.Search();
    CubieCube.CornConjugate(root,g,s.cc);CubieCube.EdgeConjugate(root,g,s.cc);s.initSearch();s.urfIdx=0;s.phase2Work=1000000;
    const c=s.urfCubieCube[0],act=rightAction(c),max={length:best.length},checker=createChecker(s,c,max,cap);
    const word=[];let row,cached=-1;
    function match(B){
     if(restrictRight&&B.some(m=>(m/3|0)===target))return false;
     if(cached!==row){
      cached=row;checker.begin();
      for(let link=left.heads[row];link;link=left.next[link]){
       let n=left.word[link];word.length=0;
       while(n>1){word.push(n%18);n=Math.floor(n/18);}
       checker.addLeft(word.reverse());
      }
     }
     return checker.checkRight(B);
    }
    for(row=1;row<=left.rows&&checker.joins<cap&&checker.best.length>filter;row++){
     const a=act.twists[left.tw[row]],b=act.flips[left.fl[row]],d=act.slices[left.sl[row]];
     if(rd===7&&t.h(a,b,d)<minr)continue;
     right.lookup(a,b,d,rd,match);
    }
    if(checker.best!==max){
     const back=Array.from(t.axisMove.subarray(view%3*18,view%3*18+18));
     let out=checker.best.map(m=>back.indexOf(SymMove[g][names.indexOf(m)]));
     if(view>=3)out=out.reverse().map(inv);
     best=out.map(m=>names[m]);
     if(best.length<=filter)return best;
    }
   }
  }
  return best;
 }
 return {refine,rows:banks.map(b=>[b.rows,b.used])};
}
module.exports={build,raw};
