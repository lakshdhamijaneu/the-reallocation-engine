# `gate-harness.mjs` — human card

**Companion to:** `recipes/case-gate-behavior-harness.md` (the agent-facing recipe).
**Subject under test:** `scripts/score/role-scorer.mjs` — the Bayesian Role Scorer (Ch.11).
**Chapters:** Ch.11 (gates are multipliers; override discipline) · Ch.16 (the honest run; a gate needs a failure path).

---

## Purpose

The scorer decides Apply / Consider / Skip. Two of its inputs — liveness and timeline — are **gates**: multipliers, not weighted votes. That is what stops the engine recommending a job posting that no longer exists, or one whose start date falls outside your work-authorization window. If a gate quietly becomes an addend, the engine keeps producing confident, well-formatted, wrong recommendations, and nothing in the output looks different.

This harness exists to make that regression loud. It asserts the gate semantics as properties, and then **tries to break itself**: it builds nineteen deliberately-broken copies of the scorer and checks that the properties catch each one. The headline number is not "tests pass" — it is the **mutation score**, the fraction of known regressions the suite actually detects.

## What it can verify

- The composite is **multiplicative** in each gate: halving a gate halves the composite, and the two gates compose as a product.
- A **closed gate forces Skip** and cannot be outvoted — checked across all 27 combinations of the three vote channels at 0 / 0.5 / 1.
- A **near-dead posting is gated and a healthy one is not**, pinned to absolute liveness values rather than to the scorer's own threshold constant.
- **Profile-conditional weighting** fires: a profile that does not need sponsorship gets a sponsorship weight of 0.
- **Override discipline**: an override with a documented reason is applied and the machine's own call is preserved beside it; an override without one is ignored *and* flagged.
- **Traceability**: every emitted vote and gate carries a source label from `{record, model-judgment, your-input, missing}`, and the arithmetic string shows the gate multiplication.
- The **Ch.11 worked example reproduces**, including the ghost posting scoring exactly 0.
- That a **gate cannot amplify**: factors are clamped to [0,1], anything out of range is recorded in `trace.gates_out_of_range`, and no malformed feed can raise a composite above what the votes justify.
- That a **gate with no evidence** is not labelled as though a record produced it, and that defaulted gates are surfaced in `trace.gates_defaulted`.
- That a **supplied provenance label survives the scorer** — a vote or gate declared `model-judgment` is not re-emitted as `record`. `G10` only checks that a label is in the allowed vocabulary; a label that is *valid but wrong* passes it, which is the same class as the defect this contribution found in the defaulted-gate path.
- That the **Apply and Consider boundaries sit where Ch.11 puts them** (0.30 and 0.20), found by sweeping a gate and observing where the recommendation actually changes — pinned to absolute composites, not read out of `CONFIG`.
- That **each vote channel contributes the weight Ch.11 pins to it** (sponsorship 0.35, fit 0.30), measured one channel at a time so that swapping two weights cannot hide inside an unchanged total.
- That the property suite **kills nineteen named regressions** — including the gate-as-vote bug.

## What it cannot verify

- **Whether the gate inputs are true.** A liveness factor of 0.0 zeroes the composite correctly whether or not the posting is actually dead. Producing a *correct* liveness factor is Ch.8's scanner. A wrong input flows through a perfectly-behaved gate and this harness will not notice.
- **Whether the weights are right.** `role_quality: 0.0` is marked `[VERIFY]` in the scorer — unpinned by Ch.11 and by the design doc. The harness proves the arithmetic is applied consistently, not that the numbers are the right numbers.
- **Whether an unchecked gate should open or close.** The harness proves the scorer stops *lying* about a defaulted gate's provenance. It deliberately does **not** assert that a missing liveness reading should force Skip — that changes real recommendations and is a maintainer's call. Today an unchecked posting still scores as though it were live; that is flagged, not fixed.
- **Whether the mutant library is complete.** A mutation score of 19/19 means nineteen regressions somebody thought of are covered. It is not evidence that the scorer is correct, and it must never be quoted as if it were.
- **Whether a failing property is a scorer bug or a harness bug.** The tool reports the failure and refuses to guess. That call is yours, and on the first run of this harness the answer was "scorer bug."

## Dependencies

- Node ≥ 18 (uses `node:` builtins, dynamic `import()`, `fs.mkdtempSync`). Verified on v26.4.0.
- `scripts/score/role-scorer.mjs` must export `scoreRole`, `applyProfile`, `CONFIG`, `SRC` (including `SRC.missing`) and must not run its CLI on import. Both are provided by the `main()` guard added in the same contribution.
- `data/examples/ch11-roles.json` for property G11.
- No network. No third-party packages. No private data.

## Commands

```bash
# full run: properties + mutation, human-readable
npm run score:gates

# gate 2 only — invariants against the shipped scorer
npm run score:gates -- --properties

# gate 3 only — does the suite actually catch regressions?
npm run score:gates -- --mutants

# write both artifacts (markdown for humans, JSON for agents)
npm run score:gates -- --audit reports/generated/gate-harness-$(date +%F).md

# machine-readable to stdout, for piping into a check
npm run score:gates -- --json

# does the PROSE still agree with the artifact? (fails on drift)
npm run score:gates:docs

# and does that check actually work? plant defects and require it to report every one
npm run score:gates:selftest
```

A mutant that does not parse is reported **STILLBORN** and fails the run. It is deliberately *not* counted as a kill: it was detected by the parser, not by the property suite, and crediting it would put an inflation path directly into the headline number of a tool whose whole argument is that the mutation score must be the honest figure.

Exit code is `0` **only** when every property passes, every mutant is killed, and every mutant applied. Any surviving mutant fails the run — a hole in the suite is treated as seriously as a broken scorer, because it is the thing that lets a broken scorer ship.

## What it produces

| Artifact | Path | For |
|---|---|---|
| Audit | `reports/generated/gate-harness-<date>.md` | Humans. Property table, mutant table, the gate-as-vote failure message, and an explicit limits section. |
| Agent log | `reports/generated/gate-harness-<date>.json` | Agents. Counted fields only — `properties_passed`, `mutants_killed`, `mutants_survived`, `mutants_not_applied`, `ok`. |

Nothing else is written. Mutants live in a `mkdtemp` directory removed in a `finally` block; the scorer on disk is never modified by a run.

## Failure modes

**F1 — Vacuous green (the failure this harness is built to prevent, which it can still suffer itself).**
Properties written against already-correct code pass on day one and prove nothing. This is not hypothetical here: on the first mutation run, mutant `M5` **survived**, because property G6 read `CONFIG.gate_zero` from the module under test — so when the mutant lowered the threshold, the property lowered with it. A test that re-derives its expectation from its subject cannot fail. **Detection:** the mutation score, which is why it is the headline number. **Response:** pin absolute expectations, never the subject's own constants.

**F2 — Anchor drift (drift).**
Mutants are textual edits keyed to exact source lines. Any refactor of `role-scorer.mjs` — even a rename or a reformat — can make an anchor match zero times. A harness that silently skipped unapplied mutants would report a *rising* mutation score as the scorer drifted away from it, which is worse than no harness. **Detection:** the run reports `ERROR` and a non-zero `mutants_not_applied`, and exits non-zero. **Response:** repair the anchor against current source; never adjust the denominator. This already happened once, when the G8 bugfix moved the line `M8` was keyed to.

**F3 — Contract violation: a fabricated or unsourced number.**
Every figure this tool prints is counted by the run that prints it. The contract failure would be quoting a mutation score in a recipe, card, PR, or report that no run produced — or leaving a count in prose after the mutant library changed — which previously happened in this very card's first draft, where a `9/9` was left behind, when adding `M10` made every `9/9` in the recipe and the card wrong within one commit. **Detection:** regenerate the audit and diff the counts against any number quoted in prose — **including the audit's own text**, which is where this failed. A reviewer previously found `renderAudit()` printing a hand-typed score in its limits section while the header of that same earlier run computed a different one. Counts in that function are now interpolated, and a comment at the site forbids re-typing one. **Response:** `npm run score:gates:docs` enforces this for counts — it regenerates the audit, re-runs `doctor`, performs the documented break, and fails if any count in the documents matches none of those live results without being marked as history. It checks `G`/`M` ids in both directions. It does **not** check non-numeric claims; its historical-marker test is a keyword match that a loose sentence can trip by accident; and it **cannot see one valid identifier written in place of another** — `G3` where the sentence means `G13` passes, because both exist. That is the one class the checker's own self-test plants and does not catch; closing it would require a tool that understands what each property does. Prose cites the audit, never the other way round. The recipe's own numbers (17 properties, 19 mutants) are the ones the committed audit reports.

**F4 — Scope creep into the subject.**
The harness must not become a reason to change the scorer's behaviour. The sanctioned edits to `role-scorer.mjs` in this contribution are exactly five: the `export` block, the `main()` guard, the G8 override bugfix, the G12 provenance fix that stops a defaulted gate being labelled `record`, and the G13 range clamp that stops a gate amplifying a composite. Only the first two are behaviour-neutral; the other three were demanded by a property and are described in `logs/RUN_LOG.md`. **Detection:** `npm run score -- data/examples/ch11-roles.json` still summarises `5 roles → Apply 2 · Consider 1 · Skip 2`; and `git diff` on the scorer shows nothing beyond those five. **Response:** if a property wants the scorer to behave differently, that is a design decision for a human and a RUN_LOG entry — not a quiet edit inside a testing contribution.

**F5 — Fixture contamination (privacy).**
The fixtures are fictional (`Fictional Corp`) or drawn from the public Ch.11 worked example. A future contributor "improving realism" by pasting a real posting, a real employer, or anything out of `data/ats/` breaks the data contract even if every test still passes. **Detection:** `git diff` on the harness and on `data/examples/`; `npm run doctor`. **Response:** revert. Realism is not a testing requirement here; every property is satisfiable with synthetic inputs.

## Maintenance note

If you change `role-scorer.mjs`, run `npm run score:gates` **before** committing. A failing property is a question, not a verdict: it means either you changed behaviour deliberately (update the property and say so in `logs/RUN_LOG.md`) or you changed it accidentally (the harness just did its job).
