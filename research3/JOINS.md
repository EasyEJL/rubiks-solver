# Structural audit of the 11 missed optima

The reference is the signed 103,231-byte solver on its original 120-cube confirmation corpus. That corpus became development data for this experiment. All 13 shortest canonical words for the 11 misses were independently sticker-verified. Each was expanded over the possible orders of commuting opposite turns. A geodesic cannot contain three consecutive moves about a single axis, since two must share a face and can combine.

For each sequence, the audit tested the three possible phase-two axes, ordinary and inverse search frames, and every possible maximal central subgroup run, including empty runs. Both stored flank words start outside the subgroup at their boundaries. The phase database gave the exact coset distance through depth nine. The symmetric word bank and the actual depth-eight and depth-nine extension functions supplied membership and tail order. Per-instance stage traces identified whether an eligible search actually ran.

| Cube index | Incumbent / optimum | Decisive geometric or search restriction | Frozen result |
|---:|---:|---|---:|
| 24 | 18 / 17 | The balanced 6/8 split has flank distances 3/7. A 2/9 split reaches distance 7 on its nine-turn side. | 17 |
| 25 | 17 / 16 | The best balanced split needs 7/8. A 4/10 split is outside the new depth-four budget. | 17 |
| 26 | 19 / 17 | A 7/7 split has distances 7/5. The balanced stage allows only one extra move per flank. | 18 |
| 44 | 18 / 17 | The 5/8 split has distance 7 on the long flank. The witness ranks 502nd in the simple detour extension. A 4/9 split has distance 6. | 17 |
| 45 | 18 / 17 | The shortest balanced flanks are 8/8 around one central move. The smaller flank lies outside the selected joins. | 18 |
| 63 | 18 / 16 | The 5/8 split needs an eight-turn flank at distance 7. The standard nine-turn alternative ranks 13th, beyond its four-tail allowance. | 16 |
| 66 | 18 / 17 | A shortest 7/7 split fits the balanced bank, but the cube missed the four-cube allocation. Another split uses 5/8 with long-flank distance 7. | 17 |
| 72 | 18 / 17 | A 6/8 split has distances 5/6. Its nine-turn geodesic alternative is 11th, beyond the four-tail allowance. | 17 |
| 74 | 18 / 17 | The shortest balanced flanks are 8/8 around one central move. | 18 |
| 103 | 17 / 16 | A 6/8 split has distances 6/7. Its shortest standard nine-turn flank ranks fifth. | 16 |
| 111 | 17 / 16 | A 5/9 split has a geodesic nine-turn flank ranked third. The original nine-turn stage did not select this cube. | 17 |

Across all witnesses and commutations, the original five/eight, seven/seven, five/nine, and six/eight stages admitted zero shortest words on their actually allocated cubes. Consequently their later pair caps could not recover these words. An admissible shape is still only a necessary condition for a capped search to find a candidate.

## Candidate

The final stage takes up to four longest incumbents of at least 17 moves. For each, it examines five/eight, four/nine, and three/ten-turn flank limits in that order, ending once an answer reaches 16 moves. A right flank consists of one, two or three free turns plus an indexed seven-turn suffix. The number of suffixes and pairs is bounded per search. Eight-turn flanks at distance seven get 32 suffix attempts. The two longer searches cap both their total suffixes and their allocation to a single first move.

A right endpoint carries its inverse corner permutation in the existing seven-turn bank. Appending the extra moves to that small coordinate allows a subgroup corner-distance check before constructing the full cubie state for a pair. Accepted solutions are replayed against the original cube. All search decisions use facelets, incumbent length, existing geometry tables and fixed operation budgets.

The signed baseline's mean was **834,104**. The new stage produced **838,813** on these 12 draws, versus a certified ceiling of **841,660**. Seven answers shortened and six reached optimality. All 120 final answers passed independent sticker replay. Rounded per-draw changes were **0, 0, 12,422, 0, 6,729, 0, 21,485, 6,728, 0, 0, 9,135, 0**. Incremental search averaged 2.39 seconds per draw and peaked at 3.85 seconds in the native benchmark. This includes per-draw preparation on the existing tables. The initial stages and Node startup are excluded.

An eight-turn-only trial with a 32-tail cap found indices 63 and 66. A four/nine-only trial found 24, 44 and 63. A three/ten-only trial found 24, 26, 72 and 103. The four-cube limit retained all these gains. Wider depth-five joins at distance nine cost substantially more time. Ten-turn right flanks paired with four or five left moves and a balanced eight/eight pass remain untested in the release.

## Reproduce

Generate the signed solver's stage traces on the original twelve draws and the offline solver's canonical shortest-word lists. Each trace is a JSON array of ten objects with `id`, `cube`, `par`, `moves` and `stages`. The witness input has `set`, zero-based `i`, zero-based `index`, `cube`, `par`, `optimal` and `words` with arrays of move tokens. Run from this checkout.

```sh
node research3/join-forensics.cjs /path/to/all-optimal.json /path/to/stages /path/to/coverage.json
node research3/bench-detours.cjs release /path/to/stages /path/to/results.json
```

No independent fresh evaluation was used to choose these settings.
