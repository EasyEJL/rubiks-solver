# Fresh-draw solver comparison

## Development ledger

The signed entry scored 834,104 on the original 120 cubes and achieved 109 proven optima. Those cubes were used to diagnose and tune the six experiments below. The developer-facing score is the rounded mean of twelve official-rounded ten-cube scores. Independent sticker replay checked each solution used to establish a candidate's score. A cube win means a shorter word; the scorer can award equal points to different lengths that both meet par.

| General strategy | Mean score | Optimal / 120 | Shorter / same / longer vs signed | Decision before fresh draw |
| --- | ---: | ---: | ---: | --- |
| Signed control | 834,104 | 109 | 0 / 120 / 0 | Retained the exact submitted snapshot |
| Exact suffix on confident three-turn openings | 835,226 | 111 | 2 / 118 / 0 | Advanced as a low-cost, independent alternative |
| Ranked first and last turns together | 835,895 | 111 | 2 / 118 / 0 | Development only; added search for gains the detours also captured |
| Resume with indexed subgroup suffixes and commuting premoves | 838,634 | 115 | 6 / 114 / 0 | Development only; its resumable search advanced in two combinations |
| Nonmonotone subgroup-flank joins | 838,813 | 115 | 7 / 113 / 0 | Advanced as the single-stage challenger |
| Replace the old likelihood and perimeter stages with joins and resume | 837,714 | 113 | 7 / 110 / 3 | Advanced as the lower-runtime challenger |
| Add joins and resume to the complete signed search | **839,956** | **117** | **8 / 112 / 0** | **Primary** |

Forcing an optimal prefix made eleven cases tractable for the exact continuation, but running a wide exact search across every candidate added as much as 32 seconds to a draw. Restricting it to two high-confidence orientations preserved both development gains with at most 1.09 seconds of additional native work. Giving a finisher the correct first and last turns solved ten of eleven misses at 90,000 probes per pair. Choosing those endpoints without the oracle recovered two. Straight budget increases sometimes needed millions of additional probes. The indexed suffix stage found four of those solutions within 1.5 million counted operations per attempted cube. The two counters measure different work.

The additive portfolio used the existing search tables and introduced two late operations. The join tests bounded departures from a shortest path into the phase-two subgroup. The resume uses saved two-phase cursors and an indexed suffix to reach promising subgroup states more cheaply. Both replay shorter answers against the original cube. The lean variant frees time by removing two previous stages and can give back solutions they found. That happened on three development cubes.

The three slowest signed draws in the archived run were 7, 3 and 2. Under controlled calibration the corresponding maximum times were 37.14 s for the signed solver, 39.77 s for joins, 40.36 s for the additive portfolio and 28.57 s for the lean solver. Earlier trials with several simultaneous development processes and an independent native search produced seven timeouts across four candidate packages, including the additive portfolio on draw 2. Under calibration that same frozen package and draw finished in 34.54 s. The [development measurements](../benchmarks/forensic-development.json) retain both observations. The portfolio's mean development gain was 5,851.75 points before rounding and it closed about 77% of the original score gap.

The [freeze commit](https://github.com/EasyEJL/rubiks-solver/commit/670cdbd7f6dbc55188dd545e8ed8aa078df4701f) predates the fresh seed. The 120 new positions were distinct and had zero overlap with the 120 development positions. Five immutable packages were assigned the same inputs and two executions per draw. All timed solvers ran under a one-CPU, 512 MiB, 60-second Node 22 runner with no network. The independent h6 reference ran outside the timed experiment. [Frozen packages and primary selection](../benchmarks/forensic-freeze.json) · [Fresh seed and draw hashes](../benchmarks/forensic-draw.json)

## Prospective results

The nominated portfolio gained **4,015 points** on fresh inputs, with a 95% paired draw-bootstrap interval of **+2,157 to +5,874**. Seven draws improved and five tied. Seven individual answers shortened by one turn, five of them reaching the proven optimum. All other move counts matched the signed solver. The independent optimum mean on this corpus was 846,209. The portfolio recovered 31.0% of the available scoring gap. The development gain was larger, and this single sample covers twelve independent draws.

| Frozen package | Fresh mean | Gain vs signed | Optimal / 120 | Shorter / same / longer | Mean / maximum seconds per draw | Graded bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Signed | 833,241 | — | 101 | 0 / 120 / 0 | 28.76 / 32.94 | 103,231 |
| Exact prefix | 833,241 | 0 | 101 | 0 / 120 / 0 | 29.94 / 33.97 | 104,640 |
| Detour joins | 836,618 | +3,377 | 106 | 6 / 114 / 0 | 31.67 / 37.73 | 106,937 |
| Additive portfolio | **837,256** | **+4,015** | **106** | **7 / 113 / 0** | 34.64 / 42.34 | 112,232 |
| Lean portfolio | 836,026 | +2,786 | 104 | 7 / 111 / 2 | **24.96 / 28.76** | **91,728** |

All 120 candidate executions passed. Within each of the 60 duplicate pairs the output files were byte-identical. Each package solved 120/120 cubes, every official score agreed with the independent sticker checker, and every h6 optimal witness also passed sticker replay. The portfolio's two improved answers that still missed optimality were fresh indices 27 (19→18, optimum 17) and 61 (18→17, optimum 16). Fourteen portfolio answers remained above the certified minimum. The signed solver missed nineteen. [Complete per-draw scores, output words, optimal witnesses and timings](../benchmarks/forensic-fresh.json)

The main benefit transferred through the detour join. It recovered six of the portfolio's seven fresh shortenings. Resuming the saved search added one further turn of improvement on one draw. The confidence-ranked exact continuation recovered two development optima and changed zero fresh answers. The lean approach shortened seven fresh words and lengthened two. Those outcomes give evidence for keeping a valid signed incumbent while extending the search when the wall budget allows.

The grade breaks score ties by package size before submission order. Against the signed package, the additive portfolio won seven draws by score and lost the remaining five on size. The lean package won eleven head-to-head and lost one. Against each other, the additive portfolio won two on score and the lean package won ten on size. The larger portfolio is the candidate for the stated objective of maximizing mean competition score. The lean variant has greater time margin and a stronger size tie-break. The other entrants' results on the final ten positions are unknown. A separate run of the immutable public house baseline on these twelve draws averaged 584,097 and lost to the primary on every draw. [Bounty rules](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

Independent review rebuilt the prefix and additive portfolio packages byte-for-byte and traced their production dependencies. Inputs consist of the supplied facelets. Stable input ordering breaks equal-priority allocation ties. Search budgets are deterministic, and an interrupted saved cursor is retired. Remaining runtime variation comes from work outside the inner counters, including lookup construction and garbage collection. The 42.34-second fresh maximum leaves 17.66 seconds on this machine. The overloaded development timeouts establish the limit of that assurance.

After the prospective comparison, the primary package scored **835,615** on the published practice draw in two byte-identical executions of 40.23 s and 35.69 s. Its nine optimal words and one 18-turn answer leave it 7,655 points below the proven practice ceiling of 843,270. The existing signed solver scored 828,887 on that draw. Make.fun uses the entrant's latest submission before the deadline as its final entry. This research produced an independently graded candidate and public source PR. [Supplemental practice and house results](../benchmarks/forensic-supplement.json) · [Standalone candidate](https://github.com/EasyEJL/rubiks-solver/tree/59e347b6fb934620e930b14e76a9f4dd8fe4a219)
