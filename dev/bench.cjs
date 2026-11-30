// Reproduce the public draw distribution with private, domain-separated seeds.
// The solver only sees cube.txt. This verifier moves stickers directly, while
// the contest checker represents corner and edge permutations and orientation.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { parseArgs, TextDecoder } = require('node:util');
const { pathToFileURL } = require('node:url');
const { performance } = require('node:perf_hooks');
const assert = require('node:assert/strict');

const faces = 'URFDLB';
const solved = [...faces].map(f => f.repeat(9)).join('');
const cycles = [
  [[0,2,8,6],[1,5,7,3],[9,18,36,45],[10,19,37,46],[11,20,38,47]],
  [[2,51,29,20],[5,48,32,23],[8,45,35,26],[9,11,17,15],[10,14,16,12]],
  [[6,9,29,44],[7,12,28,41],[8,15,27,38],[18,20,26,24],[19,23,25,21]],
  [[15,51,42,24],[16,52,43,25],[17,53,44,26],[27,29,35,33],[28,32,34,30]],
  [[0,18,27,53],[3,21,30,50],[6,24,33,47],[36,38,44,42],[37,41,43,39]],
  [[0,42,35,11],[1,39,34,14],[2,36,33,17],[45,47,53,51],[46,50,52,48]],
];
const tokens = [...faces].flatMap(f => [f, f + '2', f + "'"]);
const hash = data => createHash('sha256').update(data).digest('hex');
const idOf = i => 'i' + String(i + 1).padStart(3, '0');

function apply(facelets, moves) {
  const out = [...facelets];
  for (const m of moves) {
    for (let turn = 0; turn <= m % 3; turn++) {
      for (const [a,b,c,d] of cycles[Math.floor(m / 3)]) {
        [out[a],out[b],out[c],out[d]] = [out[d],out[a],out[b],out[c]];
      }
    }
  }
  return out.join('');
}

function stream(seed, set, index) {
  let block = Buffer.alloc(0), cursor = 0, count = 0;
  function byte() {
    if (cursor === block.length) {
      block = createHash('sha256').update(JSON.stringify(['cube-bench-v1', seed, set, index, count++])).digest();
      cursor = 0;
    }
    return block[cursor++];
  }
  return { int(lo, hi) {
    const range = hi - lo + 1;
    const cutoff = 256 - (256 % range);
    let value;
    do { value = byte(); } while (value >= cutoff);
    return lo + value % range;
  }};
}

function generateCube(seed, set, i) {
  const random = stream(seed, set, i);
  for (;;) {
    const length = random.int(16, 18), moves = [];
    let previous = -1;
    while (moves.length < length) {
      const move = random.int(0, 17), face = Math.floor(move / 3);
      if (face === previous || face + 3 === previous) continue;
      moves.push(move);
      previous = face;
    }
    const cube = apply(solved, moves);
    if (cube !== solved) return { id: idOf(i), cube, par: length - 2, moves };
  }
}

function generateSet(seed, set) {
  return Array.from({ length: 10 }, (_, i) => generateCube(seed, set, i));
}

function practiceSet(kit) {
  const reference = path.join(kit, 'practice', 'reference');
  const manifest = JSON.parse(fs.readFileSync(path.join(reference, 'manifest.json')));
  return manifest.instances.map(({id, key, files}) => {
    const data = fs.readFileSync(path.join(kit, 'practice', 'input', id, 'cube.txt'));
    assert.equal(hash(data), files[0].sha256);
    return { id, cube: data.toString('utf8').trim(), par: key.par };
  });
}

function writeInput(input, cases) {
  for (const { id, cube } of cases) {
    fs.mkdirSync(path.join(input, id), { recursive: true });
    fs.writeFileSync(path.join(input, id, 'cube.txt'), cube + '\n');
  }
}

function checkSolution(cube, par, bytes) {
  const bad = { valid: false, solved: false, length: null, points: 0 };
  if (bytes.length > 1024) return bad;
  let text;
  try { text = new TextDecoder('utf-8', {fatal: true}).decode(bytes).trim(); }
  catch { return bad; }
  const moves = text ? text.split(/\s+/).map(t => tokens.indexOf(t)) : [];
  if (moves.includes(-1)) return bad;
  const complete = apply(cube, moves) === solved;
  const share = moves.length ? Math.min(1, par / moves.length) : 1;
  return { valid: true, solved: complete, length: moves.length,
    points: complete ? 200 + 800 * share * share : 0 };
}

function readResults(output, cases) {
  const digest = createHash('sha256');
  // Include every output path, its type, and every file's contents. Two runs
  // that solve identically but differ in extra output still fail determinism.
  function visit(rel) {
    const dir = path.join(output, rel);
    for (const e of fs.readdirSync(dir, {withFileTypes:true}).sort((a,b) => a.name.localeCompare(b.name))) {
      const name = rel ? rel + '/' + e.name : e.name;
      if (!e.isFile() && !e.isDirectory()) throw new Error('Special output ' + name);
      digest.update(JSON.stringify([name,e.isFile() ? hash(fs.readFileSync(path.join(output,name))) : null]));
      if (e.isDirectory()) visit(name);
    }
  }
  visit('');
  const rows = cases.map(({id,cube,par}) => {
    const dir = path.join(output,id), file = path.join(dir,'solution.txt');
    const validFile = fs.existsSync(dir) && fs.lstatSync(dir).isDirectory() &&
      fs.existsSync(file) && fs.lstatSync(file).isFile() && fs.statSync(file).size <= 1024;
    const answer = validFile ? fs.readFileSync(file) : Buffer.from('?');
    return { id, par, ...checkSolution(cube,par,answer) };
  });
  return { digest: digest.digest('hex'), rows,
    score: Math.round(rows.reduce((s,r) => s + r.points, 0) * 1000 / rows.length) };
}

function runSet(opts, cases, dir, run) {
  const input = path.join(dir, 'input'), output = path.join(dir, 'out-' + run);
  fs.mkdirSync(output);
  const args = [];
  if (opts.profile) args.push('--cpu-prof', '--cpu-prof-dir=' + path.resolve(opts.profile));
  args.push(path.resolve(opts.entry));
  const start = performance.now();
  const result = spawnSync(opts.node, args, {
    cwd: dir, encoding: 'utf8', timeout: opts.timeout, killSignal: 'SIGKILL',
    env: {...process.env, MAKEFUN_INPUT_DIR:input, MAKEFUN_OUTPUT_DIR:output},
  });
  const ms = Math.round(performance.now() - start);
  if (result.error || result.status !== 0) throw new Error(
    'Solver failed after ' + ms + ' ms: ' + (result.error || result.signal || result.status) + '\n' + result.stderr);
  return { ms, ...readResults(output,cases) };
}

async function crossCheck(kit) {
  const source = p => pathToFileURL(path.join(kit, 'program', p)).href;
  const { generate } = await import(source('generator/subject/generate.mjs'));
  const { points } = await import(source('scorer/checker/check.mjs'));
  for (let i = 0; i < 1000; i++) {
    const c = generateCube('cross-check',0,i);
    const official = generate(stream('cross-check',0,i));
    assert.equal(official.files['cube.txt'], c.cube + '\n');
    assert.equal(official.key.par, c.par);
    const inverse = c.moves.slice().reverse().map(m => tokens[3*Math.floor(m/3) + 2-m%3]).join(' ');
    for (const answer of [inverse, '\t'+inverse+'\n', inverse + ' R', 'bad', '']) {
      const checked = checkSolution(c.cube,c.par,Buffer.from(answer));
      const ref = points(official.files,official.key,{'solution.txt':answer});
      assert.equal(checked.points,ref.points);
      assert.equal(checked.valid,ref.valid);
    }
  }
  console.log('Exact agreement on 1,000 independent draws and 5,000 checker verdicts.');
}

async function main() {
  const { values: o } = parseArgs({ options: {
    seed: {type:'string',default:'tuning-v1'}, start:{type:'string',default:'0'},
    sets: {type:'string',default:'1'}, repeat:{type:'string',default:'1'},
    entry:{type:'string',default:'main.ts'}, node:{type:'string',default:process.execPath},
    timeout:{type:'string',default:'60000'}, practice:{type:'boolean'}, kit:{type:'string',default:'.work/kit'},
    json:{type:'string'}, profile:{type:'string'}, 'verify-kit':{type:'boolean'},
  }});
  o.kit = path.resolve(o.kit);
  if (o['verify-kit']) return crossCheck(o.kit);
  for (const name of ['start','sets','repeat','timeout']) {
    o[name] = Number(o[name]);
    assert.ok(Number.isSafeInteger(o[name]) && o[name] >= (name === 'start' ? 0 : 1), name);
  }
  if (o.practice) assert.equal(o.sets,1,'Practice has one set');
  if (o.profile) fs.mkdirSync(o.profile,{recursive:true});
  const results = [];
  for (let set = o.start; set < o.start + o.sets; set++) {
    const cases = o.practice ? practiceSet(o.kit) : generateSet(o.seed,set);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(),'cube-bench-'));
    try {
      writeInput(path.join(dir,'input'),cases);
      const runs = Array.from({length:o.repeat}, (_,i) => runSet(o,cases,dir,i));
      const first = runs[0], stable = runs.every(r => r.digest === first.digest);
      const times = runs.map(r => r.ms);
      const nSolved = first.rows.filter(r => r.solved).length;
      const lengths = first.rows.map(r => r.length);
      console.log(`set=${set} score=${first.score} solved=${nSolved}/10 lengths=${lengths.join(',')} ms=${times.join(',')} digest=${first.digest}`);
      results.push({set, score:first.score, digest:first.digest, times, rows:first.rows, stable:o.repeat > 1 ? stable : null});
      if (!stable || nSolved !== cases.length) process.exitCode=1;
    } finally { fs.rmSync(dir,{recursive:true,force:true}); }
  }
  const rows = results.flatMap(r => r.rows), times = results.flatMap(r => r.times);
  const summary = {seed:o.practice ? 'kit-practice' : o.seed, start:o.start, sets:o.sets,
    solved:rows.filter(r=>r.solved).length, instances:rows.length,
    meanScore:Math.round(results.reduce((s,r)=>s+r.score,0)/results.length),
    meanMoves:rows.filter(r=>r.solved).reduce((s,r)=>s+r.length,0) / rows.filter(r=>r.solved).length,
    meanMs:Math.round(times.reduce((a,b)=>a+b,0)/times.length),maxMs:Math.max(...times)};
  console.log(JSON.stringify(summary));
  if (o.json) fs.writeFileSync(o.json,JSON.stringify({summary,results},null,2)+'\n');
}

module.exports = { solved, tokens, apply, stream, generateCube, generateSet, practiceSet, writeInput, checkSolution, readResults };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode=1; });
