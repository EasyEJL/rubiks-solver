# Rubik's Cube solver

This is a deterministic Node 22 entry for the [November 29 Make.fun Rubik's Cube bounty](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129). One process solves ten 16–18 move scrambles. It builds its pruning tables from cube moves at startup and writes a space-separated half-turn-metric solution for each cube.

Run `node main.ts` with the kit's `/input` and `/output` mounts. The local replay variables are `MAKEFUN_INPUT_DIR` and `MAKEFUN_OUTPUT_DIR`. There are no runtime dependencies to install.

The two-phase engine derives from Shuang Chen's GPL-3.0 min2phase.js. The solver shares a symmetry-reduced phase-one distance table across its search routines. See [NOTICE](NOTICE) for the upstream revision. The independent benchmark moves individual stickers to check the solution returned by the cubie-based search. Run `node dev/bench.cjs --seed example --sets 4` for four fresh sets.
