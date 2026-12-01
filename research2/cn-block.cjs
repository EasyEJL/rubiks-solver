'use strict';
// EO plus a solved 2x2x2 block. U, R and F2 preserve it. The two short free
// ends only need to agree on 1 oriented corner, 3 edge slots, and all flips.
const mp=require('../vendor/min2phase.cjs');
const {CubieCube,moveCube}=mp.internals;
const moves=Array.from({length:18},(_,m)=>m);
const inverse=m=>3*(m/3|0)+2-m%3;
const names=moves.map(m=>'URFDLB'[m/3|0]+['','2',"'"][m%3]);
const legal=Array.from({length:7},(_,last)=>moves.filter(m=>last===6 || (m/3|0)!==last&&(m/3|0)!==last-3));
const mul=(a,b,out)=>{CubieCube.CornMult(a,b,out);CubieCube.EdgeMult(a,b,out);};
const power=Array.from({length:12},(_,i)=>18**i);
function decode(code) {
  const a=[];while(code>1){a.push(code%18);code=Math.floor(code/18);}return a.reverse();
}
function single(c) {
  const co=new Uint8Array(24),ed=new Uint8Array(12);
  for(let i=0;i<8;i++)for(let ori=0;ori<3;ori++)co[(c.ca[i]&7)*3+ori]=i*3+(ori+(c.ca[i]>>4))%3;
  for(let i=0;i<12;i++)ed[c.ea[i]&15]=i;
  return {co,ed};
}
function coords(tables) {
  const triples=[],rank=new Uint16Array(1728);
  for(let a=0;a<12;a++)for(let b=0;b<12;b++)for(let c=0;c<12;c++)if(a!==b&&a!==c&&b!==c){
    rank[(a*12+b)*12+c]=triples.length;triples.push([a,b,c]);
  }
  function edgeAction(ed){
    return Uint16Array.from(triples,([a,b,c])=>rank[(ed[a]*12+ed[b])*12+ed[c]]);
  }
  const cm=new Uint8Array(24*18),em=new Uint16Array(1320*18),fm=tables.flip.moves;
  for(const m of moves){
    const {co,ed}=single(moveCube[m]),action=edgeAction(ed);
    for(let i=0;i<24;i++)cm[i*18+m]=co[i];
    for(let i=0;i<1320;i++)em[i*18+m]=action[i];
  }
  function right(c) {
    const {co,ed}=single(c),et=edgeAction(ed),ft=new Uint16Array(2048);
    const root=c.getFlip();
    ft[0]=root;
    for(let bit=1,i=10;bit<2048;bit*=2,i--){
      const p=ed[i],q=ed[11],change=(p===11?0:1<<(10-p))^(q===11?0:1<<(10-q));
      for(let n=0;n<bit;n++)ft[n+bit]=ft[n]^change;
    }
    return {co,ed,first:co,et,ft};
  }
  // D B L is corner 6. Its unused DL, DB and BL edges occupy 6,7,10.
  return {cm,em,fm,right,rootC:18,rootE:rank[(6*12+7)*12+10],dimC:24,dimE:1320,group:m=>m<6||m===7};
}
function stripCoords(tables,family){
  const initial=coords(tables),strip=family==='strip'||family==='cross';
  const group=family==='cross'?m=>m<6||m===10||m===13:strip?m=>m<6||m===10:m=>m<6||(m>=9&&m<12);
  function pair(ordered) {
    const states=[],rank=new Uint16Array(144);
    for(let a=0;a<12;a++)for(let b=0;b<12;b++)if(ordered?a!==b:a<b){
      const n=states.length;states.push([a,b]);rank[a*12+b]=n;if(!ordered)rank[b*12+a]=n;
    }
    function action(ed){return Uint16Array.from(states,([a,b])=>rank[ed[a]*12+ed[b]]);}
    const move=new Uint16Array(states.length*18);
    for(const m of moves) {const adv=action(single(moveCube[m]).ed);for(let i=0;i<states.length;i++)move[i*18+m]=adv[i];}
    return {rank,action,move,n:states.length};
  }
  const one=pair(family!=='cross'),two=pair(false),tiny=new Uint16Array(18),zero=new Uint16Array(1);
  function right(c){
    const a=initial.right(c);a.first=one.action(a.ed);a.et=strip?two.action(a.ed):zero;return a;
  }
  return {cm:one.move,em:strip?two.move:tiny,fm:initial.fm,right,
    rootC:one.rank[9*12+10],rootE:strip?two.rank[5*12+7]:0,dimC:one.n,dimE:strip?two.n:1,group};
}
function ends(coord,radius,visit) {
  const {cm,em,fm,rootC,rootE}=coord;
  function rec(c,e,f,code,last,depth) {
    visit(c,e,f,code,depth);
    if(depth===radius)return;
    for(const m of legal[last]) {
      if(depth===0&&coord.group(m))continue;
      rec(cm[c*18+m],em[e*18+m],fm[f*18+m],code*18+m,m/3|0,depth+1);
    }
  }
  rec(rootC,rootE,0,1,6,0);
}
function terminalWords(coord,radius) {
  const key=(c,e,f)=>(c*coord.dimE+e)*2048+f;
  const count=radius===6?5800000:480000;
  let i=0;
  const stride=2*power[radius],values=new Float64Array(count);
  ends(coord,radius,(c,e,f,code)=>{if(i>=values.length)throw Error('word bank capacity');values[i++]=key(c,e,f)*stride+code;});
  const active=values.subarray(0,i);active.sort();
  const nbits=coord.dimC*coord.dimE*2048,occupied=new Uint32Array(nbits/32),prefix=new Uint32Array(occupied.length);
  const codes=new Uint32Array(i);
  let last=-1,groups=0;
  const starts=new Uint32Array(i+1);
  for(let j=0;j<i;j++){
    const value=active[j],k=Math.floor(value/stride);
    if(k!==last){occupied[k>>>5]|=1<<(k&31);starts[groups++]=j;last=k;}
    codes[j]=value-k*stride;
  }
  starts[groups]=i;
  function pop(a){a-=a>>>1&0x55555555;a=(a&0x33333333)+(a>>>2&0x33333333);return Math.imul((a+(a>>>4))&0x0f0f0f0f,0x01010101)>>>24;}
  let n=0;for(let at=0;at<prefix.length;at++){prefix[at]=n;n+=pop(occupied[at]);}
  function row(k){
    const z=occupied[k>>>5],bit=1<<(k&31);
    return (z&bit)?prefix[k>>>5]+pop(z&(bit-1)):-1;
  }
  return {row,codes,starts:starts.slice(0,groups+1),occupied};
}
function outerWords(coord,depth) {
  const cap=depth===5?480000:depth===4?40000:4000,cs=new Uint8Array(cap),es=new Uint16Array(cap),
    fs=new Uint16Array(cap),code=new Uint32Array(cap),len=new Uint8Array(cap);
  let used=0;ends(coord,depth,(c,e,f,w,d)=>{
    if(used===cap)throw Error('left capacity');
    cs[used]=c;es[used]=e;fs[used]=f;code[used]=w;len[used++]=d;
  });return {cs,es,fs,code,len,used};
}
function frames(group) {
  const seen=new Set(),out=[];
  function orient(c,r,s) {
    const a=new CubieCube().init(c.ca,c.ea),b=new CubieCube();
    for(let i=0;i<r;i++)a.URFConjugate();
    CubieCube.CornConjugate(a,s,b);CubieCube.EdgeConjugate(a,s,b);return b;
  }
  for(let r=0;r<3;r++)for(let s=0;s<16;s++) {
    const perm=moveCube.map(c=>moveCube.findIndex(m=>m.isEqual(orient(c,r,s))));
    const mask=perm.reduce((n,m,i)=>n|(group(m)?1<<i:0),0);
    if(seen.has(mask))continue;seen.add(mask);
    const back=moves.map(m=>perm.indexOf(m));
    out.push({back,front:perm,orient:c=>orient(c,r,s)});
  }
  return out;
}
function cubeKey(x) {
  // Subgroup cubes have zero flips. Six oriented corners and six edges give
  // 44 bits of identifying information; all hits are independently replayed.
  let a=0,b=0;
  for(let i=0;i<6;i++)a=a*32+((x.ca[i]&7)*3+(x.ca[i]>>4));
  for(let i=0;i<6;i++)b=b*12+(x.ea[i]&15);
  return [a,b];
}
const trackedCorners=[0,2,4,5],trackedEdges=[0,1,5];
function projectSelected(c) {
  const {co,ed}=single(c);return trackedCorners.map(i=>co[i*3]).concat(trackedEdges.map(i=>ed[i]));
}
function selectedKey(p) {
  return (((((p[0]*24+p[1])*24+p[2])*24+p[3])*12+p[4])*12+p[5])*12+p[6];
}
function centralBank(radius,group) {
  const map=new Map(),mins=new Uint8Array(24**4).fill(255),stack=Array.from({length:radius+1},()=>new CubieCube());
  function rec(idx,last,left,code) {
    if(left===0) {
      const k=selectedKey(projectSelected(stack[idx]));
      const corner=Math.floor(k/1728);if(mins[corner]>idx)mins[corner]=idx;
      if(!map.has(k))map.set(k,code);return;
    }
    for(const m of legal[last])if(group(m)){
      mul(stack[idx],moveCube[m],stack[idx+1]);rec(idx+1,m/3|0,left-1,code*18+m);
    }
  }
  for(let i=0;i<=radius;i++)rec(0,6,i,1);
  return {find(k){return map.get(k);},size:map.size,mins};
}
function createBlock(table,config={}) {
  const coord=config.family?stripCoords(table,config.family):coords(table),rightDepth=config.right??7,leftDepth=config.left??4,
    bankDepth=config.bank??6,center=config.center??7;
  const group=coord.group,key=(c,e,f)=>(c*coord.dimE+e)*2048+f;
  const bank=terminalWords(coord,bankDepth),stock=config.priority?null:outerWords(coord,leftDepth),views=frames(group),target=centralBank(center,group);
  const priority=config.priority?require('./cn-priority.cjs').create(config,table):null;
  const cache=[];
  for(let n=0;n<=3;n++) {
    const array=Array.from({length:power[n]},()=>new CubieCube());cache.push(array);
    if(n)for(let i=0;i<array.length;i++)mul(cache[n-1][Math.floor(i/18)],moveCube[i%18],array[i]);
  }
  const inverseChunks=cache.map(cubes=>{
    const co=new Uint8Array(cubes.length*24),ed=new Uint8Array(cubes.length*12);
    for(let i=0;i<cubes.length;i++){
      const a=single(new CubieCube().invFrom(cubes[i]));co.set(a.co,i*24);ed.set(a.ed,i*12);
    }return {co,ed};
  });
  const offsets=[0,1,19,343],chunkCount=6175,chunkC=new Uint8Array(chunkCount*24),
    chunkE=new Uint8Array(chunkCount*12),chunkLengths=new Uint8Array(chunkCount),lastFaces=new Uint8Array(chunkCount);
  for(let n=0;n<=3;n++){
    chunkC.set(inverseChunks[n].co,offsets[n]*24);chunkE.set(inverseChunks[n].ed,offsets[n]*12);
    for(let j=0;j<power[n];j++){chunkLengths[offsets[n]+j]=n;lastFaces[offsets[n]+j]=j%18/3|0;}
  }
  for(let i=0;i<bank.codes.length;i++) {
    const w=bank.codes[i];let n=0;while(w>=power[n+1])n++;
    const d=Math.min(n,3),lo=w%power[d],hi=Math.floor((w-power[n])/power[d]);
    bank.codes[i]=((offsets[n-d]+hi)<<13)|(offsets[d]+lo);
  }
  function product(code) {
    let n=0;while(code>=power[n+1])n++;
    // Sentinel 1 is the leading base-18 digit.
    let k=code-power[n],c=new CubieCube(),b=new CubieCube();
    while(n){const d=Math.min(3,n);n-=d;const j=Math.floor(k/power[n]);k-=j*power[n];mul(c,cache[d][j],b);[b,c]=[c,b];}
    return c;
  }
  const stockProjection=stock?new Uint8Array(stock.used*7):null;
  if(stock)for(let i=0;i<stock.used;i++)stockProjection.set(projectSelected(product(stock.code[i])),i*7);
  const order=stock&&(config.mix||config.locality)?Array.from({length:stock.used},(_,i)=>i):null;
  if(config.mix){
    function bits(k){k=Math.imul(k^(k>>>16),0x7feb352d);k=Math.imul(k^(k>>>15),0x846ca68b);return (k^(k>>>16))>>>0;}
    const ratings=Uint32Array.from(order,i=>bits(stock.code[i]+(config.rotate??0)));
    order.sort((a,b)=>(stock.len[a]<leftDepth?0:1)-(stock.len[b]<leftDepth?0:1)||ratings[a]-ratings[b]);
  }
  const shortRows=stock&&config.shortFraction?Array.from({length:stock.used},(_,i)=>i).filter(i=>stock.len[i]<leftDepth):null;
  if(config.locality){
    const k=Uint32Array.from(stock.code,(_,i)=>key(stock.cs[i],stock.es[i],stock.fs[i]));
    for(const seq of [order,shortRows])if(seq){
      for(let j=0;j<seq.length;j+=config.locality){
        const block=seq.slice(j,j+config.locality).sort((a,b)=>k[a]-k[b]);
        for(let p=0;p<block.length;p++)seq[j+p]=block[p];
      }
    }
  }
  function prioritized(words,view) {
    const result={cs:[],es:[],fs:[],code:[],len:[]},projection=[];
    for(const word of words) {
      const w=word.map(m=>view.front[m]);
      if(!config.absorb&&group(w[0]))continue;
      let c=coord.rootC,e=coord.rootE,f=0,code=1;
      for(const m of w) {
        c=coord.cm[c*18+m];e=coord.em[e*18+m];f=coord.fm[f*18+m];
        code=code*18+m;
      }
      result.cs.push(c);result.es.push(e);result.fs.push(f);result.code.push(code);result.len.push(w.length);
      projection.push(...projectSelected(product(code)));
    }
    result.used=result.cs.length;return [result,projection];
  }
  const reachable7=rightDepth>bankDepth?new Uint32Array(bank.occupied):null;
  let masks,offset;
  const population=a=>{a-=a>>>1&0x55555555;a=(a&0x33333333)+(a>>>2&0x33333333);return Math.imul((a+(a>>>4))&0x0f0f0f0f,0x01010101)>>>24;};
  const maskAt=k=>{const word=reachable7[k>>>5],bit=1<<(k&31);return word&bit?masks[offset[k>>>5]+population(word&(bit-1))]:0;};
  if(reachable7) for(let bucket=0;bucket<bank.occupied.length;bucket++){
    let bits=bank.occupied[bucket];
    while(bits){
      const low=bits&-bits,ix=bucket*32+31-Math.clz32(low),f=ix&2047,e=(ix>>>11)%coord.dimE,c=(ix>>>11)/coord.dimE|0;
      for(const m of moves){const k=key(coord.cm[c*18+m],coord.em[e*18+m],coord.fm[f*18+m]);reachable7[k>>>5]|=1<<(k&31);}
      bits^=low;
    }
  }
  if(reachable7&&config.masks) {
    offset=new Uint32Array(reachable7.length);
    let total=0;for(let i=0;i<offset.length;i++){offset[i]=total;total+=population(reachable7[i]);}
    masks=new Uint32Array(total);
    for(let b=0;b<bank.occupied.length;b++){
      let bits=bank.occupied[b];
      while(bits){
        const low=bits&-bits,ix=b*32+31-Math.clz32(low),f=ix&2047,e=(ix>>>11)%coord.dimE,c=(ix>>>11)/coord.dimE|0;
        for(const m of moves){
          const k=key(coord.cm[c*18+m],coord.em[e*18+m],coord.fm[f*18+m]),bit=1<<(k&31);
          masks[offset[k>>>5]+population(reachable7[k>>>5]&(bit-1))]|=1<<inverse(m);
        }
        bits^=low;
      }
    }
  }
  return function refine(facelets,initial) {
    const cube=new CubieCube();cube.fromFacelet(facelets);
    const ci=new CubieCube().invFrom(cube),ac=new CubieCube(),x=new CubieCube(),invW=new CubieCube();
    let best=initial,trials=0,hits=0,nodes=0,look=0,cap=config.pairs??2000000;
    const discoveries=[];
    const early=()=>trials>=cap||best.length<=14;
    const selected=new Uint8Array(7),wp=new Uint8Array(7);
    const options=priority?[priority(ci,false),priority(cube,true)]:null;
    let frameCount=0;
    for(const view of views)for(let rev=0;rev<(config.inverse===false?1:2);rev++) {
      if(early())break;
      const base=view.orient(rev?ci:cube),act=coord.right(base);
      const [outer,leftProjection]=priority?prioritized(options[rev],view):[stock,stockProjection];
      const frameCap=config.fair?Math.floor(cap/(views.length*(config.inverse===false?1:2)))*(++frameCount):cap;
      const shortCap=trials+Math.floor((frameCap-trials)*(config.shortFraction??0));
      let priorK=-1;const prior=[];
      for(let row=0,shortPass=!!shortRows;;row++) {
        if(shortPass&&(row===shortRows.length||trials>=shortCap)){shortPass=false;row=0;}
        if(!shortPass&&row>=outer.used)break;
        const i=shortPass?shortRows[row]:order?order[row]:row;
        if(early()||trials>=frameCap)break;
        const len=outer.len[i],aCode=outer.code[i],c=act.first[outer.cs[i]],e=act.et[outer.es[i]],f=act.ft[outer.fs[i]];
        const kk=key(c,e,f);
        if(rightDepth===bankDepth+1&&((reachable7[kk>>>5]>>>(kk&31))&1)===0){nodes++;continue;}
        const duplicate=config.locality&&priorK===kk;
        if(config.locality&&!duplicate){priorK=kk;prior.length=0;}
        let gotA=false;
        function scan(t,edge,flip,suffix,extra,last,known=-1) {
          ++look;const row=known<0?bank.row(key(t,edge,flip)):known;
          if(row<0)return;
          if(config.locality&&known<0)prior.push(row,suffix,extra,last);
          const from=bank.starts[row],to=bank.starts[row+1];
          if(!gotA){
            for(let p=0;p<4;p++)selected[p]=act.co[leftProjection[7*i+p]];
            for(let p=4;p<7;p++)selected[p]=act.ed[leftProjection[7*i+p]];
            gotA=true;
          }
          const suffixIndex=offsets[extra]+suffix,soff=suffixIndex*24,soffe=suffixIndex*12;
          for(let p=0;p<4;p++)wp[p]=chunkC[soff+selected[p]];
          for(let p=4;p<7;p++)wp[p]=chunkE[soffe+selected[p]];
          const roomBound=best.length-1-len-extra;
          for(let j=from;j<to;j++) {
            const packed=bank.codes[j],lo=packed&8191,hi=packed>>>13,wn=chunkLengths[lo]+chunkLengths[hi];
            if(extra&&(wn!==bankDepth||lastFaces[lo]===last||lastFaces[lo]===last+3))continue;
            if(++trials>frameCap)return;
            const lc=lo*24,hc=hi*24;
            const c0=chunkC[hc+chunkC[lc+wp[0]]],c1=chunkC[hc+chunkC[lc+wp[1]]];
            const c2=chunkC[hc+chunkC[lc+wp[2]]],c3=chunkC[hc+chunkC[lc+wp[3]]];
            const cp=((c0*24+c1)*24+c2)*24+c3;
            if(target.mins[cp]>roomBound-wn)continue;
            const le=lo*12,he=hi*12;
            const e0=chunkE[he+chunkE[le+wp[4]]],e1=chunkE[he+chunkE[le+wp[5]]],e2=chunkE[he+chunkE[le+wp[6]]];
            const terminal=target.find(((cp*12+e0)*12+e1)*12+e2);
            if(terminal===undefined)continue;
            const w=power[wn]+(hi-offsets[chunkLengths[hi]])*power[chunkLengths[lo]]+lo-offsets[chunkLengths[lo]];
            const code=w*power[extra]+suffix;
            const left=decode(aCode),right=decode(code).reverse().map(inverse),
              central=decode(terminal).reverse().map(inverse);
            let candidate=right.concat(central,left);
            if(candidate.length>=best.length)continue;
            const verify=new CubieCube().init(base.ca,base.ea),next=new CubieCube();let a=verify,b=next;
            for(const m of candidate){mul(a,moveCube[m],b);[a,b]=[b,a];}
            if(!a.ca.every((k,i)=>k===i)||!a.ea.every((k,i)=>k===i))continue;
            candidate=candidate.map(m=>view.back[m]);
            if(rev)candidate=candidate.reverse().map(inverse);
            best=candidate.map(m=>names[m]);hits++;
            discoveries.push({frame:frameCount,rev,trial:trials,row:i,left:len,right:wn+extra,central:central.length,moves:best});
          }
        }
        if(duplicate){
          for(let p=0;p<prior.length;p+=4)scan(0,0,0,prior[p+1],prior[p+2],prior[p+3],prior[p]);
          nodes++;continue;
        }
        scan(c,e,f,0,0,6);
        let firstMask=rightDepth>bankDepth+1?(1<<18)-1:rightDepth<=bankDepth?0:masks?maskAt(kk):((reachable7[kk>>>5]>>>(kk&31))&1)?(1<<18)-1:0;
        while(firstMask){const m=31-Math.clz32(firstMask&-firstMask);firstMask&=firstMask-1;
          const t=coord.cm[c*18+m],ee=coord.em[e*18+m],ff=coord.fm[f*18+m];
          scan(t,ee,ff,inverse(m),1,m/3|0);
          const jk=key(t,ee,ff);
          let secondMask=rightDepth<=bankDepth+1?0:masks?maskAt(jk):((reachable7[jk>>>5]>>>(jk&31))&1)?(1<<18)-1:0;
          while(secondMask){const second=31-Math.clz32(secondMask&-secondMask);secondMask&=secondMask-1;
            const sf=second/3|0,mf=m/3|0;if(sf===mf||sf===mf-3)continue;
            scan(coord.cm[t*18+second],coord.em[ee*18+second],coord.fm[ff*18+second],inverse(second)*18+inverse(m),2,second/3|0);
          }
        }
        nodes++;
      }
    }
    return {moves:best,nodes,checks:look,hit:hits,pairCount:trials,qual:target.size,discoveries};
  };
}
module.exports={createBlock};
