// The name of method B1 (0.02.006): the method is the device-aware conjugate-gradient refinement since 0.02.004 (CHANGELOG), and the
// workbench kept its old name ("Device-aware WGS", "WGS con modelo del dispositivo") in the method chips, the replay line and the
// optical-train callout until 0.02.006. Every reader text of the app, in English and Spanish, names B1 by the release name or by the
// ladder's short name; no source string and no built file carries the old names. The identifiers (the id `B1`, the engine file
// `b1_device_wgs`, the tab id `device-aware-wgs`) are not reader text and are not checked.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { METHOD_NAMES } from '../../workbench/model';
import { LADDER } from './ladder';

const SRC = fileURLToPath(new URL('../..', import.meta.url));
const DIST = fileURLToPath(new URL('../../../dist', import.meta.url));
const SDD = readFileSync(new URL('../../../../docs/design/SDD.md', import.meta.url), 'utf8');

const NAME = { en: 'Device-aware conjugate-gradient refinement', es: 'Refinamiento por gradiente conjugado con modelo del dispositivo' };
const SHORT = { en: 'Device-aware CG refinement', es: 'Refinamiento CG con dispositivo' };

/** The names B1 had before the release name, in both languages. */
const OLD = [
  /device-aware WGS/i,
  /device-aware weighted GS/i,
  /WGS con modelo del dispositivo/i,
  /WGS con dispositivo/i,
  /WGS consciente del dispositivo/i,
  /GS ponderado con modelo del dispositivo/i,
];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const rel = (p: string, base: string) => p.slice(base.length).replaceAll('\\', '/').replace(/^\//, '');

function offences(files: string[], base: string): string[] {
  const out: string[] = [];
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    for (const re of OLD) {
      for (const m of text.matchAll(new RegExp(re.source, 'gi'))) {
        out.push(`${rel(f, base)}: ${text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\s+/g, ' ')}`);
      }
    }
  }
  return out;
}

describe('the name of method B1 in the app', () => {
  it('is the release name in the ladder and in the workbench, in both languages', () => {
    const b1 = LADDER.find((r) => r.id === 'B1');
    expect(b1?.name).toEqual(NAME);
    expect(b1?.short).toEqual(SHORT);
    expect(METHOD_NAMES.B1).toEqual(NAME);
  });

  it('is the name of the SDD ladder row', () => {
    const row = SDD.split('\n').find((l) => l.startsWith('| BS-1 |')) ?? '';
    expect(row.split('|')[3]?.trim()).toBe(`${NAME.en} (engine id B1)`);
  });

  it('adversarial: the gate finds an old name planted in a reader string', () => {
    const base = fileURLToPath(new URL('.', import.meta.url));
    const planted = offences([join(base, 'b1-name.test.ts')], base);
    // this file names the old names in its patterns and comments, so the gate reads them here; the source walk below skips test files
    expect(planted.length).toBeGreaterThan(0);
  });

  it('never carries an old name in the source strings', () => {
    const files = walk(SRC).filter((f) => /\.(tsx?|svg|json|md)$/.test(f) && !/\.test\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(50);
    expect(offences(files, SRC)).toEqual([]);
  });

  const built = existsSync(DIST) ? it : it.skip;
  built('never carries an old name in the built site (run after npm run build)', () => {
    const files = walk(DIST).filter((f) => /\.(html|js|json|svg)$/.test(f) && !/[\\/]data[\\/]/.test(f));
    expect(files.length).toBeGreaterThan(0);
    expect(offences(files, DIST)).toEqual([]);
  });
});
