'use strict';

// Target one HTM depth. At each position either end of an optimal word may be
// consumed. A tight subgroup distance forbids subgroup moves at the *opposite*
// end, so choose the direction with fewer permitted turns (Rokicki's nxopt).
const {internals:{CubieCube,moveCube}}=require('../vendor/min2phase.cjs');
const {solves}=require('../cube-replay.cjs');
const names=Array.from({length:18},(_,m)=>'URFDLB'[(m/3)|0]+['','2',"'"][m%3]);
const inv=m=>(m/3|0)*3+2-(m%3);
const ALL=(1<<18)-1;

function projectionTables(){
    const a=new CubieCube();
    const ax=Array.from({length:3},()=>({cs:new Uint16Array(8*64),es:new Uint32Array(12*32),
        cp:new Uint16Array(4*4096),ep:new Uint32Array(6*1024)}));
    const rank=new Uint16Array(4096);
    for(let sl=0;sl<495;++sl) {
        a.setSlice(sl);let mask=0;
        for(let k=0;k<12;++k)if((a.ea[k]&12)===8)mask|=1<<k;
        rank[mask]=sl;
    }
    for(const c of [true,false]) {
        const n=c?8:12,mod=c?3:2,field=c?'ca':'ea';
        const to=CubieCube.urf1[field].map(x=>x&15);
        for(let p=0;p<n;++p)for(let id=0;id<n;++id)for(let ori=0;ori<mod;++ori) {
            const v=id|(ori<<4);
            a[field][p]=v;
            let s=p;
            for(const t of ax){
                const q=a[field][s]&15,o=a[field][s]>>4;
                if(c) t.cs[p*64+v]=q===7?0:((3-o)%3)*3**(6-q);
                else t.es[p*32+v]=(q===11?0:o<<(10-q)) | (s>=8?1<<(11+q):0);
                a.URFConjugate();s=to.indexOf(s);
            }
        }
    }
    for(const t of ax) {
        for(let i=0;i<4;++i)for(let x=0;x<4096;++x)
            t.cp[i*4096+x]=t.cs[i*128+(x&63)]+t.cs[i*128+64+(x>>6)];
        for(let i=0;i<6;++i)for(let x=0;x<1024;++x)
            t.ep[i*1024+x]=t.es[i*64+(x&31)] | t.es[i*64+32+(x>>5)];
    }
    return {ax,rank};
}

function createEngine(tables){
    const {h,axisMove}=tables;
    const tm=tables.twist.moves,fm=tables.flip.moves,sm=tables.slice.moves;
    const {ax,rank}=projectionTables();
    const tightMask=new Uint32Array(8);
    for(let flags=0;flags<8;++flags){
        let mask=ALL;
        for(let m=0;m<18;++m)for(let d=0;d<3;++d){
            const rm=axisMove[d*18+m],f=(rm/3)|0;
            if((flags&(1<<d)) && (f===0||f===3||rm%3===1))mask &= ~(1<<m);
        }
        tightMask[flags]=mask;
    }
    const valid=[new Uint32Array(7),new Uint32Array(7)];
    for(let side=0;side<2;++side)for(let last=0;last<7;++last){
        let m=ALL;
        if(last<6) {
            m &= ~(7<<(3*last));
            const commuting=side===1?last+3:last-3;
            if(commuting>=0&&commuting<6)m&=~(7<<(3*commuting));
        }
        valid[side][last]=m;
    }
    const bitCounts=new Uint8Array(ALL+1);
    for(let i=1;i<=ALL;++i)bitCounts[i]=bitCounts[i>>1]+(i&1);
    const states=Array.from({length:22},()=>new CubieCube());
    const dual=Array.from({length:22},()=>new CubieCube());
    const coordinates=Array.from({length:22},()=>new Uint16Array(9));
    const reversed=Array.from({length:22},()=>new Uint16Array(9));
    const path=new Uint8Array(22);
    const ckeys=new Uint16Array(4), ekeys=new Uint16Array(6);
    let nodes=0, switches=0, rejected=0, goal=0, answer=null, budget=0, allowSwitch=true, preferReverse=false;
    function inverseCoordinates(c, out, left){
        const ca=c.ca,ea=c.ea;
        ckeys[0]=ca[0]+(ca[1]<<6);ckeys[1]=4096+ca[2]+(ca[3]<<6);
        ckeys[2]=8192+ca[4]+(ca[5]<<6);ckeys[3]=12288+ca[6]+(ca[7]<<6);
        ekeys[0]=ea[0]+(ea[1]<<5);ekeys[1]=1024+ea[2]+(ea[3]<<5);
        ekeys[2]=2048+ea[4]+(ea[5]<<5);ekeys[3]=3072+ea[6]+(ea[7]<<5);
        ekeys[4]=4096+ea[8]+(ea[9]<<5);ekeys[5]=5120+ea[10]+(ea[11]<<5);
        let flags=0;
        for(let i=0;i<3;++i){
            const tc=ax[i].cp,te=ax[i].ep;
            const tw=tc[ckeys[0]]+tc[ckeys[1]]+tc[ckeys[2]]+tc[ckeys[3]];
            const e=te[ekeys[0]]|te[ekeys[1]]|te[ekeys[2]]|te[ekeys[3]]|te[ekeys[4]]|te[ekeys[5]];
            const fl=e&2047,sl=rank[e>>>11];
            const depth=h(tw,fl,sl);
            if(depth>left)return -1;
            if(depth===left)flags |= 1<<i;
            out[i*3]=tw;out[3*i+1]=fl;out[3*i+2]=sl;
        }
        return flags;
    }
    function isSolved(c) {
        for(let i=0;i<8;++i)if(c.ca[i]!==i)return false;
        for(let i=0;i<12;++i)if(c.ea[i]!==i)return false;
        return true;
    }
    function walk(ply,left,side,lastNorm,lastInv,normFlags){
        const base=states[ply];
        if(left===0){
            if(!isSolved(base))return false;
            const normal=[], inverse=[];
            for(let i=0;i<ply;++i){const m=path[i];if(m<18)normal.push(m);else inverse.push(inv(m-18));}
            answer=normal.concat(inverse.reverse()).map(m=>names[m]);
            return true;
        }
        if(nodes>=budget)return true;
        ++nodes;
        const ids=coordinates[ply],rev=reversed[ply];
        const activeLast=side===0?lastNorm:lastInv, otherLast=side===0?lastInv:lastNorm;
        let moves=valid[side][activeLast], pick=side, cube=base, c=ids;
        if(left<=tables.depth+1){
            const reverseFlags=inverseCoordinates(base,rev,left);
            if(reverseFlags<0){++rejected;return false;}
            moves &= tightMask[reverseFlags];
            const reverseMoves=valid[1-side][otherLast]&tightMask[normFlags];
            if(!moves||!reverseMoves){++rejected;return false;}
            if(allowSwitch && bitCounts[reverseMoves]<bitCounts[moves]){
                moves=reverseMoves;pick=1-side;c=rev;cube=dual[ply].invFrom(base);++switches;
            }
        }
        const remaining=left-1, child=coordinates[ply+1];
        while(moves){
            const bit=moves&-moves,m=31-Math.clz32(bit),face=(m/3)|0;
            moves^=bit;
            let flags=0,ok=true;
            for(let d=0;d<3;++d) {
                const s=d*3,rm=axisMove[d*18+m];
                const t=tm[c[s]*18+rm],f=fm[c[s+1]*18+rm],sl=sm[c[s+2]*18+rm];
                const v=remaining<=tables.depth+1?h(t,f,sl):0;
                if(v>remaining){
                    if(v>left)moves &= ~(7<<(3*face));
                    ok=false;break;
                }
                if(v===remaining)flags|=1<<d;
                child[s]=t;child[s+1]=f;child[s+2]=sl;
            }
            if(!ok||(remaining&&flags===7))continue;
            const next=states[ply+1],mv=moveCube[m];
            CubieCube.CornMult(cube,mv,next);CubieCube.EdgeMult(cube,mv,next);
            path[ply]=m+18*pick;
            if(walk(ply+1,remaining,pick,pick===0?face:lastNorm,pick===1?face:lastInv,flags))return true;
        }
        return false;
    }
    function target(facelets,incumbent, depth, maxNodes, options={}){
        if(depth<0||depth>=incumbent.length)return {moves:incumbent,nodes:0,switches:0};
        states[0].fromFacelet(facelets);const original=new CubieCube().init(states[0].ca,states[0].ea);
        preferReverse=!!options.reverse;
        if(preferReverse)states[0].invFrom(original);
        const x=new CubieCube().init(states[0].ca,states[0].ea),rc=coordinates[0];
        let flags=0;
        for(let i=0;i<3;++i){
            rc[3*i]=x.getTwst();rc[3*i+1]=x.getFlip();rc[3*i+2]=x.getSlice();x.URFConjugate();
            const b=h(rc[3*i],rc[3*i+1],rc[3*i+2]);
            if(b>depth)return {moves:incumbent,nodes:0,switches:0};
            if(b===depth)flags|=1<<i;
        }
        nodes=0;switches=0;rejected=0;answer=null;goal=depth;budget=maxNodes;allowSwitch=options.switch!==false;
        walk(0,goal,preferReverse?1:0,6,6,flags);
        if(answer&&!solves(original,answer))throw Error('Reconstructed dual solution is invalid');
        return {moves:answer||incumbent,found:!!answer,nodes,switches,rejected};
    }
    return {target};
}
module.exports={createEngine};
