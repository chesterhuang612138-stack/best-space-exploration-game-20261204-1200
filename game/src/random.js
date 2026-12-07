// Seeded randomness: the same seed always builds the same star chart, so a
// screenshot scene can be replayed exactly and a run can be shared by seed.

/** Mulberry32 — a small, fast, well-behaved seeded PRNG. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Float in [min, max) from a PRNG. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** Integer in [min, max] from a PRNG. */
export function rangeInt(rng, min, max) {
  return Math.floor(range(rng, min, max + 1));
}

/** Pick one element of an array from a PRNG. */
export function pick(rng, array) {
  return array[Math.floor(rng() * array.length)];
}
