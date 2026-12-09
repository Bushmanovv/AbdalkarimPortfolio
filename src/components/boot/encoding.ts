/**
 * Text → bits. Each character's particles carry its real UTF-8 encoding, so
 * "A" really does decompose into 01000001 and "✓" into its three bytes.
 * Pure; unit-tested.
 */

const encoder = new TextEncoder();

/** UTF-8 bits of a single character (or grapheme), most significant first. */
export function utf8Bits(char: string): ("0" | "1")[] {
  const bytes = encoder.encode(char);
  const out: ("0" | "1")[] = [];
  for (const byte of bytes) {
    for (let bit = 7; bit >= 0; bit -= 1) {
      out.push(((byte >> bit) & 1) === 1 ? "1" : "0");
    }
  }
  return out;
}

/**
 * Picks `count` bits from a character's encoding for release as particles.
 * Long encodings (multi-byte glyphs) are sampled evenly rather than truncated,
 * so the released bits still span the whole representation.
 */
export function sampleBits(bits: readonly ("0" | "1")[], count: number): ("0" | "1")[] {
  if (count <= 0 || bits.length === 0) return [];
  if (count >= bits.length) return bits.slice();
  const out: ("0" | "1")[] = [];
  const stride = bits.length / count;
  for (let i = 0; i < count; i += 1) out.push(bits[Math.floor(i * stride)]);
  return out;
}

/** Deterministic PRNG (mulberry32). The cinematic is seeded per run so a
 *  review can be repeated, but no two boots in a session look identical. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
