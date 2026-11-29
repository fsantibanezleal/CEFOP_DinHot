# B2, Flicker-bounded phase-continuous hologram sequence (beyond the published state of the art)

| Item | Value |
|---|---|
| Family | beyond, dynamic |
| Lane | baked |
| Targets, dimensions | traps with destination positions, 2D |
| Module and entrypoint | `data-pipeline/pipeline/model/holo/methods/beyond/b2_flicker_bounded.py`, `SPEC` line 52, `run` line 107 |
| Gap | linear phase interpolation does not optimise its intermediate frames; per-frame Gerchberg-Saxton with phase induction (Kim, Kim, Lee and Ahn 2019) does, but prescribes no phase trajectory and has no closed-form frame count |

## Purpose

When traps move, the intermediate holograms decide whether a moving trap flickers dark. B2 optimises every intermediate frame, with the trap phases locked to
a smooth trajectory, so the minimum transient intensity of a moving trap stays high. Result of the 0.02.004 measurement: better than linear phase interpolation, and a trade against
per-frame Gerchberg-Saxton with phase induction (phase steps about 5 times smaller, a higher transient minimum for the per-frame method).

## The gap

Linear phase interpolation (LPI, https://arxiv.org/abs/2501.01391 ) interpolates the position, amplitude and optical phase of every tweezer between two endpoint
holograms and inverts the transform at each step, so the intermediate holograms are never individually optimised; their trap intensities are uneven and the
interference of the transient spots makes the intensity dip. The paper observes that at 11 kHz sampling the WGS spot nearly vanished several times while the LPI
spot stayed above 70 percent.

Kim, Kim, Lee and Ahn 2019 (Opt. Express 27, 2184, https://doi.org/10.1364/OE.27.002184) compute every frame by Gerchberg-Saxton with phase induction (each frame starts from the phase of the previous one). Their paper has no
equation that says where the trap phases should go along the trajectory and sets the number of frames by an empirical fit of the minimum intensity against the step; B2 adds a prescribed, locked phase trajectory and a closed-form frame count.

## Method

For a trajectory $x_m(s)$, $s = 0..S$ and trap phases $\theta_m(s)$ smooth in $s$, every frame is the phase-fixed weighted GS of [M07](M07_phase-fixed-wgs.md) with the trap phases locked to the trajectory:

$$c_m = w_m a_m e^{i\theta_m(s)}, \qquad w_m \leftarrow w_m\langle r\rangle/r_m, \qquad \phi_j = \arg\sum_m c_m e^{+i\Delta_j^m(x_m(s))}$$

started from the previous frame's hologram and weights (a warm start, a few iterations per frame). The positions follow a time profile $x_m(s) = x_m(0) + (x_m(S) - x_m(0))\,h(\tau)$, $\tau = s/S$: the default `profile='linear'` (since 0.02.005) takes equal steps, $h = \tau$, and `profile='min-jerk'` (the default until 0.02.004, now an option) takes the minimal-jerk profile $h = 10\tau^3 - 15\tau^4 + 6\tau^5$. The phases are $\theta_m(s) = \theta_m(0) + \operatorname{wrap}(\theta_m^{end} - \theta_m(0))\,h(\tau)$
with the same $h$, the chosen profile (default: phases held), and `run` raises `ValueError` if the phase step per frame exceeds `phase_velocity_max` (default 0.3 rad; the LPI paper:
slips of several tenths of pi barely mattered, near pi lost atoms). The optimisation drops the penalty form of the research loss for the hard lock, its $\lambda\to\infty$ limit.

**Time profile (0.02.005).** The SLM rearrangement papers step the traps by equal amounts per hologram and tie the transient dip to the largest step: Kim et al. 2019 (Opt. Express 27, 2184, Sec. 2) bound the transient minimum by $\exp(-\delta^2/(2w_0^2))$ for a step $\delta$ and pick the frame count so that $\delta \ll w_0$; Knottnerus et al. 2025 (SciPost Phys. 19, 118, arXiv 2501.01391, Sec. 3) take at most one Fourier unit per hologram with linear interpolation. At a given frame count the equal-step profile has the smallest largest step, and the minimal-jerk profile's is $P = 15/8$ times larger. Smooth profiles are reported better for atom retention on transport whose move time approaches the trap period (Hickman and Saffman 2020, Phys. Rev. A 101, 063411), a regime a sequence of 13 to 21 holograms at 1 to 3 ms each is far from, and DinHot models no heating. In the flicker-bounded paper of 0.02.004 the minimal-jerk profile at 13 frames had a largest step of 0.31 Fourier units, above the claim's bound of 0.2, and lost the dip to per-frame GS, while equal steps kept the sequence above per-frame GS and linear phase interpolation; the default is therefore equal steps, with minimal jerk as an option.

**Frame count.** A move of $L$ Fourier units ($\lambda f/(Np)$) over $\text{frames}-1$ intervals has the largest step $P\,L/(\text{frames}-1)$, with $P = 1$ for equal steps and $15/8$ for minimal jerk. `frames_for_move` returns the fewest frames, at least 13, whose largest step is at most 0.2 Fourier units, $\text{frames}-1 \ge P\,L/0.2$, and `peak_step_fu` returns that largest step; both take the profile.

**Transient intensity (DinHot's own model; the LPI paper reports a measurement, not a transient equation).** Between frames $s$ and $s+1$ the displayed SLM field is modelled as the blend $f_a = A[(1-a)e^{i\phi_s} + a e^{i\phi_{s+1}}]$, $a\in[0,1]$,
and trap $m$ is read at its trajectory point $x_m(s+a)$: $I_m(s,a) = |V_m(f_a; x_m(s+a))|^2$. `transient_min_ratio` returns for each trap $\min_{s,a} I_m(s,a)/\operatorname{mean}_s I_m(s)$. The source gives
the LPI paper's measurement, not its transient equation. Not modelled: the SLM refresh rate and the temporal response of the device.

## Implementation

Defaults (`b2_flicker_bounded.py`, lines 131 to 133, 136 and 230): `frames = 13` (the 6 by 6 to 4 by 4 sort), `frame_iterations = 10`, `phase_velocity_max = 0.3`, `profile = 'linear'` (`DEFAULT_PROFILE`), `n_fix = 12`; frame 0 is a cold
phase-fixed WGS of `budget.iterations` iterations. `target` holds the initial traps and `destination` the final positions with the same ids (`None`: a static sequence). Point-trap form,
ideal device.

## Acceptance criterion and test

Minimum transient intensity of a moving trap at least 0.9 of its mean, against LPI:
`tests/methods/beyond/test_b2_flicker_bounded.py::test_acceptance_transient_intensity_at_least_0_9_and_above_lpi`.

## Measured values (DinHot measurement, acceptance run of 2026-10-28)

| Quantity | B2 | LPI baseline of the test | Conditions |
|---|---|---|---|
| Moving-trap minimum ratio | 0.916, 0.920, 0.926 | 0.709, 0.614, 0.551 | 3 seeds, 13 frames, 256 by 256 padded 2 (re-measured 2026-10-29) |
| Per-frame relative standard deviation | at most 0.386 percent | 22.8 to 27.0 percent | same task and seeds, re-measured 2026-10-30 |

The LPI baseline in the test is written from the text of arXiv 2501.01391 (independent endpoint holograms, wrapped phase interpolation, superposition at every step) and scored
by the same function. The paper reports above 0.70 for LPI on hardware; the test's LPI scores lower under the DinHot transient model above, so the two numbers are not the same measurement.

## Measured values of release 0.02.004 (`manuscripts/flicker-bounded-sequences/data/flicker_numbers.tex`, minimal-jerk profile)

The default until 0.02.004 was the minimal-jerk profile, so the values of this section and of the next are minimal-jerk figures. The equal-step figures of 0.02.005 follow them.

Acceptance task (4 by 4 lattice, 8 traps moved, 13 frames), 6 seeds, simulated:

| Quantity | B2 | Linear phase interpolation | Per-frame GS with phase induction (5 iterations per frame) |
|---|---|---|---|
| Lowest transient ratio of the moving traps, mean | 0.923 (95 percent interval 0.916 to 0.930) | 0.644 | 0.948 (higher on every seed; 0.925 at 10 iterations per frame) |
| Largest phase step between frames (rad) | 0.077 | 0.476 | 0.408 (5.3 times B2's) |
| Largest per-frame spread, median (percent) | 0.240 | 23.497 | 2.228 |
| Seconds per sequence, mean | 1.18 | not listed here | 0.60 |

The paired difference against linear phase interpolation is 0.279 (0.218 to 0.340). Against the per-frame method the result is a trade: B2 has the smaller phase step and the lower spread, the per-frame method the higher transient minimum, a tie at equal work and at 25 frames,
and it is clearly better with 7 frames. On long moves with the frames of the bound B2 reaches 0.9 on 6 of 8 seeds of each lattice move and 6 of 6 seeds of the sort, where the per-frame method reaches it on every seed of the lattice moves. The novelty that survives the comparison is the prescribed and locked phase trajectory with a derived frame count, and it buys a controlled phase step, not a higher dip.

## Limits

The transient model is DinHot's own and is not calibrated; the comparison is against DinHot's implementation of LPI, not the authors' code.

Measured scope with the minimal-jerk profile (design record, Measured scope; the default until 0.02.004): the acceptance task runs at 0.31 Fourier units per frame; with the frames that keep the peak step
at most 0.2 Fourier units, a bound set on C10's sort, the claim holds on 6 of 8 seeds of each longer lattice move (where B2 is above LPI on 7 of 8) and on 5 of 6 seeds of C10, and
the seeds that miss it miss it on the phase path their end phases prescribe (twice the frames do not recover them); at an equal number of frames
on C10's sort LPI leads on every seed.

## Measured values of release 0.02.005 (equal steps, module docstring of `b2_flicker_bounded.py`)

Measured on 2026-11-29 on the 0.02.005 engine, the same tasks, seeds and end phases as the minimal-jerk figures above (test `test_long_moves_and_the_c10_sort_with_the_equal_step_default`); these are the engine docstring's tables, and the paper and notebook figures come from a later generation. With equal steps the 13 default frames allow moves of 2.4 Fourier units under the claim's step bound (1.3 with minimal jerk), and `frames_for_move` names about half the frames.

| Acceptance lattice, two columns moved (8 seeds) | 13 frames | `frames_for_move` frames |
|---|---|---|
| 12 bins (6 Fourier units) | median 0.800, 0 of 8 at 0.9 | 31: median 0.927, 5 of 8 at 0.9 or above |
| 20 bins (10 Fourier units) | median 0.564, 0 of 8 | 51: median 0.934, 7 of 8 |

| C10 sort on M16's plan, seeds 1 to 6 | 25 frames | 74 frames (137 with minimal jerk) |
|---|---|---|
| B2, end phases given | 0.676 to 0.743 | 0.930 to 0.946 on 5 of 6 seeds; seed 2 0.206 |
| LPI | 0.320 to 0.594 | 0.357 to 0.690 |

With equal steps B2 leads LPI on the long sort at 25 frames on 5 of 6 seeds (seed 2: 0.429 against 0.505) and meets 0.9 with 74 frames on the same 5 seeds. With minimal jerk (module docstring) LPI led B2 at 25 frames in every seed, and B2 needed 137 frames. The seeds that stay below the claim stay below with twice the frames, so their limit is the phase path that the end phases prescribe.

## References

- Linear phase interpolation, https://arxiv.org/abs/2501.01391
- Kim et al. 2019, https://doi.org/10.1364/OL.44.003178
- Knottnerus et al. 2025, SciPost Phys. 19, 118, https://arxiv.org/abs/2501.01391 (the linear phase interpolation paper above; equal steps of at most one Fourier unit)
- Hickman and Saffman 2020, Phys. Rev. A 101, 063411 (transport profiles and heating)
