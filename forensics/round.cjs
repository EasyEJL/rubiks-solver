'use strict';

// Each job is a complete ten-cube draw. Rotate the treatment order by draw.
// Stop on infrastructure errors so a runner problem cannot become a score.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const [
  manifestFile,
  seed,
  out,
  parallel = '3',
  setList = '0,1,2,3,4,5,6,7,8,9,10,11',
  repeat = '2',
] = process.argv.slice(2);
const manifest = JSON.parse(fs.readFileSync(manifestFile));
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
        old.summary.repeat !== +repeat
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
      const timeout =
        /solver sandbox failed:.*(?:ETIMEDOUT|OOMKilled":true)/s.test(log);
      if (!timeout) {
        queue.length = 0;
        throw Error('Unclassified failure in ' + stem + '.log\n' + log);
      }
      fs.writeFileSync(
        temp,
        JSON.stringify({
          snapshot: { source: job.package },
          summary: { seed, repeat: +repeat },
          results: [
            {
              set: job.set,
              score: 0,
              times: [],
              rows: [],
              failure: 'solver timeout or memory limit',
            },
          ],
        }),
      );
    }
    fs.renameSync(temp, stem + '.json');
    console.log(new Date().toISOString(), job.name, job.set, 'completed');
  }
}
Promise.all(Array.from({ length: +parallel }, worker)).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
