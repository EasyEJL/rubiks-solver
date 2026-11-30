'use strict';
const min=require('../vendor/min2phase.cjs'),{CubieCube,moveCube}=min.internals;
const {make,names}=require('./policy-search.cjs');
function build(t,p,opt){
 const {rank}=make(t,p,opt),phys=require('./policy-omit.cjs').build(opt.shapes||'star,pair,opstar,oppair');
 const {width=2,take=40,nodes=2000,numOmit=2,splits=[10,11,12,13],primary=0,filter=17,kind='phase',pdbRank=1}=opt;
 const fm=t.flip.moves,tm=t.twist.moves,sm=t.slice.moves;
 function refine(facelets,inc){
  if(inc.length<=filter)return inc;
  const search=new min.Search();search.cc.fromFacelet(facelets);search.initSearch();
  search.firstFilter=search.lastFilter=search.verbose=0;search.preMoveLen=0;search.probeMax=Infinity;search.probeMin=0;
  let best=inc;
  const stack=Array.from({length:width+1},()=>new CubieCube());
  for(let view=0;view<6;view++){
   if(kind==='exact'&&view%3)continue;
   const root=search.urfCubieCube[view],pr=phys(root),omits=[0,1,2,3,4,5].sort((a,b)=>pr[b]-pr[a]);
   for(const omit of omits.slice(0,numOmit)){
    const moves=Array.from({length:7},(_,last)=>Array.from({length:18},(_,m)=>m).filter(m=>(m/3|0)!==omit&&(m/3|0)!==last&&(last===6||(m/3|0)!==last-3)));
    const top=[];
    stack[0].init(root.ca,root.ea);
    function gen(i,last,code){
     const c=stack[i];
     if(i===width){
      const tw=c.getTwst(),fl=c.getFlip(),sl=c.getSlice(),h=t.h(tw,fl,sl),root=new CubieCube().init(c.ca,c.ea),coords=[];
      for(let a=0;a<3;a++){coords.push(root.getTwst(),root.getFlip(),root.getSlice());if(a<2)root.URFConjugate();}
      top.push({code,s:pdbRank?rank(c,width)-h*primary:0,tw,fl,sl,h,last,coords});return;
     }
     for(const m of moves[last]){CubieCube.CornMult(c,moveCube[m],stack[i+1]);CubieCube.EdgeMult(c,moveCube[m],stack[i+1]);gen(i+1,m/3|0,code*18+m);}
    }
    gen(0,6,0);top.sort((a,b)=>b.s-a.s);search.urfIdx=view;
    for(const k of kind==='exact'?[Math.max(14,best.length-2),best.length-1]:splits){
     if(k>=best.length)continue;
     search.depth1=search.length1=k;search.sol=best.length;search.probe=0;search.moveSol=null;
     let prefixCount=0;
     for(const e of top){
      if(e.h>k-width)continue;
      if(++prefixCount>take)break;
      let code=e.code;for(let j=width-1;j>=0;j--){search.move[j]=code%18;code=Math.floor(code/18);}
      search.phase1Cubie[0].init(root.ca,root.ea);search.valid1=0;let budget=nodes;
      function visit(a,b,c,depth,last,t1,f1,s1,t2,f2,s2){
       if(--budget<0)return true;
       if(kind==='exact'&&depth===0){
        const u=new CubieCube(),v=new CubieCube();let x=u.init(root.ca,root.ea),y=v;
        for(let i=0;i<k;i++){const m=moveCube[search.move[i]];CubieCube.CornMult(x,m,y);CubieCube.EdgeMult(x,m,y);[x,y]=[y,x];}
        if(x.ca.every((z,i)=>z===i)&&x.ea.every((z,i)=>z===i)){
         const path=search.move.slice(0,k);const ret=view?path.reverse().map(z=>names[(z/3|0)*3+2-z%3]):path.map(z=>names[z]);best=ret;return true;
        }
        return false;
       }
       if(kind==='phase'&&(a|b|c)===0&&depth<5){if(depth===0)search.initPhase2Pre();return search.moveSol!==null;}
       const at=k-depth,rem=depth-1;
       for(const m of moves[last]){
        const x=tm[a*18+m],y=fm[b*18+m],z=sm[c*18+m];if(t.h(x,y,z)>rem)continue;
        let ut=0,uf=0,us=0,vt=0,vf=0,vs=0;
        if(kind==='exact'){
         const m1=t.axisMove[18+m],m2=t.axisMove[36+m];ut=tm[t1*18+m1];uf=fm[f1*18+m1];us=sm[s1*18+m1];if(t.h(ut,uf,us)>rem)continue;
         vt=tm[t2*18+m2];vf=fm[f2*18+m2];vs=sm[s2*18+m2];if(t.h(vt,vf,vs)>rem)continue;
        }
        search.move[at]=m;search.valid1=Math.min(search.valid1,at);
        if(visit(x,y,z,rem,m/3|0,ut,uf,us,vt,vf,vs))return true;
       }
       return false;
      }
      visit(e.tw,e.fl,e.sl,k-width,e.last,...e.coords.slice(3));
      if(kind==='exact'&&best.length===k)break;
      if(search.moveSol!==null){const word=search.moveSol.trim().split(/\s+/);if(word.length<best.length)best=word;search.moveSol=null;search.sol=best.length;}
      if(best.length<=filter)return best;
     }
    }
   }
  }
  return best;
 }
 return {refine};
}
module.exports={build};
