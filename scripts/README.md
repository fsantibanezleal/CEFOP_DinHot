# scripts/

Start with the [numbered local workflow](local/README.md): check prerequisites, initialize, optionally generate
into an external sandbox, then start the declared local frontend/API. Flat setup/dev/precompute forward to the same guarded helper; precompute stages externally unless explicit release promotion is requested.

Environment and pipeline scripts in both `*.sh` and `*.ps1`, and the guards CI runs (each runs locally too, with the
standard library only).

## Environment and pipeline

| Script | What it does |
|---|---|
| `setup.sh` / `setup.ps1` | forwards to numbered initialization: external declared runtimes and locked frontend dependencies; optional `--notebooks` (`-Notebooks`) adds the teaching runtime |
| `run_notebooks.py` | executes the notebooks top to bottom in a fresh kernel and writes the outputs in place; `--check` runs copies and writes nothing; `--only <path>` runs one (a local release gate, never CI) |
| `precompute.sh` / `precompute.ps1` | forwards to external generation; `--release` (`-Release`) explicitly promotes the validated staged set, never CI |
| `extract_manuscripts.py` | after every promoted bake or benchmark: re-extracts every manuscript number that reads them, in dependency order (the device-aware and continuation papers' readings, then the technical report's acceptance, macros and tables); `--dry-run`, `--only`, `--skip-engine` (a local release step, never CI) |
| `dev.sh` / `dev.ps1`, `smoke.sh` / `smoke.ps1` | local development and a sandboxed smoke run |
| `instantiate.py` | makes a product from the template (identity, licence, version, deploy place) |

## Guards

| Script | What it enforces |
|---|---|
| `check_artifacts.py` | contract 2: the index, manifests and artifacts agree; each lane matches its gate |
| `check_version_coherence.py` | VERSION is the only source; the package, the changelog and the tags agree with it |
| `check_notebooks.py` | the notebooks: layout, the English and Spanish mirror, levels, the SDD's sota methods (`caos.methods`) and `BS-` claims, anatomy, metadata, cleanliness, pins (static; the execution is `run_notebooks.py --check`) |
| `check_notebook_depth.py` | current1000/1500-word,2/3-figure,1/2-equation and3/4-source depth plus limits/own-data headings and whole-tool coverage; static standard library only, independently reviewed teaching quality remains a local release gate |
| `check_internal_names.py` | the tier names (classical, state of the art, beyond it, SOTA, `BS-<n>`) never reach a reader: notebooks, their indexes, manuscript sources, `product.json` manuscript titles, the README and the app's strings name each method instead (from 0.14.000) |
| `check_readme_areas.py` | the README states the repository by areas, each active or dormant, every folder link present |
| `check_sdd.py` | the SDD has its sections; every requirement names a gate that exists; the method ladder names the tier of each method and a product has all three (classical, sota, beyond) and a `BS-` claim |
| `check_manuscripts.py` | `product.json` declares the product's Zenodo manuscripts, a technical report at least; `--release` requires the report at the release's version, `--zenodo` reads the records online (local, never CI) |
| `check_manuscript_depth.py` | native LaTeX source, current complete report/paper content floors, section depth, authoritative method/contract/contribution coverage and result-supported titles; standard-library companions share the existing Markdown parser; independent scientific/visual acceptance remains a separate local publication gate |
| `check_template_residue.py` | an instantiated product carries none of the example |
| `check_doc_paths.py` | every repository path a document names exists |
| `check_web_baseline.py` | the web's tokens, classes, numbers, images and animation loops |
| `check_svg_animation.py` | an animated SVG carries its reduced-motion block and plays ten seconds at most (the shell's own analysis; needs `npm ci`) |
| `check_deploy_place.py` | one deploy place, and only its files; plain `pages`/`vps` targets and structured static-plus-service VPS records are supported |
| `check_live.py` | after a deploy, the live site is this build (run by the deploy workflow) |
| `check_base_integrity.py` | no real `.env`, venv, native or heavy binary, raw data or machine path is tracked; a model file (`.pt`, `.pth`, `.onnx`) passes only when a catalog row's `documents` names it, at most 5 MB each and 50 MB together |
| `check_content_standards.py` | no em-dash, no emoji and no control character (a vertical tab, form feed, backspace, bell, or a tab after text: the slip of a shell-escaped LaTeX command) in tracked content (ADR-0067); a pinned third-party notice listed with its digest in `.content_standards_allow` is skipped while the digest matches |
| `check_ci_budget.py` | CI runs cheap checks only, on the trunks (ADR-0074) |
