# Why the signed solver missed eleven shortest solutions

The November 30 signed solver reached the shortest half-turn-metric solution on 109 of the 120 development cubes. Its mean official score was 834,104. The attainable mean on these draws was 841,660. Replaying the signed search with stage observers reproduced all twelve archived output digests, including move order and whitespace. The independent h6 search exhausted the optimum depth on each cube, and the separate sticker implementation replayed every returned optimal word.

## Evidence for each missed cube

Indices below are zero-based in the original ordered corpus. “Tried” is the number of three-turn candidates the signed likelihood stage allowed in each direction. Ranks start at one. Forward and reverse columns show the highest-ranked opening of any shortest solution. “Forced” gives the shortest result achievable when trying all shortest openings through the **same signed continuation** at its original allowance. We included all adjacent opposite-face reorderings that could change the opening. A successful forced test isolates a ranking or allocation failure in that stage. Multiple stages can miss the same cube for different reasons.

| Cube | Signed → shortest | Tried | Best forward / reverse rank | What the replay established |
| ---: | ---: | ---: | ---: | --- |
| 24 | 18 → 17 | 4 | 1 / 299 | Forward rank 1 was tried and returned 22. Forcing reverse rank 299 returned 17. More ordinary probes also recovered 17. |
| 25 | 17 → 16 | 4 | 2067 / 181 | Both openings fell outside the shortlist. The forward opening finished in 16 once forced. A longer ordinary search also reached 16. |
| 26 | 19 → 17 | 48 | 1038 / 59 | Reverse missed the cutoff by eleven positions. Forcing either direction returned 17. The detour join alone found an intermediate 18. |
| 44 | 18 → 17 | 48 | 1203 / 1494 | Both openings ranked far below the cutoff. Either returned 17 within the signed finishing allowance when forced. |
| 45 | 18 → 17 | 48 | 1285 / 147 | The reverse opening finished in 17 when forced. The forward opening returned 25 at the same allowance. |
| 63 | 18 → 16 | 4 | 22 / 165 | Forward returned 21 when forced, reverse returned 16. A detour outside the original monotone subgroup approach also reached 16. |
| 66 | 18 → 17 | 4 | 915 / 519 | There are two distinct shortest words. The successful forward opening ranked 2138. A balanced seven-plus-seven subgroup split was possible, but this cube missed that pass's per-draw selection. |
| 72 | 18 → 17 | 48 | 2 / 150 | Forward rank 2 was actually tried and returned 22. The reverse opening finished in 17 when forced. A bounded exact continuation succeeded on the already-ranked opening. |
| 74 | 18 → 17 | 4 | 621 / 3059 | Both openings were excluded and both returned 24 when forced. Even giving the endpoint solver the correct first and last turns and 90,000 probes left its incumbent at 18. |
| 103 | 17 → 16 | 4 | 2469 / 219 | Both directions had a forced opening that finished in 16. The ordinary shortlist missed them all. The deeper detour join independently reached 16. |
| 111 | 17 → 16 | 4 | 234 / 240 | Forcing either opening at the signed allowance returned 23 or 22. A five-plus-nine split existed and its nine-turn tail ranked third, inside the four-tail cap. An earlier pass had already found 17, so the cube failed the nine-turn stage's 18-move eligibility threshold. |

Nine misses had a shortest opening that the ordinary continuation could finish at the existing cap. On two of those nine, the stage had already tried a shortest opening in the opposite direction. Across all eleven cubes, a separate exact continuation with the correct three-turn opening **and the correct remaining depth supplied** solved all 26 orientation-specific openings under a one-million-node allowance each. This is a diagnostic of what the continuation can reach. The deployable candidates receive neither oracle hint.

## Where the work went

On all eleven misses, the first ordinary two-phase pass consumed its 140,000 allowed phase-two probes. It used about 1.4–1.6 million of the 2.9 million allowed search nodes. The later ordinary continuation also reached its allocated probe count on every miss and still had a resumable cursor. This establishes which cap stopped those passes. It does not establish that a modest increase would have found the optimum. The separate continuation experiments vary the budget while holding the cube fixed.

The join has a different limitation. It can only find words that split into two admitted flanks and a middle word in the phase-two subgroup. Some eight-turn flanks are already just seven turns away from the subgroup. Requiring each move to decrease the subgroup distance excludes those flanks regardless of available phase-two probes. Exploring a bounded number of detours and testing sparse asymmetric flanks up to ten turns addressed this loss of coverage.

There is also direct depth evidence for the three particularly stubborn cases. All eleven ordinary search cursors were at combined phase-one length 13. Across the exhaustively enumerated shortest witnesses, the earliest directly represented split required length 14 for cube 45, 15 for cube 74, and 14 for cube 111. The last two then need just two subgroup turns. This test expands commuting reorderings, changes axis and direction, and accounts for up to four premoves. Boundary move merging can give another search path; the reported depths describe direct representations. The independent [saved-cursor and depth experiments](https://github.com/EasyEJL/rubiks-solver/blob/248c8ff/forensic/budget/README.md) document the higher-budget counterfactuals.

Nine of the eleven misses had only one shortest word up to opposite-face commutation. The other two had two each. Among the 109 successful controls, 58 had a unique shortest word and 51 had more than one. There were as many as twenty on one control. Uniqueness is associated with these misses in this sample, but it cannot identify individual misses from facelets without additional search.

## Could a local repair have worked?

The exact reference measured all 370 proper contiguous sections of length eleven or more in the eleven signed answers. Only three were improvable. Shorter sections are covered as well: replacing a shorter section would also shorten every containing eleven-turn section. An independent endpoint test then allowed all equivalent commuting choices for the first or last move and solved the remaining cube optimally.

| Cube | Region of the signed answer that can improve | Turn retained | Result |
| ---: | --- | --- | --- |
| 25 | First 16 turns | Last D2 | 17 → 16 |
| 63 | Last 17 turns | First B′ | 18 → 16 |
| 72 | First 17 turns | Last B′ | 18 → 17 |

For the other eight submissions, retaining any possible first or last move of the signed answer precludes **any** shortening. Compact middle-window repair cannot reach them. A separate two-ended diagnostic supplied optimal endpoints and allowed 7,000 probes per pair. Five misses then reached optimum. At 90,000 probes ten reached optimum; cube 74 remained. The endpoint-ranking experiment evaluates how many of those opportunities can be found without knowing the correct pair.

The [stage counters and optimal witnesses](../benchmarks/forensic-trace.json) and [endpoint distances](../benchmarks/forensic-endpoints.json) retain the per-cube evidence. The [signed prefix trace and full forced-search curves](https://github.com/EasyEJL/rubiks-solver/blob/6a0377b103a53019f7dde51a0f7fd0736ab637ce/forensics/PREFIX-RANKING.md) include the lower-ranked alternatives for cubes with multiple witnesses.
