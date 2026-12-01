'use strict';
const {internals:{SymMult,SymMultInv,SymMove}}=require('../../vendor/min2phase.cjs');
const {build}=require('./finish-corners.cjs');
function prepare(t,opts={}){
 const corners=build(t,opts.radius??4,opts.tailLimit??7),cpMove=corners.cornerMove;
 const count=64430,sm=t.slice.moves,fm=t.flip.moves,tm=t.twist.moves,ts=t.twist.symmetries;
 const mc=new Uint32Array(count*18),mt=new Uint16Array(2187*18*16);
 const raw=new Uint32Array(count);for(let i=t.classOf.length-1;i>=0;i--)raw[t.classOf[i]>>>4]=i;
 for(let row=0;row<count;row++){const a=raw[row],sl=a>>>11,fl=a&2047;
  for(let m=0;m<18;m++)mc[row*18+m]=t.classOf[(sm[18*sl+m]<<11)|fm[18*fl+m]];}
 for(let tw=0;tw<2187;tw++)for(let m=0;m<18;m++){
  const z=tm[tw*18+m];for(let s=0;s<16;s++)mt[(tw*18+m)*16+s]=ts[z*16+s];}
 const img=new Uint8Array(16*18),compose=Uint8Array.from(SymMult.flat()),inverse=SymMultInv[0];
 for(let s=0;s<16;s++)for(let m=0;m<18;m++)img[18*s+m]=SymMove[inverse[s]][m];
 const unknown=t.depth+1,dist=t.distance;
 const stats={checked:0,cut:0,visits:0};
 function visit(s,row,tw,sym,cp,left,last){
  if(--s.workLeft<0)throw s.workLimitSignal;
  stats.visits++;
  if(left<=corners.radius && !s.isRec){
   // min2phase may replace its final premove by the opposite quarter-turn,
   // which prepends one subgroup half-turn to the residual corner state.
   const q=s.sol-s.length1-1+(s.preMoveLen>0?1:0);
   if(q<=corners.tailLimit){
    const physicalTw=ts[tw*16+inverse[sym]];stats.checked++;
    if(corners.bound(cp,physicalTw,left)>q){stats.cut++;return 1;}
   }
  }
  if((row|tw)===0&&left<5){
   if(!s.allowShorter&&left!==0)return 1;s.depth1-=left;
   const ret=s.initPhase2Pre();s.depth1+=left;return ret;
  }
  const dep=s.depth1-left,rr=18*row,tt=tw*288,si=18*sym,ss=16*sym;
  for(let f=0;f<6;f++){if(f===last||f===last-3)continue;
   for(let m=f*3;m<3*f+3;m++){
    if(s.isRec&&s.move[dep]!==m)continue;
    const mapped=img[si+m],p=mc[rr+mapped],childRow=p>>>4,delta=p&15,childTw=mt[tt+mapped*16+delta];
    const ix=childRow*2187+childTw,bound=unknown-((dist[ix>>>1]>>>((ix&1)<<2))&15);
    if(bound>left)break;if(bound===left)continue;
    s.move[dep]=m;s.valid1=Math.min(s.valid1,dep);
    const r=visit(s,childRow,childTw,compose[ss+delta],cpMove[cp*18+m],left-1,f);
    if(r===0)return 0;if(r===2)break;
   }
  }return 1;
 }
 function phase1FromCubie(c,d){
  const tw=c.getTwst(),f=c.getFlip(),sl=c.getSlice();if(t.h(tw,f,sl)>d)return 1;
  this.phase1Cubie[0].init(c.ca,c.ea);
  const p=t.classOf[(sl<<11)|f],s=p&15;
  return visit(this,p>>>4,ts[tw*16+s],s,c.getCPerm(),d,-1);
 }
 return {phase1FromCubie,phase1Bound:t.h,stats,corners};
}
module.exports={prepare};
