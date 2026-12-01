# Independent solver audit

## Competition contract

A ten-cube execution shares one CPU, 512 MiB without swap, a 64-process ceiling and 60 seconds of wall time. Node 22 reads facelets from the read-only input, and the solver writes move tokens to the output directory. The grader executes the same snapshot twice and requires byte-identical answers. A timeout forfeits the entire set, even if the program wrote ten valid preliminary answers. The leaderboard uses snapshot size and then receipt time to break exact score ties. [Official bounty and rules](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

The reviewed entry writes a valid two-phase answer for every input before building its larger tables. It orders the inputs by name, uses fixed work counts to bound later passes, and checks new ranked-prefix and perimeter solutions by replay. The two environment reads select the documented local input/output directories. The copy of upstream min2phase includes an exported random-cube generator that is unreachable from the solving entry. The submission code reads neither the clock nor reference data. The offline scoring, corpus generation, native optimum solver and benchmark clocks live outside the submission.

## Equivalence and replay

The fast phase-one traversal tracks the current flip/slice orbit, the corner twist in its representative frame, and the symmetry mapping the physical state into that frame. For a physical move, it conjugates the move into the stored frame, takes the representative's transition, then applies the child's symmetry to the twist. Composing the two symmetries yields the new frame. The table assigns identical distances to equivalent states. The loop still visits physical moves in the original order, uses the same last-face exclusions and debits the same work count.

On 40 paired `research-hour-v2` cubes, original and accelerated phase one returned identical move strings, probe counts, work consumption and finished flags. The full ten-cube driver with only the phase-one change produced byte-identical files on two independent draws, scoring 856,129 and 814,279. Native Windows Node 24 timings fell from 24.04 to 20.64 seconds on the first draw and from 43.99 to 32.04 seconds on the second. A separate exhaustive test compared all 40,320 corner and all 40,320 edge permutation-to-symmetry mappings in the accelerated phase-two setup against the upstream implementation. All 480 baseline and refined answers across 240 generated cases passed independent sticker replay.

The first score candidate, `09b3bbf`, was frozen before opening outcomes from the 120-cube confirmation corpus. It improved five answers over the preceding entry and preserved the other 115 lengths. An offline native HTM solver using an h6 table certified the optimum of every confirmation cube. A sticker implementation independent of both cubie solvers accepted all 120 witnesses. The mean optimal length was 16.65, and the mean theoretical ceiling was 841,660.33. The candidate achieved 834,104 and reached the shortest length on 109 cubes. Twelve draws provide a finite estimate of performance on a fresh final draw. [Exact solver source](https://github.com/ArhanChaudhary/egg-solver/tree/ed726e2f9736b42550da1dbc84ba10dfbedcb11f)

## Runtime stress

The stress set cycles four distinct generated research positions whose previous solver answers were 19 moves long until all ten input slots are filled. This deliberately pushes every slot into the long-incumbent search. Repetition makes it a runtime stress test. Its score does not estimate competitive standing.

The unguarded release `7339cb6` solved all ten in 57.037 seconds in the pinned Node 22 image with the official CPU, memory, process, mount and network restrictions. Native execution took 33.781 seconds and produced the same output digest. All ten 19-move solutions passed sticker replay. About the first 20 seconds of the Docker run may have overlapped another host workload. The local wall measurement is sensitive to CPU contention and V8 version.

The guarded release `9cab790` counts the current answers of 19 or more moves after the radius-nine refinement. When three or more remain, it uses the short prefix budget for all ranked candidates and skips the final perimeter search. The decision depends entirely on current solution lengths. Smaller workloads take the same branches as the preceding release. A hard draw may lose an improvement that the broader search would have found.

The guarded package used **32.273 seconds** on the identical ten inputs with the same pinned restrictions. Both releases returned exactly the same output bytes, with aggregate digest `4842a6d2aa04f4a8a61ea2e70b282e08dfb4e4976c4b1b074cb70d18300d6ee2`. The 24.764-second reduction left 27.727 seconds of observed local headroom. Each figure comes from a single timed stress execution. The guarded snapshot contains five files totalling 103,231 bytes with their paths. Its README identifies corresponding source revision `78a8a05`.

Reproduce the stress after generating the `research-hour-v2` baseline with `research2/corpus.cjs`.

```sh
node research2/ru-stress.cjs 7339cb6df496792c156c53340f6a7770190ff61b
node research2/ru-stress.cjs 9cab790d1847a3c83d1fb4806cd56b4ae8390bf5
```
