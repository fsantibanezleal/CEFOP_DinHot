// The beyond-the-state-of-the-art claims (area `comparison`), each with the measurement that supports it or the measured negative.
// Two kinds of evidence sit side by side and are labelled apart: what this page computes from the benchmark document at run time (the matrix
// cells that hold the challenger and its baseline) and what the SDD records from the acceptance test of the claim (the quantity the matrix
// does not score: five seeds on the crosstalk device, the transient intensity of a moving trap, an aberration ensemble, pointing errors).
// The verdict of each claim is computed from the numbers by the thresholds of the ladder row, never typed.
import { Cite, DocSection, useShellLang } from '@fasl-work/caos-app-shell';
import { useMemo } from 'react';
import type { BenchmarkResults, CaseManifest } from '../../lib/contract.types';
import { P } from '../bi';
import { methodName } from '../../workbench/model';
import { LADDER } from '../methodology/ladder';
import { budgetText, nameIds, CRITERIA, b5Cells, median, ratioCells, skippedIn, verdictOf, type Lang, type Verdict, type RatioCell } from './data';
import { verdictLine } from './pareto';
import { RECORDED } from './recorded';
import { defaultBudget, Note, Ready, TableWrap, useBench, useNum, WRAP } from './shared';
import { WARM, type WarmRecord } from './warm';
import { ID } from '../../lib/methodIds';

const VERDICT_TEXT: Record<Verdict, { en: string; es: string }> = {
  supported: { en: 'supported', es: 'sustentada' },
  partly: { en: 'supported in a narrowed scope', es: 'sustentada en un alcance acotado' },
  'not-supported': { en: 'not supported', es: 'no sustentada' },
  'no-data': { en: 'no data', es: 'sin datos' },
};

/** The cells at the budget the claim is judged at: 30 iterations when the document has it, else every cell of the first iteration budget, else all. */
function headline(cells: RatioCell[], res: BenchmarkResults): RatioCell[] {
  const b = defaultBudget(res);
  const at = b ? cells.filter((c) => c.budget.kind === b.kind && c.budget.value === b.value) : cells;
  return at.length ? at : cells;
}

interface Summary {
  cells: RatioCell[];
  medFactor: number | null;
  minFactor: number | null;
  maxFactor: number | null;
  medRatio: number | null;
  passing: number;
  verdict: Verdict;
}
function summarise(cells: RatioCell[], res: BenchmarkResults, test: { sigmaFactor: number; effRatio: number }): Summary {
  const at = headline(cells, res);
  const f = at.map((c) => c.sigmaFactor);
  return {
    cells: at,
    medFactor: median(f),
    minFactor: f.length ? Math.min(...f) : null,
    maxFactor: f.length ? Math.max(...f) : null,
    medRatio: median(at.map((c) => c.effRatio)),
    passing: at.filter((c) => c.sigmaFactor >= test.sigmaFactor && c.effRatio >= test.effRatio).length,
    verdict: verdictOf(at.map((c) => c.sigmaFactor >= test.sigmaFactor && c.effRatio >= test.effRatio)),
  };
}

const recorded = (row: string) => RECORDED[row].numbers;

/** The ratio of M07 over B1 in the C08 manifest (the full device: 4-bit phase, crosstalk, fill factor and flicker), when the manifest holds both. */
function c08Ratio(m: CaseManifest | undefined): { factor: number; ratio: number } | null {
  const b1 = m?.methods.B1;
  const m07 = m?.methods.M07;
  if (!b1 || !m07 || !(b1.rel_std_pct > 0) || !(m07.efficiency > 0)) return null;
  return { factor: m07.rel_std_pct / b1.rel_std_pct, ratio: b1.efficiency / m07.efficiency };
}

function claimName(row: string, lang: Lang): string {
  return LADDER.find((r) => r.id === row)?.name[lang] ?? row;
}

function Block({ id, children }: { id: string; children: React.ReactNode }) {
  const lang = useShellLang() as Lang;
  return (
    <div data-claim={id} style={{ margin: '1rem 0' }}>
      <h3>
        {id} {claimName(id, lang)}
      </h3>
      {children}
    </div>
  );
}

function Bs3Table({ rec }: { rec: WarmRecord }) {
  const lang = useShellLang() as Lang;
  const es = lang === 'es';
  const { n } = useNum();
  const c = rec.control_without_the_network?.median_and_q3_iterations;
  const rows: [string, number | undefined][] = [
    [es ? 'Arranque aleatorio de GS ponderado con fase fija, fijación de fase a la iteración 12 (la configuración de GS ponderado con fase fija)' : 'Phase-fixed weighted GS random start, phase fixed at iteration 12 (phase-fixed weighted GS as configured)', c?.random_nfix12?.[0]],
    [es ? 'Control sin red: arranque aleatorio, fijación de fase a la iteración 3' : 'Control without the network: random start, phase fixed at iteration 3', c?.random_nfix3?.[0]],
    [es ? 'Arranque aprendido, fijación de fase a la iteración 3' : 'Learned start, phase fixed at iteration 3', c?.model_nfix3?.[0]],
  ];
  return (
    <TableWrap>
      <table className="caos-table" data-state="ready" data-table="bs3">
        <caption>
          {es
            ? `El método de arranque aprendido sobre ${rec.metrics.held_out_n} geometrías reservadas: mediana de iteraciones hasta 1 por ciento de desviación estándar relativa (presupuesto de ${rec.iteration_budget} iteraciones). El control usa una de cada dos geometrías reservadas generadas.`
            : `Learned warm start on ${rec.metrics.held_out_n} held-out geometries: median iterations to 1 percent relative standard deviation (budget of ${rec.iteration_budget} iterations). The control uses every second generated held-out geometry.`}
        </caption>
        <thead>
          <tr>
            <th className="caos-col-text">{es ? 'Arranque' : 'Start'}</th>
            <th>{es ? 'Mediana de iteraciones' : 'Median iterations'}</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="caos-col-text">{es ? 'Arranque aleatorio de GS ponderado con fase fija (la comparación del criterio)' : 'Phase-fixed weighted GS random start (the criterion comparison)'}</td>
            <td>{n(rec.metrics.iterations_to_1pct.random.median)}</td>
          </tr>
          <tr>
            <td className="caos-col-text">{es ? 'Arranque aprendido (la comparación del criterio)' : 'Learned start (the criterion comparison)'}</td>
            <td>{n(rec.metrics.iterations_to_1pct.model.median)}</td>
          </tr>
          {rows.map(([k, v]) => (
            <tr key={k}>
              <td className="caos-col-text" style={{ whiteSpace: 'normal' }}>{k}</td>
              <td>{n(v)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

function ClaimsBody({ res }: { res: BenchmarkResults }) {
  const lang = useShellLang() as Lang;
  const es = lang === 'es';
  const { data } = useBench();
  const { n, d } = useNum();
  const rec1 = recorded(ID.B1);
  const rec2 = recorded(ID.B2);
  const rec4 = recorded(ID.B4);
  const budget = defaultBudget(res);
  const s1 = useMemo(() => summarise(ratioCells(res, ID.B1, ID.M07, 'device'), res, CRITERIA.b1), [res]);
  const s4 = useMemo(() => summarise(ratioCells(res, ID.B4, ID.M07, 'device'), res, CRITERIA.b4), [res]);
  const s4ideal = useMemo(() => summarise(ratioCells(res, ID.B4, ID.M07, 'ideal'), res, CRITERIA.b4), [res]);
  const b5 = budget ? b5Cells(res, budget) : [];
  const v5 = verdictOf(b5.map((c) => c.hvFront >= c.hvPublished));
  const c08 = c08Ratio(data.c08.state === 'ready' ? data.c08.data : undefined);
  const b3skipped = skippedIn(res).filter((s) => s.method === ID.B3);
  const b2rows = res.rows.filter((r) => r.method === ID.B2).length;
  const b4aber = rec4.medianFactor >= CRITERIA.b4.sigmaFactor && rec4.efficiencyRatio >= CRITERIA.b4.effRatio;
  const b1rec = rec1.geoMeanFactor >= CRITERIA.b1.sigmaFactor && rec1.efficiencyRatio >= CRITERIA.b1.effRatio;
  // B2 with equal steps: the acceptance task and the long lattice moves meet the threshold at the frames of the step bound; C10 at 25 frames does not reach it (no method does) and LPI is above B2 on none of the 6 seeds
  const b2cells = [rec2.b2Low >= rec2.threshold, rec2.longMedianA >= rec2.threshold, rec2.longMedianB >= rec2.threshold, rec2.c10LpiLeadsEqual === 0];
  const v2 = verdictOf(b2cells);
  const warm = WARM;
  const ratio3 = warm ? warm.metrics.iterations_to_1pct.random.median / warm.metrics.iterations_to_1pct.model.median : null;
  const v3: Verdict = ratio3 === null ? 'no-data' : ratio3 >= CRITERIA.b3.iterationFactor ? 'supported' : 'not-supported';
  const v1: Verdict = s1.cells.length ? s1.verdict : b1rec ? 'supported' : 'not-supported';
  const v4: Verdict = b4aber ? 'partly' : 'not-supported';

  const sdd = (row: string) => (es ? `la fila de ${methodName(row).es} del SDD` : `the ${methodName(row).en} row of the SDD`);
  const recordedRows = [ID.B1, ID.B2, ID.B4].map(sdd);
  const recordedTests = [ID.B1, ID.B2, ID.B4].map((k) => RECORDED[k].test).join(', ');
  const summaryRows: { id: string; baseline: string; matrix: string; recorded: string; verdict: Verdict; test: string }[] = [
    {
      id: ID.B1,
      baseline: es ? 'GS ponderado con fase fija (igual al WGS-Kim de slmsuite)' : 'Phase-fixed weighted GS (equal to slmsuite WGS-Kim)',
      matrix: s1.cells.length
        ? es
          ? `factor de mediana ${n(s1.medFactor)} (${n(s1.minFactor)} a ${n(s1.maxFactor)}) en ${s1.cells.length} geometrías, razón de eficiencia ${n(s1.medRatio)}; ${s1.passing} cumplen ambos umbrales`
          : `median factor ${n(s1.medFactor)} (${n(s1.minFactor)} to ${n(s1.maxFactor)}) over ${s1.cells.length} geometries, efficiency ratio ${n(s1.medRatio)}; ${s1.passing} meet both thresholds`
        : es ? 'sin celdas con el refinamiento por gradiente conjugado con modelo del dispositivo y GS ponderado con fase fija sobre el dispositivo en este documento' : 'no cell with the device-aware conjugate-gradient refinement and phase-fixed weighted GS on the device in this document',
      recorded: es
        ? `media geométrica ${n(rec1.geoMeanFactor)} veces (intervalo de 95 por ciento ${n(rec1.lowFactor)} a ${n(rec1.highFactor)}, ${rec1.seeds} semillas) con ${n(rec1.efficiencyRatio)} de la eficiencia en el dispositivo con diafonía, y ${n(rec1.fourBitFactor)} veces (${n(rec1.fourBitLow)} a ${n(rec1.fourBitHigh)}) con ${n(rec1.fourBitEfficiency)} en el dispositivo de 4 bits; con la pérdida de error normalizado de Schroff et al. por el mismo modelo del dispositivo y gradiente conjugado, ${n(rec1.schroffFactor)} veces (${n(rec1.schroffLow)} a ${n(rec1.schroffHigh)}) y ${n(rec1.schroffFourBitFactor)} veces (${n(rec1.schroffFourBitLow)} a ${n(rec1.schroffFourBitHigh)}), de modo que los elementos propios del método no añaden nada medible sobre esa pérdida (resultado negativo); ${n(rec1.fullDeviceFactor)} veces en el dispositivo C08 (las tres semillas del caso generado); en la matriz, ${rec1.benchPass} de ${rec1.benchGeometries} geometrías cumplen ambos umbrales`
        : `geometric mean ${n(rec1.geoMeanFactor)} times (95 percent interval ${n(rec1.lowFactor)} to ${n(rec1.highFactor)}, ${rec1.seeds} seeds) at ${n(rec1.efficiencyRatio)} of the efficiency on the crosstalk device, and ${n(rec1.fourBitFactor)} times (${n(rec1.fourBitLow)} to ${n(rec1.fourBitHigh)}) at ${n(rec1.fourBitEfficiency)} on the 4-bit device; the normalized-error loss of Schroff et al. through the same device model and conjugate gradient gives ${n(rec1.schroffFactor)} times (${n(rec1.schroffLow)} to ${n(rec1.schroffHigh)}) and ${n(rec1.schroffFourBitFactor)} times (${n(rec1.schroffFourBitLow)} to ${n(rec1.schroffFourBitHigh)}), so the refinement's own elements add nothing measurable over that loss (a negative result); ${n(rec1.fullDeviceFactor)} times on the C08 device (the three seeds of the baked case); in the matrix, ${rec1.benchPass} of ${rec1.benchGeometries} geometries meet both thresholds`,
      verdict: v1,
      test: RECORDED[ID.B1].test,
    },
    {
      id: ID.B2,
      baseline: es ? 'Interpolación lineal de fase' : 'Linear phase interpolation',
      matrix: es ? `no se mide en la matriz: sus celdas puntúan cada cuadro de forma estática (${b2rows} filas de secuencia acotada por parpadeo), no la intensidad transitoria` : `not measured by the matrix: its cells score each frame statically (${b2rows} flicker-bounded sequence rows), not the transient intensity`,
      recorded: es
        ? `Secuencia acotada por parpadeo con pasos iguales ${n(rec2.b2Low)} a ${n(rec2.b2High)} contra ${n(rec2.lpiLow)} a ${n(rec2.lpiHigh)} de LPI en ${rec2.accSeeds} semillas, con un paso máximo de ${n(rec2.acceptancePeakStep)} unidades de Fourier por cuadro; el GS por cuadro con inducción de fase de Kim et al. alcanza ${n(rec2.kimFiveLow)} a ${n(rec2.kimFiveHigh)} con cinco iteraciones por cuadro y ${n(rec2.kimTenLow)} a ${n(rec2.kimTenHigh)} con diez, y su mayor paso de fase es ${n(rec2.kimPhaseStep)} rad contra ${n(rec2.b2PhaseStep)} rad; ${rec2.longSeedsMetA} y ${rec2.longSeedsMetB} de ${rec2.longSeeds} semillas de los dos movimientos largos de red dentro de la cota de ${n(rec2.stepLimit)}; en C10 con ${rec2.c10Frames} cuadros ${n(rec2.c10B2Low)} a ${n(rec2.c10B2High)} en ${rec2.c10SeedsMet} de ${rec2.c10Seeds} semillas (Kim a cinco iteraciones ${n(rec2.c10KimFiveLow)} a ${n(rec2.c10KimFiveHigh)}); con ${rec2.c10EqualFrames} cuadros ningún método llega a ${n(rec2.threshold)} y LPI queda sobre la secuencia en ${rec2.c10LpiLeadsEqual} de ${rec2.c10Seeds} semillas`
        : `Flicker-bounded sequence with equal steps ${n(rec2.b2Low)} to ${n(rec2.b2High)} against ${n(rec2.lpiLow)} to ${n(rec2.lpiHigh)} for LPI over ${rec2.accSeeds} seeds, at a peak step of ${n(rec2.acceptancePeakStep)} Fourier units per frame; the per-frame GS with phase induction of Kim et al. reaches ${n(rec2.kimFiveLow)} to ${n(rec2.kimFiveHigh)} at five iterations per frame and ${n(rec2.kimTenLow)} to ${n(rec2.kimTenHigh)} at ten, and its largest phase step is ${n(rec2.kimPhaseStep)} rad against ${n(rec2.b2PhaseStep)} rad; ${rec2.longSeedsMetA} and ${rec2.longSeedsMetB} of ${rec2.longSeeds} seeds of the two long lattice moves within the ${n(rec2.stepLimit)} step bound; on C10 at ${rec2.c10Frames} frames ${n(rec2.c10B2Low)} to ${n(rec2.c10B2High)} on ${rec2.c10SeedsMet} of ${rec2.c10Seeds} seeds (Kim at five iterations ${n(rec2.c10KimFiveLow)} to ${n(rec2.c10KimFiveHigh)}); at ${rec2.c10EqualFrames} frames no method reaches ${n(rec2.threshold)} and LPI is above the sequence on ${rec2.c10LpiLeadsEqual} of ${rec2.c10Seeds} seeds`,
      verdict: v2,
      test: RECORDED[ID.B2].test,
    },
    {
      id: ID.B3,
      baseline: es ? 'Arranque aleatorio de GS ponderado con fase fija' : 'Phase-fixed weighted GS random start',
      matrix: b3skipped.length ? (es ? `${b3skipped.length} ${b3skipped.length === 1 ? 'celda de arranque aprendido no corrida' : 'celdas de arranque aprendido no corridas'}: ${nameIds(b3skipped[0].reason.es, 'es')}` : `${b3skipped.length} learned warm start ${b3skipped.length === 1 ? 'cell' : 'cells'} not run: ${nameIds(b3skipped[0].reason.en, 'en')}`) : es ? 'sin celdas de arranque aprendido listadas como no corridas' : 'no learned warm start cell listed as not run',
      recorded: warm
        ? es
          ? `mediana de ${n(warm.metrics.iterations_to_1pct.model.median)} iteraciones contra ${n(warm.metrics.iterations_to_1pct.random.median)} del arranque aleatorio (${n(ratio3)} veces, el criterio pide ${CRITERIA.b3.iterationFactor}); el control sin red gana lo mismo`
          : `median ${n(warm.metrics.iterations_to_1pct.model.median)} iterations against ${n(warm.metrics.iterations_to_1pct.random.median)} from the random start (${n(ratio3)} times, the criterion asks for ${CRITERIA.b3.iterationFactor}); the control without the network gains as much`
        : es ? 'el registro del modelo rechazado no está en esta generación' : 'the record of the rejected model is not in this build',
      verdict: v3,
      test: 'tests/learned/test_b3_warm_start.py',
    },
    {
      id: ID.B4,
      baseline: es ? ID.M07 : ID.M07,
      matrix: s4.cells.length
        ? es
          ? `sin aberración en la matriz; contra el dispositivo C08, factor de mediana ${n(s4.medFactor)} y razón de eficiencia ${n(s4.medRatio)} en ${s4.cells.length} geometrías (en el ideal, ${n(s4ideal.medFactor)})`
          : `no aberration in the matrix; on the C08 device, median factor ${n(s4.medFactor)} and efficiency ratio ${n(s4.medRatio)} over ${s4.cells.length} geometries (on the ideal device ${n(s4ideal.medFactor)})`
        : es ? 'sin celdas con holograma robusto a aberraciones y GS ponderado con fase fija en este documento' : 'no cell with aberration-robust hologram and phase-fixed weighted GS in this document',
      recorded: es
        ? `aberraciones: mediana ${n(rec4.medianFactor)} veces (${n(rec4.lowFactor)} a ${n(rec4.highFactor)} en ${rec4.seeds} semillas, ${rec4.ensemble} muestras) con ${n(rec4.efficiencyRatio)} de la eficiencia; en ${rec4.tenSeeds} semillas, mediana ${n(rec4.tenSeedMedian)} veces (intervalo bootstrap ${n(rec4.tenSeedCiLo)} a ${n(rec4.tenSeedCiHi)}), con el intervalo de cada semilla por encima del umbral en ${rec4.tenSeedsClear} de ${rec4.tenSeeds}; errores de puntería: ${n(rec4.pointingFactor)} veces`
        : `aberrations: median ${n(rec4.medianFactor)} times (${n(rec4.lowFactor)} to ${n(rec4.highFactor)} over ${rec4.seeds} seeds, ${rec4.ensemble} samples) at ${n(rec4.efficiencyRatio)} of the efficiency; over ${rec4.tenSeeds} seeds, median ${n(rec4.tenSeedMedian)} times (bootstrap interval ${n(rec4.tenSeedCiLo)} to ${n(rec4.tenSeedCiHi)}), with the interval of each seed above the threshold on ${rec4.tenSeedsClear} of ${rec4.tenSeeds}; pointing errors: ${n(rec4.pointingFactor)} times`,
      verdict: v4,
      test: RECORDED[ID.B4].test,
    },
    {
      id: ID.B5,
      baseline: es ? 'Gerchberg-Saxton, aditivo adaptativo generalizado, el método de GS ponderado y búsqueda directa (sus puntos)' : 'Gerchberg-Saxton, generalized adaptive additive, the weighted GS method and direct search (their points)',
      matrix: b5.length
        ? es
          ? `${b5.filter((c) => c.hvFront >= c.hvPublished).length} de ${b5.length} geometrías con frente tienen un hipervolumen del frente mayor o igual`
          : `${b5.filter((c) => c.hvFront >= c.hvPublished).length} of ${b5.length} geometries with a continuation curve have a continuation hypervolume at least as large`
        : es ? 'el documento no trae un continuación eficiencia-uniformidad' : 'the document holds no efficiency-uniformity continuation',
      recorded: es ? 'se calcula íntegra desde el documento (pestaña de continuación eficiencia-uniformidad)' : 'computed entirely from the document (the efficiency-uniformity continuation tab)',
      verdict: v5,
      test: 'tests/methods/beyond/test_b5_pareto.py',
    },
  ];

  return (
    <>
      <TableWrap>
        <table className="caos-table" data-state="ready" data-table="claims">
          <caption>
            {es
              ? `Las cinco afirmaciones sobre los métodos propuestos contra su línea base más fuerte. La columna de la matriz se calcula al cargar la página desde el documento de resultados, con ${budget ? budgetText(budget).es : 'el presupuesto por defecto'} y los parámetros por defecto en ambos lados; la columna del registro es lo que el SDD guarda de la prueba de aceptación de la afirmación, y una prueba lo mantiene igual a esa fila. El veredicto aplica el umbral de la fila de la escalera a esas cifras.`
              : `The five claims about the proposed methods against their strongest baseline. The matrix column is computed when the page loads, from the results document, at ${budget ? budgetText(budget).en : 'the default budget'} and with default parameters on both sides; the recorded column is what the SDD keeps from the acceptance test of the claim, and a test holds it equal to that row. The verdict applies the threshold of the ladder row to those figures.`}
          </caption>
          <thead>
            <tr>
              <th className="caos-col-text">{es ? 'Afirmación' : 'Claim'}</th>
              <th className="caos-col-text">{es ? 'Línea base' : 'Baseline'}</th>
              <th className="caos-col-text">{es ? 'En esta matriz (leído del documento)' : 'In this matrix (read from the document)'}</th>
              <th className="caos-col-text">{es ? 'Prueba de aceptación (registrado en el SDD)' : 'Acceptance test (recorded in the SDD)'}</th>
              <th className="caos-col-text">{es ? 'Veredicto' : 'Verdict'}</th>
            </tr>
          </thead>
          <tbody>
            {summaryRows.map((r) => (
              <tr key={r.id} data-claim-row={r.id} data-verdict={r.verdict}>
                <td className="caos-col-text" style={{ whiteSpace: 'normal' }}>
                  {r.id} {claimName(r.id, lang)}
                </td>
                <td className="caos-col-text" style={{ whiteSpace: 'normal' }}>{r.baseline}</td>
                <td className="caos-col-text" style={{ ...WRAP, whiteSpace: 'normal' }}>{r.matrix}</td>
                <td className="caos-col-text" style={{ ...WRAP, whiteSpace: 'normal' }}>{r.recorded}</td>
                <td className="caos-col-text" style={{ whiteSpace: 'normal' }}><strong>{VERDICT_TEXT[r.verdict][lang]}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>

      <Block id={ID.B1}>
        <P
          en={
            <>
 The device-aware conjugate-gradient refinement starts from the weighted GS and replaces its phase update by conjugate-gradient steps through the crosstalk kernel and the quantizer, the approach of Schroff et al. <Cite id="schroff2023" /> transposed to trap arrays, so the hologram is optimised for the device that will display it (the weight update of the weighted GS is an option, off by default). The claim is a relative standard deviation at least {CRITERIA.b1.sigmaFactor} times below M07 on the crosstalk device with an efficiency at most {d((1 - CRITERIA.b1.effRatio) * 100, 0)} percent lower, against the M07 that equals slmsuite&apos;s WGS-Kim <Cite id="kim2019" />. In this matrix {s1.cells.length ? <>the median factor is {n(s1.medFactor)} over {s1.cells.length} geometries at {budget ? budgetText(budget).en : 'the default budget'}, from {n(s1.minFactor)} to {n(s1.maxFactor)}, and {s1.passing} of them meet both thresholds</> : <>there is no cell that holds both methods on the device</>}. {c08 ? <>On the C08 device of the case manifest, with 4-bit phase and flicker, the bake's own seed gives a factor of {n(c08.factor)} at an efficiency ratio of {n(c08.ratio)}.</> : null} The measurement of the claim, over {rec1.seeds} seeds on the crosstalk device, records a geometric mean of {n(rec1.geoMeanFactor)} (95 percent interval {n(rec1.lowFactor)} to {n(rec1.highFactor)}) at {n(rec1.efficiencyRatio)} of the efficiency on the crosstalk device, {n(rec1.fourBitFactor)} ({n(rec1.fourBitLow)} to {n(rec1.fourBitHigh)}) on the 4-bit device, and the three seeds of the C08 bake a ratio of the means of {n(rec1.fullDeviceFactor)}: the claim holds on the crosstalk device, in this matrix on {s1.passing} of {s1.cells.length} geometries, and its size depends on how much of the device the model covers. That claim is the ladder row, a comparison with phase-fixed weighted GS, and it is not a claim that the method improves on Schroff et al.: run through the same warm start, device model and conjugate gradient, the normalized-error loss of Schroff et al. does as well as the efficiency-level loss of the method ({n(rec1.schroffFactor)} against {n(rec1.geoMeanFactor)} on the crosstalk device, {n(rec1.schroffFourBitFactor)} against {n(rec1.fourBitFactor)} on the 4-bit device, with overlapping intervals), the best-iterate safeguard did not act, and the weight update makes the spread 7 times worse. The gain belongs to the device model in the loop, which Schroff et al. already use, and the method&apos;s paper reports its own elements as a negative result. A hologram takes tens to hundreds of seconds, against under one second for phase-fixed weighted GS.
            </>
          }
          es={
            <>
 El refinamiento por gradiente conjugado con modelo del dispositivo parte del GS ponderado y reemplaza su actualización de fase por pasos de gradiente conjugado a través del núcleo de diafonía y del cuantizador, el enfoque de Schroff et al. <Cite id="schroff2023" /> transpuesto a arreglos de trampas, de modo que el holograma se optimiza para el dispositivo que lo mostrará (la actualización de pesos del GS ponderado es una opción, desactivada por defecto). La afirmación es una desviación estándar relativa al menos {CRITERIA.b1.sigmaFactor} veces menor que la de M07 en el dispositivo con diafonía, con una eficiencia a lo más {d((1 - CRITERIA.b1.effRatio) * 100, 0)} por ciento menor, contra el M07 que es igual al WGS-Kim de slmsuite <Cite id="kim2019" />. En esta matriz {s1.cells.length ? <>el factor de mediana es {n(s1.medFactor)} en {s1.cells.length} geometrías con {budget ? budgetText(budget).es : 'el presupuesto por defecto'}, de {n(s1.minFactor)} a {n(s1.maxFactor)}, y {s1.passing} de ellas cumplen ambos umbrales</> : <>no hay una celda que tenga ambos métodos sobre el dispositivo</>}. {c08 ? <>En el dispositivo C08 del manifiesto del caso, con fase de 4 bits y parpadeo, la semilla propia del caso generado da un factor de {n(c08.factor)} con una razón de eficiencia de {n(c08.ratio)}.</> : null} La medición de la afirmación, sobre {rec1.seeds} semillas en el dispositivo con diafonía, registra una media geométrica de {n(rec1.geoMeanFactor)} (intervalo de 95 por ciento {n(rec1.lowFactor)} a {n(rec1.highFactor)}) con {n(rec1.efficiencyRatio)} de la eficiencia en el dispositivo con diafonía, {n(rec1.fourBitFactor)} ({n(rec1.fourBitLow)} a {n(rec1.fourBitHigh)}) en el dispositivo de 4 bits, y las tres semillas del caso C08 una razón de las medias de {n(rec1.fullDeviceFactor)}: la afirmación se cumple en el dispositivo con diafonía, en esta matriz en {s1.passing} de {s1.cells.length} geometrías, y su tamaño depende de cuánto del dispositivo cubre el modelo. Esa afirmación es la fila de la escalera, una comparación con GS ponderado con fase fija, y no afirma que el método mejore a Schroff et al.: con el mismo inicio, modelo del dispositivo y gradiente conjugado, la pérdida de error normalizado de Schroff et al. rinde tanto como la pérdida de nivel de eficiencia del método ({n(rec1.schroffFactor)} contra {n(rec1.geoMeanFactor)} en el dispositivo con diafonía, {n(rec1.schroffFourBitFactor)} contra {n(rec1.fourBitFactor)} en el de 4 bits, con intervalos que se traslapan), la salvaguarda del mejor iterado no actuó, y la actualización de pesos empeora la dispersión 7 veces. La ganancia pertenece al modelo del dispositivo dentro del lazo, que Schroff et al. ya usan, y el artículo del método informa sus elementos propios como un resultado negativo. Un holograma toma de decenas a cientos de segundos, frente a menos de un segundo de GS ponderado con fase fija.
            </>
          }
        />
        <Slice cells={s1.cells} />
      </Block>

      <Block id={ID.B2}>
        <P
          en={
            <>
 The flicker-bounded sequence method optimises each intermediate hologram of a rearrangement with the trap phases locked to a smooth trajectory, where linear phase interpolation does not optimise its intermediate frames <Cite id="lpi2025" />. Its quantity is the minimum transient intensity of a moving trap over its mean, which the matrix does not score (its cells hold the static metrics of a frame{b2rows === 0 ? ', and the benchmark document holds no row of it' : `, and the ${b2rows} rows of the sequence in this document are those`}). The acceptance task, over the {rec2.accSeeds} seeds of the method&apos;s paper, with the equal steps of the default time profile (the minimal-jerk profile was the earlier default), records {n(rec2.b2Low)} to {n(rec2.b2High)} for the sequence against {n(rec2.lpiLow)} to {n(rec2.lpiHigh)} for linear phase interpolation, at a peak step of {n(rec2.acceptancePeakStep)} Fourier units per frame; with the frames that keep the step at most {n(rec2.stepLimit)} Fourier units, a bound set on C10&apos;s sort, long lattice moves reach a median of {n(rec2.longMedianA)} and {n(rec2.longMedianB)}, with {rec2.longSeedsMetA} and {rec2.longSeedsMetB} of {rec2.longSeeds} seeds at the {n(rec2.threshold)} threshold, and the seeds that miss it miss it on their phase path. The measured limit is as stated: on the long sort of C10 at {rec2.c10EqualFrames} frames no method reaches {n(rec2.threshold)} (the sequence is at most {n(rec2.c10EqualB2Max)} and linear phase interpolation is above it on {rec2.c10LpiLeadsEqual} of {rec2.c10Seeds} seeds), and the sequence needs the end phases and {rec2.c10Frames} frames to reach {n(rec2.c10B2Low)} to {n(rec2.c10B2High)} on {rec2.c10SeedsMet} of {rec2.c10Seeds} seeds of Hungarian rearrangement&apos;s plan (median {n(rec2.c10B2Median)}, against {n(rec2.c10LpiLow)} to {n(rec2.c10LpiHigh)} for linear phase interpolation). The claim is therefore supported with the frames of the step bound, on {rec2.longSeedsMetA} and {rec2.longSeedsMetB} of {rec2.longSeeds} seeds of the long lattice moves and on all the seeds of the long sort, and not at an equal number of frames on a long sort. Against per-frame Gerchberg-Saxton with phase induction <Cite id="kim2019oe" />, the published method that also optimises every frame, the sequence takes largest phase steps between frames of {n(rec2.b2PhaseStep)} rad against {n(rec2.kimPhaseStep)} rad and has a lower per-frame spread, and with equal steps it also reaches the higher transient minimum on the acceptance task ({n(rec2.b2Low)} to {n(rec2.b2High)} against {n(rec2.kimFiveLow)} to {n(rec2.kimFiveHigh)} at five iterations per frame and {n(rec2.kimTenLow)} to {n(rec2.kimTenHigh)} at ten) and on C10 at {rec2.c10Frames} frames ({n(rec2.c10B2Low)} to {n(rec2.c10B2High)} against {n(rec2.c10KimFiveLow)} to {n(rec2.c10KimFiveHigh)} at five iterations), while on the long lattice moves the two are not separated; with the minimal-jerk profile the per-frame method was ahead on the acceptance task, so the order depends on the time profile.
            </>
          }
          es={
            <>
 El método de secuencia acotada por parpadeo optimiza cada holograma intermedio de un reordenamiento con las fases de las trampas ligadas a una trayectoria suave, donde la interpolación lineal de fase no optimiza sus cuadros intermedios <Cite id="lpi2025" />. Su cantidad es la intensidad transitoria mínima de una trampa en movimiento sobre su media, que la matriz no puntúa (sus celdas guardan las métricas estáticas de un cuadro{b2rows === 0 ? ', y el documento del benchmark no tiene ninguna fila de él' : `, y las ${b2rows} filas de la secuencia en este documento son esas`}). La tarea de aceptación, en las {rec2.accSeeds} semillas del artículo del método, con los pasos iguales del perfil temporal por defecto (la sacudida mínima fue el valor por defecto anterior), registra {n(rec2.b2Low)} a {n(rec2.b2High)} para la secuencia contra {n(rec2.lpiLow)} a {n(rec2.lpiHigh)} de la interpolación lineal de fase, con un paso máximo de {n(rec2.acceptancePeakStep)} unidades de Fourier por cuadro; con los cuadros que mantienen el paso en a lo más {n(rec2.stepLimit)} unidades de Fourier, una cota fijada en la clasificación de C10, los movimientos largos de la red llegan a una mediana de {n(rec2.longMedianA)} y {n(rec2.longMedianB)}, con {rec2.longSeedsMetA} y {rec2.longSeedsMetB} de {rec2.longSeeds} semillas en el umbral de {n(rec2.threshold)}, y las semillas que no lo alcanzan fallan en su trayectoria de fase. El límite medido es el que se declara: en la clasificación larga de C10 con {rec2.c10EqualFrames} cuadros ningún método llega a {n(rec2.threshold)} (la secuencia está a lo más en {n(rec2.c10EqualB2Max)} y la interpolación lineal de fase queda sobre ella en {rec2.c10LpiLeadsEqual} de {rec2.c10Seeds} semillas), y la secuencia necesita las fases finales y {rec2.c10Frames} cuadros para llegar a {n(rec2.c10B2Low)} a {n(rec2.c10B2High)} en {rec2.c10SeedsMet} de {rec2.c10Seeds} semillas del plan del reordenamiento húngaro (mediana {n(rec2.c10B2Median)}, contra {n(rec2.c10LpiLow)} a {n(rec2.c10LpiHigh)} de la interpolación lineal de fase). La afirmación queda entonces sustentada con los cuadros de la cota de paso, en {rec2.longSeedsMetA} y {rec2.longSeedsMetB} de {rec2.longSeeds} semillas de los movimientos largos de la red y en todas las semillas de la clasificación larga, y no con igual número de cuadros en una clasificación larga. Frente al Gerchberg-Saxton por cuadro con inducción de fase <Cite id="kim2019oe" />, el método publicado que también optimiza cada cuadro, la secuencia da pasos de fase máximos entre cuadros de {n(rec2.b2PhaseStep)} rad contra {n(rec2.kimPhaseStep)} rad y tiene menor dispersión por cuadro, y con pasos iguales también alcanza el mínimo transitorio más alto en la tarea de aceptación ({n(rec2.b2Low)} a {n(rec2.b2High)} contra {n(rec2.kimFiveLow)} a {n(rec2.kimFiveHigh)} con cinco iteraciones por cuadro y {n(rec2.kimTenLow)} a {n(rec2.kimTenHigh)} con diez) y en C10 con {rec2.c10Frames} cuadros ({n(rec2.c10B2Low)} a {n(rec2.c10B2High)} contra {n(rec2.c10KimFiveLow)} a {n(rec2.c10KimFiveHigh)} con cinco iteraciones), mientras que en los movimientos largos de red los dos no se separan; con el perfil de sacudida mínima el método por cuadro iba por delante en la tarea de aceptación, de modo que el orden depende del perfil temporal.
            </>
          }
        />
      </Block>

      <Block id={ID.B3}>
        <P
          en={
            <>
              B3 asked a permutation-invariant network over the trap coordinates for the initial trap phases of the phase-fixed WGS, expecting at least {CRITERIA.b3.iterationFactor} times fewer iterations to 1 percent than a random start. It is reported as refuted. {warm ? <>On {warm.metrics.held_out_n} held-out geometries the network start needs a median of {n(warm.metrics.iterations_to_1pct.model.median)} iterations against {n(warm.metrics.iterations_to_1pct.random.median)} from the random start, a factor of {n(ratio3)}, below the {CRITERIA.b3.iterationFactor} claimed; the gain appears only with the phase fixed early, and a control with the same early fix and no network gains as much (table below). The model is not released: the readiness document marks the slot as answered by its baseline, the random start of M07, and the benchmark lists the B3 cells as not run.</> : <>The record of the rejected model is not in this build, so the measured values cannot be shown here.</>}
            </>
          }
          es={
            <>
              B3 le pidió a una red invariante a permutaciones sobre las coordenadas de las trampas las fases iniciales del WGS de fase fija, esperando al menos {CRITERIA.b3.iterationFactor} veces menos iteraciones hasta 1 por ciento que un arranque aleatorio. Se informa como refutada. {warm ? <>Sobre {warm.metrics.held_out_n} geometrías reservadas el arranque de la red necesita una mediana de {n(warm.metrics.iterations_to_1pct.model.median)} iteraciones contra {n(warm.metrics.iterations_to_1pct.random.median)} del arranque aleatorio, un factor de {n(ratio3)}, bajo el {CRITERIA.b3.iterationFactor} afirmado; la ganancia aparece solo con la fase fijada temprano, y un control con la misma fijación temprana y sin red gana lo mismo (tabla siguiente). El modelo no se publica: el documento de disponibilidad marca el espacio como atendido por su línea base, el arranque aleatorio de M07, y el benchmark lista las celdas de B3 como no corridas.</> : <>El registro del modelo rechazado no está en esta generación, de modo que los valores medidos no pueden mostrarse aquí.</>}
            </>
          }
        />
        <Note ids={['warmstart-model']} />
        {warm ? <Bs3Table rec={warm} /> : null}
      </Block>

      <Block id={ID.B4}>
        <P
          en={
            <>
 The aberration-robust hologram method minimises the expected cost over residual aberrations instead of correcting one, because the published corrections are global or per site and never robust <Cite id="machu2025" />. The claim is a 95th percentile of the relative standard deviation at least {n(CRITERIA.b4.sigmaFactor)} times below M07 over an ensemble of aberrations, at an efficiency at most {d((1 - CRITERIA.b4.effRatio) * 100, 0)} percent lower. The acceptance test records a median of {n(rec4.medianFactor)} ({n(rec4.lowFactor)} to {n(rec4.highFactor)} over {rec4.seeds} seeds, {rec4.ensemble} samples) at {n(rec4.efficiencyRatio)} of the efficiency, so the aberration claim holds; over {rec4.tenSeeds} seeds the median is {n(rec4.tenSeedMedian)} (bootstrap interval {n(rec4.tenSeedCiLo)} to {n(rec4.tenSeedCiHi)}), and the bootstrap interval of a single seed clears the threshold on {rec4.tenSeedsClear} of them. The same test measures robustness to pointing errors and finds {n(rec4.pointingFactor)} times, below the {n(CRITERIA.b4.sigmaFactor)} threshold. With a displacement prior alone and five times the budget the factor reaches {n(rec4.pointingLongFactor)} at {n(rec4.pointingLongBins)} focal bins and {n(rec4.pointingLongEfficiency)} of the efficiency: the design lowers the first-order slope of the trap intensity with the displacement, and the curvature of the spot sets the floor that remains. Pointing robustness is therefore reported as measured and not claimed. {s4.cells.length ? <>The matrix applies no aberration, so its cells are not the claim; they show that on the C08 device B4 stands at a median factor of {n(s4.medFactor)} and an efficiency ratio of {n(s4.medRatio)} against M07, and at {n(s4ideal.medFactor)} on the ideal device.</> : null}
            </>
          }
          es={
            <>
 El método de holograma robusto a aberraciones minimiza el costo esperado sobre aberraciones residuales en lugar de corregir una, porque las correcciones publicadas son globales o por sitio y nunca robustas <Cite id="machu2025" />. La afirmación es un percentil 95 de la desviación estándar relativa al menos {n(CRITERIA.b4.sigmaFactor)} veces menor que el de M07 sobre un conjunto de aberraciones, con una eficiencia a lo más {d((1 - CRITERIA.b4.effRatio) * 100, 0)} por ciento menor. La prueba de aceptación registra una mediana de {n(rec4.medianFactor)} ({n(rec4.lowFactor)} a {n(rec4.highFactor)} en {rec4.seeds} semillas, {rec4.ensemble} muestras) con {n(rec4.efficiencyRatio)} de la eficiencia, de modo que la afirmación de aberraciones se cumple; en {rec4.tenSeeds} semillas la mediana es {n(rec4.tenSeedMedian)} (intervalo bootstrap {n(rec4.tenSeedCiLo)} a {n(rec4.tenSeedCiHi)}), y el intervalo de una semilla por sí sola supera el umbral en {rec4.tenSeedsClear} de ellas. La misma prueba mide la robustez a errores de puntería y encuentra {n(rec4.pointingFactor)} veces, bajo el umbral de {n(CRITERIA.b4.sigmaFactor)}. Con una distribución previa de desplazamientos sola y cinco veces el presupuesto, el factor llega a {n(rec4.pointingLongFactor)} a {n(rec4.pointingLongBins)} intervalos focales y {n(rec4.pointingLongEfficiency)} de la eficiencia: el diseño reduce la pendiente de primer orden de la intensidad de la trampa con el desplazamiento, y la curvatura de la mancha fija el piso que queda. Por eso la robustez a errores de puntería se informa como medida y no se afirma. {s4.cells.length ? <>La matriz no aplica aberración, así que sus celdas no son la afirmación; muestran que en el dispositivo C08 B4 está en un factor de mediana de {n(s4.medFactor)} y una razón de eficiencia de {n(s4.medRatio)} frente a M07, y en {n(s4ideal.medFactor)} en el dispositivo ideal.</> : null}
            </>
          }
        />
      </Block>

      <Block id={ID.B5}>
        <P
          en={
            <>
 The efficiency-uniformity continuation method traces the whole efficiency-uniformity trade-off instead of one trade-off point <Cite id="dileonardo2007" />, and its criterion is a hypervolume at least that of the union of the M04, M05, M06 and M09 points. {b5.length ? <>{verdictLine(v5, false)} The areas, the continuation points and the dominated points are on the efficiency-uniformity continuation tab; here the count is {b5.filter((c) => c.hvFront >= c.hvPublished).length} of {b5.length} geometries with a continuation curve, at {budget ? budgetText(budget).en : 'the default budget'}. The margin of the ladder row is small: in the method&apos;s paper the hypervolume gain over the union of the published points is about 1.5 percent of that union and falls to about 12 percent of itself when the reference point demands a uniformity of 0.9, and the curve is a weighted-cost continuation and not the non-dominated set of the trade-off, because some of its points are dominated by iterates of weighted GS. The stored curves hold one seed, so by the win rule no cell is a win. It is worth reading the areas and not only the verdict.</> : <>The document holds no continuation curve, so the claim has no measurement on this page.</>}
            </>
          }
          es={
            <>
 El método de continuación eficiencia-uniformidad traza el compromiso eficiencia-uniformidad completo en lugar de un punto de intercambio <Cite id="dileonardo2007" />, y su criterio es un hipervolumen al menos igual al de la unión de los puntos de M04, M05, M06 y M09. {b5.length ? <>{verdictLine(v5, true)} Las áreas, los puntos de la continuación y los puntos dominados están en la pestaña de continuación eficiencia-uniformidad; aquí el conteo es {b5.filter((c) => c.hvFront >= c.hvPublished).length} de {b5.length} geometrías con curva de continuación, con {budget ? budgetText(budget).es : 'el presupuesto por defecto'}. El margen de la fila de la escalera es pequeño: en el artículo del método la ganancia de hipervolumen sobre la unión de los puntos publicados es cerca de 1,5 por ciento de esa unión y cae a cerca de 12 por ciento de sí misma cuando el punto de referencia exige una uniformidad de 0,9, y la curva es una continuación de costo ponderado y no el conjunto no dominado del compromiso, porque algunos de sus puntos están dominados por iteraciones de GS ponderado. Las curvas guardadas tienen una semilla, así que por la regla de victoria ninguna celda es una victoria. Conviene leer las áreas y no solo el veredicto.</> : <>El documento no trae una curva de continuación, así que la afirmación no tiene una medición en esta página.</>}
            </>
          }
        />
      </Block>
      <p className="caos-plot-note" lang={lang}>
        {es ? `Fuentes de lo registrado: ${recordedRows[0]}, ${recordedRows[1]} y ${recordedRows[2]} del SDD, medidas por ${recordedTests}.` : `Sources of what is recorded: ${recordedRows[0]}, ${recordedRows[1]} and ${recordedRows[2]}, measured by ${recordedTests}.`}
      </p>
    </>
  );
}

/** The cells behind a factor: one row per geometry at the headline budget, so the median is never the only number the reader has. */
function Slice({ cells }: { cells: RatioCell[] }) {
  const lang = useShellLang() as Lang;
  const es = lang === 'es';
  const { n } = useNum();
  if (!cells.length) return null;
  return (
    <TableWrap>
      <table className="caos-table" data-state="ready" data-table="bs1-cells">
        <caption>
          {es ? 'Refinamiento por gradiente conjugado con modelo del dispositivo: el refinamiento frente a GS ponderado con fase fija sobre el dispositivo C08, una fila por geometría y presupuesto del titular, ambos con parámetros por defecto.' : 'Device-aware conjugate-gradient refinement: the refinement against phase-fixed weighted GS on the C08 device, one row per geometry at the headline budget, both with default parameters.'}
        </caption>
        <thead>
          <tr>
            <th className="caos-col-text">{es ? 'Geometría' : 'Geometry'}</th>
            <th className="caos-col-text">{es ? 'Presupuesto' : 'Budget'}</th>
            <th>{es ? 'Factor de uniformidad' : 'Uniformity factor'}</th>
            <th>{es ? 'Razón de eficiencia' : 'Efficiency ratio'}</th>
            <th>{es ? 'Semillas' : 'Seeds'}</th>
            <th className="caos-col-text">{es ? 'Umbrales' : 'Thresholds'}</th>
          </tr>
        </thead>
        <tbody>
          {cells.map((c) => (
            <tr key={`${c.geometry}-${c.budget.kind}-${c.budget.value}`}>
              <td className="caos-col-text">{c.geometry}</td>
              <td className="caos-col-text">{budgetText(c.budget)[lang]}</td>
              <td>{n(c.sigmaFactor)}</td>
              <td>{n(c.effRatio)}</td>
              <td>{c.seeds}</td>
              <td className="caos-col-text">{c.sigmaFactor >= CRITERIA.b1.sigmaFactor && c.effRatio >= CRITERIA.b1.effRatio ? (es ? 'cumple ambos' : 'meets both') : es ? 'no cumple' : 'not met'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

export function ClaimsTopic() {
  const { data } = useBench();
  return (
    <DocSection
      title={{ en: 'Proposed methods: each claim with its measurement', es: 'Métodos propuestos: cada afirmación con su medición' }}
      id="claims"
      area="comparison"
      refs={['schroff2023', 'kim2019', 'kim2019oe', 'lpi2025', 'machu2025', 'dileonardo2007']}
    >
      <P
        en="Each proposed method is DinHot's own proposal, grounded in a sourced gap and judged by a threshold written before the measurement. The page does not defend them: it shows for each claim the figure the matrix gives, the figure of the acceptance test where the matrix cannot reproduce the quantity, the threshold, and the verdict that results. A claim that the measurement does not support is stated as not supported, and a claim that holds only in part is stated with the part."
        es="Cada método propuesto es una propuesta propia de DinHot, fundada en un vacío documentado y juzgada por un umbral escrito antes de la medición. La página no los defiende: muestra para cada afirmación la cifra que da la matriz, la cifra de la prueba de aceptación donde la matriz no puede reproducir la cantidad, el umbral y el veredicto que resulta. Una afirmación que la medición no sustenta se declara no sustentada, y una que se cumple solo en parte se declara con esa parte."
      />
      <Note ids={['benchmark-results']} />
      <Ready a={data.results}>{(res) => <ClaimsBody res={res} />}</Ready>
    </DocSection>
  );
}

