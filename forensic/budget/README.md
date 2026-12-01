# Two-phase budget experiment

This experiment used the 120 independent cubes from `confirmation-hour-v2`, which became a development set after the original release. The signed release solved all 120, found 109 shortest solutions and averaged 834,104 on the twelve draws. Exact external searches found thirteen canonical shortest words over the eleven misses. Only development diagnostics read those witnesses. The candidate uses the facelets, incumbent solution, saved search cursor and universal tables that the signed release already constructs.

## Why the original search stopped

Every initial call on these eleven cubes consumed exactly 140,000 probes. All used fewer than 1.57 million of their 2.9 million phase-one operations. The secondary depth-first search used 116–2,034 of its 100,000-node budget. Every weighted continuation also consumed its full probe allowance, retained a live cursor and stopped at total first-phase length 13. The probe cap therefore determined where further search resumed. Raising the secondary DFS node allowance alone cannot change these runs.

The first numeric column below is the weighted continuation's probe count. The next pair is its actual work and work allowance. The last column gives cumulative probes at the first successful half-million checkpoint of a separate ordinary search. That experiment started from the quick fallback, allowed up to eight million probes and applied the signed final length as an upper bound after its first checkpoint. This column measures reachability under increased search, and is not the additional work an existing cursor would need.

| Zero-based cube | Signed → optimal | Continuation probes | Operations / allowance | Ordinary search hit (M probes) |
|---:|---:|---:|---:|---:|
| 24 | 18 → 17 | 192,000 | 1,931,718 / 2,880,000 | 0.5 |
| 25 | 17 → 16 | 128,000 | 1,194,601 / 1,920,000 | 1.0 |
| 26 | 19 → 17 | 256,000 | 2,533,355 / 3,840,000 | 1.0 |
| 44 | 18 → 17 | 228,571 | 2,297,246 / 3,428,565 | 1.0 |
| 45 | 18 → 17 | 228,571 | 2,244,300 / 3,428,565 | 7.0 |
| 63 | 18 → 16 | 192,000 | 1,819,031 / 2,880,000 | 4.5 |
| 66 | 18 → 17 | 192,000 | 1,867,002 / 2,880,000 | 6.5 |
| 72 | 18 → 17 | 240,000 | 2,480,545 / 3,600,000 | >8 |
| 74 | 18 → 17 | 240,000 | 2,219,559 / 3,600,000 | >8 |
| 103 | 17 → 16 | 228,571 | 2,267,275 / 3,428,565 | 1.0 |
| 111 | 17 → 16 | 160,000 | 1,622,753 / 2,400,000 | 5.5 |

`decomposition.cjs` examines known shortest words in both directions over all three subgroup axes and commuting swaps. The minimum total first-phase lengths are 14, 15 and 14 on cubes 45, 74 and 111 respectively. Cube 111 needs at least one premove to reach 14. Permitting two consecutive opposite premoves reduces the minimum from 13 to 11 on 24, 14 to 13 on 63 and 15 to 12 on 72. These counts refer to direct decompositions of identified shortest words. They omit longer equivalent expressions that shorten during final move merging.

## Changes and controlled comparisons

- **Corner relaxation.** For each remaining phase-one depth through four, build a bound on later subgroup turns using 2,768 permutation orbits and 2,187 twists. Using the saved cursor and two million phase-one operations per miss recovered cubes 24, 25, 26 and 44. Its extra startup, table memory and ordinary leaf traversal were unnecessary for the final candidate.
- **Subgroup suffix join.** At seven moves remaining in a continuation, query the signed radius-seven suffix bank. Test the resulting corner permutation against the remaining subgroup distance before decoding a suffix and running the normal phase-two search. Give the existing last-premove exchange one additional subgroup half-turn in the corner bound. Count an operation per expanded upper node and inspected suffix. Exact first improvements used 836,004 operations at cube 24, 1,460,784 at 25, 1,362,694 at 26 and 1,089,360 at 44. A development run with a 3.5 million ceiling also found cube 103 at 3,348,712. A single new phase order consumes each saved cursor once.
- **Commuting premoves.** The upstream premove loop skips both orders of adjacent opposite faces. Enumerate reduced premove words of length two to four with at least one commuting pair. Normalize that pair and retain an inner side-quarter turn for the existing half-turn exchange. This gives 16, 348 and 6,296 words before input-dependent bounds. With total length through 13 and three million operations per miss, this recovered cubes 24, 63 and 72.
- **Frozen draw allocation.** Run the commuting pass on incumbents of at least 18 moves and the saved-cursor pass on incumbents of at least 17. Split remaining work fairly among eligible cases, ranked by incumbent length. The respective ceilings per draw are 2.8 million and 10.5 million operations. Preserve the signed crowded-draw guard. The final candidate contains the signed initialization and every signed refinement stage before the experimental code. It checks a shorter candidate by replaying cubie moves before updating the in-memory answer.

## Reproduction

The full native replay of candidate `fd6f3bb6f7e32feb4b659201a4b6d100c36fb490` solved 120/120 in 2,003 moves and achieved optimal length on 115. Mean officially rounded score was 838,634, up 4,530. The four improved draw scores rose by 26,144 (set 2), 6,729 (set 4), 14,757 (set 6) and 6,728 (set 7). Six individual solutions improved, on cubes 24, 25, 26, 44, 63 and 72. The other 114 lengths matched the signed release. Native wall times ranged from 29.6 to 83.1 seconds with simultaneous jobs on the host. These measurements establish development score and solution validity. Official single-CPU Docker resource compliance requires a separate timing run. Per-draw scores, lengths of changed answers and output digests are in [development.json](development.json).

From this worktree, run `node research2/corpus.cjs confirmation-hour-v2 0 12 main.ts forensic-final`, then `node forensic/budget/summarize.cjs`. The latter replays each actual output against an independent sticker-move implementation, computes the scored formula and compares all solution lengths with the signed run and frozen oracle. Native replay timing depends on host load. The official package should be timed separately with its single-CPU Docker limits.

`trace.cjs` runs the ordinary increasing-budget experiment. Set the `FORENSIC_OUT` environment variable to the evidence directory. Example options for this driver are `{"tag":"large-sweep","repeat":16,"probes":500000,"work":8000000,"finalBound":true}`. `evaluate.cjs` additionally uses the signed stage records at `$FORENSIC_OUT/stages/{0..11}.json` to re-create each original cursor, checking the fallback and continuation words before switching the phase-one search. Its suffix trial used `{"tag":"bank7-check","onlyMiss":true,"bank":true,"length":7,"work":3500000,"shorter":true,"stop":true}`. `opposite-trial.cjs` independently checks the commuting stage against the signed final incumbents.
