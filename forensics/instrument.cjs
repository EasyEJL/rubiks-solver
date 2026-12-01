'use strict';
// Development-only observers. The bundled competition entry never imports this file.
const fs = require('node:fs');
const path = require('node:path');
const solver = require('../solver.cjs');
const joins = require('../join-seven.cjs');
const quick = require('../coset-join.cjs');
const likelihood = require('../research2/policy-final.cjs');
const perimeter = require('../research2/perimeter-join.cjs');

function install() {
  const records = new Map(), sessions = new WeakMap();
  const dir = process.env.MAKEFUN_INPUT_DIR;
  for (const id of fs.readdirSync(dir).sort()) {
    const cube = fs.readFileSync(path.join(dir,id,'cube.txt'),'utf8').trim();
    records.set(cube,{id,cube,stages:[]});
  }
  const capture = (row,stage,before,after,extra={}) => row.stages.push({
    stage,before:before && before.slice(),after:after.slice(),...extra
  });
  const start=solver.start, improve=solver.improve;
  solver.start=function(facelets, opts){
    const result=start(facelets,opts), row=records.get(facelets);
    if(row && !row.stages.length){sessions.set(result,row);capture(row,'fallback',null,result.moves);}
    return result;
  };
  solver.improve=function(session,probes,target,work){
    const row=sessions.get(session);
    if(!row)return improve(session,probes,target,work);
    const before=session.moves.slice(),used=session.workUsed,wasFinished=session.finished;
    const result=improve(session,probes,target,work);
    capture(row,used?'continuation':'initial',before,result,{
      probes,target,work,workUsed:session.workUsed-used,actualProbes:session.search.probe,
      wasFinished,finished:session.finished,remainingWork:session.search.workLeft,
      phaseOneDepth:session.search.depth1,searchLength:session.search.length1
    });
    return result;
  };
  for(const [mod,factory,stage] of [[joins,'makeJoin','balanced7'],[quick,'makeJoin','quick'],
    [perimeter,'makePerimeter','perimeter']]){
    const make=mod[factory];
    mod[factory]=(...args)=>{
      const engine=make(...args),run=engine.improve;
      engine.improve=(cube,incumbent,opts)=>{
        const result=run(cube,incumbent,opts),{moves,...counters}=result;
        const limits=Object.fromEntries(Object.entries(opts).filter(([,v])=>typeof v==='number'));
        capture(records.get(cube),stage,incumbent,moves,{limits,counters});
        return result;
      };
      return engine;
    };
  }
  const make=likelihood.makeCandidateRefiner;
  likelihood.makeCandidateRefiner=(...args)=>{
    const refine=make(...args);
    return (cube,incumbent,budget)=>{
      const result=refine(cube,incumbent,budget);
      capture(records.get(cube),'likelihood',incumbent,result,{limits:budget});
      return result;
    };
  };
  process.on('exit',code=>{
    if(!code)fs.writeFileSync(process.env.FORENSIC_TRACE_FILE,JSON.stringify([...records.values()]));
  });
}
module.exports={install};
