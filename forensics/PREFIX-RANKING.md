# Three-turn prefix forensics

The signed solver completed 109 of the original 120 cubes optimally. This analysis covers all 11 remaining cubes. The optimal enumerator exhausted the optimum length, with 13 canonical solution words across those cubes. The trace expands all orderings of adjacent opposite-face turns that can change a three-turn prefix, including a swap across its third-turn boundary. It applies the signed move-order constraint separately to the forward cube and its inverse. A single previously obtained optimal witness is identified independently in the machine-readable trace.

The table reports the signed rank of each distinct optimal prefix and the total solution length obtained by forcing that prefix through the signed two-phase finisher. A length above the incumbent describes a rejected proposal. The replay reconstructed the actual likelihood stage from its checkpoint, including any earlier joint pass, and matched the signed move sequence exactly for every cube.

| Cube index | Signed / optimum | Canonical optimal words | Actually tried per direction | Forward ranks → forced lengths | Inverse ranks → forced lengths |
| ---: | ---: | ---: | ---: | --- | --- |
| 24 | 18 / 17 | 1 | 4 | 1 → 22 | 299 → 17 |
| 25 | 17 / 16 | 1 | 4 | 2067 → 16 | 181 → 23 |
| 26 | 19 / 17 | 1 | 48 | 1038 → 17 | 59 → 17 |
| 44 | 18 / 17 | 1 | 48 | 1203 → 17 | 1494 → 17 |
| 45 | 18 / 17 | 1 | 48 | 1285 → 25 | 147 → 17 |
| 63 | 18 / 16 | 1 | 4 | 22 → 21 | 165 → 16 |
| 66 | 18 / 17 | 2 | 4 | 915 → 22, 2138 → 17 | 519 → 23, 2133 → 24 |
| 72 | 18 / 17 | 2 | 48 | 2 → 22, 545 → 24 | 150 → 17 |
| 74 | 18 / 17 | 1 | 4 | 621 → 24 | 3059 → 24 |
| 103 | 17 / 16 | 1 | 4 | 2469 → 16, 2577 → 24 | 219 → 16 |
| 111 | 17 / 16 | 1 | 4 | 234 → 23 | 240 → 22 |

Two cubes had an optimal prefix among those actually tried. On both, the selected orientation's bounded two-phase search missed its optimal completion. Forcing any oracle prefix at the signed allowance recovered nine cubes. For cube 66 the successful rank-2138 prefix belongs to the other optimal word and was absent from the prior single witness.

An oracle-only diagnostic fixed the residual depth to the known optimum, gave a forced prefix to the existing three-axis depth-first search, and allowed one million nodes. It solved all 26 orientation-specific prefixes at that depth. This identifies a different continuation worth testing; its result includes information that a competition solver never receives. The candidate determines depths solely from the current solution length and a fixed search range.

## Candidate

The ordinary likelihood search already ranks every legal three-turn prefix in both directions. The candidate retains the score gap between the first two entries and their two move sequences. After all signed stages complete, it takes the two widest gaps across orientations of cubes still requiring at least eighteen moves. A bounded exact search tries at most two prefixes per orientation, with up to 185,000 expanded nodes per prefix. A decoded shorter solution must replay successfully before replacing the incumbent. This imposes a 740,000-node maximum per ten-cube set, while sharing the signed ranking computation.

A wider per-cube version improved the same two positions and required up to 32.073 additional seconds per set under concurrent native load. The capped candidate improved cubes 24 and 72 from eighteen to seventeen moves and left every other answer unchanged. All 120 candidate and incumbent words passed the independent sticker verifier. The score moved from 834,104.47 to 835,225.83, a paired gain of 1,121.36. Optimal solutions increased from 109 to 111. Mean added native search time was 0.697 seconds per set, with a maximum of 1.089 seconds. Timing excludes the common signed stages and the rankings that deployment already has. These are development results on the cohort used for diagnosis.

For the paired replay, the last stage consumes the exact final signed words already present in the checkpoint. A final survivor of at least eighteen moves could not have reached the signed early exit at seventeen, so both of its three-turn rankings were visited. Recomputing those two deterministic rankings with scoring enabled and probe execution disabled therefore supplies the same inputs to the new final stage. The repository stores the full 120 output words, scores and per-set additional times.

## Reproduction

The arguments below point to the exhaustive optimal words, the captured signed stage directory, and the original single-witness oracle log. All 12 set checkpoints are required for the complete paired replay.

```sh
node forensics/prefix-trace.cjs all-optimal.json stages signed-prefix-trace.json single-witness.jsonl
node forensics/prefix-curves.cjs all-optimal.json signed-prefix-trace.json forced-prefix-curves.json
node forensics/bench-candidate.cjs stages ranked-exact-120.json
```
