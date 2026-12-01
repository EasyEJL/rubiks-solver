# Coset-search performance experiments

These native, single-worker comparisons used independently generated `research-hour-v2` cubes. Old and experimental variants alternated execution order on consecutive cubes. Other host work continued during timing. Every completed comparison matched its original outputs and search counters.

| Change | Workload | Original | Experimental | Outcome |
| --- | --- | ---: | ---: | --- |
| Compact radius masks and precomposed symmetry maps in the perimeter join | 8 cubes, radius 8, 900,000 pairs, eight tails | 16.096 s | 15.872 s | 1.4% faster. The extra tables and setup outweigh this uncertain gain. |
| Coarse 32-bit row-membership filter and contiguous symmetry-map construction in the original scanner | 18 cubes, up to 80,000 intersections each | 1.056 s | 1.142 s | 8.1% slower. The entire ordered callback trace had the same checksum and length on every cube. |
| Compose permutation chunks in one pass and check the six-piece projection before the full central distance | 20 cubes, alternating right radius 7 or 8, 350,000 join cap | 5.972 s | 5.207 s | 12.8% faster in the short join. Every returned move and counter matched. |

The short-join variant is the candidate for a future end-to-end test. Its acceptance rule is equivalent because a projection's minimum distance over all middle-edge assignments is a lower bound for every particular assignment. Its permutation composition covers word lengths zero through nine used by the solver. An independent repeat against a full, resource-constrained build would establish the gain for a complete ten-cube execution.

The three benchmark entry points are `scan-fast-bench.cjs`, `scan-inner-bench.cjs` and `scan-quick-bench.cjs` under `research2/`. Their input files come from the archived incumbent cohort. A separate partial sibling-pruning timing was stopped before completion and supplied no result.
