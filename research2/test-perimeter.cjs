'use strict';
const db=require('../phase-database.cjs'), {makeCornerGate}=require('../corner-gate.cjs');
const {makeSymmetricBank}=require('../coset-bank.cjs'), {makePerimeter}=require('./perimeter-join.cjs');
const {checkSolution}=require('../dev/bench.cjs'),fs=require('node:fs');
const [seed='research-hour-v2',start='0',count='20',lo='6',hi='8',cap='500000',tails='3',views='6',threshold='16',out='.work/rect-test.json']=process.argv.slice(2);
const dbs=db.initialize(9),cg=makeCornerGate(),bank=makeSymmetricBank(dbs,7,cg),test=makePerimeter(dbs,bank,cg,+lo);
let rows=[];
for(let i=+start;i<+start+(+count);i++){
  const data=JSON.parse(fs.readFileSync('.work/hour-baselines/'+seed+'/'+Math.floor(i/10)+'/result.json'));
  const c=data.rows[i%10],start=performance.now();
  const answer=c.moves.length>=+threshold?test.improve(c.cube,c.moves,{radius:+hi,maxPairs:+cap,maxTails:+tails,views:+views}):{moves:c.moves};
  const ms=performance.now()-start,checked=checkSolution(c.cube,c.par,Buffer.from(answer.moves.join(' ')));
  if(!checked.solved)throw Error('Invalid '+i);
  rows.push({i,before:c.moves.length,len:answer.moves.length,ms:Math.round(ms),gain:1000*(checked.points-c.points),...answer});
  console.log(i,c.moves.length,answer.moves.length,Math.round(ms),answer.pairs,answer.probes);
  fs.writeFileSync(out,JSON.stringify(rows));
}
