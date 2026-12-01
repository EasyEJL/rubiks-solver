'use strict';
// Keep all phase-one coordinates in the representative flip/slice frame.
// The frame rotates the candidate move and its accumulated symmetry carries
// subsequent physical moves back into the same coordinates.
const {internals:{SymMult,SymMultInv,SymMove}}=require('../vendor/min2phase.cjs');
function prepare(t){
 const count=64430,sm=t.slice.moves,fm=t.flip.moves,tm=t.twist.moves,ts=t.twist.symmetries;
 const mc=new Uint32Array(count*18),mt=new Uint16Array(2187*18*16);
 const raw=new Uint32Array(count);for(let i=t.classOf.length-1;i>=0;i--)raw[t.classOf[i]>>>4]=i;
 for(let row=0;row<count;row++){
  const a=raw[row],sl=a>>>11,fl=a&2047;
  for(let m=0;m<18;m++)mc[18*row+m]=t.classOf[(sm[18*sl+m]<<11)|fm[18*fl+m]];
 }
 for(let tw=0;tw<2187;tw++)for(let m=0;m<18;m++){
  const k=tm[18*tw+m];for(let s=0;s<16;s++)mt[(tw*18+m)*16+s]=ts[k*16+s];
 }
 const img=new Uint8Array(16*18),compose=Uint8Array.from(SymMult.flat());
 for(let s=0;s<16;s++)for(let m=0;m<18;m++)img[18*s+m]=SymMove[SymMultInv[0][s]][m];
 const unknown=t.depth+1,dist=t.distance;
 function visit(s,row,tw,sym,left,last){
  if(--s.workLeft<0)throw s.workLimitSignal;
  if((row|tw)===0&&left<5){
   if(!s.allowShorter&&left!==0)return 1;s.depth1-=left;
   const ret=s.initPhase2Pre();s.depth1+=left;return ret;
  }
  const dep=s.depth1-left,rr=18*row,tt=tw*288,si=18*sym,ss=16*sym;
  for(let f=0;f<6;f++){
   if(f===last||f===last-3)continue;
   for(let m=f*3;m<3*f+3;m++){
    if(s.isRec&&s.move[dep]!==m)continue;
    const mapped=img[si+m],p=mc[rr+mapped],childRow=p>>>4,delta=p&15,childTw=mt[tt+mapped*16+delta];
    const ix=childRow*2187+childTw,bound=unknown-((dist[ix>>>1]>>>((ix&1)<<2))&15);
    if(bound>left)break;if(bound===left)continue;
    s.move[dep]=m;s.valid1=Math.min(s.valid1,dep);
    const r=visit(s,childRow,childTw,compose[ss+delta],left-1,f);
    if(r===0)return 0;if(r===2)break;
   }
  }return 1;
 }
 function visitPhase1(s,tw,f,sl,depth,last){
  const p=t.classOf[(sl<<11)|f],sym=p&15;return visit(s,p>>>4,ts[tw*16+sym],sym,depth,last);
 }
 return {visitPhase1,phase1Bound:t.h,phase1FromCubie(c,d){
  const tw=c.getTwst(),f=c.getFlip(),sl=c.getSlice();if(t.h(tw,f,sl)>d)return 1;
  this.phase1Cubie[0].init(c.ca,c.ea);return visitPhase1(this,tw,f,sl,d,-1);
 }};
}
module.exports={prepare};
