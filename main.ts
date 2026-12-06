// Rubik's Cube solver entry — rubiks-cube-solver-01-run-20261206.
// Two-phase solver (Kociemba, cubejs-derived) with L-targeted search over
// three axes (U/D, F/B, R/L via geometric rotation + colour relabel).
// Deterministic: every budget is a node count, never a clock reading.
//
// Budget allocation (measured): successful L attempts are cheap (2-25M
// nodes); failed attempts cost the full ATTEMPT_NODES. So the driver works
// in rounds: round r tries L = best-1 on every (cube, axis) before anyone
// tries best-2, so the budget goes to the easiest improvements first.
// Axis 0's failures must not starve axes 1/2 (the good solutions are often
// on another axis), hence the round-robin across axes and cubes.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve, searchL } from './twophase.mjs';
import { axisTransform, mapMovesBack } from './rot.mjs';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR || './input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR || './output';
const GLOBAL_NODES = 550_000_000; // ~29 s of search on the dev VM at ~19M nodes/s
const PER_CUBE_NODES = 150_000_000;
const BASE_NODES = 10_000_000;
const ATTEMPT_NODES = [8_000_000, 16_000_000, 25_000_000]; // round 0 cheap pass (catches 5-8M wins); round 1 same-L retries (catches 9-16M wins); round 2 push-lower
const MIN_L = 18; // L=17 is almost never found within a 25M budget; skip it
const MAX_ROUNDS = 3;

const ids = readdirSync(INPUT_DIR).filter((d) => /^i\d+$/.test(d)).sort();
initTables();

let globalSpent = 0;
const results = new Map(); // id -> { best, spent, facelets, cubes, faceMaps, lastFail: {L:number,budget:number}[] }

for (const id of ids) {
  const facelets = readFileSync(`${INPUT_DIR}/${id}/cube.txt`, 'utf8').trim();
  const cubes = [Cube.fromFacelets(facelets)];
  const faceMaps = [null];
  for (let axis = 1; axis < 3; axis++) {
    const t = axisTransform(facelets, axis);
    cubes.push(Cube.fromFacelets(t.facelets));
    faceMaps.push(t.faceMap);
  }
  let spent = 0;
  let best = null;
  const base = solve(cubes[0], { maxLength: 22, nodes: BASE_NODES, first: false });
  spent += base.nodes; globalSpent += base.nodes;
  if (base.moves) {
    best = { moves: base.moves, len: base.moves.length };
  } else {
    const first = solve(cubes[0], { maxLength: 22, first: true });
    spent += first.nodes; globalSpent += first.nodes;
    if (first.moves) best = { moves: first.moves, len: first.moves.length };
  }
  results.set(id, { best, spent, facelets, cubes, faceMaps, lastFail: [null, null, null] });
}

function solvesOriginal(facelets, moves) {
  const c = Cube.fromFacelets(facelets);
  c.apply(moves);
  return c.isSolved();
}

// Improvement rounds: try L = best-1 for every (cube, axis) first.
outer: for (let round = 0; round < MAX_ROUNDS; round++) {
  let improved = false;
  for (const id of ids) {
    const rec = results.get(id);
    if (!rec.best) continue;
    for (let axis = 0; axis < 3; axis++) {
      const L = rec.best.len - 1;
      if (L < MIN_L) continue;
      const attemptNodes = ATTEMPT_NODES[Math.min(round, ATTEMPT_NODES.length - 1)];
      // Round 1 is for same-L retries only: a (cube,axis) that failed at L_f
      // with budget B_f is worth retrying at the SAME L with a bigger budget
      // (the failure may have been a budget failure). Pushing a successful
      // axis to a lower L is deferred to round 2, because it almost always
      // fails and would crowd out the same-L retries of later cubes.
      // Round 2 is for push-lower only (axes that succeeded; lastFail null).
      const lf = rec.lastFail[axis];
      if (round === 1 && !(lf && L === lf.L && attemptNodes > lf.budget)) continue;
      if (round === 2 && lf) continue;
      if (lf && (L < lf.L || (L === lf.L && attemptNodes <= lf.budget))) continue;
      if (rec.spent + attemptNodes > PER_CUBE_NODES) continue;
      if (globalSpent + attemptNodes > GLOBAL_NODES) break outer;
      const r = searchL(rec.cubes[axis], L, attemptNodes);
      rec.spent += r.nodes; globalSpent += r.nodes;
      if (!r.moves) { rec.lastFail[axis] = { L, budget: attemptNodes }; continue; }
      const mapped = axis > 0 ? mapMovesBack(r.moves, rec.faceMaps[axis]) : r.moves;
      if (solvesOriginal(rec.facelets, mapped)) {
        rec.best = { moves: mapped, len: mapped.length };
        rec.lastFail[axis] = null; // success resets the failure memory
        improved = true;
      }
    }
  }
  if (!improved) break;
}

for (const id of ids) {
  const rec = results.get(id);
  mkdirSync(`${OUTPUT_DIR}/${id}`, { recursive: true });
  writeFileSync(`${OUTPUT_DIR}/${id}/solution.txt`, rec.best ? rec.best.moves.map(moveName).join(' ') + '\n' : '');
}
