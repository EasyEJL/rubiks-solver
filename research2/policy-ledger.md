# Generator-conditioned prefix search

The public generator draws 16–18 accepted face turns. These experiments use cubie coordinates to estimate which few turns might undo part of this walk, then test the resulting position with a real search. Takano (2023) trained a model to predict inverses of random scrambles and used its predictions in a beam search. Here, most estimates come from finite random-walk transition counts on small cube projections. [Takano, TMLR](https://openreview.net/forum?id=bnBeNFB27b)

The two retained patterns track one corner and its three incident edges, or two adjacent corners and two edges. Each piece has 24 possible oriented positions. The 18-move adjacency operator supplies counts of walks with consecutive turns on different faces. If A is that operator, the reduced walk counts satisfy K(0)=I, K(1)=A, K(2)=A²−2A−18I, and K(d)=(A−2I)K(d−1)−15K(d−2) thereafter. The two terms subtract a same-face turn that merges with, or cancels, the previous one. This estimates the competition walk's likelihood. It deliberately omits the competition's ordering of opposing faces, so it never supplies a pruning bound.

Multiple cube rotations reuse each pattern and the inverse contributes a second view. The candidate phase ranks three-turn prefixes with the two log-likelihoods and six phase-one distance estimates. It then applies bounded two-phase continuations. Incumbents of length nineteen or above get a separate pass that removes two turns from each end. Every replacement must solve the original input under direct cubie replay. The benchmark also moves face stickers independently.

## Controlled trials

All rows below use the actual frozen incumbent on 90 independent cubes drawn as nine ten-cube sets from `research-hour-v2`. The incumbent scored 825,945. Mean stage timing is native wall time under concurrent research load. The timed stages exclude common baseline computation. Reproduction programs are `policy-eval.cjs` and `policy-final-bench.cjs`.

| Method | Score gain | Mean ms per cube |
| --- | ---: | ---: |
| Existing two-piece generator prior | 0 | 148 |
| Two four-piece likelihoods with 20 probes groups of size 1,500 per direction | 2,205 | 263 |
| Two-ended 2+2 with 28 probe groups, basic ranking | 3,056 | 516 |
| Three-turn pass on incumbents of at least 18, 48 groups of 2,800 | 3,026 | 837 |
| Three-turn pass on incumbents of at least 18, 120 groups of 3,000 | 4,494 | 2,212 |
| Two-ended 2+2 on incumbents of at least 18, 90 groups of 3,500 | 3,631 | 1,822 |
| Guided first-phase search with a calibrated neighbor-distance histogram | 2,176 | 242 |
| Long contiguous incumbent windows with exact and two-phase repair | 0 | 127 |

Full-corner and designated-slice-edge probability kernels, longer one-ended or alternating beams, and five-face constrained searches did not add sufficient independent coverage. Of 3,000 separate calibration scrambles, 429 omitted a face. Restricted four-piece probabilities placed an actual omission in the top two choices on 247 of those 429. The restricted 6+7 and 6+8 joins added zero on 90 despite this predictive signal.

The parameter screen measures a selected research cohort and does not establish the gain on the hidden draw. The separate `screen-hour-v2` cohort uses settings frozen before looking at its results. Final tuning and screen summaries can be reproduced with `node research2/policy-final-bench.cjs research-hour-v2 9 <label>` and the corresponding independent seed and set count. The input directory must contain actual incumbent words in the per-set result files, produced by the archived cohort runner.

The final policy scored 832,568 against the 825,945 incumbent on all 90 research cubes, for an unrounded paired gain that rounds to 6,624. Eight cubes improved, including one by two moves. The build took 0.556 seconds. The refinement stage averaged 1.340 seconds per cube, and its slowest ten-cube research set took 36.185 seconds. On the separately drawn, previously unseen 60-cube screen, the same policy scored 836,575 against 835,454. One cube improved. The build took 0.484 seconds, mean stage time was 1.066 seconds per cube and the longest ten-cube stage took 18.651 seconds. All 150 outputs passed independent sticker replay. A full unlimited pass should only be combined with the competition baseline after checking complete-run timing in the grader container.
