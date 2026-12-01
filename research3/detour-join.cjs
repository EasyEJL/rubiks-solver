'use strict';

const min = require('../vendor/min2phase.cjs');
const {CubieCube, moveCube} = min.internals;
const {rightAction} = require('../right-action.cjs');
const {solves} = require('../cube-replay.cjs');
const {makeDetourBank} = require('./phase-detours.cjs');
const inverse = m => m + 2 - 2*(m%3);
function multiply(a,b,c) {
  CubieCube.CornMult(a,b,c);
  CubieCube.EdgeMult(a,b,c);
}

// The seven-turn bank already records each word's inverse corner permutation.
// Apply the extra free moves to this small coordinate. Only pairs close enough
// in corner distance need a decoded word and the expensive full cubie search.
function makeDetourJoin(tables, raw, bank, corners) {
  const length = new Uint8Array(raw.used+1), cp = new Uint16Array(raw.used+1);
  const word = [];
  for(let id=1;id<=raw.used;id++) {
    let n=raw.words[id]; word.length=0;
    while(n>1){word.push(n%18);n=Math.floor(n/18);}
    length[id]=word.length;
    let c=0;
    for(let j=word.length-1;j>=0;j--)c=corners.move[c*18+word[j]];
    cp[id]=c;
  }
  function prepare(options) {
    const detour=makeDetourBank(tables,bank,options);
    const radius=options.radius, left=options.left, cap=options.hits??300000;
    return function improve(facelets, incumbent) {
      const search=new min.Search();
      if(search.cc.fromFacelet(facelets)===-1)throw Error('Invalid cube');
      search.initSearch(); search.verbose=search.firstFilter=search.lastFilter=0;
      search.probe=1;search.probeMin=0;search.targetLength=14;
      const C=new CubieCube(), D=new CubieCube(), E=new CubieCube();
      const leftIds=[], ac=[], views=options.views??6;
      let best=incumbent, total=0, probes=0;
      for(let v=0;v<views&&best.length>14;v++){
        search.urfIdx=v;search.phase2Work=1000000;
        const cube=search.urfCubieCube[v],action=rightAction(cube),cpAction=corners.rightAction(cube);
        const end=Math.min(raw.ends[left+1],options.rows??Infinity);
        let hits=0;
        for(let row=1;row<=end&&hits<cap&&best.length>14;row++){
          let count=0,ready=false;
          detour.forEachEndpoint(action.twists[raw.twists[row]], action.flips[raw.flips[row]],
            action.slices[raw.slices[row]], radius, (id,g,c,front)=>{
              if(!ready){
                for(let link=raw.heads[row];link;link=raw.next[link])if(length[link]<=left){
                  leftIds[count]=link;ac[count++]=cpAction[cp[link]]*64;
                }
                ready=true;
              }
              for(let j=front.length-1;j>=0;j--)c=corners.move[c*18+inverse(front[j])];
              const rightBits=corners.encoded[corners.invert[c]];
              let residual=null;
              for(let j=0;j<count;j++){
                if(++hits>cap)return true;
                const link=leftIds[j], l=length[link], room=best.length-1-l-radius;
                if(room<0||!corners.within(ac[j],rightBits,room))continue;
                if(!residual){
                  const B=detour.decode(id,g,front);
                  C.init(cube.ca,cube.ea);let a=C,b=D;
                  for(let z=0;z<B.length;z++){
                    search.move[z]=B[z];
                    multiply(a,moveCube[B[z]],b);[a,b]=[b,a];
                  }
                  residual=E.init(a.ca,a.ea);
                }
                let a=C.init(residual.ca,residual.ea),b=D,n=raw.words[link];
                for(let z=0;z<l;z++){
                  const m=n%18;n=Math.floor(n/18);search.preMoves[z]=m;
                  multiply(moveCube[m],a,b);[a,b]=[b,a];
                }
                probes++; search.depth1=radius;search.preMoveLen=l;search.length1=l+radius;
                search.sol=best.length;search.moveSol=null;
                search.initPhase2(a);
                if(search.moveSol!==null){
                  const candidate=search.moveSol.trim().split(/\s+/);
                  if(candidate.length<best.length&&solves(search.urfCubieCube[0],candidate))best=candidate;
                }
              }
              return hits>=cap||best.length<=14;
            });
        }
        total+=hits;
      }
      return {moves:best,joins:total,probes};
    };
  }
  return {prepare};
}
const defaultPasses = [
  {left:5, radius:8, min:7, max:7, tailLimit:32, hits:350000},
  {left:4, radius:9, min:6, max:9, tailLimit:96, firstLimit:24, hits:300000},
  {left:3, radius:10, min:7, max:10, tailLimit:160, firstLimit:32, hits:300000}
];

function refineSet(cubes,tables,quick,deep) {
  const selected=cubes.filter(c=>c.moves.length>=17).sort((a,b)=>b.moves.length-a.moves.length).slice(0,4);
  if(!selected.length)return;
  const join=makeDetourJoin(tables,quick.raw,deep.scanner.bank,deep.corners);
  const passes=defaultPasses.map(join.prepare);
  for(const c of selected){
    for(const improve of passes){
      c.moves=improve(c.facelets,c.moves).moves;
      if(c.moves.length<=16)break;
    }
  }
}
module.exports={makeDetourJoin,refineSet,defaultPasses};
