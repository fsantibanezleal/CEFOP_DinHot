// Every WebGPU reason the engine can give reaches the reader in the reader's language (0.02.007, a finding of the LinkedIn diffusion
// session: the Spanish rail read "WebGPU no disponible: WebGPU requestDevice failed. Se usa CPU."). The reasons are read from the
// engine's source, so a new engine message without a translation fails here, not in a reader's browser.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GPU_REASONS, UNKNOWN_REASON, shortReason } from './gpuReasons';

const src = (rel: string) => readFileSync(new URL(`../engine/holo/${rel}`, import.meta.url), 'utf8');

/** The reason texts of the engine: `reason:` literals of the GPU module, the eligibility returns, and the FFT-form check. */
function engineReasons(): string[] {
  const out: string[] = [];
  const lit = /(['"`])((?:(?!\1).)*)\1/;
  for (const file of ['gpu/index.ts', 'gpu/wgs.ts']) {
    for (const line of src(file).split('\n')) {
      const m = /reason: (.*)$/.exec(line);
      if (m && lit.test(m[1])) out.push(lit.exec(m[1])![2]);
    }
  }
  const wgs = src('gpu/wgs.ts');
  const body = wgs.slice(wgs.indexOf('export function gpuIneligible'), wgs.indexOf('\n}\n', wgs.indexOf('export function gpuIneligible')));
  for (const m of body.matchAll(/return (['"`])((?:(?!\1).)+)\1/g)) out.push(m[2]);
  const gs = src('methods/gs.ts');
  for (const m of gs.matchAll(/throw new Error\((['"`])((?:(?!\1).)*fft form(?:(?!\1).)*)\1\)/g)) out.push(m[2]);
  // gpu/index.ts wraps the eligibility reasons as "not eligible for the WebGPU path: <reason>"; the wrapper is no reason of its own
  return out.filter((r) => !r.startsWith('not eligible for the WebGPU path')).map((r) => r.replace(/\$\{[^}]*\}/g, '64'));
}

const ENGLISH = /\b(failed|requestDevice|requestAdapter|navigator|undefined|is not|has no|the|traps on|share one)\b/;

describe('the WebGPU reasons in the reader\'s language', () => {
  const reasons = engineReasons();

  it('finds the engine reasons in its source', () => {
    expect(reasons.length).toBeGreaterThanOrEqual(10);
    expect(reasons.some((r) => r.startsWith('WebGPU requestDevice failed'))).toBe(true);
  });

  it('translates every one of them, in Spanish with no English fragment', () => {
    for (const r of reasons) {
      const es = shortReason(r, 'es');
      expect(es, r).not.toBe(UNKNOWN_REASON.es);
      expect(GPU_REASONS.some((g) => g.es === es), r).toBe(true);
      expect(es, r).not.toMatch(ENGLISH);
    }
  });

  it('reads the eligibility reasons as gpu/index.ts wraps them', () => {
    expect(shortReason('not eligible for the WebGPU path: the FFT size 96 is not a power of two', 'es')).toBe('el tamaño de la FFT no es potencia de dos');
    expect(shortReason("not eligible for the WebGPU path: the fft form needs traps on FFT bins with z = 0 and no vortex (use form='point')", 'es')).toBe('la forma FFT necesita trampas sobre bins de la FFT');
  });

  it('adversarial: the reported line, a requestDevice failure with the browser\'s own message, reads in Spanish', () => {
    const reason = 'WebGPU requestDevice failed: Failed to execute \'requestDevice\' on \'GPUAdapter\': device lost';
    expect(shortReason(reason, 'es')).toBe('el navegador rechazó el dispositivo WebGPU');
    expect(shortReason(reason, 'en')).toBe('the browser refused a WebGPU device');
  });

  it('says an unknown reason in general words in Spanish and by its first clause in English', () => {
    expect(shortReason('a future engine message: with details', 'es')).toBe(UNKNOWN_REASON.es);
    expect(shortReason('a future engine message: with details', 'en')).toBe('a future engine message');
  });
});
