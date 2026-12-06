// Facelet rotation helpers (Kociemba order U0-8 R9-17 F18-26 D27-35 L36-44 B45-53).
// Each facelet: position (x,y,z) with each coord in {-1,0,1} and a normal direction.
// Build index -> {pos, normal}; a rotation R maps pos->R(pos), normal->R(normal).
const FACES = [
  { n: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1] },  // U: row0 = B side, col0 = L side
  { n: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0] },  // R: row0 = top, col0 = F side (z=1-c)
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },   // F
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },  // D: row0 = F side, col0 = L side
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },  // L
  { n: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0] }, // B
];
// facelet index = face*9 + row*3 + col, row 0 = top (along -v), col 0 = left (along -u)? We just need consistency:
// define pos = n + (col-1)*u + (1-row)*v  (col 0 -> -u, row 0 -> +v)
const idx = [];
for (let f = 0; f < 6; f++) {
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const { n, u, v } = FACES[f];
    const pos = [n[0] + (c - 1) * u[0] + (1 - r) * v[0], n[1] + (c - 1) * u[1] + (1 - r) * v[1], n[2] + (c - 1) * u[2] + (1 - r) * v[2]];
    idx.push({ face: f, pos, normal: n });
  }
}
const key = (p, n) => p.join(',') + '|' + n.join(',');
const lookup = new Map(idx.map((e, i) => [key(e.pos, e.normal), i]));
function rotMatrix(axis, sign) {
  // 90-degree rotation about axis (0=x,1=y,2=z), sign +1: right-hand rule
  const R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const a = (axis + 1) % 3, b = (axis + 2) % 3;
  R[axis][axis] = 1;
  R[a][b] = -sign; R[b][a] = sign;
  return R;
}
function applyMat(R, v) { return [R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2], R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2], R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2]]; }
// perm[i] = index in the ORIGINAL string of the facelet that moves TO position i after rotation.
// So rotatedString[i] = origString[perm[i]].
export function rotPerm(axis, sign) {
  const R = rotMatrix(axis, sign);
  const perm = new Array(54);
  for (let i = 0; i < 54; i++) {
    const e = idx[i];
    const p2 = applyMat(R, e.pos), n2 = applyMat(R, e.normal);
    const j = lookup.get(key(p2, n2));
    if (j === undefined) throw new Error('rotation lookup failed');
    perm[j] = i; // facelet i moves to position j
  }
  return perm;
}
export function rotateFacelets(s, perm) {
  let out = '';
  for (let i = 0; i < 54; i++) out += s[perm[i]];
  return out;
}
// face mapping of a rotation: new face f holds the old face that rotated into it.
export function rotFaceMap(axis, sign) {
  const perm = rotPerm(axis, sign);
  const map = new Array(6);
  for (let f = 0; f < 6; f++) {
    const oldFace = idx[perm[f * 9 + 4]].face; // center facelet of new face f came from old face
    map[f] = oldFace;
  }
  return map; // map[newFace] = oldFace
}

// ---- axis change for the two-phase solver ----
// The solver's G1 subgroup is tied to the U/D axis. To search with a different
// axis, rotate the cube (geometric rotation) and then relabel colours so the
// centres match their faces again (fromFacelets requires centres to match).
// axis 0 = identity (U/D), axis 1 = old F/B axis becomes U/D, axis 2 = old R/L axis becomes U/D.
// Returns { facelets, faceMap } where faceMap[newFace] = oldFace, used to map
// solution moves back: a solver move on face g is a move on face faceMap[g] of the original.
const FACES6 = 'URFDLB';
export function axisTransform(facelets, axis) {
  if (axis === 0) return { facelets, faceMap: [0, 1, 2, 3, 4, 5] };
  const [ax, sg] = axis === 1 ? [0, 1] : [2, 1];
  const p = rotPerm(ax, sg);
  const rotated = rotateFacelets(facelets, p);
  const fm = rotFaceMap(ax, sg); // fm[newFace] = oldFace
  // relabel: colour FACES6[fm[g]] (on new face g's centre) -> FACES6[g]
  const relabel = {};
  for (let g = 0; g < 6; g++) relabel[FACES6[fm[g]]] = FACES6[g];
  let out = '';
  for (const ch of rotated) out += relabel[ch];
  return { facelets: out, faceMap: fm };
}
export function mapMovesBack(moves, faceMap) {
  return moves.map(m => faceMap[(m / 3) | 0] * 3 + (m % 3));
}
