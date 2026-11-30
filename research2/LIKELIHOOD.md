# Likelihood-guided refinement

The solver estimates which three turns might undo part of a 16–18-turn scramble. It counts reduced random walks over two four-piece patterns, viewed under cube rotations and inversion. The first pattern contains a corner and its three incident edges. The second contains two adjacent corners and two edges. Combining these likelihoods with six phase-one distance bounds ranks prefixes for bounded two-phase searches. A nineteen-move incumbent also gets a two-turn search from each end. Candidate acceptance requires replay on the original cube. Takano’s work on recovering random scrambles motivated estimating inverse moves; the counts here come from the transition graph and require no neural weights. [Takano, TMLR 2023](https://openreview.net/forum?id=bnBeNFB27b)

| Corpus | Cubes improved | Incumbent | Refined | Mean extra time per cube | Slowest extra time per set |
| --- | ---: | ---: | ---: | ---: | ---: |
| Research, 90 cubes | 8 | 825,945 | 832,568 | 1.340 s | 36.185 s |
| Previously unseen screen, 60 cubes | 1 | 835,454 | 836,575 | 1.066 s | 18.651 s |

The independently replayed paired gains round to 6,624 and 1,121, respectively. Pattern initialization took 0.556 and 0.484 seconds in the two runs. Exclusive timings of this additional stage were measured natively under concurrent host load. Its widest settings require a whole-set budget before integration with the 60-second grader.

On the research corpus the wide, one-ended pass recovered cubes 4, 8, 10, 13 and 41. Short treatment of seventeen-move incumbents added 22. Two-ended treatment of nineteen-move incumbents added 36 and 78. The independent screen improved cube 27 from eighteen moves to seventeen. These are zero-based research indices, and the solver never reads them. The earlier two-piece prior, large corner and edge projections, exact suffix beams, subword repair and missing-face coset joins provided insufficient additional coverage. A smaller 48-candidate pass retained cubes 4, 8 and 41 on the research corpus.

To reproduce, populate `.work/hour-baselines/<seed>/<set>/result.json` with independently generated cubes and the archived incumbent’s actual moves. Run the following commands from the source checkout. The benchmark replays every answer with the separate sticker verifier.

```sh
node research2/policy-final-bench.cjs research-hour-v2 9 final-v2
node research2/policy-final-bench.cjs screen-hour-v2 6 final-screen
```
