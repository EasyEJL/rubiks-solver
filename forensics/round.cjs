'use strict';

// Each job is a complete ten-cube draw. Rotate the treatment order by draw.
// Stop on infrastructure errors so a runner problem cannot become a score.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const [
  manifestFile,
  seedOrDraw,
  out,
  parallel = '3',
  setList = '0,1,2,3,4,5,6,7,8,9,10,11',
  repeat = '2',
] = process.argv.slice(2);
const draw = seedOrDraw.endsWith('.json') ? JSON.parse(fs.readFileSync(seedOrDraw)) : null;
const manifest = draw ? require('./freeze.cjs').verify(manifestFile,draw) : JSON.parse(fs.readFileSync(manifestFile));
const seed=draw ? draw.seed : seedOrDraw;
const root = path.resolve(__dirname, '..'),
  dir = path.resolve(out);
const sets = setList.split(',').map(Number);
if (
  !seed ||
  !Number.isInteger(+parallel) ||
  +parallel < 1 ||
  !sets.every(Number.isSafeInteger)
)
  throw Error('Invalid round arguments');
fs.mkdirSync(dir, { recursive: true });
const queue = [];
for (const set of sets) {
  const pack = manifest.candidates;
  for (let i = 0; i < pack.length; i++)
    queue.push({ set, ...pack[(i + set) % pack.length] });
}
async function worker() {
  for (;;) {
    const job = queue.shift();
    if (!job) return;
    const stem = path.join(dir, job.name + '-' + job.set);
    if (fs.existsSync(stem + '.json')) {
      const old = JSON.parse(fs.readFileSync(stem + '.json'));
      if (
        old.snapshot.source !== job.package ||
        old.summary.seed !== seed ||
        old.summary.repeat !== +repeat ||
        !old.summary.recordOutcomes ||
        old.results[0].attempts?.length !== +repeat
      )
        throw Error('Mismatched saved job ' + stem);
      continue;
    }
    const temp = stem + '.partial';
    const args = [
      'dev/container-bench.cjs',
      '--commit',
      job.package,
      '--seed',
      seed,
      '--start',
      String(job.set),
      '--repeat',
      repeat,
      '--official',
      '--record-outcomes',
      '--json',
      temp,
    ];
    const child = spawn(process.execPath, args, {
      cwd: root,
      windowsHide: true,
    });
    let log = '';
    child.stdout.on('data', (s) => (log += s));
    child.stderr.on('data', (s) => (log += s));
    const code = await new Promise((resolve, reject) => {
      child.on('close', resolve);
      child.on('error', reject);
    });
    fs.writeFileSync(stem + '.log', log);
    if (code !== 0) {
      queue.length = 0;
      throw Error('Benchmark infrastructure or verification failure in ' + stem + '.log\n' + log);
    }
    fs.renameSync(temp, stem + '.json');
    console.log(new Date().toISOString(), job.name, job.set, 'completed');
  }
}
Promise.all(Array.from({ length: +parallel }, worker)).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
