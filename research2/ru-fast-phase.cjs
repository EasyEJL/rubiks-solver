'use strict';
// Precompose the symmetry reorientation into each phase-two permutation move.
// Retain the reference move order, all three bounds, and the work decrement.
function prepare(min){
 const t=min.phase2Tables(), count=2768*16;
 const cn=new Uint16Array(count*10),en=new Uint16Array(count*10),ci=new Uint16Array(count),ei=new Uint16Array(count);
 const cm=new Uint8Array(count*24),cproj=new Uint8Array(count*16),ep=new Uint8Array(2768*140);
 const midMove=Uint8Array.from(t.MPermMove),ud=Uint8Array.from(t.ud2std);
 const allowed=Array.from({length:11},(_,last)=>{
  const out=[];for(let m=0;m<10;m++){
   if((t.ckmv2bit[last]>>m)&1){m+=(0x42>>m)&3;continue;}out.push(m);
  }return Uint8Array.from(out);
 });
 for(let p=0;p<count;p++){
  const cls=p>>4,s=p&15;
  ci[p]=t.getPermSymInv(cls,s,true);ei[p]=t.getPermSymInv(cls,s,false);
  for(let m=0;m<10;m++){
   const a=t.CPermMove[cls*10+t.SymMoveUD[s][m]],b=t.EPermMove[cls*10+t.SymMoveUD[s][m]];
   cn[p*10+m]=(a&0xfff0)|t.SymMult[a&15][s];
   en[p*10+m]=(b&0xfff0)|t.SymMult[b&15][s];
  }
  for(let m=0;m<24;m++)cm[p*24+m]=t.getPruningMax(t.MCPermPrunMax,t.MCPermPrun,cls*24+t.MPermConj[16*m+s]);
  for(let e=0;e<16;e++)cproj[p*16+e]=t.CCombPConj[((t.Perm2CombP[cls]&255)<<4)|t.SymMultInv[e][s]];
 }
 for(let i=0;i<ep.length;i++)ep[i]=t.getPruningMax(t.EPermCCombPPrunMax,t.EPermCCombPPrun,i);
 function visit(s,e,c,mid,left,depth,last){
  if(s.phase2Work--<=0)return -1;
  if(s.depth1===0&&depth===1&&((s.firstFilter>>ud[last])&1)!==0)return -1;
  if((e>>4)===0&&(c>>4)===0&&mid===0&&(s.preMoveLen>0||((s.lastFilter>>ud[last])&1)===0))return left;
  if(!left)return -1;
  const cm0=10*c,em0=10*e,mm0=10*mid,valid=allowed[last];
  for(let i=0;i<valid.length;i++){
   const m=valid[i],mx=midMove[mm0+m],cx=cn[cm0+m];
   if(cm[cx*24+mx]>=left)continue;
   const ex=en[em0+m];
   if(ep[(ex>>4)*140+cproj[cx*16+(ex&15)]]>=left)continue;
   const ix=ei[ex],jx=ci[cx];
   if(ep[(ix>>4)*140+cproj[jx*16+(ix&15)]]>=left)continue;
   const r=visit(s,ex,cx,mx,left-1,depth+1,m);
   if(r>=0){s.move[depth]=ud[m];return r;}
  }return -1;
 }
 return function phase2(edge,esym,corn,csym,mid,left,depth,last){
  return visit(this,(edge<<4)|esym,(corn<<4)|csym,mid,left,depth,last);
 };
}
module.exports={prepare};
