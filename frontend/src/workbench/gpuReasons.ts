// Why a run does not use WebGPU, in the reader's language. The engine (engine/holo/gpu) states its reasons in English, for the logs
// and the title of the note; a reader sees them through this table, never as the raw text. Every reason the engine can give has an
// entry (the gate gpuReasons.test.ts reads the engine's source for them); a reason the table does not know (a future engine message)
// is said in general words in Spanish and by its first clause in English, so no English text sits inside a Spanish sentence
// (0.02.007: the Spanish rail read "WebGPU no disponible: WebGPU requestDevice failed. Se usa CPU.").

export type Lang = 'en' | 'es';

/** One engine reason: the text it starts with or contains, and what the reader reads. Order matters: the first match wins. */
export const GPU_REASONS: { match: string; how: 'starts' | 'includes'; en: string; es: string }[] = [
  { match: 'WebGPU is not available', how: 'starts', en: 'the browser offers no WebGPU', es: 'el navegador no ofrece WebGPU' },
  { match: 'WebGPU requestAdapter failed', how: 'starts', en: 'the browser refused a WebGPU adapter', es: 'el navegador rechazó el adaptador WebGPU' },
  { match: 'WebGPU has no adapter', how: 'starts', en: 'the browser offers no WebGPU adapter', es: 'el navegador no ofrece un adaptador WebGPU' },
  { match: 'WebGPU requestDevice failed', how: 'starts', en: 'the browser refused a WebGPU device', es: 'el navegador rechazó el dispositivo WebGPU' },
  { match: 'this method has no WebGPU path', how: 'starts', en: 'this method has no WebGPU path', es: 'este método no tiene ruta WebGPU' },
  { match: 'a shaped-field target has no WebGPU path', how: 'starts', en: 'a shaped field has no WebGPU path', es: 'un campo con forma no tiene ruta WebGPU' },
  { match: 'the case device model', how: 'starts', en: 'the case device model runs on the CPU only', es: 'el modelo del dispositivo del caso corre sólo en CPU' },
  { match: 'is not a power of two', how: 'includes', en: 'the FFT size is not a power of two', es: 'el tamaño de la FFT no es potencia de dos' },
  { match: 'more than 65535 traps', how: 'includes', en: 'more than 65535 traps', es: 'más de 65535 trampas' },
  { match: 'two traps share one FFT bin', how: 'includes', en: 'two traps share one FFT bin', es: 'dos trampas comparten un bin de la FFT' },
  { match: 'the fft form needs traps on FFT bins', how: 'includes', en: 'the FFT form needs traps on FFT bins', es: 'la forma FFT necesita trampas sobre bins de la FFT' },
];

/** What a reason reads as when the table does not know it. */
export const UNKNOWN_REASON = { es: 'el navegador o el caso no lo permiten' } as const;

/** The reason in a few words, in the reader's language; the full English text belongs in the title of the note, not in its line. */
export function shortReason(reason: string, lang: Lang = 'en'): string {
  const known = GPU_REASONS.find((r) => (r.how === 'starts' ? reason.startsWith(r.match) : reason.includes(r.match)));
  if (known) return known[lang];
  if (lang === 'es') return UNKNOWN_REASON.es;
  const head = reason.split(/[:(]/)[0].trim();
  return head.length > 48 ? `${head.slice(0, 45).trim()}...` : head;
}
