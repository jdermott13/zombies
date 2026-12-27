// The Haul, a bear with three loggers grown into its back, and the crest that marks an elite. Forward is +x.
import { Clay, Dice, dim, fbm, hex, mix, noise, smooth, type Fill, type Rgb } from './clay.ts';
import { bone, cloth, colony, leather, meat, raw, shelf, threads, tube } from './figures.ts';

const TAU = Math.PI * 2;
/** Long coarse fur lying back along the body, matted into locks, with bald patches gone to bark. */
const pelt: Fill = (x, y, t) => {
  const lock = noise(x * 0.32 + noise(x * 0.2, y * 0.6) * 3, y * 1.25), lie = lock * 0.6 + noise(x * 0.8 + 5, y * 3.2) * 0.4, mange = smooth(0.6, 0.7, fbm(x * 0.085 + 4, y * 0.085 + 2));
  const g = Math.sin((y * 1.2 + fbm(x * 0.1, y * 0.4) * 9) * 1.5), c = mix(hex('17110d'), hex('5a4029'), smooth(0.2, 0.85, lie));
  return dim(mix(c, mix(hex('4b4336'), hex('6e6350'), smooth(0, 1, g)), mange * 0.75), 0.72 + t.dome * 0.34);
};
const HAIR = hex('3a2919');
/** Old, dark flesh, for what has grown rather than what has just been torn. */
const sinew: Fill = (x, y, t) => dim(mix(meat(x, y, t), hex('4a3524'), 0.55), 0.78);
/** Guard hairs breaking the outline. `a` is the way they lie. */
function shag(q: Clay, d: Dice, n: number, at: (k: number) => readonly [number, number, number]) {
  for (let i = 0; i < n; i++) { const [x, y, a] = at(d.next()), l = d.in(2.4, 5.6), b = a + d.in(-0.35, 0.35); q.limb(x, y, 0.8, 4.5, x + Math.cos(b) * l, y + Math.sin(b) * l, 0.18, 2, dim(HAIR, d.in(0.5, 1.45)), { id: 1 }); }
}
/** Opens the surface down to wet muscle wherever `where` falls below 1. */
function gash(q: Clay, where: (x: number, y: number) => number, deep: number) {
  q.all((i, x, y) => {
    if (q.z[i] < 0) return;
    const h = where(x, y) + (fbm(x * 0.4 + 6, y * 0.4) - 0.5) * 0.7;
    if (h < 0.86) { q.z[i] -= deep * (1 - smooth(0.4, 0.86, h)) + 0.8; q.rgb.set(meat(x, y, { along: 0, across: 0, dome: 0.65 - h * 0.4 }), i * 3); q.gloss[i] = 0.85; q.id[i] = 7; }
    else if (h < 1) { q.z[i] += 0.9; q.rgb.set(hex('33120e'), i * 3); q.gloss[i] = 0.4; }
    else if (h < 1.45) { const k = (1 - smooth(1, 1.45, h)) * 0.8; for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = q.rgb[i * 3 + e] * (1 - k) + [0.17, 0.03, 0.025][e] * k; q.gloss[i] = Math.max(q.gloss[i], k * 0.6); }
  });
}

/** Rump at -34, shoulders at 26. The game bends it as the spine flexes. */
function body() {
  const q = new Clay(124, 76), d = new Dice(201);
  tube(q, [[-37, 0, 19, 0], [-27, 0, 23.5, 0], [-10, 0, 22, 1], [8, 0, 23, 2], [24, 0, 25, 2], [36, 0, 17, 3], [43, 0, 11, 4]], pelt, { id: 1, rough: 2.2, grain: 0.3, round: 0.72 });
  // Haunches, shoulder blades and the hump between them.
  for (const s of [-1, 1]) { q.blob(-28, s * 13.5, 16, 11.5, 5, 13.5, pelt, { id: 1, rough: 1.6 }, s * 0.18); q.blob(22, s * 14.5, 15, 10.5, 7, 14, pelt, { id: 1, rough: 1.6 }, -s * 0.35); }
  q.blob(20, 0, 15, 12, 8, 14.5, pelt, { id: 1, rough: 1.6 });
  // Ribs show through starved flanks.
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) q.crease(-13 + i * 3.7, s * 12, -16 + i * 3.7, s * 21, 1, i % 2 ? 1.5 : -2, 1);
  for (let i = 0; i < 26; i++) { const x = d.in(-46, 40), y = d.in(-20, 20); q.crease(x, y, x - d.in(5, 11), y * 1.06 + d.in(-1.5, 1.5), 0.9, i % 2 ? 0.9 : -1.1, 1); }
  // The left flank has torn from hip to rib, and the ribs stand out of it like split rails.
  gash(q, (x, y) => Math.hypot((x + 8) / 13, (y + 15.5) / 6), 5);
  for (let i = 0; i < 5; i++) { const x = -17 + i * 4.4; q.path([[x + 1.5, -10, 1.5, 15], [x, -15.5, 1.4, 15.5], [x - 0.6, -21 + (i % 2) * 2.4, 0.7, 11.5]], bone, { id: 6, gloss: 0.3 }); }
  // A chain still bites into the shoulder from whatever tried to hold it.
  for (let i = 0; i < 13; i++) { const y = -21 + i * 3.5, x = 34 + Math.sin(i * 0.5) * 1.6 - Math.abs(y) * 0.12, z = 6 + 14 * Math.sqrt(Math.max(0, 1 - (y / 23) ** 2)); q.blob(x, y, i % 2 ? 1.2 : 2.3, i % 2 ? 2.4 : 1.9, z, 1.6, dim(mix(hex('4b4f52'), hex('6b4328'), fbm(i, 3)), d.in(0.8, 1.15)), { id: 4, gloss: 0.6 }); }
  colony(q, [[-34, 9, 4.6], [-40, 3, 3.4], [-24, 17, 4], [4, 17, 5], [10, 20, 3.4], [-2, 13, 3], [38, -9, 3.4], [33, -15, 2.8]], 15, d);
  threads(q, -4, -8, 9, 24, 0, d); threads(q, 18, 8, 7, 22, 0, d, hex('5c1715'));
  shag(q, d, 230, (k) => { const x = -52 + k * 92, s = d.next() < 0.5 ? -1 : 1, w = x < -30 ? 22 * Math.sqrt(Math.max(0.05, 1 - ((x + 30) / 26) ** 2)) : 22 + 2.5 * smooth(5, 25, x) - 8 * smooth(30, 42, x); return [x, s * w * 0.97, Math.PI - s * 0.75]; });
  return q;
}
/** The top of the skull and muzzle, neck at -14 and nose at +19. Its lower jaw is two halves that open apart. */
function head() {
  const q = new Clay(56, 44), d = new Dice(203);
  q.limb(-16, 0, 10, 0, -6, 0, 12.5, 0, pelt, { id: 1, rough: 1.4, round: 0.8 });
  q.blob(-3, 0, 14.5, 14.6, 1, 12.5, pelt, { id: 1, rough: 1.2 });
  for (const s of [-1, 1]) q.blob(-1, s * 8.4, 9, 6.4, 2, 8.4, pelt, { id: 1, rough: 1 }, -s * 0.35);
  tube(q, [[3, 0, 10.4, 1.6], [9, 0, 8.4, 2], [14.4, 0, 7, 1.8]], (x, y, t) => dim(mix(pelt(x, y, t), hex('9a7a52'), 0.62), 0.95), { id: 1, rough: 0.8 });
  q.blob(19, 0, 3.2, 4.4, 3.4, 4, hex('0f0c0b'), { gloss: 0.9 }); for (const s of [-1, 1]) q.blob(20.8, s * 1.9, 0.9, 0.8, 5.6, 0.5, hex('050404'), { gloss: 0.5 });
  for (const s of [-1, 1]) {
    // Ears, one of them torn, and small pale eyes under heavy brows.
    q.blob(-8.5, s * 15, 5.8, 5.4, 6, 6.4, (x, y, t) => dim(pelt(x, y, t), 0.62), { id: 2, rough: 0.6 }); q.blob(-7, s * 15.4, 3.4, 3.2, 10.6, 1.8, hex('1c0f0c'), { id: 2 });
    q.limb(1, s * 7.4, 2.6, 9, 7, s * 5, 1.8, 8, pelt, { id: 1 }); q.blob(6.6, s * 7.2, 1.5, 1.4, 7, 1.6, hex('d9cf9c'), { gloss: 1, glow: 0.22 });
    q.crease(6, s * 6.4, 16, s * 5.4, 0.9, -1.4, 1, hex('4b1512'));
  }
  q.crease(4, 0, 17, 0, 0.7, 0.9, 1);
  // Skull bared over the left eye, with shelves growing out of the crack.
  gash(q, (x, y) => Math.hypot((x + 3.5) / 6.6, (y + 5) / 4), 1.4);
  q.all((i, x, y) => { if (q.id[i] === 7 && Math.hypot((x + 3.5) / 4.4, (y + 5) / 2.7) + (noise(x, y) - 0.5) * 0.5 < 0.8) { q.rgb.set(dim(hex('a3946c'), 0.7 + noise(x * 2, y * 2) * 0.35), i * 3); q.gloss[i] = 0.35; q.z[i] += 1.2; } });
  colony(q, [[-9, -4, 3.6], [-12.5, -0.6, 3], [-6.6, -9, 2.4], [-13, 6, 2.6]], 11, d); threads(q, -2, 3, 6, 13, 0, d, hex('5c1715'));
  shag(q, d, 90, (k) => { const s = d.next() < 0.5 ? -1 : 1; return [-20 + k * 21, s * 13.6, Math.PI - s * 0.8]; });
  return q;
}
/** One half of the lower jaw, hinged at -9. The other is its mirror. */
function jaw() {
  const q = new Clay(38, 18), d = new Dice(205);
  tube(q, [[-11, 2.4, 4.6, 0.4], [0, 2.4, 4, 0.6], [12, 1.4, 2.8, 0.6]], (x, y, t) => dim(pelt(x, y, t), 0.9), { id: 1, rough: 0.7 });
  q.path([[-10, -0.6, 2.4, 1.6], [2, -0.4, 1.9, 1.8], [12, -0.2, 1.3, 1.8]], hex('74211d'), { gloss: 0.95, id: 7 });
  for (let i = 0; i < 8; i++) { const x = -6 + i * 2.5, l = i === 6 ? 4.6 : d.in(1.6, 2.8); q.limb(x, -0.4, 0.95, 2.9, x + 0.4, -0.6 - l, 0.2, 3.4, bone, { gloss: 0.5 }); }
  return q;
}
/** A whole leg, straight: shoulder at -26, joint near 0, paw at 24. */
function leg(hind: boolean) {
  const q = new Clay(78, 34), d = new Dice(hind ? 207 : 209), k = hind ? 1.08 : 1;
  tube(q, [[-28, 0, 12.4 * k, 0], [-14, 0, 11.4 * k, 0.4], [0, 0, 8.8, 0.6], [12, 0, 7.4, 0.4], [21, 0, 7.4, 0]], pelt, { id: 1, rough: 1.2, round: 0.7 });
  q.blob(23, 0, 8.8, 8.6, 0, 5.6, pelt, { id: 1, rough: 0.8 });
  for (let i = 0; i < 5; i++) { const y = -6.2 + i * 3.1, x = 29 - Math.abs(i - 2) * 0.9; q.blob(x - 0.6, y, 2.7, 1.9, 1, 3, pelt, { id: 1 }); q.path([[x + 1.2, y, 1.15, 2.6], [x + 4.4, y * 1.05, 0.85, 2.4], [x + 7.4, y * 1.08, 0.2, 0.5]], (px, py, t) => dim(mix(hex('1a1410'), hex('8c7c5a'), smooth(0.2, 1, t.along) * 0.8), 0.8 + noise(px, py) * 0.3), { gloss: 0.6, id: 6 }); }
  for (const [y, dz] of [[4, 0.9], [-3.4, -1.1], [0.6, 0.7]] as const) q.crease(-24, y, 16, y * 0.6, 1, dz, 1);
  if (hind) colony(q, [[-12, 5, 3.2], [-17, 7, 2.4]], 6, d); else gash(q, (x, y) => Math.hypot((x + 4) / 7, (y - 1.6) / 2.6), 1.8);
  shag(q, d, 90, (t) => { const x = -30 + t * 48, s = d.next() < 0.5 ? -1 : 1; return [x, s * (11.6 * k - 4.4 * smooth(-20, 12, x)), Math.PI - s * 0.7]; });
  return q;
}

/** What the three of them wore. */
const LOOKS: { shirt: Fill; brace: Rgb }[] = [
  { shirt: (x, y, t) => { const a = Math.sin(x * 1.05) > 0 ? 1 : 0, b = Math.sin(y * 1.05) > 0 ? 1 : 0; return dim(mix(mix(hex('1c1412'), hex('5e1f1a'), (a + b) / 2), hex('241b15'), smooth(0.52, 0.76, fbm(x * 0.2, y * 0.2)) * 0.6), 0.75 + fbm(x * 0.4, y * 0.4) * 0.4 + t.dome * 0.14); }, brace: hex('5a4026') },
  { shirt: cloth(hex('30383a'), hex('5a5f58')), brace: hex('33271a') },
  // Down to his long underwear, gone grey and stained, so he stands out from the fur he grows from.
  { shirt: (x, y, t) => dim(mix(mix(hex('5f5b4e'), hex('8b8572'), fbm(x * 0.3 + 7, y * 0.3)), hex('5a1a14'), smooth(0.56, 0.72, fbm(x * 0.17 + 3, y * 0.17 + 8)) * 0.8), 0.72 + t.dome * 0.3), brace: hex('1d1713') },
];
/** A man from the waist up, leaning out of the bear. The flesh has climbed his back and closed over his hips. */
function logger(n: number) {
  const q = new Clay(50, 54), d = new Dice(211 + n), { shirt, brace } = LOOKS[n];
  // The root of him: a collar of raw flesh and fur he comes up through.
  for (let i = 0; i < 13; i++) { const a = i * TAU / 13 + d.in(-0.15, 0.15), r = d.in(10, 12.5); q.path([[-8 + Math.cos(a) * r, Math.sin(a) * r * 1.02, 4, 0], [-8 + Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.6, 3.6, 5]], i % 3 ? pelt : sinew, { id: 7, gloss: 0.3, rough: 1.2 }); }
  tube(q, [[-13, 0, 9.4, 2], [-5, 0, 10.2, 3], [3, 0, 10.6, 3.6]], shirt, { id: 1, rough: 1.1, round: 0.8 });
  q.limb(0.5, -11.8, 6.7, 4, 0.5, 11.8, 6.7, 4, shirt, { id: 1, rough: 0.9 }); q.blob(0, 0, 9, 11.6, 5, 8, shirt, { id: 1, rough: 0.8 });
  for (let i = 0; i < 9; i++) q.crease(-15, -8 + i * 2 + d.in(-1, 1), -3, -9 + i * 2.3, 0.8, i % 2 ? 1.2 : -1.1, 1);
  for (const s of [-1, 1]) if (n !== 1 || s > 0) q.path([[-15, s * 4.6, 1.1, 9], [-6, s * 5.6, 1.1, 11.8], [2, s * 7, 1.1, 12], [8, s * 6.4, 1, 8]], leather(brace), { id: 4, gloss: 0.2 });
  // Ropes of it climb from the bear up over his spine and shoulders.
  for (let i = 0; i < 4; i++) { const y = -7.5 + i * 5 + d.in(-1, 1), e = y * 0.7 + d.in(-3, 3); q.path([[-19, y * 1.1, 1.9, 5], [-12, y * 0.9, 1.6, 9.6], [-5, (y + e) / 2, 1.2, 12.4], [-1 + d.in(-3, 3), e, 0.5, 12.2]], sinew, { id: 7, gloss: 0.5 }); }
  for (let i = 0; i < 5; i++) q.blob(-12 + i * 2.9, 0.4 * Math.sin(i), 1.4, 1.9, 11.4, 1.9, bone, { id: 6, gloss: 0.3 });
  colony(q, ([[[-9, 7, 3.6], [-4, 10, 3], [3, -11, 2.8]], [[-8, -8, 3.8], [0, -12, 3.4], [-12, 4, 2.6]], [[-6, 5, 3], [-10, -5, 3.6], [2, 12, 3], [-2, -11, 2.6]]] as [number, number, number][][])[n], 11.4, d);
  threads(q, -6, 0, 4, 11, 0, d, hex('4a1d18'), 0.4);
  q.blob(7.4, 0, 4.8, 5, 8, 2.6, (x, y, t) => dim(mix(hex('5b5f4a'), hex('4a3d4a'), fbm(x * 0.4, y * 0.4)), 0.85 + t.dome * 0.2), { id: 5, gloss: 0.12 });
  return q;
}
/** A knitted cap or a felt hat over a slack grey face. The third still has his tin hat on, split by what grew under it. */
function face(n: number) {
  const q = new Clay(30, 28), d = new Dice(221 + n), skin: Fill = (x, y, t) => dim(mix(hex('62604c'), hex('45383f'), smooth(0.45, 0.75, fbm(x * 0.3 + n * 9, y * 0.3))), 0.85 + t.dome * 0.2);
  q.blob(6.4, 0, 3.7, 4.3, 0.6, 2.7, skin, { id: 1 }); q.blob(8.7, 0, 2.6, 3, 0.4, 1.6, hex('260708'), { gloss: 0.8 });
  for (let i = 0; i < 6; i++) q.blob(10.3 - Math.abs(i - 2.5) * 0.35, -1.9 + i * 0.76, 0.42, 0.36, 1.3, 0.9, hex('a3946c'), { gloss: 0.4 });
  q.blob(0, 0, 7.6, 6.8, 1, 7.8, skin, { id: 1, rough: 0.4 });
  for (const s of [-1, 1]) { q.blob(0.4, s * 6.9, 1.6, 1.1, 2.8, 1.4, skin, { id: 1 }); q.blob(7.2, s * 2, 0.75, 0.75, 3.6, 0.7, hex('d9d3a8'), { gloss: 1, glow: 0.14 }); }
  if (n === 0) { const wool: Fill = (x, y, t) => { const a = Math.atan2(y, x + 1), rib = Math.abs(Math.sin(a * 8)); return dim(mix(hex('4a1814'), hex('8a3a2c'), rib * 0.6), 0.6 + t.dome * 0.35 + noise(x * 3, y * 3) * 0.12); }; q.blob(-1, 0, 7.4, 7, 2.6, 7.4, wool, { id: 2 }); q.blob(-1.4, 0, 2, 2, 9.4, 1.8, hex('8a3a2c'), { id: 2, rough: 1.6, grain: 2 }); }
  if (n === 1) { const felt: Fill = (x, y, t) => dim(mix(hex('2f2a22'), hex('4d4536'), fbm(x * 0.4, y * 0.4)), 0.75 + t.dome * 0.35); q.blob(-1, 0, 11.4, 10.6, 5.6, 1.6, felt, { id: 2, rough: 0.8 }); q.blob(-1.4, 0, 6.6, 5.8, 6, 5.6, felt, { id: 2 }); q.crease(-6, 0, 3.4, 0, 1.4, -2.2, 2); for (let i = 0; i < 26; i++) { const a = i * TAU / 26; q.limb(-1.4 + Math.cos(a) * 6.6, Math.sin(a) * 5.9, 0.7, 7.6, -1.4 + Math.cos(a + 0.25) * 6.6, Math.sin(a + 0.25) * 5.9, 0.7, 7.6, hex('1b1612'), { id: 3 }); } }
  if (n === 2) {
    const tin: Fill = (x, y, t) => dim(mix(hex('545a5c'), hex('5f4029'), smooth(0.56, 0.74, fbm(x * 0.3 + 2, y * 0.3 + 6)) * 0.8), 0.7 + t.dome * 0.42);
    q.blob(-1.2, 0, 10.2, 9.4, 5.4, 1.5, tin, { id: 2, gloss: 0.7 }); q.blob(-1.4, 0, 7.4, 6.8, 5.8, 5.4, tin, { id: 2, gloss: 0.8 });
    for (const y of [-2.6, 0, 2.6]) q.path([[-7.6, y * 0.8, 0.7, 8.4], [-1.4, y, 0.8, 11.4], [4.6, y * 0.8, 0.7, 8.6]], tin, { id: 3, gloss: 0.8 });
    gash(q, (x, y) => Math.hypot((x + 3.4) / 3.2, (y - 3.4) / 2.2), 2); shelf(q, -4, 4.4, 3.4, 1.8, 9, d); shelf(q, -1.6, 5.4, 2.4, 1.2, 8.4, d);
  }
  else colony(q, [[-5, n ? 6 : -5.4, 2.2]], 6, d);
  threads(q, 2, 2, 4, 8, 0, d, hex('4c2b2a'), 0.3);
  return q;
}
/** One arm of theirs, sleeved to the wrist. Shoulder at -21, elbow about -4, palm at 14. */
function sleeve(n: number) {
  const q = new Clay(62, 18), d = new Dice(231 + n), { shirt } = LOOKS[n], glove = leather(hex('57432b'));
  tube(q, [[-22, 0, 5.6, 1], [-12, 0, 5, 1], [-3, 0, 4.5, 1], [8, 0, 3.7, 1.1]], shirt, { id: 1, rough: 0.7 });
  for (const [y, dz] of [[2.1, 0.6], [-1.8, -0.7]] as const) q.crease(-21, y, 6, y * 0.6, 0.8, dz, 1);
  q.blob(12.6, 0, 4.7, 3.8, 1.2, 3.4, glove, { id: 3, gloss: 0.15 });
  for (let i = 0; i < 4; i++) q.limb(14.2, -2.5 + i * 1.65, 1.05, 2.8, 17.2 - Math.abs(i - 1.3) * 0.5, -2.2 + i * 1.45, 0.95, 1.5, glove, { id: 3 });
  q.limb(11, -2.8, 1.2, 2, 15.6, -3.9, 1, 1.6, glove, { id: 3 });
  // Growth has tied glove, cuff and handle together.
  for (let i = 0; i < 4; i++) q.path([[2 + d.in(-3, 2), d.in(-3, 3), 0.8, 4], [8, d.in(-2, 2), 0.8, 5], [15, d.in(-2.4, 2.4), 0.6, 4.4]], sinew, { id: 8, gloss: 0.5 });
  return q;
}
const timber = (c: Rgb): Fill => (x, y, t) => dim(c, 0.7 + 0.16 * Math.sin(y * 3.6 + fbm(x * 0.08, y * 0.6) * 14) + 0.3 * t.dome + noise(x * 0.4, y * 3) * 0.2);
const iron: Fill = (x, y, t) => dim(mix(hex('5c6268'), hex('6b4a30'), smooth(0.5, 0.78, fbm(x * 0.5 + 5, y * 0.9)) * 0.75), 0.72 + t.dome * 0.45);
const gore = (q: Clay, from: number) => q.paint((x, y, c, _z, id) => id === 2 && x > from && fbm(x * 0.45 + 2, y * 0.45) > 0.5 ? mix(c, hex('4a0f0e'), 0.8) : undefined);
/** A felling axe, held at its left end. */
function axe() {
  const q = new Clay(72, 28);
  q.path([[-34, 0, 1.9, 1], [-16, 0.7, 1.7, 1.2], [6, -0.4, 1.6, 1.4], [28, 0, 1.8, 1.4]], timber(hex('6a4524')), { id: 1, gloss: 0.3 });
  q.each(16, -13, 36, 13, (i, x, y) => {
    const v = (y + 5) / 16, flare = 4 + 4.4 * smooth(0.3, 1, v) ** 1.4, u = (x - 26) / flare;
    if (v < 0 || v > 1 || Math.abs(u) > 1 || y > 10.8 - 2.4 * u * u) return;
    const edge = smooth(6.6, 9.6, y + 2 * u * u), z = 5.4 - 3.4 * smooth(0.25, 1, v) - Math.abs(u) ** 4 * 0.8;
    if (z < q.z[i]) return;
    q.z[i] = z; q.rgb.set(mix(iron(x, y, { along: 0, across: 0, dome: 0.5 }), hex('c5ccd0'), edge * 0.85), i * 3); q.gloss[i] = 0.5 + 0.45 * edge; q.id[i] = 2;
  });
  gore(q, 0); threads(q, -20, 0, 3, 24, 0, new Dice(241));
  return q;
}
/** A river driver's pike pole: a long shaft, a spike and a hook. Held at its left end. */
function pike() {
  const q = new Clay(150, 18), w = timber(hex('7a5a36'));
  q.path([[-73, 0, 1.9, 1], [-20, 0.5, 1.8, 1.2], [30, -0.4, 1.7, 1.3], [58, 0, 1.6, 1.3]], w, { id: 1, gloss: 0.25 });
  q.path([[54, 0, 2.3, 1.6], [62, 0, 1.9, 1.6], [73, 0, 0.3, 1.4]], iron, { id: 2, gloss: 0.8 });
  q.path([[59, 0.6, 1.4, 1.8], [64, 4.4, 1.2, 1.8], [61, 7.4, 0.9, 1.6], [57, 7, 0.3, 1.4]], iron, { id: 2, gloss: 0.8 });
  gore(q, 50); threads(q, -60, 0, 4, 30, 0, new Dice(243));
  return q;
}
/** One man's end of a crosscut saw. The other end has nobody on it. */
function saw() {
  const q = new Clay(104, 26);
  q.each(-42, -9, 46, 9, (i, x, y) => {
    const u = (x + 42) / 88, back = -3 - 2.4 * Math.sin(u * Math.PI), tip = 3.4 + 3 * Math.sin(u * Math.PI), tooth = Math.abs(((x * 0.36) % 1 + 1) % 1 - 0.5) * 4.6, raker = Math.floor(x * 0.36) % 4 === 0 ? 1.4 : 0;
    if (y < back || y > tip + tooth - raker) return;
    const edge = smooth(tip - 0.6, tip + 1.4, y);
    q.z[i] = 1.8 + 0.5 * (1 - Math.abs(y) / 9); q.rgb.set(mix(iron(x, y, { along: 0, across: 0, dome: 0.55 }), hex('b9c0c2'), edge * 0.7), i * 3); q.gloss[i] = 0.7; q.id[i] = 2;
  });
  for (const x of [-44, 47]) { q.limb(x, -8, 2.1, 1.6, x, 9, 2.1, 1.6, timber(hex('6a4524')), { id: 1, gloss: 0.3 }); q.slab(x, 0, 2.6, 3, 2, 2.4, 0.8, iron, { gloss: 0.6 }); }
  gore(q, -30);
  return q;
}
/** The hole left when one of them is torn out. */
function pit() {
  const q = new Clay(40, 40), d = new Dice(251);
  // Torn hide lies back in uneven flaps, never evenly spaced, or it would look like a flower.
  for (let i = 0; i < 12; i++) { const a = d.in(0, TAU), r = d.in(9, 13), b = a + d.in(-0.7, 0.7); q.path([[Math.cos(a) * 7, Math.sin(a) * 6, d.in(3, 5), 2], [Math.cos(b) * r, Math.sin(b) * r * 0.85, d.in(1.6, 3.2), 2.4]], i % 4 ? pelt : sinew, { id: 7, gloss: 0.3, rough: 1.6 }); }
  q.blob(0.6, -0.5, 10.6, 8.4, 2.4, 2, (x, y, t) => dim(meat(x, y, t), 0.42), { id: 7, gloss: 1, rough: 2.6, grain: 0.6 }, 0.4);
  q.blob(-3, 2, 5.6, 4, 3, 2.4, (x, y, t) => dim(meat(x, y, t), 0.7), { id: 7, gloss: 1, rough: 2, grain: 0.9 }, -0.5);
  for (let i = 0; i < 5; i++) q.blob(-5 + i * 2.4, Math.sin(i * 2) * 0.8, 1.5, 1.9, 2 + i * 0.3, 1.9, bone, { id: 6, gloss: 0.4 });
  q.limb(5, 0.6, 1.6, 3.6, 8.6, 2.2, 0.5, 4.4, bone, { id: 6, gloss: 0.4 });
  for (let i = 0; i < 6; i++) { const a = d.in(0, TAU); q.path([[Math.cos(a) * 6, Math.sin(a) * 6, 1.1, 3.4], [Math.cos(a + 0.2) * 12, Math.sin(a + 0.2) * 12, 0.9, 4], [Math.cos(a + 0.5) * d.in(15, 18), Math.sin(a + 0.5) * d.in(15, 18), 0.3, 1.6]], hex('541612'), { id: 8, gloss: 0.95 }); }
  return q;
}
/** One of them on the ground: everything above the waist, face down, with the roots he hung by. */
function torn(n: number) {
  const q = new Clay(84, 66), d = new Dice(261 + n), sx = 4, put = (src: Clay, ox: number, oy: number, a: number, lift: number) => {
    const c = Math.cos(a), s = Math.sin(a);
    q.all((i, x, y) => { const u = (x - ox) * c + (y - oy) * s, v = (y - oy) * c - (x - ox) * s, px = Math.floor((u + src.w / 2) * 4), py = Math.floor((v + src.h / 2) * 4); if (px < 0 || py < 0 || px >= src.cols || py >= src.rows) return; const k = py * src.cols + px, z = src.z[k] + lift; if (src.z[k] < 0 || z <= q.z[i]) return; q.z[i] = z; for (let e = 0; e < 3; e++) q.rgb[i * 3 + e] = src.rgb[k * 3 + e]; q.gloss[i] = src.gloss[k]; q.id[i] = src.id[k]; });
  };
  for (let i = 0; i < 9; i++) { const y = d.in(-8, 8), l = d.in(12, 24); q.path([[-12 + sx, y, 2.6, 1.6], [-20 + sx, y + d.in(-3, 3), 1.9, 1.4], [-14 - l + sx, y * 1.3 + d.in(-6, 6), 0.4, 0.6]], meat, { id: 7, gloss: 0.95 }); }
  const arm = sleeve(n), flat = [[0.5, 15], [2.5, -14]];
  put(arm, 16 + sx, flat[0][1] + 7, flat[0][0], -0.4); put(arm, -14 + sx, flat[1][1] - 9, -flat[1][0], -0.4);
  put(logger(n), 0 + sx, 0, 0, -1); put(face(n), 14 + sx, d.in(-3, 3), d.in(-0.6, 0.6), 0.6);
  raw(q, -17 + sx, 0, 7.6, Math.PI, 3);
  return q;
}
/** Plates of growth that have closed over the bear by the time it comes back. */
function plates() {
  const q = new Clay(104, 68), d = new Dice(271);
  for (let i = 0; i < 46; i++) { const a = d.in(0, TAU), r = Math.sqrt(d.next()), x = -4 + Math.cos(a) * r * 41, y = Math.sin(a) * r * 23; if (fbm(x * 0.06 + 3, y * 0.09) > 0.47) shelf(q, x, y, d.in(3, 7.4), a, 14 * Math.sqrt(1 - r * r * 0.8), d, d.in(0, 0.3)); }
  for (let i = 0; i < 9; i++) { const x = d.in(-36, 28), y = d.in(-15, 15); q.path([[x, y, 1.7, 15], [x - 3, y * 1.2, 1.2, 21], [x - 5, y * 1.35, 0.3, 26]], bone, { id: 6, gloss: 0.3 }); }
  for (let i = 0; i < 26; i++) q.blob(d.in(-38, 32), d.in(-17, 17), 1, 1, 18, 1.4, mix(hex('8fae8c'), hex('eaffe0'), d.next()), { gloss: 0.5, glow: 0.5 });
  return q;
}
/** What marks an elite: a spray of pale antler-like growth out of the back, faintly alight at the tips. */
function crest() {
  const q = new Clay(40, 44), d = new Dice(281);
  for (let i = 0; i < 9; i++) q.blob(d.in(-4, 3), d.in(-6, 6), d.in(2, 3.4), d.in(2, 3.4), 1, 3, meat, { id: 7, gloss: 0.8, rough: 1 });
  const branch = (x: number, y: number, a: number, r: number, l: number, z: number, n: number) => {
    const ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l, tip = n === 0;
    q.limb(x, y, r, z, ex, ey, r * 0.62, z + l * 0.45, (px, py, t) => dim(mix(hex('4a3f2e'), hex('8d8460'), smooth(0, 1, t.along) * (tip ? 1 : 0.5)), 0.8 + noise(px * 2, py * 2) * 0.3), { id: 6, gloss: 0.4 });
    if (tip) { q.blob(ex, ey, 0.95, 0.95, z + l * 0.45, 1.1, hex('8fae86'), { glow: 0.35, gloss: 0.3 }); return; }
    branch(ex, ey, a + d.in(0.25, 0.6), r * 0.68, l * d.in(0.6, 0.85), z + l * 0.45, n - 1); branch(ex, ey, a - d.in(0.25, 0.6), r * 0.68, l * d.in(0.6, 0.85), z + l * 0.45, n - 1);
  };
  for (const s of [-1, 1]) { branch(-1, s * 3, s * 1.95, 1.7, 6.4, 4, 2); branch(1, s * 4, s * 1.15, 1.4, 5, 4, 1); }
  return q;
}

export const pieces: Record<string, Clay> = {
  haulBody: body(), haulHead: head(), haulJaw: jaw(), haulFore: leg(false), haulHind: leg(true), haulPit: pit(), haulPlates: plates(),
  haulMan0: logger(0), haulMan1: logger(1), haulMan2: logger(2), haulFace0: face(0), haulFace1: face(1), haulFace2: face(2), haulArm0: sleeve(0), haulArm1: sleeve(1), haulArm2: sleeve(2),
  haulTorn0: torn(0), haulTorn1: torn(1), haulTorn2: torn(2), haulAxe: axe(), haulPike: pike(), haulSaw: saw(), crest: crest(),
};
