// Experimental subword repair. A BFS ball centered on the solved cube meets
// forward searches from each substring's transformation. Hashes describe six
// corners and six edges; verify every resulting match on all 54 stickers.
const {apply, solved, tokens} = require('./bench.cjs');

const radius = 5, size = 1 << 21;
const keyA = new Uint32Array(size), keyB = new Uint32Array(size), paths = new Uint32Array(size);
const inverse = m => m - m % 3 + (2 - m % 3);
const canonical = Array.from({length:7}, (_, previous) =>
  Array.from({length:18}, (_,m)=>m).filter(m => (m/3|0)!==previous && (previous===6 || (m/3|0)+3!==previous)));
const moves = canonical[6];
const labels = Array.from({length:54},(_,i)=>String.fromCharCode(40+i)).join('');
const turns = moves.map(m=>apply(labels,[m]));
const cubieTables = [];
const identity = [];
for (const [offsets, groups] of [
  [[0,2,6,8],[[8,0,27],[35,6,29]]],
  [[1,3,5,7],[[5,21,34],[3,28,48]]],
]) {
  const orbit = Array.from({length:54},(_,i)=>i).filter(i=>offsets.includes(i%9));
  const mapped = moves.map(m => orbit.map(i => orbit.indexOf(turns[m].indexOf(labels[i]))));
  const encode = (a,b,c) => (a*24+b)*24+c;
  const table = new Uint16Array(24**3 * 18);
  for (let i=0;i<24**3;i++) for (const m of moves) {
    const map = mapped[m];
    table[i*18 + m] = encode(map[i/576|0],map[(i/24|0)%24],map[i%24]);
  }
  cubieTables.push(table);
  for (const group of groups) identity.push(encode(...group.map(i=>orbit.indexOf(i))));
}
const [corners, edges] = cubieTables;
const slot = (a,b) => (Math.imul(a ^ (b>>>11), 0x85ebca6b) ^ Math.imul(b ^ (a>>>15), 0xc2b2ae35)) >>> 11;
let ready = false;
function initialize() {
  if (ready) return;
  function grow(c1,c2,e1,e2,previous,depth,code) {
    if (!depth) {
      const a = (c1<<14)|c2, b = (e1<<14)|e2;
      let i = slot(a,b);
      while (paths[i]) {
        if (keyA[i] === a && keyB[i] === b) return;
        i = (i+1) & (size-1);
      }
      keyA[i]=a; keyB[i]=b; paths[i]=code;
      return;
    }
    for (const m of canonical[previous])
      grow(corners[c1*18+m],corners[c2*18+m],edges[e1*18+m],edges[e2*18+m],m/3|0,depth-1,code*18+m);
  }
  for (let depth=0;depth<=radius;depth++) grow(...identity,6,depth,1);
  ready=true;
}

function replaceSubword(word,limit) {
  let [c1,c2,e1,e2] = identity;
  for (const m of word) {
    c1=corners[c1*18+m]; c2=corners[c2*18+m]; e1=edges[e1*18+m]; e2=edges[e2*18+m];
  }
  const middle = [];
  let match=null, original;
  function visit(c1,c2,e1,e2,previous,depth) {
    if (!depth) {
      const a=(c1<<14)|c2, b=(e1<<14)|e2;
      let i=slot(a,b);
      while (paths[i]) {
        if (keyA[i]===a && keyB[i]===b) {
          const prefix=[];
          for (let n=paths[i];n>1;n=Math.floor(n/18)) prefix.push(n%18);
          const replacement=prefix.reverse().concat(middle.slice().reverse().map(inverse));
          if (replacement.length >= word.length || replacement.length > limit) return;
          original ??= apply(solved,word);
          if (apply(solved,replacement)===original) match=replacement;
          return;
        }
        i=(i+1)&(size-1);
      }
      return;
    }
    for (const m of canonical[previous]) {
      middle.push(m);
      visit(corners[c1*18+m],corners[c2*18+m],edges[e1*18+m],edges[e2*18+m],m/3|0,depth-1);
      middle.pop();
      if (match) return;
    }
  }
  for (let d=0;d<=Math.max(0,limit-radius) && !match;d++) visit(c1,c2,e1,e2,6,d);
  return match;
}

function improve(input,searchDepth=4) {
  initialize();
  const word = input.map(t=>tokens.indexOf(t));
  if (word.some(m=>m<0)) throw Error('Invalid move');
  // Moving from shorter to longer windows also finds cancellations created by
  // an earlier rewrite when the outer pass restarts.
  for (;;) {
    let replaced=false;
    for (let n=2;n<=Math.min(radius+searchDepth+3,word.length) && !replaced;n++) {
      for (let start=0;start+n<=word.length;start++) {
        const candidate=replaceSubword(word.slice(start,start+n),Math.min(n-1,radius+searchDepth));
        if (candidate) {
          word.splice(start,n,...candidate); replaced=true; break;
        }
      }
    }
    if (!replaced) return word.map(m=>tokens[m]);
  }
}
module.exports={initialize,improve};
