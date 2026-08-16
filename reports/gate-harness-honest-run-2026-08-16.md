# Gate-behaviour harness — verified-data attestation and honest run

**Contribution:** `scripts/score/gate-harness.mjs` (+ `recipes/case-gate-behavior-harness.md`, `scripts/score/gate-harness.card.md`)
**Subject:** `scripts/score/role-scorer.mjs` — the Bayesian Role Scorer (Ch.11)
**Run date:** 2026-08-16 · **Operator:** Laksh Dhamija · **Mode:** sample (fictional + `data/examples/` fixtures only)
**Chapters:** Ch.11 (gates as multipliers, override discipline) · Ch.16 (the build and the honest run)

---

## 1. Verified-vs-inferred boundary

Every value this contribution emits, labelled. The engine's rule is that a number is a record, a script output, or a judgment — and it must say which.

| Emitted field | Where it appears | Classification | Traces to |
|---|---|---|---|
| `properties_total`, `properties_passed` | audit `.md`/`.json`, stdout | **script-output** | counted by `runProperties()` over the `PROPERTIES` array in this run |
| `mutants_total`, `mutants_killed`, `mutants_survived`, `mutants_not_applied` | audit, stdout | **script-output** | counted by `runMutants()`; `killed` is `killers.length > 0` on the same run |
| `killed_by` (per mutant) | audit table | **script-output** | the IDs of the properties that actually failed against that mutant |
| `first_failure` (per mutant) | audit | **script-output** | the failing property's own message string |
| property `pass` / `failure` | audit table | **script-output** | return value of each property's `run(mod)` |
| `ok` (exit condition) | exit code | **script-output** | `propsPassed === total && survived === 0 && notApplied === 0` |
| `subject` path | audit header | **script-output** | `path.relative` of the resolved module path |
| `generated` timestamp | audit header | **script-output** | `new Date().toISOString()` at run time |
| Fixture role values (`sponsorship.p 0.9`, `fit.p 0.8`, gate factors) | harness fixtures | **your-input** (synthetic) | authored in `gate-harness.mjs`; fictional, no employer |
| `ch11-roles.json` role values | property G11 | **record** (of the book's worked example) | `data/examples/ch11-roles.json`, tracked in-repo, fictional companies |
| `CONFIG.weights`, `apply_threshold`, `gate_zero` | read by properties | **record** (Ch.11) / **[VERIFY]** | `role-scorer.mjs` CONFIG, which marks `role_quality` and `consider_floor` as unpinned |
| "zero tests under `scripts/`; 45 Python test functions elsewhere" | recipe, card, PR, portfolio | **script-output** | `git ls-tree -r upstream/main --name-only` + `grep -cE "^\s*def test_"` per file: 22 + 4 + 19 = 45, all under `data/80-days-to-stay/ats-scripts/tests/`; 0 under `scripts/`; 0 files matching `*.{test,spec}.{js,mjs,ts,tsx}`. **An earlier draft of this table classified "the repo shipped zero test files" as script-output. That was false** — the command behind it used JS-only patterns and could not see Python tests. Corrected after a blind review; see §6. |
| "the gate-as-vote bug is the named build failure" | recipe, card | **external-source** | the assignment brief and Ch.11/Ch.16 |
| Whether a failed property is a scorer bug or a harness bug | — | **model-inference / human judgment** | **not emitted as a fact.** The tool prints the failure and stops; §4 records who decided and why |
| Whether an unchecked gate *should* open or close | — | **missing** | no record in this repo settles it; deliberately left to a maintainer |
| `gates_out_of_range` (G13 contract check) | audit, scorer trace | **script-output** | emitted when a supplied gate factor falls outside [0,1]; Ch.11 gives a gate no amplifying power, so the factor is clamped and the original recorded rather than silently normalised |

**What is enforced, precisely.** `npm run score:gates:docs` regenerates the audit, re-runs `npm run doctor`, and performs the documented break — then requires every count in the recipe, card, portfolio, RUN_LOG, package README and this report to match one of those live results, or else to sit in a sentence explicitly marked as history. There is no list of permitted values to add a stale number to.

**What it does not cover, stated because the previous version of this paragraph overclaimed twice.** It checks counts, `G`/`M` identifiers, and the diff's file count. It does not check prose claims that carry no number, it does not verify that a described behaviour matches the code, and its historical-marker test is a keyword match that a carelessly-worded sentence can satisfy by accident — one did, and I found it only by injecting a defect and watching the check pass. The first version of this checker was worse than useless: it carried a hand-written allowlist containing, by name, the exact stale values a reviewer had just flagged, so the class could never be caught again. Four of five known defects walked straight through it. That allowlist is gone.

**The current version is tested by twenty-six planted defects, of which twenty-five are caught** — recorded to `reports/generated/doc-checker-selftest.json`, keyed to a hash of the suite so that adding an injection makes the recorded score stale rather than quietly wrong. Run it with `npm run score:gates:selftest`.

Three rules govern the suite, each of them a lesson from getting it wrong first:

- **A crash is a miss, not a catch.** An early version previously scored the checker as catching every injection while it was in fact throwing `ReferenceError` on every run. Non-zero exit is not detection; the suite now requires the checker to *report the specific problem*.
- **A dirty baseline aborts the run.** If the checker already fails on the untouched tree, every injection "fails" for free. That happened, and it inflated a score by two. The suite now probes the clean tree first and refuses to run if it is red.
- **An unmatched anchor is an ERROR.** An injection whose anchor has drifted does not run, and a suite that counts it as a pass silently shrinks while its score stays flat — the same failure the mutation harness names as F2. It happened here too, when a file count changed and one anchor stopped matching.

Each injection targets a **distinct rule**. A previous version ran six injections through the same ratio check and reported them as six results, and two of its labels named classes it did not actually plant; both are corrected.

| Attack | Result |
|---|---|
| Stale file count in a paragraph containing a marker word | caught |
| Inverted ratio presented as a score, which the date heuristic used to excuse | caught |
| Adjective inserted between the number and the noun it counts | caught |
| Lowercased identifier that does not exist | caught |
| Stale count planted in each package document in turn | caught |
| Count written with spaces around the slash | caught |
| Markdown emphasis splitting a ratio so the slash regex cannot see it | caught |
| Unicode fraction slash instead of ASCII | caught |
| Count expressed as a percentage | caught |
| Noun outside the original whitelist | caught |
| Word-form count below the old floor, and above the old ceiling | caught |
| Digit-form count where only word forms were checked | caught |
| Python-test baseline moved off its live count | caught |
| Doctor recipe count moved off its live value | caught |
| Break-state value quoted as if it were the headline | caught |
| Tampered generated audit, markdown and JSON | caught |
| Fabricated `killed_by` attribution using identifiers that all exist | caught |
| Line deleted from a pasted `git` transcript, count left untouched | caught |
| Fabricated machine output inside an unmarked fence | caught |
| Stale count in the repository README, previously unscanned | caught |
| Stale ratio excused by the ordinary word "before" | caught |
| **One valid identifier written where another was meant (`G3` for `G13`)** | **not caught** |

The last one is not fixable by this design and is kept in the suite anyway, failing, because a suite that only plants defects it can detect is a suite reporting its own imagination. Both identifiers exist, so an existence check passes by construction; catching it needs a tool that knows what each property *does*.

The rows above marked as holes were live gaps, not confirmations. The file-count check read the whole line where the slash check correctly read the sentence, so the only file-count claim in the package sat in a paragraph containing "previously" and was exempt. Inverted ratios were skipped wholesale as dates. Counts written in digits rather than words went unchecked. The Python-test baseline was a number nobody re-measured. Markdown emphasis and Unicode slashes made a ratio invisible to the regex that was supposed to read it. And the amnesty for the documented break state was triggered by the word "mutation", which appears in every sentence quoting a mutation score — so the headline could have been falsified to the break-state value anywhere in the corpus. The checker built to catch drift had drifted.

One more surfaced without any injection at all. The checker flagged a sentence in the RUN_LOG as an unmarked stale number when the qualifying phrase was sitting one line above it: Markdown hard-wraps a paragraph, and the scanner read one physical line at a time, so a wrapped sentence arrived as two half-sentences and neither carried the other's context. That is clause-bleed's mirror image — not too much scope, too little — and it means every context test in this checker had been running on fragments. Paragraphs are now joined into logical sentences before scanning, with the reported line number still pointing at the line the sentence begins on.

## 2. Ethics gate

**(a) Privacy — PASS.** The evidence below is the **full change set against `upstream/main`**, not a mid-work `git status`. An earlier version of this section pasted an 8-path pre-commit snapshot and drew a present-tense conclusion from it; the conclusion was true but the evidence shown did not cover the whole diff — the stale-transcript failure this contribution exists to close, surviving because it contained no count for the checker to see.

```
$ git diff upstream/main...HEAD --name-only
data/examples/role-scores.json
data/examples/role-scores.md
logs/RUN_LOG.md
package.json
recipes/case-gate-behavior-harness.md
reports/gate-harness-honest-run-2026-08-16.md
reports/gate-harness-portfolio-piece.md
reports/generated/doc-checker-selftest.json
reports/generated/gate-harness-2026-08-16.json
reports/generated/gate-harness-2026-08-16.md
scripts/score/check-doc-counts.injections.mjs
scripts/score/check-doc-counts.mjs
scripts/score/gate-harness.card.md
scripts/score/gate-harness.mjs
scripts/score/role-scorer.mjs

$ git diff upstream/main...HEAD --name-only | grep -cE "^(data/ats/|private/)"
0

$ grep -rilE "@(gmail|northeastern|yahoo|outlook)\." $(git diff upstream/main...HEAD --name-only) | wc -l
0
```

15 files, every one belonging to this contribution. No `data/ats/` path, no `private/` path, no email address, no generated user-specific artifact. The harness reads exactly two things from disk — the source of the scorer it is testing and `data/examples/ch11-roles.json` — and `check-doc-counts.mjs` additionally patches and restores `role-scorer.mjs`, verifying the restore byte-for-byte before exiting. Neither has network access or a third-party dependency.

**(b) Honesty — PASS.** The harness emits only values it counted during the run it is reporting. It has no field that could misrepresent status: it reports a mutation score rather than a pass badge precisely because a badge lets a suite that tests nothing look identical to a suite that tests everything. Where it cannot decide something — scorer bug vs harness bug — it prints the failure and exits non-zero rather than guessing.

```
$ npm run doctor
...
SUMMARY
  environment: ✓ runnable
  recipes: 43/43 carry lifecycle frontmatter — all tracked
  next: continue
```

## 3. Plausibility audit (before trusting the output)

Sanity checks run *before* reading the harness result as meaningful:

| Check | Expectation from Ch.11 | Observed |
|---|---|---|
| Does a ~0 sponsorship collapse the composite? | yes, under a profile that needs sponsorship | `household-nonsponsor` → Skip; sponsorship contributes `0 × 0.35` |
| Does a ghost posting get **gated**, not merely down-weighted? | yes — composite exactly 0, reason names the gate | `ghost-posting` → composite `0`, `gated: liveness ≈ 0.000` |
| Does the scorer's own CLI still behave? | unchanged by this contribution | `✓ scored 5 roles → Apply 2 · Consider 1 · Skip 2 (skip 40%)` — identical before and after |
| Is the suite's baseline sound before mutation results mean anything? | all properties pass on the shipped scorer | **NO on the first run** — see §4.1 |

The fourth row is why the plausibility audit exists. The first run reported `mutation score 9/9, none survived`, which looks like a perfect result and was worthless: a property was failing against the real scorer, and that same property then "killed" every mutant for a reason that had nothing to do with the mutation.

## 4. The honest run

### 4.1 First run — the harness failed against the shipped scorer

*Both counts have since grown; the transcript below is the state at that time — nine mutants, eleven properties, recorded before the G8 fix.*

```
$ node scripts/score/gate-harness.mjs
  FAIL  G8  an override without a documented reason is ignored and flagged
         ↳ a reasonless override was applied
  → 10/11 passed
  → mutation score 9/9, none survived
✗ FAILED — see the lines above
```

**Judged a scorer bug, not a harness bug** — by me, and recorded here because the tool explicitly refuses to make that call. The defect:

```js
// before
if (!role.override.reason || !String(role.override.reason).trim())
  overridden = { ...role.override, _warning: 'override WITHOUT a documented reason — ignored ...' };
...
recommendation: overridden && overridden.reason ? overridden.decision : rec,
```

An override whose `reason` is whitespace (`"   "`) is falsy under `.trim()`, so it correctly received the "ignored" warning — but the raw string is **truthy**, so `overridden && overridden.reason` selected the override anyway. **The audit record said the override was ignored and the decision applied it.** Fixed by computing `overrideDocumented` once and using it for both, plus the same truthiness trap in the markdown renderer's `⟵ override` cell.

`M8` now re-injects exactly that defect, so the suite cannot lose the ability to catch it.

### 4.2 Break attempt — trying to make my own contribution produce a wrong answer

The mutation library only contains bugs I thought of. So I attacked the harness directly: **find an input where the scorer recommends something dangerous and every property still passes.**

Found one on the second attempt — a role with no `liveness` field at all. The transcript below is **history**: it was produced against the scorer as it stood before the G12 fix, and the command is elided for width.

I claimed here, for several drafts, that it "does not reproduce today." **That was wrong, and a reviewer had to point it out.** Three of its four lines reproduced verbatim — including `recommendation = Apply` — because I had fixed the *trace* and left the *reason string*. The audit record stopped lying about provenance; the sentence a human reads went on saying "gates healthy" about a gate nobody had checked. The same defect, one field over, hidden by a fix I had already congratulated myself for. `G12` now asserts the reason string as well, and the reason for a defaulted gate reads `liveness was never checked — treated as open by default, not verified`. What follows is the state at that time, before the fix, and it no longer reproduces:

```
$ node -e "...scoreRole({sponsorship:{p:0.9},fit:{p:0.8},timeline:{factor:0.9}})"
liveness field ABSENT:
  composite      = 0.4995
  recommendation = Apply
  reason         = composite 0.499 ≥ 0.3, gates healthy
  gate trace     = [{"factor":"liveness","multiplier":1,"source":"record"},...]
```

**A posting whose liveness was never checked is recommended Apply, with the reason `gates healthy`, and an audit line claiming `liveness 1 [record]` — when no record produced that 1.** It is the scorer's `?? 1` default. Absence of evidence was printing as evidence, which is the precise failure the verified-data contract exists to prevent, sitting inside the component that is supposed to enforce it. All of the properties that existed at that point — eleven of them — passed while this was true.

**What I changed, and what I deliberately did not.** I fixed the *label*: a defaulted gate is now `source: "missing"` and is surfaced in `trace.gates_defaulted`. That is unambiguous under `DATA_CONTRACT.md` and changes no recommendation. I did **not** change the default from open to closed, even though I think it is probably wrong, because that flips real Apply/Skip decisions on any pipeline where the scanner has not run — a maintainer's design decision, not a testing contribution's. It is raised in the PR as the open question.

Property `G12` and mutant `M10` now pin the honest labelling.

### 4.3 Second break attempt — against the mutation score itself

If a mutant's anchor stops matching, a naive harness would quietly test fewer mutants and report a *higher* score as it drifted. I checked this by shipping the G8 fix, which moved the exact line `M8` was keyed to:

*The transcript below is from that earlier run, when the library held nine mutants:*

```
  ERROR   M8  an override without a documented reason is applied anyway
         ↳ anchor matched 0 times (need exactly 1) — mutant not applied
  → mutation score 7/9, 1 SURVIVED
```

It reported `ERROR` and failed the run rather than silently shrinking the denominator. That behaviour was designed in, and this is the run that exercised it.

The same run also surfaced a genuine hole in my own suite: **`M5` survived.** Property G6 read `CONFIG.gate_zero` *from the module under test*, so when the mutant lowered the threshold to 0, the property lowered with it and passed. A test that re-derives its expectation from its subject cannot fail. G6 now pins absolute liveness probes (0.02 near-dead, 0.9 healthy) and asserts the configured threshold still sits between them.

And the fix for that created a third instance: adding `M10` previously made every `9/9` and `19/19` in the recipe and card wrong inside one commit — failure mode **F3**, which I had written into the card two hours earlier. I corrected the prose and believed that closed it. §4.4a is what happened next.

### 4.4 Final run

```
$ npm run score:gates
gate-harness — subject: scripts/score/role-scorer.mjs

PROPERTIES (against the shipped scorer)
  PASS  G1  a closed liveness gate zeroes the composite for every vote combination
  PASS  G2  a closed timeline gate zeroes the composite for every vote combination
  PASS  G3  a closed gate forces Skip — it cannot be outvoted
  PASS  G4  the gate acts multiplicatively: halving a gate halves the composite
  PASS  G5  both gates compose: the composite scales by their product
  PASS  G6  a near-dead posting is gated, and a healthy one is not
  PASS  G7  a profile that does not need sponsorship zeroes the sponsorship weight
  PASS  G8  an override without a documented reason is ignored and flagged
  PASS  G9  an override with a reason is applied but the machine call is preserved
  PASS  G10  every emitted term carries a source label from the allowed vocabulary
  PASS  G13  a gate can dampen or zero a composite, never amplify it
  PASS  G14  a supplied source label is preserved, never rewritten as a record
  PASS  G15  the Apply boundary sits where Ch.11 puts it, and the Consider floor has not drifted from its shipped placeholder
  PASS  G16  each vote channel contributes exactly the weight Ch.11 pins to it
  PASS  G17  an above-threshold score with a soft spot is demoted to Consider, and the reason says which
  PASS  G12  a gate with no evidence is not labelled as though a record produced it
  PASS  G11  the Ch.11 worked example reproduces, including the ghost posting scoring 0
  → 17/17 passed

MUTANTS (each must be killed — a survivor is a hole in the suite)
  KILLED  M16  the defaulted timeline gate is labelled as though a record produced it
         ↳ caught by G12
  KILLED  M17  an absent timeline gate defaults to 0 instead of 1
         ↳ caught by G12
  KILLED  M18  the soft-timeline half of the demotion is removed
         ↳ caught by G17
  KILLED  M19  vote contributions are rounded to one decimal place in the trace
         ↳ caught by G16
  KILLED  M15  the soft-spot demotion is removed, so a weak tier recommends Apply
         ↳ caught by G17
  KILLED  M12  a supplied provenance label is overwritten with "record"
         ↳ caught by G14
  KILLED  M13  the Apply threshold is raised far above Ch.11's value
         ↳ caught by G15, G17, G12
  KILLED  M14  the sponsorship weight is quietly reduced
         ↳ caught by G16
  KILLED  M1  gate-as-vote: gates become weighted addends instead of multipliers
         ↳ caught by G1, G2, G4, G5, G8, G9, G15, G16, G11
  KILLED  M2  gates dropped from the composite entirely
         ↳ caught by G1, G2, G4, G5, G15, G11
  KILLED  M3  gate floor: a gate can never pull the composite below 10%
         ↳ caught by G1, G2, G11
  KILLED  M4  the timeline gate is dropped from the product
         ↳ caught by G2, G4, G5
  KILLED  M5  gate_zero lowered to 0, so a near-dead posting is not gated
         ↳ caught by G6
  KILLED  M6  closed-gate classification removed; only the threshold decides
         ↳ caught by G3, G6
  KILLED  M7  a profile that does not need sponsorship keeps the sponsorship weight
         ↳ caught by G7
  KILLED  M8  an override without a documented reason is applied anyway
         ↳ caught by G8
  KILLED  M11  gate factors are used unclamped, so a bad feed can amplify a score
         ↳ caught by G13
  KILLED  M10  an unchecked gate is relabelled as record-sourced
         ↳ caught by G12
  KILLED  M9  source labels stripped from the emitted trace
         ↳ caught by G10, G14
  → mutation score 19/19, none survived

✓ gate behaviour holds, and the suite detects every injected regression
```

### 4.4a The one my own instrument printed

Two rounds of review after §4.3, a blind reviewer diffed the *generated audit* against its own header and found this at `scripts/score/gate-harness.mjs:520`, inside `renderAudit()`:

*The offending literal, as it stood before the fix:*

```js
o.push('- **That the mutant library is complete.** Mutation score is measured against
        the nine regressions listed above ... and a 9/9 score must not be read as ...');
```

Every other figure in that function is interpolated from the `report` object. This one was a string literal, so the committed audit at that point said **9/9** on line 55 while saying **10/10** on line 7. I had corrected the stale counts in the recipe and the card after §4.3 and written that the JSON was "now the only place counts are authored." It was not. The tool was still authoring one by hand.

This is failure mode **F3 — contract violation** from my own card, committed by the instrument whose stated purpose is catching exactly that, and the card even names the procedure that would have found it: *"regenerate the audit and diff the counts against any number quoted in prose."* I wrote that procedure down and did not run it against the audit itself.

Fixed by interpolation, with a comment at the site forbidding a hand-typed count in that function again.

### 4.4b And the baseline claim was wrong

The same review found that "the repository shipped zero test files" — the sentence that opens the gap in the recipe, the RUN_LOG, the PR and the portfolio piece — is **false**. The command behind it,

```bash
find . -path ./node_modules -prune -o \( -name "*.test.*" -o -name "*.spec.*" -o -name test -type d \) -print
```

really does return empty, but those are JavaScript-shaped patterns and cannot match Python's `tests/` directory or `test_*.py` naming. `data/80-days-to-stay/ats-scripts/tests/` holds **45 test functions** (22 + 4 + 19). I measured the baseline I was claiming to improve with an instrument that could not see it, which is the same error as §4.2 one level up: a check that returns a reassuring result about a property it is not measuring.

The corrected claim is narrower and still carries the argument: **zero tests under `scripts/`, no JavaScript test file anywhere, nothing covering the decision core.**

### 4.4c The two transcripts that were never printed by anything

This is the worst thing in this contribution and it survived four rounds of review.

The section immediately above — **4.4, "Final run"** — used to paste a property table that was one row short of
the total printed underneath it. No run has ever produced that output. Section 2's ethics gate pasted a change-set
listing that was two paths short of the count the surrounding prose drew from it, inside the same paragraph that
criticises an earlier version of this document for pasting a stale snapshot and concluding from it in the present
tense. I fixed the sentence and left the evidence.

The argument this whole contribution rests on is written into the checker's own header: *a pasted transcript is a
claim about what a command printed, and those claims rot.* I built a tool to enforce that claim on **counts**, ran
it green, and shipped two transcripts underneath the green that no command produced. The tool could not see them,
because counting numbers near a fence tells you nothing about whether the fence is real.

Both are now captured output. That is the cheap half of the fix. The other half is that
`check-doc-counts.mjs` now **re-executes** transcripts: a fence whose first line begins with `$ ` has each command
matched against an allowlist of read-only forms, run, and diffed against the pasted output. An excerpt must
declare itself with a `...` line, and each block between elisions has to appear as a contiguous run in the live
output — otherwise dropping the last two lines of a transcript would pass. A command that cannot be re-executed,
including one elided for width, fails the run unless the sentence directly above the fence says it is history.

Making that rule work forced a second admission. My first version let a fence inherit "historical" from any of the
three lines above it — so the paragraph honestly disclosing a *past* stale transcript granted amnesty to the
*current* transcript printed beneath it. The disclosure bought immunity for the thing it was disclosing. Only the
sentence that actually introduces a fence can mark it now.

What I take from this: I kept auditing the numbers because numbers are what my tool could check, and the two
worst defects in the package were sitting in plain text a reader would scan past. Every layer of this work that
got checked, got better. The layer nobody checked is where the fabrications were.

### 4.5 Metric readout

| Metric | Value | Counted by |
|---|---|---|
| Test files under `scripts/` before this branch | **0** | `git ls-tree -r upstream/main --name-only \| grep '^scripts/.*test'` |
| Properties asserted / passing | **17 / 17** | `properties_total`, `properties_passed` |
| Mutation score | **19/19** | `mutants_killed` / `mutants_total` |
| Mutants that survived | **0** | `mutants_survived` |
| Mutants that failed to apply | **0** | `mutants_not_applied` |
| Live defects found in the shipped scorer | **2**, plus 1 contract-hardening fix counted separately (see below) | §4.1 (override truthiness), §4.2 (defaulted gate labelled `record`) |
| Python test functions already in the repo (none covering `scripts/`) | **45** | 22 + 4 + 19 across `data/80-days-to-stay/ats-scripts/tests/` |
| Holes found in my own suite | **1** | §4.3 (`M5` survived; G6 read its subject's config) |
| Scorer behaviour change for documented overrides | **none** | `✓ scored 5 roles → Apply 2 · Consider 1 · Skip 2`, identical before and after |

The gate-as-vote mutant, when applied, reports:

```
votes(s=0,f=0,q=0) with liveness 0 gave composite 0.15, expected 0
```

A dead posting, zero votes across the board, and a composite of 0.15 — that is the bug this contribution exists to keep out, caught in the first property.

### 4.6 A count I am deliberately not inflating

The diff contains a third change to the scorer that could be presented as a third defect: gate factors were used unclamped, so a feed sending `liveness: 5` produced a composite of 2.775 and an Apply. Ch.11 gives a gate no power to amplify, so this is out of contract on any reading, and `G13`/`M11` now hold it.

I count it as **contract hardening, not a found defect**, and the metric table above says two rather than three. The distinction: defects 1 and 2 were behaviours a real pipeline would hit with well-formed data, and the harness surfaced them. This one requires a malformed upstream feed, and I went looking for it deliberately after the first two. Calling it a third live defect would make the headline better and the claim weaker. Someone could reasonably score it either way — which is why it is labelled here rather than folded silently into a count.

## 5. What the machine could not know

- **Whether any of these postings is real.** Every fixture here is fictional or from the book's worked example. The harness proves a liveness factor of 0 zeroes the composite; it has no idea whether a given posting is alive. That is Ch.8's scanner, and a wrong liveness reading flows through a perfectly-behaved gate without tripping a single property.
- **Whether the weights are right.** `role_quality: 0.0` is marked `[VERIFY]` in the scorer — unpinned by Ch.11 and by the design doc — which means the Ch.9 role-quality signal currently contributes nothing to any recommendation. The harness asserts the arithmetic is applied consistently. It cannot tell you the arithmetic is the right arithmetic, and no test can.
- **Whether an unchecked gate should open or close.** §4.2 found the scorer treats a missing liveness reading as fully live. I judged the *labelling* a contract violation and fixed it; I judged the *default* a design decision and left it. A maintainer who disagrees is not contradicted by any evidence in this repo, because the repo contains none either way.
- **Whether the mutant library is complete.** 19/19 covers nineteen regressions somebody thought of. The twelfth bug is not covered, and the honest reading of a perfect mutation score is "the suite catches what I imagined," not "the scorer is correct." Every defect found in this work was found by writing a *new* probe, never by the existing suite going red on its own.
- **Whether a failed property is the scorer's fault or mine.** The tool prints the failure and stops. On the first run it was the scorer; a lazier operator could equally have deleted property G8 and shipped a green board. Nothing in the code prevents that. The only thing standing between this harness and a comfortable lie is the person running it.

---

**Attestation.** Every figure in this report is either produced by `npm run score:gates` (property and mutant counts, per-mutant results, the break output) or is named with the command that produced it — `git ls-tree` and a per-file `grep -c` for the 45 Python test functions, `npm run doctor` for the recipe count, `git diff` for the file count. `npm run score:gates:docs` re-runs the first three and fails on drift. The two defects in §4.1 and §4.2 are real defects in the shipped scorer, found by this contribution, and both are now covered by a property and a mutant. The judgments in §4.1, §4.2 and §5 are mine and are labelled as judgments. Nothing here is self-certified by the tool: the tool reports counts, and a human signs the reading.

— Laksh Dhamija, 2026-08-16
