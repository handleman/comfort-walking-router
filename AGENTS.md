# AGENTS.md

Learning repo for spec-driven development + swarming agents. The **comfort route
guide** lives in `app/` and `frontend/` — a walking app that scores routes by
comfort from real OSM data, with a live GPS walk mode.
Live: https://comfort-walking-router.onrender.com/

The **harness** that builds it is the GitHub-tagged
[**handleman-hq**](https://github.com/handleman/handleman-hq) package, pinned in
`harness/requirements.txt` (the GitHub tag) and installed in `harness/.venv`; `make swarm-test`
fails if the installed version drifts from that pin. This repo no longer vendors
the harness.

## State (essentials)

- **Specs are the source of truth:** `spec.md` → `plan.md` → `tasks.md` under
  `specs/product/` — the only queue this repo runs. Harness work (roles, guards,
  verification) is specced and built in the **factory repo**; this repo has no
  `specs/harness/` any more (063 relocated that history to
  `handleman-hq/specs/archive/`). Templates in `.specify/templates/`.
- **Drivers live in `drivers/`:** the target declares `drivers.{e2e,db}` in `swarm.yaml` as
  JSON-speaking commands (056); the packaged implementation is the fallback.
- **The contract is `swarm.yaml`:** specs dir, scope, gates (+ affected gate map),
  e2e command/spec root, risk classes, db script, `python.venv` and `runs_dir`.
  The harness reads it; don't hardcode paths elsewhere.
- **The queue is autonomous:** a green run merges by itself. Runs and traces live
  in `harness/runs/`.
- **The Figma cache is local.** `designs/` is gitignored; `hq design sync`
  rebuilds it from the file key + `FIGMA_TOKEN` (or MCP OAuth) before a queue
  run or the strict acceptance. Never commit the IR, reference renders or lock.
  E2E screenshots/reports are artifacts in the ignored `frontend/test-results/`
  and `frontend/playwright-report/` dirs.
- **Separate venvs:** `app/`+`tests/` → `.venv`, harness → `harness/.venv`,
  `frontend/` → npm. Don't mix them.
- **Commands:** `make swarm-*` is the entry surface; the harness CLI itself lives
  at `harness/.venv/bin/hq` (it is not on `PATH`). `make
  swarm-health` proves the stand; `make swarm-accept` is the final greenlight.

## Spec-driven workflow (the rules)

- **Who reads what.** This file governs the **outer** agent (OpenCode, and any
  other tool that follows the `AGENTS.md` convention). The queue never reads it:
  crew behaviour comes only from the `tasks.md` brief line, the spec, the
  `swarm.yaml` contract, the prompts in the harness package, and
  `harness/agents/skills/<role>.md`. Whatever you want the swarm to honour must be
  written into the spec — not into this file.
- **Route requests by target.** A request about the *built app* goes to the
  **queue**: write `spec.md` + `plan.md` + `tasks.md` under `specs/product/…` and
  let the queue implement it. A request to *change the harness itself* (roles,
  guards, verification) goes to the **factory repo** with its own spec.
- **App code is swarm-only — a hard rule, no hotfix lane.** The outer agent
  never edits product code: `app/`, `frontend/`, `tests/`, `contracts/`, or any
  UI, behaviour, copy or bug fix — not a one-line change, not a live P0. Use the
  browser, tests and logs to reproduce the problem, then encode the finding in
  `specs/product/…` and let the queue implement it. If a queue task fails, fix
  the brief/spec or re-run the queue; hand-editing is **not** a fallback. The
  outer agent writes only `specs/`, `harness/` configuration, docs and this
  file. (The one recorded exception is 047 T0, reason `operator-exception`,
  applied before this rule and kept in `tasks.md`.)
- **Factory fixes stay in the factory.** Harness changes (roles, guards,
  verification, prompts, drivers) are made **directly in `handleman-hq`**
  against a `specs/harness/` spec — never queued, never vendored here, never
  patched through this repo's `specs/product` queue. The factory's own queue
  skips `specs/harness` by design (`_runnable_spec`: the harness never
  implements itself). After a factory fix, tag it and update the app pin.
- **Clarify by grilling first — always with the `question` tool.** Every question
  to the user (a grilling round, one ambiguity, a choice between approaches) goes
  through the `question` tool, never as prose in a reply. Probe goal, scope,
  priorities, edge cases and anything interpretable two ways; keep asking in
  rounds until the picture is unambiguous, then act. A round asks the whole
  frontier at once — one entry per decision, your recommended option first and
  labelled `(Recommended)`, `multiple: true` where choices stack — then waits.
  Where the `grilling` skill's numbered-round markdown format says otherwise,
  **this rule wins**.
- **The queue cannot ask you anything.** It is unattended CrewAI: an ambiguous
  brief produces a guess or a `needs_human` stop hours later, not a question. So
  every decision that shapes a spec must be settled through the `question` tool
  *before* `specs/product/**` is written — goal, scope, non-goals, edge cases, and
  what each AC will actually check. An ambiguous brief is an authoring bug, not
  the swarm's problem; `spec.md` records the answers so the run stays explainable.
- **Spec before code.** Requirements, acceptance criteria and scope in `specs/`
  first; one task maps to one AC. App code follows the swarm-only rule above:
  the spec is the hand-off, never a direct edit.
- **Visual-check UI in the built-in browser.** A map can render no tiles while
  tests pass; check desktop and mobile sizes and look at the screenshot.
- **Live-only ACs.** The strict pass is hermetic (`ROUTE_FIXTURES=1`, no DB);
  ACs that need the real Mapbox provider or the Render deployment declare
  `live.toml` and are checked by `make accept-live` (writes
  `acceptance-live.md`). Saved routes are local-first, so they need no live
  database. Never fake live-only ACs in the strict stand.
- **Final greenlight.** `make swarm-accept` (043) checks every built product spec
  in a real browser against its ACs (desktop + mobile). Failures append `T<n>` fix
  tasks back to `tasks.md` and exit non-zero; `--selftest` also proves the oracle
  can fail, `--strict` makes an AC without a check fatal. The supervisor runs the
  per-feature acceptance pass after every green feature task.
- **Update tasks/ACs in the same change** as the implementation; record completed
  work and blockers explicitly. Prefer editing existing files; keep changes
  minimal. Do not invent commands — verify via `Makefile`/`swarm.yaml`.
- **Model profiles are configuration, not capability.** One source of truth is
  the harness (`swarm.model_config`, consumed by `swarm.llms`); only `.env`
  changes. `hq preflight` validates every id *and every fallback*. **Judgement
  roles need a reasoning model** — cheap models are for mechanical work (a
  cheapest-tier reviewer once blocked a green task with no evidence; a reasoning
  reviewer later blocked a wrong fix with a precise reason). Full rules:
  [model-usage](https://github.com/handleman/handleman-hq/blob/main/docs/model-usage.md)
  and [setup](https://github.com/handleman/handleman-hq/blob/main/docs/setup.md).
- **Swarm Agent Skills:** operators add behaviour via YAML-frontmatter files under
  `harness/agents/skills/<role>.md`; the harness auto-discovers them (additive).
  `SWARM_SKILLS=0` disables, `SWARM_SKILLS_DIR` relocates.

## Where to find more (load on demand)

- **Terms:** [GLOSSARY.md](GLOSSARY.md); the factory's language and domain model:
  [GLOSSARY](https://github.com/handleman/handleman-hq/blob/main/GLOSSARY.md),
  [domain model](https://github.com/handleman/handleman-hq/blob/main/docs/domain-model.md),
  [ADRs](https://github.com/handleman/handleman-hq/tree/main/docs/adr).
- **Skills:** the `skill` tool (`domain-modeling`, `grilling`, `browser`, …).
- **Harness docs (factory):** [README](https://github.com/handleman/handleman-hq#readme),
  [how it works](https://github.com/handleman/handleman-hq/blob/main/docs/how-it-works.md),
  [run guards](https://github.com/handleman/handleman-hq/blob/main/docs/run-guards.md),
  [lessons](https://github.com/handleman/handleman-hq/blob/main/docs/lessons.md).
- **Commands & boundaries:** [docs/reference.md](docs/reference.md).
- **Figma:** [docs/figma.md](docs/figma.md) — OpenCode MCP lane (operator) and the
  cached design lane for the queue (factory spec 057).
- **Runbooks:** [docs/runbooks/](docs/runbooks/) — e2e-suite, verification,
  deploy, overnight-runs.
- **Harness history:** the factory's
  [ROADMAP](https://github.com/handleman/handleman-hq/blob/main/specs/harness/ROADMAP.md)
  and [`specs/archive/`](https://github.com/handleman/handleman-hq/tree/main/specs/archive)
  — how 009–054 were built (063 relocated that record out of this repo).
