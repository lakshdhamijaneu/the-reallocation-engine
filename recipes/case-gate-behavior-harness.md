---
status: RUNNABLE-SAMPLE
todos_open: 0
last_gate: "sample-run, 2026-08-16, logs/RUN_LOG.md#2026-08-16--gate-behaviour-harness-first-tests-in-the-repo-two-live-scorer-defects-found (artifacts: reports/generated/gate-harness-2026-08-16.md, reports/generated/gate-harness-2026-08-16.json)"
attestation: "reports/gate-harness-honest-run-2026-08-16.md, signed 2026-08-16 (human: Laksh Dhamija)"
recipe_version: 0.1.0
---

# Gate-Behaviour Harness for the Bayesian Role Scorer (Ch.11 / Ch.16)

## Executive Summary

The Bayesian Role Scorer is the engine's decision core: it turns upstream evidence into Apply / Consider / Skip. Chapter 11's central claim about it is **structural, not numeric** — liveness and timeline are *gates*, multipliers, so a ghost posting or an impossible start date zeroes the composite no matter how strong the votes. Chapter 16 states the standard plainly: *if a gate has no failure path, it is not a gate, it is decoration.*

Before this recipe, nothing in the repository checked that the gates still behaved like gates. This recipe runs `npm run score:gates`, which does two things:

1. **Properties** — 17 invariants asserted against the shipped scorer.
2. **Mutants** — 19 deliberately broken copies of the scorer, each carrying one real regression (starting with the gate-as-vote bug the book names). A property suite that does not *kill* every mutant is decoration by the same standard it enforces.

The mutation score is the honest output: it measures whether the tests would notice the bug coming back, which passing tests on correct code cannot tell you.

Agents use this recipe to run the harness and stage the audit. Humans read the audit to decide whether a survivor or a failed property is a scorer bug or a harness bug — a distinction the tool states but cannot make.

## Required Reads

Read in this order, before running anything.

| Order | Read | Why |
|---|---|---|
| 1 | `recipes/_shared.md` | The verified-data rules and the six shared phase gates this recipe inherits. |
| 2 | `scripts/score/gate-harness.card.md` | The human card: what the harness can and cannot verify, and its five failure modes. |
| 3 | `scripts/score/role-scorer.mjs` header comment | The subject under test. The `Composite = (Σ vote·weight) × liveness × timeline` line is the property being defended. |
| 4 | `reports/generated/gate-harness-<date>.md` | The most recent audit, if one exists. Read the audit before proposing new work (`_shared.md` rule 4). |

## Proposed additions

Deliberately not built, and why each is a decision rather than an omission:

- **[TODO] Force Skip when a gate has no reading at all.** The harness makes the provenance honest — the trace says `missing`, the reason says the gate was never checked — but an unchecked posting still scores as though it were live. Closing a defaulted gate flips real Apply/Skip decisions on any pipeline where the Ch.8 scanner has not run. That is a maintainer's call, and it is the open question on the pull request.
- **[TODO] Give `role_quality` a weight.** It ships at `0.0` and is marked `[VERIFY]` in the scorer, which means one of three evidence channels contributes nothing to any recommendation. `G16` pins the shipped value so the placeholder cannot drift silently; it does not claim the value is right. Fixing it needs a number from Ch.9 that nobody has produced.
- **[TODO] Validate the gate *inputs*.** Every property here is about arithmetic downstream of a liveness reading. Whether the reading is true belongs to the scanner, and a wrong reading flows through a perfectly-behaved gate without tripping anything in this file.
- **[TODO] Semantic checks in the documentation checker.** It verifies counts, identifiers, kill attributions and re-executable transcripts. A prose sentence that makes a false claim carrying no number — "the harness refuses to run on a dirty tree" — passes. Catching that needs a tool that understands behaviour, not a tool that counts.

## Source Inventory

| Source Node | Node Type | Source URL or Path | Human Check |
|---|---|---|---|
| Scorer under test | script | `scripts/score/role-scorer.mjs` | This is the artifact being defended. If it changes, the mutant anchors may go stale — see failure mode F2 on the card. |
| Harness | script | `scripts/score/gate-harness.mjs` (`npm run score:gates`) | Read the property list once; it bounds what the harness can see. |
| Worked-example fixture | JSON file | `data/examples/ch11-roles.json` | Fictional companies from the Ch.11 worked example. Public, no PII. Confirm the `ghost-posting` role is present — property G11 depends on it. |
| Synthetic fixtures | in-script | `scripts/score/gate-harness.mjs` (`role()`, `VOTE_GRID`) | Generated in the harness, not read from disk. No employer data of any kind. |

## Inputs

| Input | Type | Source | Required? |
|---|---|---|---|
| *(none)* | — | The harness is self-contained: it imports the scorer and builds its own fixtures. | — |
| `--properties` | flag | operator | No — restricts the run to the property suite. |
| `--mutants` | flag | operator | No — restricts the run to the mutation suite. |
| `--audit <path>` | output path | operator | Yes for any logged run. |
| `--json` | flag | operator | No — machine-readable report to stdout. |

## Phase Gates

Each gate has a failure path. A gate without one is decoration.

1. **Subject gate.** `scripts/score/role-scorer.mjs` exists and imports without executing its CLI. Test: `node -e "import('./scripts/score/role-scorer.mjs').then(m=>process.exit(m.scoreRole?0:1))"`. **Failure path:** the harness cannot run; fix the module guard before anything else. Do not proceed by copying `scoreRole` into the harness — a test that reimplements its subject only proves the copy agrees with itself.
2. **Property gate.** All properties pass against the shipped scorer. Test: `npm run score:gates -- --properties` exits `0`. **Failure path:** a failing property is either a live scorer bug or a wrong property. **A human decides which** — the harness cannot. Log the decision either way. (On the first run of this harness, the failure was a real scorer bug; see the Provenance section.)
3. **Mutation gate (the core stop).** Every mutant is killed. Test: `npm run score:gates -- --mutants` exits `0` and the audit reports `mutants_survived: 0`. **Failure path:** a surviving mutant is a hole in the property suite — add or tighten a property. Do **not** delete the mutant to make the number go up; a mutant deleted to raise a mutation score is the exact fabrication this engine exists to prevent.
4. **Anchor gate.** Every mutant applied. Test: audit reports `mutants_not_applied: 0`. **Failure path:** an anchor matched 0 or ≥2 times, meaning the scorer changed underneath the harness. The mutant is reported as `ERROR`, never skipped silently — a silently-skipped mutant would inflate the score. Repair the anchor against the current source.
5. **Conformance gate.** Test: `npm run verify && npm run doctor` both exit `0`. **Failure path:** do not open a PR; the engine holds every run to this bar.
6. **Logging gate.** The audit exists and a `logs/RUN_LOG.md` entry records the run. **Failure path:** the run did not happen, as far as the repository is concerned.

## Primary Stored Tools

Prefer these over ad hoc code (`_shared.md` rule 2).

```bash
npm run score:gates                                       # properties + mutants
npm run score:gates -- --properties                       # gate 2 only
npm run score:gates -- --mutants                          # gate 3 only
npm run score:gates -- --audit reports/generated/gate-harness-$(date +%F).md
npm run score:gates -- --json                             # machine-readable
npm run score:gates:docs                                  # prose counts vs the audit JSON
npm run score                                             # the subject under test (unchanged CLI)
npm run verify && npm run doctor                          # gate 5
```

No stored script existed for gate-behaviour testing before this contribution; `scripts/score/gate-harness.mjs` is that script. Before it the repository had **zero tests under `scripts/`** — nothing covers the decision core, and no JavaScript test file of any kind exists in the repository. (The repo does carry **45 Python test functions** under `data/80-days-to-stay/ats-scripts/tests/`, covering the ATS helper scripts. None of them touches `scripts/score/`.)

## Workflow

1. Read the four items under **Required Reads**.
2. Confirm gate 1: `node -e "import('./scripts/score/role-scorer.mjs').then(m=>process.exit(m.scoreRole?0:1))"; echo $?` → `0`.
3. Run the property suite alone: `npm run score:gates -- --properties`. Read every line, not just the exit code.
4. If any property fails, **stop** and apply Stop Condition S1. Do not continue to the mutation run — a failing property means the suite's own baseline is unsound, and mutation results measured against an already-broken scorer are meaningless (this happened on the first run: one failing property masked every mutant in the library by killing all of them for the wrong reason).
5. Run the full harness with an audit path:
   ```bash
   npm run score:gates -- --audit reports/generated/gate-harness-$(date +%F).md
   ```
6. Read the audit's mutant table. For each `SURVIVED`, apply Stop Condition S2. For each `ERROR`, apply S3.
7. Confirm the subject's own CLI is unaffected: `npm run score -- data/examples/ch11-roles.json --out-dir /tmp/rs` and check the summary line still reads `5 roles`.
8. Run gate 5: `npm run verify && npm run doctor`.
9. Write the `logs/RUN_LOG.md` entry using the template below.

## Output Contract

| Artifact | Path | Contents |
|---|---|---|
| Human audit | `reports/generated/gate-harness-<date>.md` | Property table, mutant table, the first failure message from the gate-as-vote mutant, and an explicit "what this harness cannot verify" section. |
| Agent log | `reports/generated/gate-harness-<date>.json` | `properties[]`, `mutants[]`, `properties_passed`, `mutants_killed`, `mutants_survived`, `mutants_not_applied`, `ok`. Every field counted by the run. |
| Exit code | — | `0` only when every property passes **and** every mutant is killed **and** every mutant applied. |

The harness writes nothing else. It does not modify the scorer, and mutants are written to a `mkdtemp` directory that is removed in a `finally` block.

## Verification Checks

| Check | Command | Expected |
|---|---|---|
| Properties pass | `npm run score:gates -- --properties` | exit `0`, `17/17 passed` |
| Mutants killed | `npm run score:gates -- --mutants` | exit `0`, `mutation score 19/19, none survived` (includes `M11`, which unclamps gate factors so a malformed feed could amplify a composite; killed by `G13`) |
| Audit parses | `python3 -m json.tool reports/generated/gate-harness-<date>.json` | parses |
| Counts agree | audit `properties_passed` == `properties_total`; `mutants_killed` == `mutants_total` | true |
| Subject CLI unaffected | `npm run score -- data/examples/ch11-roles.json --out-dir /tmp/rs` | `✓ scored 5 roles` |
| No temp files leaked | `ls "$(node -p 'require("os").tmpdir()')"/gate-harness-*` | no such directory |
| Prose matches artifact | `npm run score:gates:docs` | exit `0` — every quoted count matches the generated JSON |
| Conformance | `npm run verify && npm run doctor` | both exit `0` |

## Logging Rules

Update `logs/RUN_LOG.md` on every run that writes an audit, and on every run where a property fails or a mutant survives — including runs you then fix, because the failure is the finding.

```markdown
## YYYY-MM-DD — gate-behaviour harness run

- **Recipe:** case-gate-behavior-harness
- **Inputs:** `npm run score:gates -- --audit reports/generated/gate-harness-YYYY-MM-DD.md`
- **Outputs:** reports/generated/gate-harness-YYYY-MM-DD.{md,json}
- **Result:** properties N/N · mutation score K/M · survivors S
- **Open issues:** any surviving mutant, failed property, or stale anchor — and whether it was judged a scorer bug or a harness bug, by whom
```

Do not log private paths, employer names beyond the fictional fixtures, or anything from `data/ats/`.

## Stop Conditions

- **S1 — a property fails against the shipped scorer.** Stop. This is either a live bug in the decision core or a wrong property, and **a human decides which**. Do not weaken the property to make the run green; that converts a finding into a silence. Log the decision.
- **S2 — a mutant survives.** Stop. The property suite does not detect a regression it claims to cover. Add or tighten a property until the mutant dies. Removing the mutant is prohibited.
- **S3 — a mutant fails to apply (`ERROR`).** Stop. The scorer changed and the anchor is stale. Repair the anchor. Never let a run report a mutation score computed over fewer mutants than the library declares.
- **S4 — the scorer's own CLI output changes.** Stop. This harness must not alter the artifact it tests; the only sanctioned scorer edits are the `export` block, the `main()` guard, and any fix a property demanded (which must be described in the RUN_LOG).
- **S5 — `npm run verify` or `npm run doctor` fails.** Stop; no PR.
- **S6 — anything real appears in a fixture.** Stop. Fixtures are fictional or from `data/examples/`. A real employer name or a real posting in this harness is a contract violation regardless of whether the tests pass.

## What This Recipe Can and Cannot Verify

**Can verify.** That a gate can only dampen or zero a composite and never amplify one (factors clamped to [0,1], out-of-range inputs recorded rather than silently normalised); that the gate arithmetic in `scoreRole` is multiplicative; that a closed gate forces Skip across all 27 vote combinations tested; that the profile-conditional weighting fires; that an undocumented override is ignored *and* flagged; that every emitted term carries a source label; that the Ch.11 worked example reproduces; and that a gate with no evidence behind it is not labelled as record-sourced; and that the property suite detects nineteen named regressions.

**Cannot verify.** Whether the gate *inputs* are true — a liveness factor of 0.0 zeroes the composite correctly whether or not the posting is actually dead; that is Ch.8's scanner, and a wrong input flows through a perfectly-behaved gate. Whether the weights are *right* — `role_quality: 0.0` is marked `[VERIFY]` in the scorer and remains an open authorial decision; the harness asserts consistency, not correctness. And whether the mutant library is *complete* — 19/19 is measured against nineteen regressions somebody thought of, and must not be read as "the scorer is correct."

## Provenance

- Contribution author: Laksh Dhamija, 2026-08-16.
- Chapters satisfied: Ch.11 (Bayesian Role Scorer, gates as multipliers, override discipline), Ch.16 (the build and the honest run; gates need failure paths).
- On its first run the harness failed property G8 against the shipped scorer. That was a real defect, not a harness bug: an override whose `reason` was whitespace-only received the "ignored" warning and was then applied anyway, because the emitted recommendation was selected with `overridden && overridden.reason` — a whitespace string is falsy under `.trim()` but truthy on its own. The record said ignored; the decision said Apply. Fixed in the same contribution; `M8` now re-injects exactly that defect so the suite cannot lose the ability to catch it.
- A deliberate break attempt then found a second defect the properties had not covered: a role with **no `liveness` field at all** scored `Apply 0.4995` with the reason `gates healthy`, and its audit trace read `liveness 1 [record]` — but no record produced that 1; it is the scorer's default. Absence of evidence was printing as evidence. The **defaulting behaviour is deliberately left unchanged** (whether an unchecked gate should open or close is a maintainer's design decision, not a testing contribution's); the *label* is now `missing`, the defaulted gates are surfaced in `trace.gates_defaulted`, and property `G12` plus mutant `M10` keep it that way.
- The first mutation run showed `M5` **surviving**: property G6 read `CONFIG.gate_zero` from the module under test, so when the mutant lowered the threshold the property moved with the bug. G6 now pins absolute liveness probes (0.02 near-dead, 0.9 healthy). A test that re-derives its expectation from the code it is testing cannot fail.

## Snickerdoodle

The harness is small, boring, and refuses to grade itself. It reports a mutation score rather than a pass/fail badge because a badge would let a suite that tests nothing look identical to a suite that tests everything. The one number worth trusting here is the count of regressions it *failed* to catch — and it prints that number even when the answer is embarrassing, which on the first two runs it was.
