# Solver experiment ledger

Each valid solution earns `200 + 800 × min(1, par / moves)²` points. The ten-cube score is 1,000 times the mean, rounded once. Scrambles have 16–18 turns and par is two turns below the scramble length. A 14-move solution therefore always earns full credit. The solver gets only the facelets. It obtains a solution for every cube before refining any of them, then assigns work by deterministic counts. The whole set shares one CPU, 512 MiB and 60 seconds. Equal scores go to the smaller snapshot, then the earlier receipt. [Competition rules](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

## Measurements

Independent draws use named, reproducible random streams and the published move-selection rules, including the ordering of commuting opposite turns. On the same streams our sticker generator reproduced 1,000 kit draws exactly, and our verifier agreed with the kit on 5,000 answer verdicts. Each numbered set below contains ten cubes. Docker timings cover a complete process in the pinned Node 22 image with the competition resource limits. Native timings come from the development machine and serve only as local comparisons.

| Snapshot or solver | Corpus | Mean score | Moves per cube | Mean seconds per set |
|---|---|---:|---:|---:|
| Kit house two-phase 1.0.0 | Practice, native | 564,967 | 21.80 | 1.04 |
| Kit house two-phase 1.0.0 | `holdout-v1` sets 0–11, native | 584,562 | 21.59 | 0.84 |
| min2phase, 8,000 refinement probes, `9c23dab` | Practice, Docker, two runs | 787,563 | 17.30 | 3.11 |
| Same baseline | `tuning-v1` sets 0–3, native | 754,272 | 17.88 | 2.43 |
| Shared symmetry-reduced pruning table and bounded two-phase search, `e1be963` | Practice, Docker, two runs | 823,193 | 16.70 | 10.08 |
| Search both ends of a solution around a subgroup finish, `2f8e6e9` | Practice, Docker, two runs | 828,887 | 16.60 | 24.24 |
| Same snapshot | `tuning-v1` sets 0–2, Docker | 825,537 | 16.80 | 23.26 |
| Same strategy | `tuning-v1` sets 0–5, native | 827,465 | 16.70 | 18.23 |
| Final submission, `de2e533` | `tuning-v1` sets 0–5, native | 832,547 | 16.63 | 25.08 |
| Final submission, `de2e533` | `holdout-v1` sets 0–11, official Docker scorer, two runs each | 832,981 | 16.75 | 30.44 |

The final end-to-end tuning replay found shorter solutions on four of 60 cubes and retained the previous lengths on the other 56. Increasing the search radius improved the six-set mean by 5,082 points even though the public practice score stayed at 828,887. The held-out runs began after the release commit was frozen.

## Paired experiments

- **Local repair.** On 60 `repair-experiment` cubes, a depth-four repair pass left the 763,666 starting score unchanged. Spending comparable time on additional two-phase probes reached 780,397. Mean extra cost was 102 and 107 ms per cube, respectively.
- **Subgroup joins.** On 50 `join-v1` cubes, matching five-turn and seven-turn word banks around a subgroup solution lifted 800,715 to 810,983. Additional two-phase probes on the same starting solutions reached 804,685. The two refinements averaged 175 and 176 ms per cube.
- **Larger word banks.** On 40 `radius8-v1` cubes, increasing the outer radius from seven to eight improved 812,432 to 819,179. Searching radius nine on remaining incumbents of at least 18 moves reached 822,110. The radius-nine pass added 0.80 seconds per cube averaged over all 40. On 60 saved `tuning-v1` incumbents, the successive radius-eight and selective radius-nine passes raised 827,465 to 830,305 and 832,547. These are isolated refinements on identical starting solutions.
- **Scramble likelihood.** Ranking short prefixes by evidence from the random-walk generator, then trying two-phase continuations, raised the same 60-incumbent score from 827,465 to 830,349 at 2.56 additional seconds per set. Overlapping improvements from different refinements must be measured together.
- **Beam search.** A two-ended beam of width 2,500 saved two moves total on the first ten `tuning-v1` cubes at 5.2 seconds per set. On the next ten, a width of 1,400 saved zero. Adding nine four-edge pattern databases also saved zero on that second set. Subgroup joins had the stronger paired results.

Profiling the phase-one recursion led to sharing a single coordinate table between searches and deferring cubie copies until the prefix passed its distance bound. At 8,000 probes the ten-cube search component fell from roughly 2.49 to 0.44 seconds, with about 0.60 seconds added at startup. The saved work made deeper deterministic searches feasible. The release also stores symmetry-equivalent prefix words once and checks corner permutations before constructing an expensive middle search.

## Exact search and the practice ceiling

The offline solver built the complete phase-one distance table under the 16 symmetries that preserve the U/D axis. The histogram across all 140,908,410 entries matched the published counts at every depth. It searched increasing depths with admissible bounds from three axes and the inverse state, starting from independently verified two-phase upper bounds. Each cube finished with an explicit solution and all shorter lengths ruled out. The general algorithm read no target lengths. [Kociemba’s optimal solver](https://kociemba.org/math/optimal.htm) · [Published histogram](https://kociemba.org/math/distribution.htm)

The certified half-turn distances for i001 through i010 were **16, 17, 16, 15, 17, 16, 16, 17, 17, 17**. Independent sticker replay solved all ten and the official scorer awarded **843,270**, the practice ceiling. The proof expanded 273,710,929 nodes. The most expensive cube alone took 179 seconds in the three-worker offline run. The submission budget therefore limits search, and the unseen draw has its own score ceiling.

The search design draws on Korf’s pattern databases, Kociemba’s two-phase decomposition, min2phase’s implementation and Rokicki’s inverse-state pruning. The universal 20-turn HTM bound is looser than this generator’s 18-turn bound. [Korf](https://cdn.aaai.org/AAAI/1997/AAAI97-109.pdf) · [Kociemba](https://kociemba.org/math/imptwophase.htm) · [min2phase](https://github.com/cs0x7f/min2phase) · [nxopt](https://github.com/rokicki/cube20src/blob/master/nxopt.md) · [Cube20](https://www.cube20.org/)

## Reproduction

From the research checkout, unpack the official kit under `.work/kit`. The Docker checks also require the pinned Node image identified in `dev/container-bench.cjs`. The last command writes per-instance witnesses, lower bounds, expansions and input hashes.

```sh
node dev/bench.cjs --verify-kit --kit .work/kit
node dev/bench.cjs --seed tuning-v1 --sets 6 --json .work/reproduced-tuning.json
node dev/container-bench.cjs --commit 2f8e6e9 --practice --official --repeat 2
node dev/verify-practice-optimum.cjs .work/kit .work/optimal-practice.json 3
```

## Remaining opportunity

The main unresolved problem is choosing which long incumbents deserve another search. In the held-out evaluation ten solutions were longer than the generating scramble, so at least ten could be improved. The program sees only the facelets and the current solution. A ranking model would need to earn its cost against the incumbent-length rule on a new, untouched corpus. Increasing every search limit consumes the remaining hosted time margin on the whole set.

See the [README](README.md) for final submission measurements and the [per-draw report](benchmarks/20261129.json) for scores, lengths, timings and replay hashes.
