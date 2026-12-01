# Replaying the forensic study

Use the research branch for the harness. The signed solver and the frozen candidates each have a separate five-file Git snapshot. The official kit must be at `.work/kit` and the pinned Node 22 image must already be available to Docker. Build tooling requires esbuild 0.25.10 at `.work/format/node_modules/esbuild`. The exact oracle is egg-solver at revision `ed726e2f9736b42550da1dbc84ba10dfbedcb11f`, with its Linux binary and generated h6 table at `.work/egg-source/target/release/solve` and `.work/egg-source/target/reference-h6`. The oracle alone uses its large offline table. The packages receive only their own code and the ten facelet strings.

## Development evidence

The following commands are run from the repository root. The anchor worktree in this example points to the source revision of the endpoint experiment. The witness file contains every shortest solution up to opposite-face commutation.

```sh
git worktree add --detach .work/forensic-anchors 83ae5da
node forensics/trace.cjs build
node forensics/trace.cjs 0,1,2,3,4,5,6,7,8,9,10,11
node forensics/evidence.cjs inputs
node forensics/exact-run.cjs controls 2
node forensics/exact-run.cjs windows 2
node forensics/evidence.cjs witnesses
node .work/forensic-anchors/experiment-anchors.cjs . oracle 32 7000 17 10
node .work/forensic-anchors/experiment-anchors.cjs . oracle 32 90000 17 10
node forensics/evidence.cjs
node forensics/endpoints.cjs inputs
node forensics/exact-run.cjs endpoints 2
node forensics/endpoints.cjs
```

Each experiment branch supplies its own targeted ablation and source. The three-turn prefix study expands commuting turns across the cutoff; the flank study tests actual membership and search eligibility; the saved-cursor study records probe, phase-one, and phase-two work separately. The published development ledger identifies the variants that advanced and preserves observed timeout outcomes.

## Prospective comparison

The seed, twelve ordered input hashes and exact manifest commit are in `benchmarks/forensic-draw.json`. To revalidate the published seed, use that file directly. The benchmark checks the manifest against the committed bytes, mounts only each frozen solver package as `/bot`, verifies every answer with independent sticker replay and then runs the official scorer. Each draw runs twice. Completed runs preserve each actual solution word, output-manifest digest, elapsed time, and both attempt statuses. The final comparison replays the stored words once more and also verifies the oracle's optimum witness on every cube.

```sh
node forensics/round.cjs benchmarks/forensic-freeze.json benchmarks/forensic-draw.json .work/forensic/replay 2
node -e "const fs=require('node:fs'),g=require('./dev/bench.cjs').generateSet,d=require('./benchmarks/forensic-draw.json');fs.writeFileSync('.work/forensic/heldout.txt',Array.from({length:12},(_,i)=>g(d.seed,i).map(x=>x.cube)).flat().join('\n')+'\n')"
node forensics/exact-run.cjs heldout 2
node forensics/compare.cjs benchmarks/forensic-freeze.json benchmarks/forensic-draw.json .work/forensic/replay .work/forensic/heldout.jsonl .work/forensic/replayed.json
```
