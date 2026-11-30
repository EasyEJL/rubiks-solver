'use strict';

const {internals:{moveCube}}=require('../vendor/min2phase.cjs');
const groupSlots = [
    [0,1,2,3],[4,5,6,7],[0,11,4,8],[1,8,5,9],[2,9,6,10],[3,10,7,11],
    [8,9,10,11],[0,2,4,6],[1,3,5,7]
];
let evaluatePatterns;
function initialize(){
    if(evaluatePatterns)return evaluatePatterns;
    const pair=new Uint16Array(576*18);
    for(let m=0;m<18;++m){
        const dst=new Uint8Array(24);
        for(let p=0;p<12;++p){
            const v=moveCube[m].ea[p],src=v&15,ori=v>>4;
            dst[src*2]=p*2+ori; dst[src*2+1]=p*2+(ori^1);
        }
        for(let j=0;j<576;++j)pair[j*18+m]=dst[j%24]+24*dst[(j/24)|0];
    }
    const queue=new Uint32Array(190080);
    const db=groupSlots.map(g=>{
        const dist=new Uint8Array(576*576).fill(255);
        const root=2*(g[0]+24*(g[1]+24*(g[2]+24*g[3])));
        dist[root]=0;queue[0]=root;let used=1;
        for(let head=0;head<used;++head){
            const k=queue[head], a=k%576*18,b=((k/576)|0)*18,d=dist[k]+1;
            for(let m=0;m<18;++m){
                const dest=pair[a+m]+576*pair[b+m];
                if(dist[dest]!==255)continue;
                queue[used++]=dest;dist[dest]=d;
            }
        }
        if(used!==queue.length)throw Error('Bad edge pattern orbit');
        return dist;
    });
    const f=new Uint8Array(12),inv=new Uint8Array(12);
    evaluatePatterns=cube=>{
        for(let i=0;i<12;++i) {
            const v=cube.ea[i], p=v&15,o=v>>4;
            f[i]=p*2+o; inv[p]=i*2+o;
        }
        let total=0;
        for(let i=0;i<9;++i){
            const [a,b,c,d]=groupSlots[i],dist=db[i];
            total+=dist[f[a]+24*(f[b]+24*(f[c]+24*f[d]))];
            total+=dist[inv[a]+24*(inv[b]+24*(inv[c]+24*inv[d]))];
        }
        return total;
    };
    return evaluatePatterns;
}
module.exports={initialize};
