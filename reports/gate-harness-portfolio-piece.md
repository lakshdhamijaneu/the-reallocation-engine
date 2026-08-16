# Testing the thing that decides: a mutation harness for a job-search scoring engine

**Laksh Dhamija** · backend/platform engineer · [PR #49](https://github.com/nikbearbrown/the-reallocation-engine/pull/49)

---

## The problem

An international student on an F-1 visa has a hard deadline — a fixed number of unemployment days after graduation before status lapses — and a search that is worse than most people's, because most US employers will not sponsor an H-1B and almost none of them say so on the job posting (the engine exists to *measure* that rate from DOL and USCIS records rather than assert it; I have no sourced figure for it and am not going to invent one). Every application sent to a non-sponsor is time subtracted from a countdown.

The Reallocation Engine attacks that asymmetry: it pulls sponsorship history, checks whether a posting is still live, models the visa timeline, and produces one recommendation per role — **Apply, Consider, or Skip**. The point is not to find more jobs. It is to *skip* faster, and it targets a skip rate above 50%, because time not spent on a dead lead is the product.

Everything funnels through one function: the Bayesian Role Scorer.

```
Composite = ( Σ vote·weight ) × liveness × timeline
```

Sponsorship and fit are **votes** — graduated, tradeable. Liveness and timeline are **gates** — multipliers. That distinction is the entire safety property. A ghost posting has `liveness = 0`, and zero times anything is zero, so no amount of perfect sponsorship can recommend a job that does not exist.

**Nothing tested it.** I checked before I wrote anything — and I checked it wrong the first time, which is worth saying because a reviewer caught it:

```bash
$ find . -path ./node_modules -prune -o \
    \( -name "*.test.*" -o -name "*.spec.*" -o -name test -type d \) -print
$    # no output
```

That command returns empty, and I read it as "the repository has no tests." It doesn't. Those are JavaScript-shaped patterns, and they structurally cannot match Python's `tests/` directory or `test_*.py` naming. The repository carries **45 Python test functions** under `data/80-days-to-stay/ats-scripts/tests/`, covering ATS helper scripts.

The accurate statement is narrower and still sufficient: **zero test files under `scripts/`, no JavaScript test file anywhere, and nothing at all covering the decision core.**

A single character — `*` becoming `+` — turns a gate into a vote, and nothing in the output looks different. The recommendations stay confident, well-formatted, and wrong.

## What I built

`scripts/score/gate-harness.mjs` — a gate-behaviour harness, in two halves.

**Half one: properties.** Seventeen invariants asserted against the shipped scorer. A gate can dampen or zero a composite but never amplify one — factors are clamped to [0,1] and anything out of range is recorded rather than silently normalised (G13). A closed gate zeroes the composite across all 27 combinations of the three vote channels. Halving a gate halves the composite. An undocumented override is ignored *and* flagged. Every emitted term carries a source label. The book's worked example reproduces, ghost posting included.

**Half two: mutants — and this is the part that matters.** The scorer was already correct, so properties written against it pass on day one and prove nothing about whether they would notice the bug *coming back*. So the harness generates nineteen deliberately-broken copies of the scorer, each carrying one real regression, and checks that the properties kill each one.

```
role-scorer.mjs ──┬─► [properties] ─────────────────► 17/17 pass
                  │
                  └─► [mutate ×19] ─► [properties] ─► 19/19 killed
                        │
                        ├─ M1  gates become addends      (the named build failure)
                        ├─ M3  gates clamped, can't zero
                        ├─ M5  gate threshold → 0
                        ├─ M8  undocumented override applied
                        ├─ M10 defaulted gate labelled "record"
                        └─ M11 gate factor unclamped, can amplify
```

Mutants are text substitutions applied to a copy in a temp directory. An anchor that fails to match is reported as `ERROR` and **fails the run** — never skipped, because a silently-skipped mutant would make the score go *up* as the scorer drifted away from the harness.

The headline number is the **mutation score**, not a pass badge. A badge lets a suite that tests nothing look identical to a suite that tests everything.

## The measurable improvement

**The harness found two live defects in the shipped decision core — on its first run, and on a deliberate attempt to break it.**

*A third change is in the diff and I am deliberately not counting it as a defect.* Gate factors were used unclamped, so a malformed feed sending `liveness: 5` produced a composite of 2.775 and an Apply. Ch.11 gives a gate no power to amplify, so the clamp is a real behaviour change and `G13`/`M11` hold it — but it needs a malformed feed to trigger, and I went looking for it only after the first two. "Three defects found" is the better headline and the weaker claim.

**Defect 1 — an override that said "ignored" and wasn't.** A human can override the scorer, but only with a documented reason; an undocumented one is supposed to be rejected. The recommendation was selected with `overridden && overridden.reason`. A whitespace-only reason (`"   "`) is falsy under `.trim()` — so it correctly received the "ignored" warning — but the raw string is truthy on its own, so the override was then **applied**. The audit record said ignored. The decision said Apply. That is the exact failure mode an audit trail exists to prevent: the trail and the behaviour disagreeing, silently.

**Defect 2 — absence of evidence, printed as evidence.** I went looking for an input where the scorer does something dangerous and every property still passes. Found one: a role with no `liveness` field at all. What follows is the state at that time, before the fix, and it no longer reproduces:

```
composite      = 0.4995
recommendation = Apply
reason         = composite 0.499 ≥ 0.3, gates healthy
gate trace     = [{"factor":"liveness","multiplier":1,"source":"record"}]
```

A posting whose liveness had **never been checked** was recommended Apply, with the reason "gates healthy", and an audit line claiming a *record* produced that `1`. No record produced it — it is the scorer's default. Every property that existed at that point passed while this was true. Today the same input reports `source: "missing"`, flags the gate in `trace.gates_defaulted`, and the reason reads *liveness was never checked — treated as open by default, not verified*.

I fixed the label, not the default — and, it turned out, only half the label. A defaulted gate now carries `source: "missing"` and appears in `trace.gates_defaulted`. That fix shipped, and it was incomplete for four drafts: the machine-readable trace told the truth while the human-readable `reason` string still read "gates healthy" about the same unchecked gate. An independent reviewer found it by re-running my own transcript and noticing that the output I had described as no-longer-reproducing still reproduced. Both fields now say the same thing, and a property pins the sentence, not just the trace. Changing the default from open to closed would flip real Apply/Skip decisions on any pipeline where the scanner hasn't run — that is a maintainer's design call, not a testing contribution's, and I raised it as the open question on the PR rather than deciding it for them.

| | Before | After |
|---|---|---|
| Test files under `scripts/` | 0 | 1 harness, 17 properties |
| Tests covering the decision core | 0 | 17 properties + 19 mutants |
| Regressions provably detected | — | 19/19 |
| Live defects in the decision core | 2, undetected | 2, fixed and pinned by a property + mutant each |
| Behaviour change for documented overrides | — | none (`5 roles → Apply 2 · Consider 1 · Skip 2`, identical) |

## Verified vs inferred

The engine's governing rule is that a number must be a record, a script output, or a labelled judgment — never an unsourced fact. Applied to my own component:

- **Script output:** every count in the audit, the recipe and this page — property totals, mutation score, `killed_by` lists — is read out of the generated JSON, and `npm run score:gates:docs` fails the build if any of them drifts from a live run.
- **Record:** the Ch.11 worked-example fixture; the weights the chapter pins.
- **Your-input (synthetic):** the fictional roles the harness builds for itself.
- **`[VERIFY]` — known-unpinned:** `role_quality: 0.0`, which means one of the engine's three weighted vote channels currently contributes nothing to any recommendation. I did not change it; I documented that the harness asserts the arithmetic is *consistent*, not that it is *right*.
- **Human judgment, labelled:** whether a failing property is a scorer bug or a harness bug. The tool prints the failure and exits non-zero. It does not guess, and both times it fired I recorded who decided and why.

I enforce this on myself mechanically, and I did not enforce it well enough. Adding the tenth mutant previously made every count in my recipe and card wrong inside a single commit — a failure mode I had *written down* two hours earlier. I corrected the prose and declared the problem solved. It wasn't: a blind reviewer previously found that same `9/9` still being printed by **the harness itself**, from a hand-typed string in its own limits section, while it computed `10/10` four lines above. The count is now interpolated from the report object, and the lesson is the uncomfortable one — I checked the documents I had written and not the tool that writes documents.

## Failure modes

- **Vacuous green.** Tests that pass because they re-derive their expectation from the code they test. Not hypothetical: on the first mutation run, mutant M5 **survived** — my property read `CONFIG.gate_zero` from the module under test, so when the mutant lowered the threshold, the property lowered with it. The mutation score is what caught my own bad test. It now pins absolute values.
- **Anchor drift.** Mutants key to exact source lines; a refactor breaks them. Detected as `ERROR`, fails the run, never silently reduces the denominator. This fired for real when my own bugfix moved the line M8 was keyed to.
- **Contract violation.** A count quoted in prose that no run produced.
- **Scope creep.** A testing contribution must not become a licence to change what it tests. Sanctioned scorer edits: exactly five, each named in the PR.

## The one limitation it cannot verify

**Whether the gate inputs are true.**

The harness proves a liveness factor of `0` zeroes the composite. It has no idea whether a given posting is actually dead. That is a different component — the ATS scanner — and a wrong liveness reading flows through a perfectly-behaved gate without tripping a single property.

So `19/19` means: nineteen regressions somebody thought of are covered. It is not evidence the scorer is correct, and it must never be quoted as if it were. Worth stating plainly, because it is the honest reading: **every defect found in this work was found by writing a new probe. The existing suite never went red on its own.** A green board is a statement about the imagination of whoever wrote the tests.

## Demo

```bash
git clone https://github.com/lakshdhamijaneu/the-reallocation-engine
cd the-reallocation-engine && git checkout contrib/lakshdhamija-gate-harness
npm run score:gates
```

No network, no third-party packages, no private data — Node standard library only, fixtures fictional or from the public worked example. Runs in about a second.

```
  → 17/17 passed
  → mutation score 19/19, none survived
✓ gate behaviour holds, and the suite detects every injected regression
```

To watch it fail on purpose, open `scripts/score/role-scorer.mjs` and change `voteSum * gateProduct` to `voteSum + gateProduct`. Under that deliberate break the run drops to `8/17 passed`, and under the same deliberate break the mutation score drops to `16/19` with three `ERROR`s, because three mutant anchors stop matching the edited source — the drift-detection path doing its job. The first property reports:

```
votes(s=0,f=0.5,q=0) with liveness 0 gave composite 0.15, expected 0
```

A dead posting — liveness 0 — and a composite of 0.15 anyway. That is the recommendation this contribution exists to keep out of somebody's countdown.

**Pull request:** [nikbearbrown/the-reallocation-engine#49](https://github.com/nikbearbrown/the-reallocation-engine/pull/49)
