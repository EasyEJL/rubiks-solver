# Fresh-scramble experiments, November 30

The objectives were score on the final ten-cube draw and a reliable finish within 60 seconds. The comparison used 90 research cubes, 60 secondary screening cubes and a separately seeded 120-cube confirmation corpus. The solver receives only facelets and its current answer. An independent sticker implementation replays solutions. The official checker grades the packaged release in the pinned Node 22 container. The first new release was frozen at `09b3bbf` before confirmation outcomes were opened. The equivalent speed revision was frozen at `7339cb6`. A deliberately difficult stress test motivated a final resource guard in `9cab790`.

| Experiment | Observation | Decision |
| --- | --- | --- |
| Independent optimal search | The archived entry already found shortest answers on 75 of 90 training cubes. Fourteen of its 15 misses had incumbents of at least 18 moves. The achievable training mean was 839,408. | Prioritize long incumbents with a whole-draw limit. |
| Local sequence repair | All 756 contiguous subsequences of lengths 9 through 15 in the 15 improvable answers were already shortest. | Concentrate on changing larger portions of an answer. |
| Alternate axes and premove restarts | Two standalone symmetry restart portfolios found zero shorter answers on 60 cubes. | Keep the existing axes and inverse search. |
| Repeated two-phase continuation | On 90 research cubes, progressively raising probe budgets found some improvements only at the most expensive levels. | Retain continuation as a comparator. |
| Likelihood-ranked move prefixes | The widest version gained 6,624 points on 90 research cubes and 1,121 on 60 unseen screening cubes. An individual training draw took 36 extra seconds. | Use two four-piece walk-count tables. Cap the broad search to two cubes and the expensive two-ended search to one. |
| Six-turn and eight-turn subgroup join | The wider research setting improved five of 90 answers. A seven-turn left side and a nine-turn right side gave lower returns per second. | Search up to two remaining long answers with the 6+8 join. |
| Learned inverse moves | A 28,000-step policy trained on 43 million self-generated positions. Its best three-turn configuration gained about 3,308 points on 60 research cubes. A 100,000-step relational model and two-ended neural beams offered little independent coverage. | Use runtime-generated pattern counts in the release. Archive training, quantized inference and deterministic SIMD experiments. |
| Chinese FMC subgroups | A two-ended search fixing a corner block and edge orientations gained 3,707 points over 90 cubes. Plain edge-orientation searches and several other central subgroups gained zero. | Retain the overlapping subgroup experiment for future portfolios. |
| Russian-language diffusion and exact searches | A smarter exact search end increased throughput. A seven-turn exact lookup fit in RAM. Costly broader searches found few unique gains. | Use the likelihood idea for ordering. Keep large exact lookups offline. |
| Korf's three pattern databases | All three reproduced the published distance statistics. Three subgroup-axis bounds expanded 23.9 times fewer nodes than the Korf bounds over twelve depth-14 iterations. Adding the piece tables to the subgroup bound further cut expansions by 20%, with higher elapsed time. | Preserve the implementation and comparison. |

The English-language work compared Korf, Kociemba, Rokicki and Tronto's account of recent exact solvers. A native build of egg-solver at `ed726e2` served as an offline optimum reference. Its 1.81-GiB h6 table took 134 seconds to generate with multiple cores. Solving the 90 research cubes took 36.6 seconds with four threads once that table existed. Each reported witness passed an independently implemented sticker replay. [Tronto's comparison](https://sebastiano.tronto.net/blog/2026-11-24-cube-solvers/) · [egg-solver source](https://github.com/ArhanChaudhary/egg-solver/tree/ed726e2f9736b42550da1dbc84ba10dfbedcb11f) · [Korf reproduction](KORF.md)

The Russian research covered the CayleyPy authors' original papers, code and Russian presentation. The Chinese research covered instructions on inverse-state switching and an annotated competitive solve, with Chinese searches through Baidu and Bing. The production snapshot contains JavaScript and its licensing and ownership files. All its lookup tables are generated after startup. [Russian sources and trials](RUSSIAN.md) · [Chinese sources and trials](CHINESE.md) · [Likelihood comparison](LIKELIHOOD.md) · [Speed experiments](PERFORMANCE.md)

## Exact-solver resource check

With one CPU and 512 MiB, the native h0 table built in 2.5 seconds using about 29 MiB for pruning data. Only one of the ten training positions returned an optimal answer in a subsequent 55-second search. The h2 table needed 50.9 seconds to generate and peaked at 0.33 GiB. It returned two optimal answers within a combined 58-second build-and-search window. Both measurements used the same ten facelet strings. The native programs are reference experiments. The competition accepts Node source and counts initialization in its 60-second wall. [Reference table sizes and execution modes](https://github.com/ArhanChaudhary/egg-solver/blob/ed726e2f9736b42550da1dbc84ba10dfbedcb11f/docs/guide/OVERVIEW.md)

## Held-out result and stress test

The first frozen search raised the mean official score from 830,770 to 834,104. The gain was 3,334, with a descriptive paired draw-level bootstrap interval of 561–7,200 points. Five cubes improved, including one by two turns, and 115 retained their length. An independent exact solver verified that each improvement reached optimal length. The result recovered 30.6% of the available point gap and attained the mathematical score ceiling on six of twelve draws. The previous entry attained it on four. The house baseline averaged 586,701 and lost on each draw.

After the stress guard was frozen, both releases also ran on two additional fresh draws using seed `replication-hour-v3`. All twenty outputs matched byte for byte. The independent h6 solver certified every one as shortest. Both averaged 834,211 points and 16.8 moves there. Across the full fourteen fresh draws the previous entry averaged 831,262 and the new entry averaged 834,120. The new release was optimal on 129 of 140 cubes, up from 124. Eight of fourteen whole draws reached the mathematical ceiling.

The public board at 23:54 UTC on November 30 showed 184 entrants tied at the certified practice ceiling of 843,270. The 717-byte leader's title described a practice cache and a general fallback. Its withheld source and practice result provide no estimate of its fresh-draw performance. The final top-50 cutoff depends on other entrants' unseen results. [Practice leaderboard](https://make.fun/api/competitions/rubiks-cube-solver-01-run-20261129/leaderboard)

Two early calibration runs under concurrent load hit the 60-second wall. The speed revision used symmetry representatives in the main recursive search and a permutation lookup for corner composition. A synthetic set cycling four known hard positions still took 57.04 seconds. The final guard switches to the cheaper prefix search if at least three incumbents exceed the generator's 18-turn bound. The same stress finished in 32.27 seconds with byte-identical solutions. The guard did not activate on any of the 12 representative confirmation draws. Local timings vary with host load. [Independent audit](../AUDIT.md)

The remaining score opportunity is concentrated in eleven nonoptimal answers across the fourteen fresh draws. The cost of identifying those cases matters as much as shortening one. The short-join optimization saved 12.8% of that component in a twenty-cube comparison. Its effect on the complete release is still unmeasured. No competing solver's fresh-draw outputs are public yet.

## Reproduction

Place the official kit at `.work/kit` and use the pinned image specified in `dev/container-bench.cjs`. The research corpus builder saves independently replayed incumbent words. The following examples are shell commands from the research checkout.

```sh
mkdir -p .work/release
git show de2e53334fa44a77c3f94b3f2b15ff31ac453287:main.ts > .work/release/main.ts
node research2/corpus.cjs research-hour-v2 0 9
node research2/corpus.cjs screen-hour-v2 0 6
node research2/test-perimeter.cjs research-hour-v2 0 90 6 8 1500000 12 6 18 .work/perimeter.json
node dev/container-bench.cjs --commit 9cab790 --seed confirmation-hour-v2 --sets 12 --repeat 2 --official
python research2/train-policy.py --steps 28000 --output .work/model-prototype.json
python research2/train-policy.py --relative --steps 100000 --output .work/relative-policy.json
```
