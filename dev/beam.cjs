'use strict';

const {internals:{CubieCube,moveCube}} = require('../vendor/min2phase.cjs');
const exact = require('../exact.cjs');
const names = Array.from({length:18},(_,m)=>'URFDLB'[(m/3)|0]+['','2',"'"][m%3]);
let features;

function buildFeatures() {
    if (features) return features;
    const table = exact.initialize();
    const edgePatterns = require('./four-edges.cjs').initialize();
    const axes = Array.from({length:3},()=>({
        corners: new Uint32Array(8*64), forward: new Uint32Array(12*32), inverse: new Uint32Array(12*32)
    }));
    const rank = new Uint16Array(4096);
    const a = new CubieCube();
    for (let s = 0; s < 495; ++s) {
        a.setSlice(s);
        let mask = 0;
        for (let i = 0; i < 12; ++i) if ((a.ea[i]&12) === 8) mask |= 1<<i;
        rank[mask] = s;
    }
    // Each sticker contribution transforms independently under a cube rotation.
    // Pack normal and inverse corner twists into low/high halves of one word.
    for (const corners of [true,false]) {
        const size = corners ? 8 : 12, mod = corners ? 3 : 2;
        const field = corners ? 'ca' : 'ea';
        const rotation = CubieCube.urf1[field].map(x=>x&15);
        for (let p = 0; p < size; ++p) for (let id = 0; id < size; ++id) for (let ori = 0; ori < mod; ++ori) {
            const v = id | (ori<<4);
            a[field][p] = v;
            let slot = p;
            for (const ax of axes) {
                const piece = a[field][slot]&15, o = a[field][slot]>>4;
                if (corners) {
                    const f = slot === 7 ? 0 : o * 3**(6-slot);
                    const i = piece === 7 ? 0 : ((3-o)%3)*3**(6-piece);
                    ax.corners[p*64+v] = f | (i<<12);
                } else {
                    const f = slot === 11 ? 0 : o << (10-slot);
                    const i = piece === 11 ? 0 : o << (10-piece);
                    ax.forward[p*32+v] = f | (piece >= 8 ? 1 << (11+slot) : 0);
                    ax.inverse[p*32+v] = i | (slot >= 8 ? 1 << (11+piece) : 0);
                }
                a.URFConjugate();
                slot = rotation.indexOf(slot);
            }
        }
    }
    function evaluate(cube) {
        let sum = 0, fixedEdges = 0;
        for (let i = 0; i < 12; ++i) fixedEdges += +(cube.ea[i] === i);
        for (let ax = 0; ax < 3; ++ax) {
            const {corners,forward,inverse} = axes[ax];
            let t = 0, f = 0, inv = 0;
            for (let i = 0; i < 8; ++i) t += corners[i*64+cube.ca[i]];
            for (let i = 0; i < 12; ++i) {
                const j = i*32+cube.ea[i];
                f |= forward[j]; inv |= inverse[j];
            }
            sum += table.h(t&4095,f&2047,rank[f>>>11]) + table.h(t>>>12,inv&2047,rank[inv>>>11]);
        }
        return sum * 5 - fixedEdges * 3 + edgePatterns(cube) * 2;
    }
    features = evaluate;
    return evaluate;
}

function advance(a,m,b) {
    CubieCube.CornMult(a,moveCube[m],b);
    CubieCube.EdgeMult(a,moveCube[m],b);
}

function decode(code, depth, out, radix) {
    for(let i = depth-1; i >= 0; --i) {
        out[i]=code%radix;
        code=Math.floor(code/radix);
    }
}

function replay(root, word, depth, state, next) {
    for(let i=0;i<8;++i)state.ca[i]=root.ca[i];
    for(let i=0;i<12;++i)state.ea[i]=root.ea[i];
    for(let i=0;i<depth;++i) {
        if (word[i] < 18) advance(state,word[i],next);
        else {
            const m = word[i]-18;
            CubieCube.CornMult(moveCube[m],state,next);
            CubieCube.EdgeMult(moveCube[m],state,next);
        }
        [state,next]=[next,state];
    }
    return state;
}

function improve(facelets, incumbent, {width=1200, depth=8, finishBudget=1000, inverse=false, both=false} = {}) {
    if (incumbent.length <= 14) return {moves:incumbent,visited:0,nodes:0};
    const evaluate=buildFeatures();
    let root=new CubieCube();
    root.fromFacelet(facelets);
    if(inverse) root=new CubieCube().invFrom(root);
    const a=new CubieCube(),b=new CubieCube(),child=new CubieCube();
    const word=new Uint8Array(depth);
    const radix=both ? 36 : 18;
    let beam=[{code:0,last:-10,other:-10,order:0}];
    let visited=0,nodes=0;
    for(let d=0;d<depth;d++){
        const children=[];
        for(const parent of beam){
            decode(parent.code,d,word,radix);
            const state=replay(root,word,d,a,b);
            for(let face=0;face<6;face++) {
                if(face===parent.last || face===parent.last-3)continue;
                for(let m=face*3;m<face*3+3;m++){
                    advance(state,m,child);
                    children.push({code: parent.code*radix+m,last:face,other:parent.other,order:evaluate(child)});
                }
            }
            if (both) for(let m=0;m<18;m++) {
                const face=(m/3)|0;
                if (face===parent.other || face===parent.other+3) continue;
                CubieCube.CornMult(moveCube[m],state,child);
                CubieCube.EdgeMult(moveCube[m],state,child);
                children.push({code:parent.code*radix+18+m,last:parent.last,other:face,order:evaluate(child)});
            }
        }
        visited+=children.length;
        children.sort((x,y)=>x.order-y.order || x.code-y.code);
        if (children.length <= width) { beam=children; continue; }
        beam=[];
        const seen=new Set();
        for (const c of children) {
            decode(c.code,d+1,word,radix);
            const state=replay(root,word,d+1,a,b);
            let hash=0x811c9dc5;
            for(const v of state.ca) hash=Math.imul(hash ^ v,16777619);
            for(const v of state.ea) hash=Math.imul(hash ^ v,16777619);
            if(seen.has(hash)) continue;
            seen.add(hash);
            beam.push(c);
            if(beam.length===width) break;
        }
    }
    let best=incumbent;
    for(const prefix of beam){
        decode(prefix.code,depth,word,radix);
        const state=replay(root,word,depth,a,b);
        const bound=Math.min(18,best.length-1)-depth;
        // The last DFS only needs a bounded suffix. The original fallback is
        // external, so only an actual goal found by the DFS can replace it.
        const r=exact.improve(state.toFaceCube(),Array(bound+1),finishBudget,{dual:false});
        nodes+=r.nodes;
        if(r.moves.length>bound)continue;
        const right=Array.from(word).filter(m=>m<18).map(m=>names[m]);
        const left=Array.from(word).filter(m=>m>=18).reverse().map(m=>names[m-18]);
        let result=[...right,...r.moves,...left];
        if(inverse) result=result.reverse().map(m=>m.endsWith('2')?m:m.endsWith("'")?m[0]:m+"'");
        best=result;
        if(best.length<=14)break;
    }
    return {moves:best,visited,nodes};
}
function rankPrefixes(facelets) {
    const evaluate = buildFeatures();
    const root = new CubieCube();
    root.fromFacelet(facelets);
    const output = [];
    const stack = Array.from({length:4},()=>new CubieCube());
    function visit(cube, depth, code, last) {
        if (depth === 4) {
            output.push([code, evaluate(cube)]);
            return;
        }
        const next = stack[depth];
        for(let m=0;m<18;m++){
            const face=(m/3)|0;
            if(face===last || face===last-3)continue;
            advance(cube,m,next);
            visit(next,depth+1,code*18+m,face);
        }
    }
    visit(root,0,0,-10);
    output.sort((a,b)=>a[1]-b[1] || a[0]-b[0]);
    return output.map(p=>p[0]);
}
module.exports={buildFeatures,improve,rankPrefixes};
