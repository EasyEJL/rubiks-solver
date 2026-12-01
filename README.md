# Rubik's Cube solver

A deterministic Node 22 solver for ten 16–18 turn scrambles, developed for the [November 29 Make.fun bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129). Every turn of one face costs one move, including a half turn. The final draw is fresh. Shorter verified solutions earn more points until they reach the scorer's par.

## Fresh-scramble research, November 30

The new solver ranks three-turn prefixes using random-walk counts for small groups of pieces, then tries bounded continuations. A second pass joins six-turn and eight-turn sequences around a subgroup solution. Both passes allocate most of their work to the longest current answers. The program first writes a valid answer for every cube and replays new refinements before accepting them.

On twelve previously unseen draws, the new submission improved the mean from **830,770 to 834,104**. An independent optimal solver placed the ceiling at **841,660** on these same 120 cubes. The new strategy found shortest solutions on **109 cubes**, up from 104. It improved five cubes, matched the other 115 and scored higher on four of the twelve draws. On twenty more fresh cubes both solvers were already optimal.

Make.fun graded the signed November 30 entry at **828,887**, with all ten practice cubes answered and prize eligibility confirmed. Its two hosted executions totaled 99.225 seconds, averaging 49.61 seconds per execution against the 60-second limit. The hosted snapshot reports 103,183 bytes. The conservative local count including filenames is 103,231. [Official entry and receipt](https://make.fun/s/01a22ef2-1297-715d-9c14-b550e5cc4dcc)

All 24 official-container confirmation runs of commit `9cab790` passed. They averaged 37.25 seconds per draw and peaked at 47.48 seconds. Two runs per draw returned byte-identical solutions. The deliberately hard stress draw finished in 32.27 seconds using the final resource guard. [Per-draw results](benchmarks/20261130.json) · [Research ledger](research2/README.md) · [Korf reproduction](research2/KORF.md)

## Previous entry, November 29

Make.fun graded the signed [78,949-byte submission](https://github.com/EasyEJL/rubiks-solver/tree/de2e53334fa44a77c3f94b3f2b15ff31ac453287) at **828,887** and marked it prize-eligible in practice. Its two hosted executions used 80.42 seconds in total, averaging 40.21 seconds per ten cubes against a 60-second limit per execution. On eight public cubes it found a shortest solution. On each of the other two it used one extra move.

| Evaluation | Solved | Mean score | House mean score | Mean solution length |
|---|---:|---:|---:|---:|
| Public practice | 10/10 | 828,887 | 564,967 | 16.60 |
| Twelve held-out draws | 120/120 | 832,981 | 584,562 | 16.75 |

The build was frozen before the held-out evaluation. All twelve scores beat the house on the same cubes. Individual draws scored 809,540–871,670. Across 24 one-core Docker executions, the mean was 30.44 seconds and the slowest was 36.71. Both executions of every draw produced byte-identical solutions and agreed with the official scorer and independent sticker replay. On 110 of the 120 cubes, the answer was at least as short as the generating scramble. [Per-draw measurements and output hashes](benchmarks/20261129.json) · [Experiment ledger](EXPERIMENTS.md)

## Search

The solver first finds and writes a valid two-phase solution for every cube. It then builds a symmetry-reduced pattern database out to radius nine. This measures how far a cube is from the subgroup that the second phase can solve. Three choices of axis, the inverse position and bounded premoves provide alternative ways into that subgroup.

The two-ended search tries short sequences on each side of the cube. It groups right sequences by their effect on the subgroup coordinates and joins only matching left sequences. The remaining middle position lies in the subgroup, where a smaller search and a corner-permutation bound can reject expensive pairs. Every proposed join is replayed on the original cube. Longer incumbents receive more of the remaining search budget. Fixed node and probe limits keep move selection deterministic across machines.

## Run and verify

Use Node 22. The competition process reads `/input/<id>/cube.txt` and writes `/output/<id>/solution.txt`. Local replays can set `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR`. The solver has no runtime dependencies to install.

```sh
node main.ts
node dev/bench.cjs --seed example --sets 4
```

The bench generates its own scrambles and replays the answer using independent sticker permutations. For the restricted Docker replay, place the official kit under `.work/kit`, pull the kit's pinned Node image and supply the Git revision to freeze. Each repeated run uses a new container.

```sh
docker pull node@sha256:de170b39439eb0e5a3444ad7d60b015614a381e10fecae2e30ec9e735122f38d
node dev/container-bench.cjs --commit de2e53334fa44a77c3f94b3f2b15ff31ac453287 --practice --repeat 2 --official
node dev/container-bench.cjs --commit de2e53334fa44a77c3f94b3f2b15ff31ac453287 --seed holdout-v1 --sets 12 --repeat 2 --official
node dev/verify-practice-optimum.cjs .work/kit .work/optimal-practice.json 3
```

The last command is an offline exact search. It exhausts all shorter depths and independently replays every witness. The ten public positions have optimal lengths of 16, 17, 16, 15, 17, 16, 16, 17, 17 and 17. Their score ceiling is **843,270**. The production program has no practice lookup and its bounded search can finish above optimal length.

## Submission build

The public source retains the verifier, experiments and offline proof program. The submission branch contains the standalone JavaScript entry, its corresponding-source link, ownership declaration and license. Build from a clean checkout of the desired source commit.

```sh
npm install --prefix .work/build --no-audit --no-fund esbuild@0.25.10
node dev/build-entry.cjs .work/release .work/build/node_modules/esbuild
```

The modified two-phase engine derives from Shuang Chen's min2phase.js. The complete work is distributed under GNU GPL version 3. [Attribution](NOTICE) · [License](LICENSE)
