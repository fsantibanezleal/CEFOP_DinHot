"""B1 device-aware conjugate-gradient refinement (named device-aware weighted GS until 0.02.003).

Acceptance (SDD): on the crosstalk device, relative standard deviation at least two times below M07 (phase-fixed WGS),
efficiency at most 10 percent lower. M07 is unit E2's module; until the merge the baseline is this unit's
``_gs_family.weighted_gs(variant="pfwgs")`` (same equations, dossier D1.3), run on the ideal model as M07 would be and
scored on the device. The baseline is given 30 and 100 iterations and the better of the two is the reference (more
iterations cannot remove a crosstalk it does not model). Seeds: 1 (the run is about 50 s; the benchmark runs 20).
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "optim"))
from e3_helpers import bin_grid, make_setup, task_10x10  # noqa: E402

from pipeline.model.holo.core.device import Device, device_focal_field  # noqa: E402
from pipeline.model.holo.core.forward import trap_fields_from_fft  # noqa: E402
from pipeline.model.holo.core.metrics import efficiency, rel_std, trap_intensities  # noqa: E402
from pipeline.model.holo.core.rng import Rng  # noqa: E402
from pipeline.model.holo.core.types import Budget, Target  # noqa: E402
from pipeline.model.holo.methods.beyond import b1_device_wgs as B1  # noqa: E402
from pipeline.model.holo.methods.optim import _gs_family as G  # noqa: E402

DEVICE = Device(crosstalk=(1.24, 1.80), upsample=3)


def on_device(phi, setup, traps, device=DEVICE):
    v = trap_fields_from_fft(device_focal_field(phi, setup, device, None), setup, traps)
    return efficiency(trap_intensities(v)), rel_std(trap_intensities(v, traps.weight))


def test_spec():
    assert B1.SPEC.id == "B1" and B1.SPEC.targets == ("traps",)


def test_field_target_is_refused():
    s = make_setup(16)
    with pytest.raises(ValueError, match="traps"):
        B1.run(s, Target.from_field(np.ones((32, 32)), np.ones((32, 32), dtype=bool)), budget=Budget(1), rng=Rng(1))


def test_small_grid_flattens_traps_through_quantizer_and_crosstalk():
    s = make_setup(64)
    traps = bin_grid(s, 4, 4, 8)
    dev = Device(crosstalk=(1.24, 1.8), bit_depth=5)
    base, _ = G.weighted_gs(s, traps, 30, Rng(2), variant="pfwgs")
    res = B1.run(s, Target.from_traps(traps), device=dev, budget=Budget(4), rng=Rng(2))
    assert on_device(res.phi, s, traps, dev)[1] < on_device(base, s, traps, dev)[1]
    assert np.allclose(res.fields, trap_fields_from_fft(device_focal_field(res.phi, s, dev, None), s, traps),
                       atol=1e-9)
    assert all(w > 0 and np.isfinite(w) for w in res.meta["weights"])
    assert len(res.history) == 4


def test_without_a_device_the_loop_uses_the_ideal_model():
    s = make_setup(64)
    traps = bin_grid(s, 3, 3, 8)
    res = B1.run(s, Target.from_traps(traps), budget=Budget(3), rng=Rng(3))
    assert res.history[-1]["rel_std"] < 5.0 and not res.meta["device_aware"]


def test_the_weight_update_is_an_option_and_off_by_default():
    """MD-023: ``weights`` defaults to False (the weights stay at one); ``weights=True`` is the option and differs from it."""
    s = make_setup(64)
    traps = bin_grid(s, 4, 4, 8)
    dev = Device(crosstalk=(1.24, 1.8), bit_depth=5)
    default = B1.run(s, Target.from_traps(traps), device=dev, budget=Budget(3), rng=Rng(4))
    on = B1.run(s, Target.from_traps(traps), device=dev, budget=Budget(3), rng=Rng(4), weights=True)
    assert not default.meta["weight_update"] and on.meta["weight_update"]
    assert default.meta["weights"] == [1.0] * len(traps)
    assert any(abs(w - 1.0) > 1e-6 for w in on.meta["weights"])
    assert not np.array_equal(default.phi, on.phi)


def test_spec_name_is_the_device_aware_conjugate_gradient_refinement():
    """MD-023: the method is named for what it does; the id stays B1."""
    assert B1.SPEC.id == "B1" and B1.SPEC.name == "Device-aware conjugate-gradient refinement"


def _recorded():
    return np.load(Path(__file__).resolve().parents[2] / "fixtures" / "b1_recorded_before_0_02_004.npz")


def _small_run(**kw):
    s = make_setup(64)
    traps = bin_grid(s, 4, 4, 8)
    dev = Device(crosstalk=(1.24, 1.8), bit_depth=5)
    return B1.run(s, Target.from_traps(traps), device=dev, budget=Budget(3), rng=Rng(4), **kw)


def test_weights_true_reproduces_the_run_recorded_before_the_default_changed():
    """Must refute: ``weights=True`` not reproducing today's B1. The fixture is the output of the 0.02.003 code (default
    ``weights=True``) on this target, device, seed and budget, recorded on 2026-11-14 before the change."""
    rec = _recorded()
    r = _small_run(weights=True)
    assert np.allclose(r.phi, rec["phi_weights_true"], atol=1e-6)
    assert np.allclose(r.meta["weights"], rec["w_true"], rtol=1e-8)
    assert np.allclose([h["rel_std"] for h in r.history], rec["rel_std_true"], rtol=1e-6)
    assert r.meta["best_iteration"] == int(rec["best_true"])


def test_the_default_equals_the_weights_false_run_recorded_before_the_default_changed():
    """The new default is today's ``weights=False`` exactly (MD-023)."""
    rec = _recorded()
    r = _small_run()
    assert np.allclose(r.phi, rec["phi_weights_false"], atol=1e-6)
    assert np.allclose([h["rel_std"] for h in r.history], rec["rel_std_false"], rtol=1e-6)
    assert np.array_equal(r.phi, _small_run(weights=False).phi)


def test_deterministic_for_a_seed():
    s = make_setup(32)
    traps = bin_grid(s, 2, 2, 16)
    a = B1.run(s, Target.from_traps(traps), device=DEVICE, budget=Budget(2), rng=Rng(7))
    b = B1.run(s, Target.from_traps(traps), device=DEVICE, budget=Budget(2), rng=Rng(7))
    assert np.array_equal(a.phi, b.phi)


def test_acceptance_two_times_lower_rel_std_than_phase_fixed_wgs_on_the_crosstalk_device():
    s = make_setup(256)
    traps = task_10x10(s)
    base = {n: on_device(G.weighted_gs(s, traps, n, Rng(1), variant="pfwgs")[0], s, traps) for n in (30, 100)}
    e_ref = max(e for e, _ in base.values())
    sig_ref = min(sg for _, sg in base.values())
    res = B1.run(s, Target.from_traps(traps), device=DEVICE, budget=Budget(B1.DEFAULT_OUTER), rng=Rng(1))
    e, sig = on_device(res.phi, s, traps)
    assert sig <= sig_ref / 2.0, (sig, base)
    assert e >= 0.9 * e_ref, (e, base)


def test_adversarial_a_run_that_winds_up_returns_its_best_admissible_iterate():
    """Must refute: B1 returning a runaway. It occurs with the weight update on (``weights=True``; measured 2026-11-14, the default
    without the update keeps 0.56 of the efficiency on this task, so the planted condition needs the option). On the benchmark's
    square lattice on the C08 device, seed 1 winds up (its own history shows the loss rising and the efficiency falling to a few
    percent, measured 2026-10-30); the safeguard returns the best iterate that keeps EFFICIENCY_FLOOR of the warm start's
    efficiency, so the result is never worse than the start."""
    from pipeline.benchmark import protocol
    from pipeline.stages import infer

    rec = protocol._record("G1", True, 1, False)
    rec = {**rec, "device": {**rec["device"], "flicker_rad": 0.0}}
    out = infer.run_method(rec, "B1", budget=Budget(10), extra={"weights": True})
    effs = [h["efficiency"] for h in out.history]
    assert min(effs) < 0.25 * out.meta["start_efficiency"]           # the run did wind up: the planted condition holds
    assert out.meta["efficiency_floor"] == pytest.approx(B1.EFFICIENCY_FLOOR * out.meta["start_efficiency"])
    assert out.score["efficiency"] >= 0.95 * out.meta["efficiency_floor"]
    assert out.score["rel_std_pct"] <= 1.05 * out.meta["start_rel_std"]
    k = out.meta["best_iteration"]
    assert k == 0 or out.history[k - 1]["efficiency"] >= out.meta["efficiency_floor"]


def test_a_converging_run_returns_an_iterate_of_its_tail():
    """With the weight update on (the 0.02.003 default) the spread keeps falling and the best iterate is one of the last
    (measured: 6 of 8); without it (the default) the run reaches a plateau by the fourth iterate (measured: 0.0319 from
    iteration 4 on) and the returned iterate lies on it, within 0.1 percent of the last."""
    s = make_setup(256)
    traps = task_10x10(s)
    on = B1.run(s, Target.from_traps(traps), device=DEVICE, budget=Budget(8), rng=Rng(1), weights=True)
    assert on.meta["best_iteration"] >= 6 and on.meta["efficiency_floor"] > 0
    off = B1.run(s, Target.from_traps(traps), device=DEVICE, budget=Budget(8), rng=Rng(1))
    k = off.meta["best_iteration"]
    assert k >= 1 and off.history[k - 1]["rel_std"] <= 1.001 * off.history[-1]["rel_std"] and off.meta["efficiency_floor"] > 0


# ---------------------------------------------------------------------------------------------------- the loss option (MD-024)

def _cost(s, traps, dev, target, **kw):
    c = B1.NormalizedErrorCost(s, traps, dev, **kw)
    c.target = np.asarray(target, dtype=float)
    return c


def test_loss_option_is_validated_and_recorded():
    s = make_setup(32)
    traps = bin_grid(s, 2, 2, 16)
    with pytest.raises(ValueError, match="loss"):
        B1.run(s, Target.from_traps(traps), budget=Budget(1), rng=Rng(1), loss="l1")
    d = B1.run(s, Target.from_traps(traps), device=DEVICE, budget=Budget(1), rng=Rng(1))
    n = B1.run(s, Target.from_traps(traps), device=DEVICE, budget=Budget(1), rng=Rng(1), loss="normalized-error")
    assert d.meta["loss"] == "efficiency-level" and n.meta["loss"] == "normalized-error"


def test_normalized_error_value_is_schroff_eq3_on_the_trap_intensities():
    """Schroff et al. 2023, Sci. Rep. 13, 3252, eq (3), p. 3: C = s sum_S (T~ - I~)^2, T~ = T / sum_S T, I~ = I / sum_S I,
    here with S the target traps and I_m = |V_m|^2 on the device model."""
    s = make_setup(64)
    traps = bin_grid(s, 3, 3, 8)
    rg = np.random.default_rng(3)
    phi = rg.uniform(0, 2 * np.pi, (64, 64))
    tgt = rg.uniform(0.5, 2.0, 9)
    cost = _cost(s, traps, DEVICE, tgt)
    value, _, v = cost.value_grad(phi)
    i = np.abs(v) ** 2
    t_n, i_n = tgt / tgt.sum(), i / i.sum()
    assert value == pytest.approx(cost.steepness * np.sum((t_n - i_n) ** 2), rel=1e-12)
    assert cost.steepness == pytest.approx(1.0 / np.sum(t_n**2))      # default: C is the relative squared error


def test_normalized_error_is_invariant_to_the_power_of_the_target():
    s = make_setup(32)
    traps = bin_grid(s, 2, 2, 16)
    phi = np.random.default_rng(2).uniform(0, 2 * np.pi, (32, 32))
    a = _cost(s, traps, DEVICE, [1.0, 2.0, 1.0, 2.0]).value_grad(phi)
    b = _cost(s, traps, DEVICE, [0.3, 0.6, 0.3, 0.6]).value_grad(phi)
    assert a[0] == pytest.approx(b[0], rel=1e-12) and np.allclose(a[1], b[1], rtol=1e-9, atol=1e-15)


def test_normalized_error_steepness_is_a_scale_and_is_validated():
    s = make_setup(32)
    traps = bin_grid(s, 2, 2, 16)
    phi = np.random.default_rng(1).uniform(0, 2 * np.pi, (32, 32))
    tgt = [1.0, 2.0, 1.0, 2.0]
    a, b = _cost(s, traps, DEVICE, tgt), _cost(s, traps, DEVICE, tgt, steepness=1e12)   # 1e12: Schroff's s (Methods, p. 7)
    va, ga, _ = a.value_grad(phi)
    vb, gb, _ = b.value_grad(phi)
    assert vb / va == pytest.approx(1e12 / a.steepness) and np.allclose(gb / ga, vb / va)
    with pytest.raises(ValueError, match="steepness"):
        B1.NormalizedErrorCost(s, traps, DEVICE, steepness=-1.0)


@pytest.mark.parametrize("dev", [None, Device(crosstalk=(1.24, 1.8))], ids=["ideal", "crosstalk"])
def test_normalized_error_gradient_matches_finite_differences(dev):
    """Must refute: a Schroff loss whose gradient disagrees with finite differences (directional derivatives, central)."""
    s = make_setup(64)
    traps = bin_grid(s, 3, 3, 8)
    rg = np.random.default_rng(11)
    phi = rg.uniform(0, 2 * np.pi, (64, 64))
    cost = _cost(s, traps, dev, rg.uniform(0.5, 2.0, 9))
    _, grad, _ = cost.value_grad(phi)
    for k in range(4):
        d = rg.standard_normal(phi.shape)
        d /= np.linalg.norm(d)
        h = 1e-5
        fd = (cost.value_grad(phi + h * d)[0] - cost.value_grad(phi - h * d)[0]) / (2 * h)
        an = float(np.sum(grad * d))
        assert an == pytest.approx(fd, rel=1e-5, abs=1e-9), (k, an, fd)


def test_normalized_error_runs_the_same_warm_start_and_safeguard_and_differs_only_by_the_loss():
    s = make_setup(64)
    traps = bin_grid(s, 4, 4, 8)
    dev = Device(crosstalk=(1.24, 1.8), bit_depth=5)
    a = B1.run(s, Target.from_traps(traps), device=dev, budget=Budget(3), rng=Rng(4))
    b = B1.run(s, Target.from_traps(traps), device=dev, budget=Budget(3), rng=Rng(4), loss="normalized-error")
    for k in ("warm_iterations", "start_rel_std", "start_efficiency", "efficiency_floor", "steps", "warm"):
        assert a.meta[k] == b.meta[k], k
    assert not np.array_equal(a.phi, b.phi)
    assert len(b.history) == 3 and b.meta["cg_steps"] >= 1 and b.meta["evaluations"] > 0
    k = b.meta["best_iteration"]
    assert k == 0 or b.history[k - 1]["efficiency"] >= b.meta["efficiency_floor"]


def test_normalized_error_flattens_the_traps_on_the_crosstalk_device():
    s = make_setup(128)
    traps = bin_grid(s, 5, 5, 8)
    base, _ = G.weighted_gs(s, traps, 12, Rng(2), variant="gsw")
    res = B1.run(s, Target.from_traps(traps), device=DEVICE, budget=Budget(4), rng=Rng(2), loss="normalized-error")
    assert on_device(res.phi, s, traps)[1] < on_device(base, s, traps)[1]


def test_normalized_error_honours_the_deadline_and_counts_its_work():
    """Must refute: a new option that overruns the deadline (the same deadline_fun as the default loss)."""
    import time

    from pipeline.model.holo.core import forward as F
    s = make_setup(64)
    traps = bin_grid(s, 6, 6, 6)
    dev = Device(crosstalk=(1.24, 1.8), bit_depth=5)
    F.reset_evaluations()
    full = B1.run(s, Target.from_traps(traps), device=dev, budget=Budget(3), rng=Rng(1), loss="normalized-error")
    full_s_eval = F.evaluations()
    assert full.meta["iterations"] == full.meta["warm_iterations"] + full.meta["cg_steps"] and full_s_eval > 0
    t0 = time.perf_counter()
    B1.run(s, Target.from_traps(traps), device=dev, budget=Budget(3), rng=Rng(1), loss="normalized-error")
    per_run = time.perf_counter() - t0
    budget_s = per_run / 3.0
    t0 = time.perf_counter()
    cut = B1.run(s, Target.from_traps(traps), device=dev, budget=Budget(1000, budget_s), rng=Rng(1), loss="normalized-error")
    took = time.perf_counter() - t0
    assert took <= budget_s + 0.5 * per_run + 0.2, (took, budget_s, per_run)
    assert cut.meta["iterations"] < 1000 and cut.meta["loss"] == "normalized-error"


def test_a_stalled_run_stops_at_its_fixed_point_with_the_same_phase():
    """Must refute: the BL-053 stop changing the result. The fixture is the 0.02.004 code (no stop rule) on this target, device,
    seed and a budget of 20 outer iterations, recorded on 2026-11-29 before the change: it accepted 9 conjugate-gradient steps in
    its first outer iterations and then repeated one failed line search for the rest, 998 evaluations in all. The run now stops
    at the first outer iteration that accepts no step, returns the same phase to the bit and the same work, and evaluates less."""
    rec = np.load(Path(__file__).resolve().parents[2] / "fixtures" / "b1_stall_recorded_0_02_004.npz")
    s = make_setup(32)
    traps = bin_grid(s, 2, 2, 16)
    r = B1.run(s, Target.from_traps(traps), device=DEVICE, budget=Budget(20), rng=Rng(4))
    assert r.meta["stop"] == "no-step"
    assert np.array_equal(r.phi, rec["phi"])
    assert r.meta["cg_steps"] == int(rec["cg_steps"]) and r.meta["iterations"] == int(rec["iterations"])
    assert r.meta["best_iteration"] == int(rec["best_iteration"])
    n = len(r.history)
    assert n < len(rec["rel_std"]) == 20
    assert np.array_equal([h["rel_std"] for h in r.history], rec["rel_std"][:n])
    assert np.all(rec["rel_std"][n - 1:] == rec["rel_std"][n - 1])          # the old run only repeated the stopping iterate
    assert r.meta["evaluations"] < int(rec["evaluations"])


def test_with_the_weight_update_a_step_free_iteration_is_not_a_stop():
    """With ``weights=True`` the target moves although the phase does not, so the loop runs its whole budget as before."""
    s = make_setup(32)
    traps = bin_grid(s, 2, 2, 16)
    r = B1.run(s, Target.from_traps(traps), device=DEVICE, budget=Budget(8), rng=Rng(4), weights=True)
    assert r.meta["stop"] == "iterations" and len(r.history) == 8


def test_the_deadline_is_named_as_the_stop():
    s = make_setup(32)
    traps = bin_grid(s, 2, 2, 16)
    r = B1.run(s, Target.from_traps(traps), device=DEVICE, budget=Budget(20, time_s=1e-9), rng=Rng(4))
    assert r.meta["stop"] == "deadline"
