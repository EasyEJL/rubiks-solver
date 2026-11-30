'use strict';

// Offline practice ceiling audit. Never imported by the submitted program.
// node dev/verify-practice-optimum.cjs [kit-directory] [report.json] [workers]
const {Worker, isMainThread, parentPort} = require('node:worker_threads');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const bench = require('./bench.cjs');

const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function searchWorker() {
    const exact = require('../exact.cjs');
    const solver = require('../solver.cjs');
    const tables = exact.initialize(12);
    const histogram = Array(13).fill(0);
    for (const byte of tables.distance) {
        ++histogram[13 - (byte & 15)];
        ++histogram[13 - (byte >>> 4)];
    }
    // Full symmetry-reduced phase-one table, including stabilizer aliases.
    // Compute the numbers directly. Compare with Kociemba's published table.
    assert.deepEqual(histogram, [1,1,5,44,487,5841,68364,776568,7950748,52098876,76236234,3771112,129]);
    solver.initialize(tables);
    parentPort.on('message', ({id,cube}) => {
        const t = performance.now();
        const init = solver.start(cube, {maxPreMoves:4});
        const upper = solver.improve(init, 250000, 0, 8000000);
        assert(bench.checkSolution(cube,14,Buffer.from(upper.join(' '))).solved);
        parentPort.postMessage({event:'upper', id, length:upper.length});
        // Iterative deepening starts at the subgroup distance lower bound.
        // Infinity removes the competition work cutoff. A verified upper bound
        // closes the final depth without enumerating equal-length alternatives.
        const result = exact.improve(cube, upper, Infinity);
        assert(!result.cursor && result.optimal && result.lowerBound === result.moves.length);
        assert(bench.checkSolution(cube,14,Buffer.from(result.moves.join(' '))).solved);
        parentPort.postMessage({event:'certified', id, facelets:cube, initialUpperBound:upper.length,
            solution:result.moves.join(' '), optimum:result.moves.length,
            lowerBound:result.lowerBound, ruledOutThrough:result.lowerBound-1,
            expandedNodes:result.nodes, milliseconds:Math.round(performance.now()-t)});
    });
    parentPort.postMessage({event:'ready'});
}

async function audit() {
    const [kitArg='.work/kit',outputArg='.work/optimal-practice.json',workersArg='3'] = process.argv.slice(2);
    const count=Number(workersArg);
    assert(Number.isInteger(count) && count >= 1 && count <= 10);
    const kit=path.resolve(kitArg), out=path.resolve(outputArg);
    const samples=bench.practiceSet(kit);
    const index = new Map(samples.map(s=>[s.id,s]));
    const docs = ['phase-database.cjs','exact.cjs','dual.cjs','vendor/min2phase.cjs','solver.cjs','phase-one.cjs','dev/bench.cjs','dev/verify-practice-optimum.cjs'];
    const report={method:'Uncapped canonical HTM iterative deepening using all three axis-preserving subgroup bounds and verified inverse-prefix pruning. Independently replayed using sticker cycles.',
        kitManifestSha256:hash(fs.readFileSync(path.join(kit,'kit.json'))),
        sourceDigests:Object.fromEntries(docs.map(f=>[f,hash(fs.readFileSync(path.join(__dirname,'..',f)))])),
        nodeVersion:process.version, complete:false, rows:[]};
    const save=()=>{
        report.rows.sort((a,b)=>a.id.localeCompare(b.id));
        fs.mkdirSync(path.dirname(out),{recursive:true});
        fs.writeFileSync(out+'.part',JSON.stringify(report,null,2)+'\n');
        fs.renameSync(out+'.part',out);
    };
    const work=samples.slice();
    const workers=[];
    await new Promise((resolve,reject)=>{
        const fail=err=>{workers.forEach(w=>w.terminate());reject(err);};
        for(let i=0;i<count;++i){
            const w=new Worker(__filename);
            workers.push(w);
            w.on('error',fail);
            w.on('message',m=>{
                if(m.event==='upper') {console.log(m.id,'initial verified upper bound',m.length);return;}
                if(m.event==='certified'){
                    const {event,...row}=m;
                    const cube=index.get(row.id);
                    const verdict=bench.checkSolution(cube.cube,cube.par,Buffer.from(row.solution));
                    assert(verdict.solved && verdict.length===row.lowerBound);
                    report.rows.push({...row,inputSha256:hash(fs.readFileSync(path.join(kit,'practice','input',row.id,'cube.txt'))),
                        par:cube.par, checkerPoints:verdict.points});
                    save();
                    console.log(row.id,'optimal',row.optimum,'expanded',row.expandedNodes,'milliseconds',row.milliseconds);
                }
                const job=work.shift();
                if(job){w.postMessage({id:job.id,cube:job.cube});return;}
                w.terminate();
                if(report.rows.length===samples.length){resolve();}
            });
        }
    });
    report.complete=true;
    report.score=Math.round(report.rows.reduce((n,r)=>n+r.checkerPoints,0)*1000/samples.length);
    save();
    console.log('Certified HTM vector',report.rows.map(r=>r.optimum).join(','),'score ceiling',report.score);
}
if (isMainThread) audit().catch(err=>{console.error(err);process.exitCode=1;});
else searchWorker();
