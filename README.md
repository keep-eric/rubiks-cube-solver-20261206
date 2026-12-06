# Rubik's Cube solver — make.fun run 20261206

A Kociemba two-phase solver (cubejs-derived, see NOTICE) with two upgrades
over the house baseline:

1. **L-targeted search** (`searchL` in `twophase.mjs`): instead of stopping
   at the first ≤22-move solution, the search targets a total length L and
   enumerates phase-1 depths ascending, trying phase-2 depths from the
   table minimum up to `L - d1` at every leaf — returning the first
   solution of length ≤ L.
2. **Three axes** (`rot.mjs`): the two-phase subgroup is tied to the U/D
   axis, so the cube is also solved after a geometric rotation + colour
   relabel that makes the F/B and R/L axes the "U/D" axis; the best of the
   three axes wins. Move mapping back to the original cube is verified
   (the mapped solution is checked against the original cube before use).

Budgeting is deterministic: every search is capped by a node count, never
by the clock, so two runs produce identical bytes. Node rate on the dev VM
is ~25M/s; the global budget is 600M nodes (~24 s of search + ~1.5 s of
table init), well inside the 60 s wall.

Run: `node main.ts` with `MAKEFUN_INPUT_DIR` / `MAKEFUN_OUTPUT_DIR` set
(defaults `./input` / `./output`).
