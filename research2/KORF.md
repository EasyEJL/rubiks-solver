# Reproducing Korf's admissible heuristic

Korf solved ten cubes using iterative-deepening A* in the half-turn metric. His heuristic takes the maximum exact distance of all eight corners and each of two complementary sets of six edges. One move can advance several patterns, so adding their distances would overestimate the required moves. He generated his test cubes with 100 random moves. Make.fun uses 16–18. Korf reported an average of 122 billion generated nodes for a complete depth-17 iteration with his tables. [Korf, AAAI 1997, pp. 702–703](https://ai.dmi.unibas.ch/_files/teaching/fs24/ai/material/ai-b09-korf-aaai1997.pdf)

The JavaScript reproduction builds all three tables from the 18 legal moves. The corner implementation uses 48 symmetries and stores about 3.29 MiB including coordinate maps. It covers 88,179,840 raw states, with diameter 11 and mean distance 8.764133684. Generation took 0.37 seconds with the cubie library initialized. The two packed edge distance arrays each use 21,288,960 bytes. Each covers 42,577,920 states, with diameter 10 and mean distance 7.667969525. Building both, including their common move map, took 3.1–3.7 seconds on native Node. All three means and maximum distances reproduce the paper to its published precision. Weighted corner counts were checked exhaustively. The edge test checked 18,000 successor coordinates and distance inequalities against cubie multiplication.

## Equal-depth search on independent bountylike scrambles

The three search modes use the same face-turn ordering, depth bound, goal test and independent sticker verifier. The subgroup mode uses the solver's radius-nine phase-one table over three axes. The combined mode takes the maximum of the subgroup and Korf bounds. An expanded node is a position whose children the search examines. Timings are cumulative wall times on native Node under concurrent load, excluding table construction. These experiments measure individual iterations of IDA*.

| Search and corpus | Korf alone | Three subgroup axes | Combined |
| --- | ---: | ---: | ---: |
| Depth 13, 30 cubes, expanded nodes | 8,421,056 | 376,228 | 298,286 |
| Depth 13, cumulative seconds | 10.38 | 0.81 | 1.03 |
| Depth 14, 12 cubes, expanded nodes | 43,959,168 | 1,838,100 | 1,471,779 |
| Depth 14, cumulative seconds | 66.05 | 3.82 | 5.28 |

At depth 14 the combined search eliminated 20% of the subgroup search's expansions. Checking the stronger subgroup bound first cut combined runtime from 7.11 to 5.28 seconds. The subgroup search still finished faster on this hardware. The competition release uses its spare time to find shorter verified solutions. Offline optimality certification can afford larger tables.

The score-oriented test tried to improve each of the 30 archived research answers of length 18 or greater. The target was one turn below that answer, with 750,000 expansions per cube for each method. All three methods finished with zero shorter solutions at that budget. As a positive control, the original Korf heuristic produced a verified 13-turn solution on a competition-style state whose optimum had independently been certified as 13. That final depth iteration took 427,117 expansions.

```sh
node research2/korf-edges.cjs
node research2/korf-trial.cjs 13 30 .work/korf-13.json
node research2/korf-trial.cjs 14 12 .work/korf-14.json
```
