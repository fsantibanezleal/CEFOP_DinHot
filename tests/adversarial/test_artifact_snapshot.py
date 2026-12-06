"""The actual session snapshot judges changes, including an initially dirty tree."""
from __future__ import annotations

import importlib.util
from pathlib import Path
import subprocess
from types import SimpleNamespace

import pytest

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture
def snapshot(tmp_path, monkeypatch):
    spec = importlib.util.spec_from_file_location('own_artifact_snapshot', ROOT / 'tests/conftest.py')
    guard = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(guard)
    root = tmp_path / 'scientific-repo'
    (root / 'data/derived').mkdir(parents=True)
    artifact = root / 'data/derived/result.json'
    artifact.write_text('{"value":1}', encoding='utf-8')
    subprocess.run(['git', 'init', '-q', str(root)], check=True)
    subprocess.run(['git', '-C', str(root), 'add', 'data'], check=True)
    subprocess.run(['git', '-C', str(root), '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
                    'commit', '-qm', 'Initial scientific bytes'], check=True)
    monkeypatch.setattr(guard, 'ROOT', root)
    monkeypatch.setattr(guard, 'GUARDED', (root / 'data', root / 'models'))
    session = SimpleNamespace(config=SimpleNamespace(), exitstatus=0)
    return guard, root, artifact, session


@pytest.mark.parametrize('staged', [False, True])
def test_unchanged_preexisting_deletion_is_not_a_test_mutation(snapshot, staged):
    guard, root, artifact, session = snapshot
    artifact.unlink()
    if staged:
        subprocess.run(['git', '-C', str(root), 'add', '-u'], check=True)
    guard.pytest_sessionstart(session)
    guard.pytest_sessionfinish(session, 0)
    assert session.exitstatus == 0


@pytest.mark.parametrize('mutation', ['delete', 'create', 'restore', 'dirty-change'])
def test_actual_in_session_mutations_still_fail(snapshot, mutation):
    guard, root, artifact, session = snapshot
    if mutation == 'restore':
        artifact.unlink()
    elif mutation == 'dirty-change':
        artifact.write_text('{"value":2}', encoding='utf-8')
    guard.pytest_sessionstart(session)
    if mutation == 'delete':
        artifact.unlink()
    elif mutation == 'create':
        (artifact.parent / 'new.json').write_text('{}', encoding='utf-8')
    else:
        artifact.write_text('{"value":3}', encoding='utf-8')
    guard.pytest_sessionfinish(session, 0)
    assert session.exitstatus == 1


@pytest.mark.parametrize('staged', [False, True])
def test_restoring_exact_original_bytes_is_still_a_creation(snapshot, staged):
    guard, root, artifact, session = snapshot
    original = artifact.read_bytes()
    artifact.unlink()
    if staged:
        subprocess.run(['git', '-C', str(root), 'add', '-u'], check=True)
    guard.pytest_sessionstart(session)
    artifact.write_bytes(original)
    guard.pytest_sessionfinish(session, 0)
    assert session.exitstatus == 1
