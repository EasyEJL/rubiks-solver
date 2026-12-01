'use strict';

const { makeCornerGate } = require('../../research2/corner-fast.cjs');
const { makeSymmetricBank } = require('../../coset-bank.cjs');

// A stored suffix takes the current phase-one coset directly into the second
// subgroup. Its corner permutation cheaply excludes tails whose phase-two
// corner distance already exceeds the incumbent allowance.
function prepare(tables, options={}) {
  const corners = options.corners || makeCornerGate();
  const length = options.length || 7;
  const bank = options.suffixBank || makeSymmetricBank(tables, length, corners);
  const tm=tables.twist.moves, fm=tables.flip.moves, sm=tables.slice.moves;
  const stats={visits:0,tailHits:0,cornerSurvivors:0,probes:0,shorter:0};
  const suffix=[];
  function visit(search,tw,fl,sl,cp,left,last) {
    if(--search.workLeft<0)throw search.workLimitSignal;
    stats.visits++;
    if((tw|fl|sl)===0&&left<5){
      if(!search.allowShorter&&left!==0)return 1;
      search.depth1-=left;
      const ret=search.initPhase2Pre();search.depth1+=left;return ret;
    }
    const offset=search.depth1-left;
    if(left===length&&!search.isRec){
      let abort=false;
      const nominal=search.length1,depth=search.depth1;
      bank.visit(tw,fl,sl,left,(id,frame,corner,n)=>{
        if(n!==length&&!options.shorter)return false;
        stats.tailHits++;
        if(--search.workLeft<0)throw search.workLimitSignal;
        const room=search.sol-1-(nominal-length+n)+(search.preMoveLen?1:0);
        if(!corners.within(cp*64,corners.encoded[corners.invert[corner]],room))return false;
        stats.cornerSurvivors++;
        bank.decode(id,frame,suffix);
        const face=(suffix[0]/3)|0;
        if(n&&(face===last||face===last-3))return false;
        for(let i=0;i<n;i++)search.move[offset+i]=suffix[i];
        search.valid1=Math.min(search.valid1,offset);
        search.depth1=depth-length+n;search.length1=nominal-length+n;
        if(n<length)stats.shorter++;
        stats.probes++;
        const ret=search.initPhase2Pre();
        search.depth1=depth;search.length1=nominal;
        if(ret===0){abort=true;return true;}
        return false;
      });
      return abort?0:1;
    }
    for(let face=0;face<6;face++){
      if(face===last||face===last-3)continue;
      for(let move=3*face;move<3*face+3;move++){
        if(search.isRec&&move!==search.move[offset])continue;
        const nt=tm[18*tw+move],nf=fm[18*fl+move],ns=sm[18*sl+move],h=tables.h(nt,nf,ns);
        if(h>left)break;if(h===left)continue;
        search.move[offset]=move;search.valid1=Math.min(search.valid1,offset);
        const ret=visit(search,nt,nf,ns,corners.move[18*cp+move],left-1,face);
        if(ret===0)return 0;if(ret===2)break;
      }
    }
    return 1;
  }
  function phase1FromCubie(c,d) {
    const tw=c.getTwst(),f=c.getFlip(),s=c.getSlice();if(tables.h(tw,f,s)>d)return 1;
    this.phase1Cubie[0].init(c.ca,c.ea);
    return visit(this,tw,f,s,c.getCPerm(),d,-1);
  }
  return {phase1FromCubie,phase1Bound:tables.h,stats,bank,corners};
}
module.exports={prepare};

