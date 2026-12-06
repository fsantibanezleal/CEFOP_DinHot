# BS-2: Flicker-bounded phase-continuous sequence (engine id B2)

| Item | Value |
|---|---|
| Ladder row | BS-2, tier beyond (SDD, Method ladder and Beyond the state of the art) |
| Family, lane | beyond, dynamic, baked |
| Targets, dimensions | traps with destination positions, 2D and 3D (`SPEC.dims` is `(2, 3)`; the acceptance test is 2D) |
| Module | `data-pipeline/pipeline/model/holo/methods/beyond/b2_flicker_bounded.py` (`SPEC` line 129, `DEFAULT_PROFILE` line 136, `min_jerk` line 139, `linear` line 145, `PROFILES` line 150, `profile_of` line 153, `peak_step_fu` line 168, `frames_for_move` line 176, `trajectory` line 190, `transient_min_ratio` line 208, `run` line 227) |
| Gate | `tests/methods/beyond/test_b2_flicker_bounded.py` |
| Live port | none (lane `baked`; `getMethod('B2')` raises `NotLive`) |
| Card | [B2](../../frameworks/B2_flicker-bounded-sequence.md) |
| Outcome (0.02.005) | with the equal-step default against linear phase interpolation and against per-frame Gerchberg-Saxton with phase induction (Kim, Kim, Lee and Ahn 2019) the hypothesis is confirmed in DinHot's transient model: a median of 0.968 (0.959 to 0.974 over the six seeds of the paper) against 0.648 for linear phase interpolation and 0.918 to 0.965 and 0.880 to 0.966 for the per-frame method at five and ten iterations per frame, a win against all three by the benchmark's rule, with a largest phase step of 0.086 rad against 0.408 rad; on C10's sort the sequence meets 0.9 on 6 of 6 seeds at the 74 frames of its bound and wins against all three, no method meets it at 25 frames, and on the long lattice moves it ties the per-frame method; with the minimal-jerk profile of 0.02.004 the result against the per-frame method was a trade (median 0.923); the model is DinHot's own and is not calibrated against a measured display |

## Tier and role

Beyond the state of the art: DinHot's own proposal.

**Hypothesis.** The linear phase interpolation (LPI) of the sequence interpolates the position, amplitude and optical phase of every tweezer between two endpoint holograms and inverts the
transform at each step, so the intermediate holograms are never individually optimized. Optimizing every intermediate frame, with the trap phases locked to a smooth trajectory, keeps the
minimum transient intensity of a moving trap at least 0.9 of its mean and above the LPI sequence's, with a per-frame spread no worse than LPI's.

**The gap.** The LPI paper (https://arxiv.org/abs/2501.01391) observes that at 11 kHz sampling the weighted-GS spot nearly vanished several times while the LPI spot stayed above 70 percent; its
intermediate holograms are not optimized, so their trap intensities are uneven, and phase slips near $\pi$ lost atoms while slips of several tenths of $\pi$ barely mattered (gap study, algorithms
dossier D5.1 B2). Per-frame Gerchberg-Saxton with phase induction (Kim, Kim, Lee and Ahn 2019, Opt. Express 27, 2184, https://doi.org/10.1364/OE.27.002184) does compute every frame, each started from the phase of the previous one; it has no equation that says where the trap phases should go along the trajectory and sets the number of frames by an empirical fit of the minimum against the step. What B2 adds to the published pair is the prescribed and locked phase trajectory and a closed-form frame count.

## Problem it answers

Move traps without a moving trap dimming enough to lose its atom, with every frame a good hologram on its own.

## Inputs and outputs

- Inputs: `setup`, `target` of kind `traps` holding the initial traps (a shaped field raises a `ValueError` naming `traps`), `destination` (a `TrapSet` with the same ids in the same order; `None`:
  a static sequence), `frames` (at least 2), `frame_iterations`, `end_phases`, `phase_velocity_max`, `n_fix`, `profile` (`'linear'`, the default since 0.02.005, or `'min-jerk'`; an unknown name raises a `ValueError`), `budget` (`iterations` is the number of iterations of the cold frame 0), `rng`,
  optional `init`. Point-trap form, ideal device.
- Output: `Result` whose `phi` is the last frame; `history` one entry per frame; `fields` the last frame's trap fields; `meta`: `frames` (all holograms), `transient_ratio` (per trap),
  `moving` (the traps with a displacement), `theta0`, `iterations`, `frame_iterations`, `n_frames`, `profile`.
- `run` raises a `ValueError` when the phase step per frame exceeds `phase_velocity_max` (`b2_flicker_bounded.py` lines 251 to 253); the destination must hold the same ids.

## The method

For a trajectory $x_m(s)$, $s = 0..S$, and trap phases $\theta_m(s)$ smooth in $s$, every frame is the phase-fixed weighted GS of Kim et al. 2019 (M07) with the trap phases locked to the trajectory,

$$c_m = w_m\,a_m\,e^{i\theta_m(s)},\qquad w_m \leftarrow w_m\langle r\rangle/r_m,\qquad \phi_j = \arg\sum_m c_m\,e^{+i\Delta_j^m(x_m(s))},$$

started from the previous frame's hologram and weights (a warm start of a few iterations per frame; `run`, lines 258 to 273). Positions follow a time profile $x_m(s) = x_m(0) + (x_m(S) - x_m(0))\,h(\tau)$, $\tau = s/S$: the default `profile='linear'` (since 0.02.005) takes equal steps, $h = \tau$ (`linear`, line 145), and `profile='min-jerk'` (the default until 0.02.004, now an option) takes the minimal-jerk profile $h = 10\tau^3 - 15\tau^4 + 6\tau^5$ (`min_jerk`, line 139). The phases are
$\theta_m(s) = \theta_m(0) + \operatorname{wrap}(\theta_m^{end} - \theta_m(0))\,h(\tau)$ with the same $h$ (the chosen profile); by default $\theta^{end} = \theta(0)$ (phases held). Frame 0 is a cold phase-fixed WGS of
`budget.iterations` iterations (`n_fix` capped at the budget), later frames use `frame_iterations`. The optimization drops the penalty form of the research record's loss,
$\lambda\sum(\arg V - \theta)^2$, for the hard lock, its $\lambda\to\infty$ limit.

**Time profile (0.02.005, backlog BL-054).** The SLM rearrangement papers step the traps by equal amounts per hologram and tie the transient dip to the largest step: Kim et al. 2019 (Opt. Express 27, 2184, Sec. 2) bound the transient minimum by $\exp(-\delta^2/(2w_0^2))$ for a step $\delta$ and pick the frame count so that $\delta \ll w_0$; Knottnerus et al. 2025 (SciPost Phys. 19, 118, arXiv 2501.01391, Sec. 3) take at most one Fourier unit per hologram with linear interpolation. At a given frame count the equal-step profile has the smallest largest step, and the minimal-jerk profile's is the peak factor $P = 15/8$ (`PEAK_JERK`, line 134) times larger. Smooth profiles are reported better for atom retention and motional heating on acousto-optic and conveyor transport whose move time approaches the trap period (Hickman and Saffman 2020, Phys. Rev. A 101, 063411: the heating of either profile becomes negligible for long transports); a hologram sequence of 13 to 21 frames at 1 to 3 ms per frame is far slower than that, and DinHot models no heating. Measured in the flicker-bounded paper of 0.02.004 (`manuscripts/flicker-bounded-sequences/data/tab_profile.tex`, 6 seeds, as the module docstring records it): with equal steps the sequence reaches a higher transient minimum than per-frame weighted GS with phase induction and than linear phase interpolation, while with the minimal-jerk profile at 13 frames its largest step (0.31 Fourier units) exceeds the claim's step bound (0.2) and it loses the dip to per-frame GS. The default is therefore `'linear'` and `'min-jerk'` stays an option.

**Frame count.** With the Fourier unit $\lambda f/(N p)$, a move of $L$ Fourier units over $\text{frames}-1$ intervals has the largest step $P\,L/(\text{frames}-1)$, with $P = 1$ for equal steps and $P = 15/8$ for minimal jerk (`PROFILES`, line 150; `peak_step_fu`, line 168). `frames_for_move(setup, start, end, step_fu=0.2, minimum=13, profile=...)` (line 176) returns the fewest frames, at least 13, whose largest step is at most `CLAIM_STEP_FU` = 0.2 Fourier units (line 135): $\text{frames}-1 \ge P\,L/0.2$. The blend model's closed form for a flat input gives the half-way intensity $\operatorname{sinc}^2(\delta/2)$ of a trap shifted by $\delta$ Fourier units between two frames (0.9 at $\delta = 0.35$), an upper bound that the lowest moving trap of C10 measured 0.03 to 0.07 below.

**Transient intensity (DinHot's own model; the LPI paper reports a measurement, not a transient equation).** Between frames $s$ and $s+1$ the displayed SLM field is modelled as the blend $f_a = A\,[(1-a)e^{i\phi_s} + a\,e^{i\phi_{s+1}}]$, $a\in[0, 1]$ (the liquid crystal
relaxing between the two holograms), and trap $m$ is read at its trajectory point $x_m(s+a)$: $I_m(s, a) = |V_m(f_a; x_m(s+a))|^2$. `transient_min_ratio` returns for each trap
$\min_{s,a} I_m(s, a)/\operatorname{mean}_s I_m(s)$ over 10 sub-steps per frame interval (lines 208 to 224). Both B2 and the LPI baseline of the test are scored by this same function. The source gives
the LPI paper's measurement, not its transient equation. Not modelled: the SLM refresh rate and the temporal response of the device.

## Defaults

| Parameter | Default | Where | Source of the value |
|---|---|---|---|
| `profile` | `'linear'` (equal steps; `'min-jerk'` until 0.02.004, now an option) | `b2_flicker_bounded.py` lines 136 and 230 | Kim et al. 2019 and Knottnerus et al. 2025 step the traps equally, and the equal-step profile has the smaller largest step (Time profile above) |
| `frames` | 13 | `b2_flicker_bounded.py` line 131 | the research record's 6 by 6 to 4 by 4 sort (the acceptance test moves a 4 by 4 lattice, below) |
| `frame_iterations` | 10 | line 132 | DinHot's choice: a few warm iterations per frame (a mutation with 0 makes the acceptance test fail, ratio 3e-6) |
| `phase_velocity_max` | 0.3 rad per frame | line 133 | the LPI paper: slips of several tenths of $\pi$ barely mattered, near $\pi$ lost atoms; 0.3 rad is DinHot's bound |
| `n_fix` | 12 | line 230 | Kim's $N$ (M07), capped at `budget.iterations` for frame 0 |
| substeps of the transient model | 10 | line 208 | DinHot's choice |

## Complexity and lane

$S$ warm-started runs, $O(S\,K\,N_{pix}\,M)$ in the point form. The LPI paper reports under 200 microseconds per hologram on an RTX 4090 for its own method; DinHot does not rely on it. Lane `baked`
(`SPEC`, line 129). The acceptance test takes about 21 s on the development machine (E3 report).

## Acceptance criterion and gate

Ladder row: minimum transient intensity of a moving trap at least 0.9 of its mean, against LPI. Gate
`tests/methods/beyond/test_b2_flicker_bounded.py::test_acceptance_transient_intensity_at_least_0_9_and_above_lpi`: a 4 by 4 lattice at 8 bins on 256 by 256 padded 2, the two right-hand columns move
4 bins in $x$ (8 moving traps), 13 frames, `Budget(30)`, seeds 1 to 3. The LPI baseline is written in the test from the text of arXiv 2501.01391 (independent endpoint holograms of phase-fixed WGS with 30
iterations each, positions, amplitudes and optical phases read from them, linear interpolation with the wrapped phase difference, the superposition at every step, no per-frame optimization). For every
seed: B2's `transient_ratio` over the moving traps at least 0.9 and above LPI's, `n_frames` equal to 13, and B2's largest per-frame relative standard deviation at most LPI's largest. Other tests: the
minimal-jerk profile, the wrap and the trajectory endpoints, the phase-velocity bound is enforced, a static sequence keeps the phases locked, determinism, and the profile (`linear` the default, `min-jerk` the option, its peak factor in `frames_for_move` and `peak_step_fu`). The acceptance task moves 2 Fourier units in 13 frames, a largest step of 0.31 Fourier units with minimal jerk ($15/8 \cdot 2/12$) and 0.17 with equal steps ($2/12$), both computed from the formula above; the claim's bound is 0.2.

## Evaluation that confirms or refutes it

Confirmed if B2's minimum transient ratio is at least 0.9 and above LPI's, with the frames individually uniform; refuted if LPI's frames were as good (the proposal would add nothing) or if the ratio of B2
fell below 0.9. Because both are scored with the same blend model, which is DinHot's own, the comparison is internally fair and not a statement about a real SLM.

## Measured result

Acceptance task, 256 by 256 padded 2, test setup (850 nm, focal length 250 mm, pitch 12.5 um), 13 frames, 8 moving traps; values from `manuscripts/flicker-bounded-sequences/data/flicker.json` (`accept.runs`) and `flicker_numbers.tex` (0.02.004). The gate test runs seeds 1 to 3; the paper runs six seeds (1 to 6), and each value below names its seeds:

| Quantity | B2 | LPI baseline of the test |
|---|---|---|
| Moving-trap minimum ratio, seeds 1, 2, 3 (`accept.runs`, `transient_min_ratio`) | 0.916, 0.920, 0.926 | 0.709, 0.614, 0.551 |
| Moving-trap minimum ratio, six seeds (`accBTransMin`, `accBTransMed`, `accBTransMax`; `accLpiTrans*`) | 0.915 to 0.932, median 0.923 | 0.551 to 0.709, median 0.648 |
| Per-frame relative standard deviation, largest per run, seeds 1 to 3 (`sigma_frame_max`) | 0.365, 0.139 and 0.386 percent | 24.6, 22.8 and 27.0 percent |

The per-frame GS with phase induction of Kim et al. 2019 reaches 0.918 to 0.965 (median 0.953) at five iterations per frame and 0.880 to 0.966 (median 0.926) at ten on the same six seeds (`accKimFiveTrans*`, `accKimTenTrans*`): the criterion against LPI holds, against the per-frame method the result is the trade of the update below. The paper reports above 0.70 for LPI on hardware; the test's LPI scores lower under DinHot's transient model, so the two numbers are not the same measurement. The M16 sequence (an LPI) scores 0.870 median [0.748, 0.963] on its own 7 by 7 to 3 by 3 sort under its frame-position measure, which also differs. Outcome: confirmed within the model against linear phase interpolation; a trade against per-frame Gerchberg-Saxton with phase induction (the update of 2026-11-15).

Committed canonical bake (`data-pipeline/pipeline/cases/measured_ranges.json`, mean over 3 seeds with the range; case C10 only, a rearrangement, with its optics in `data/derived/manifests/C10_rearrangement.json`;
the table shows B2's final hologram as the bake scores it):

| Case | Iterations | Efficiency | Uniformity | Relative standard deviation (percent) |
|---|---|---|---|---|
| C10 | 13 | 0.793 (0.791 to 0.798) | 1 (0.999 to 1) | 0.0204 (8.16e-14 to 0.0612) |

The case driver (`data-pipeline/pipeline/stages/rearrangement.py`) records a case-level `min_transient` of 0.958 to 0.985 over the 3 seeds, the lowest moving-trap intensity relative to the mean over the moving
frames; the measured file does not name the method of that driver, so it is not claimed for B2.

## Limits and failure modes

- The transient model is DinHot's own and is not calibrated; the comparison is against DinHot's implementation of LPI, not the authors' code, and without a measured flicker curve the benefit is simulation only.
- The SLM temporal response (liquid-crystal relaxation) and the refresh rate are not modelled.
- Phase velocity is bounded by hand (0.3 rad per frame); a trajectory needing more raises a `ValueError`.
- The phases are held by default; the case of changing end phases is bounded but tested only for the bound.
- A comparison against independent weighted GS per step was dropped in the M16 work: with 9 traps the weighted GS equalizes every step and shows no flicker (median 0.96), unlike the 11 kHz camera observation of the paper.

## References

- Linear phase interpolation, https://arxiv.org/abs/2501.01391
- Kim, Keesling, Omran, Levine, Bernien, Greiner, Lukin and Englund 2019, Opt. Lett. 44, 3178, https://doi.org/10.1364/OL.44.003178 (the phase-fixed WGS)
- Lee, Kim and Ahn 2017, Phys. Rev. A 95, 053424, https://doi.org/10.1103/PhysRevA.95.053424 (the assignment of the sort)

## Measured scope (0.02.004, minimal-jerk profile)

The paragraph below is the 0.02.004 generation, measured with the minimal-jerk profile, the default until 0.02.004 and the option `profile='min-jerk'` since 0.02.005. The equal-step figures of 0.02.005, from the method's module docstring, are in the update at the end of this record.

Values from `manuscripts/flicker-bounded-sequences/data/flicker_numbers.tex` and `flicker.json`, with one assignment shared by B2, linear phase interpolation (LPI) and the per-frame method, and the transient model of the acceptance test: `b2_flicker_bounded.frames_for_move` names the fewest frames that keep the peak step per frame at most 0.2 Fourier units, a bound set where C10's lowest moving trap first reached 0.9; with those frames the claim holds on most seeds of the lattice moves and not on all. Acceptance task (moves of 4 bins, 13 frames, a peak step of 0.31 Fourier units per frame, outside that bound, six seeds of the paper): B2 0.915 to 0.932 of the mean, LPI 0.551 to 0.709. C10's long sort on M16's own plan (16 moving traps of 36, 14.5 Fourier units, six seeds of the paper): at 25 frames no method reaches 0.9 (B2 at most 0.412, LPI between 0.024 and 0.616, LPI above B2 on 4 of 6 seeds, both per-frame sequences above both of them on every seed); B2 needs the end phases and 137 frames to reach 0.909 to 0.917 (median 0.914) on 6 of 6 seeds, where LPI reaches 0.044 to 0.738, the per-frame method at five iterations 0.922 to 0.956 (B2 above it on 0 of 6) and at ten iterations 0.846 to 0.936 (B2 above it on 2 of 6); with held phases at 25 frames the lowest moving trap is at 0.232 on seed 1 (`cTenHeld`; the gate test's comment records 0.177 from an earlier measurement, and its docstring records 5 of 6 seeds with seed 2 collapsing, a figure the paper's six seeds do not reproduce: not merged here, the test is not re-run by this record). Long moves of the acceptance lattice (two columns moved 12 or 20 bins, 8 seeds, the frames of `frames_for_move`): median 0.933 and 0.936, 6 of 8 seeds at least 0.9 and 7 of 8 above LPI on the same assignment and frames (LPI 0.568 to 0.756 and 0.581 to 0.701); the per-frame method at five iterations reaches 0.927 to 0.976 and 0.928 to 0.976, with B2 above it on 2 and on 1 of 8 seeds; the seeds below 0.9 (0.768 and 0.023 at 12 bins, 0.584 and 0.847 at 20 bins) stay below with twice the frames (0.757, 0.000, 0.558 and 0.840, with the phase-step bound lifted from 0.3 to 1 rad as the end phases need), so the limit there is the phase path that the end phases prescribe, not the frame count (`tests/methods/beyond/test_b2_flicker_bounded.py::test_long_moves_meet_the_claim_on_most_seeds_with_the_frames_of_the_move`). The transient model is not calibrated in absolute terms.

## Update of 2026-11-15 (0.02.004): the trade against per-frame Gerchberg-Saxton with phase induction

The numbers are those of `manuscripts/flicker-bounded-sequences/data/flicker_numbers.tex` (acceptance task of 13 frames, 6 seeds, simulated, the same blend model for every method). Per-frame Gerchberg-Saxton with phase induction (Kim, Kim, Lee and Ahn 2019) is the published method that also optimizes every frame:

| Quantity | B2 | Linear phase interpolation | Per-frame GS with phase induction (5 iterations per frame) |
|---|---|---|---|
| Lowest transient ratio of the moving traps, mean | 0.923 (interval 0.916 to 0.930) | 0.644 | 0.948 (0.925 at 10 iterations per frame) |
| Largest phase step between frames (rad) | 0.077 | 0.476 | 0.408 |
| Largest per-frame spread, median (percent) | 0.240 | 23.497 | 2.228 |
| Seconds per sequence, mean | 1.18 | n/a | 0.60 |

The paired difference against linear phase interpolation is 0.279 (0.218 to 0.340). The phase step of B2 is 5.3 times smaller than the per-frame method's and the smaller on every seed; the per-frame method reaches the higher transient minimum on every seed at 5 iterations per frame, ties at 10 iterations per frame and at 25 frames, and is clearly better at 7 frames. B2 costs about 2 times the seconds at its own iteration count. On the long moves at the frames of the bound B2 reaches 0.9 on 6 of 8 seeds of each lattice move and on 6 of 6 seeds of the sort; the per-frame method reaches it on every seed of the lattice moves; doubling the frames does not rescue the failing seeds. The frame count is a closed form (20 frames for the 2 Fourier unit move of the acceptance task against the 13 used), in place of the empirical fit of Kim et al. The advantage of B2 is a controlled phase step, which matters where the phase slip per hologram causes loss; it is not a higher minimum intensity, and the benefit is a simulation result without a measured flicker curve or a measurement on atoms.

## Update of 2026-11-29 (0.02.005): equal steps by default

The default time profile is `profile='linear'` (equal steps per hologram); minimal jerk is the option `profile='min-jerk'`, the default until 0.02.004 (backlog BL-054; CHANGELOG 0.02.005). The reason is in The method, Time profile. `frames_for_move` and `peak_step_fu` take the profile and carry its peak factor ($P = 1$ or $15/8$). The figures below are those of the module docstring, measured on 2026-11-29 on the 0.02.005 engine with the same tasks, seeds and end phases as the minimal-jerk figures above (test `test_long_moves_and_the_c10_sort_with_the_equal_step_default`). They are the engine docstring's tables and not a re-measurement of the paper's data files; the papers and notebooks come from a later generation.

With equal steps the 13 default frames allow moves of 2.4 Fourier units under the claim's step bound (1.3 with minimal jerk), and `frames_for_move` names about half the frames:

| Acceptance lattice, two columns moved (8 seeds) | 13 frames | `frames_for_move` frames |
|---|---|---|
| 12 bins (6 Fourier units) | median 0.800, 0 of 8 at 0.9 | 31: median 0.927, 5 of 8 at 0.9 or above |
| 20 bins (10 Fourier units) | median 0.564, 0 of 8 | 51: median 0.934, 7 of 8 |

| C10 sort on M16's plan, seeds 1 to 6 | 25 frames | 74 frames (`frames_for_move`; 137 with minimal jerk) |
|---|---|---|
| B2, end phases given | 0.676 to 0.743 | 0.930 to 0.946 on 5 of 6 seeds; seed 2 0.206 |
| LPI | 0.320 to 0.594 | 0.357 to 0.690 |
| B2, held phases, seed 1 | 0.150 | not given |

With equal steps B2 leads LPI on the long sort at 25 frames on 5 of 6 seeds (seed 2: 0.429 against 0.505) and meets the claim of 0.9 with 74 frames on the same 5 seeds. For comparison, the minimal-jerk figures of the module docstring (the default until 0.02.004): 137 frames for the longest move of C10; at 25 frames B2 0.205 to 0.391 against LPI 0.320 to 0.594 (LPI leads in every seed); at 137 frames B2 0.902 to 0.917 on 5 of 6 seeds (median 0.911) with seed 2 at 0.155; on the lattice moves at the frames of the bound a median of 0.933 and 0.936 with 6 of 8 seeds at 0.9. Twice the frames do not lift the seeds that stay below the claim (equal steps, 12 bins: seeds 4 and 5 at 0.839 and 0.031 with 31 frames, 0.771 and 0.004 with 62; 20 bins: seed 1 at 0.613 with 51 frames, 0.753 with 102), so their limit is the phase path that the end phases prescribe, and more frames are not monotone (12 bins, seed 1: 0.912 with 31 frames, 0.876 with 62). The transient model is not calibrated in absolute terms.
