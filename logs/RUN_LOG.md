# Recipe Run Log

Human-readable history for recipe-driven work.

Use this file to record what was run, what worked, what failed, and what should
be tested next. Keep entries short. Do not include secrets, real phone numbers,
private emails, or sensitive application notes.

## 2026-06-12 — Wrote Tutorial 00 (Exercise Zero) in full

- **Recipe:** manual
- **Inputs:** `docs/search-profile-design.md` v3, `data/bls/compact/soc_occupation_compact.csv` schema, MYCROFT.md attestation rules
- **Outputs:** `docs/tutorials/00-personal-layer.md` — privacy-first setup (gitignore gate), paste-ready agent prompt (3 tasks with hard stops), resume.json schema with evidence fields and attested timestamp, full 8-question conditional intake tree (visa block only after a "no" at Q4), gaps draft with 3 required student edits (kill a row / rewrite a row / write one startable plan), migration rule, 4 exercises (delete test, inflation hunt, multi-model SOC second opinion, six-hour test), what-can-go-wrong table; index updated to ready
- **Result:** Exercise Zero runnable today in Claude Code with zero new scripts. Extraction-corrections count gives each student a personal fluency-vs-truth measurement on day one.
- **Open issues:** SOC matching quality from free text untested against real student answers; the agent prompt should be re-tested once the config generator lands (Tutorial 01 hand-edit note then changes); per-section attestation flags deliberately omitted in favor of one file-level timestamp — revisit if students attest carelessly.

## 2026-06-12 — Dropped personas for conditional intake; added gaps file + Exercise Zero

- **Recipe:** manual (human design input: don't invent personas, ask for relevant facts — past for resume, future for wants/constraints; generate an editable gaps file; gaps migrate to resume with evidence; this is the first exercise)
- **Inputs:** `docs/search-profile-design.md` v3, `data/bls/compact/soc_occupation_compact.csv` (skill_*_lv / ability_*_lv columns)
- **Outputs:** design doc revised — personas replaced by conditional intake over canonical fields (question tree branches on answers, no labels); new gaps-file section (generated draft from O*NET levels + scanned-posting keyword frequency, human-owned thereafter, regenerate-as-diff, migration-to-resume.json only with evidence); Exercise Zero defined; tutorials index gains Tutorial 00 (planned)
- **Result:** Personal layer is three files with distinct epistemic status: resume.json (attested past), profile.yml (declared future), gaps.md (managed delta). Aspirational resume entries become structurally impossible. Engine extends from application allocator to development allocator (gaps = what to build in the six hours).
- **Open issues:** gap computation quality unknown until tried against a real resume + SOC pair; Tutorial 00 not yet written; intake question tree not yet drafted.

## 2026-06-12 — Added profile metadata + personas to the design

- **Recipe:** manual (human design input: resume facts ≠ search metadata; US citizens shouldn't see visa questions; start with a few personas, add later)
- **Inputs:** `docs/search-profile-design.md` v2
- **Outputs:** new "Profile metadata" section — four starting personas (international student, US new grad, employed-and-quietly-looking, flexible/part-time); two-layer model: canonical profile fields + personas as intake routing/defaults only; scorer weights become a function of profile fields (sponsorship weight ≈ 0 for citizens, timeline gate persona-conditional)
- **Result:** Persona proliferation avoided — combinations are field combinations, not new personas; engine reads fields, never labels. New-persona criterion is evidence-driven (recurring intake combinations the presets serve badly).
- **Open issues:** discretion mechanics for the employed persona (employer-affiliate exclusion list source?); whether persona presets live in data/ as a versioned file (recommended) or in the intake recipe prose.

## 2026-06-12 — Revised profile design: roles-first intake + resume.json layer

- **Recipe:** manual (human design input: never ask for companies; ask what they want to do → SOC codes → suggest companies; resume converted to verified JSON, generated docs derive from it)
- **Inputs:** `docs/search-profile-design.md` v1, `data/bls/compact/soc_occupation_compact.csv`, `scripts/resumes/`
- **Outputs:** design doc revised — 5-step pipeline (intake → SOC resolution with human confirmation gate → generate → review/prune → scan); new resume.json section (upload → extract → field-by-field human attestation → all resume artifacts generated as projections, never rewrites); search/ layout extended; course-project mapping section (student H-1B probability tools and resume-JSON converters are the engine's missing components)
- **Result:** Companies are now an output of the engine, not an input. Resume claims become machine-checkable against attested source fields — verified-data contract extended to the student's own history.
- **Open issues:** unchanged 4 open decisions + new: JSON Resume schema as-is vs extended; where extraction-hallucination checking lives (conformance script vs gate checklist).

## 2026-06-12 — Designed profile-driven config generation

- **Recipe:** manual (triggered by human design question: why does a human hand-edit portals.yml?)
- **Inputs:** `recipes/_profile.template.md`, `scripts/ats/detect-ats.py`, `data/bls/compact/soc_occupation_compact.csv` (alternate_titles columns), `data/80-days-to-stay/`, `scripts/ats/scan.mjs` (REALLOCATION_ENGINE_PORTALS env var)
- **Outputs:** `docs/search-profile-design.md` (intake → search/profile.yml → generated portals.yml with O*NET + curated synonym expansion, evidence-derived company suggestions, gitignored personal `search/` folder); Tutorial 01 Step 1 reframed (hand-editing = looking under the hood, not steady state)
- **Result:** Design connects four existing-but-disconnected pieces: profile template, detect-ats.py, O*NET alternate titles, sponsorship data. Human reads/judges generated config; never writes it.
- **Open issues:** Generator script, synonyms seed file, profile recipe, and `.gitignore` entry not yet built — design awaits approval on 4 open decisions (folder name, intake form, suggestion cap, fate of personal files in data/ats/).

## 2026-06-12 — Verified Greenhouse API liveness; fixed tutorial browser-check step

- **Recipe:** manual (triggered by human observation: `job-boards.greenhouse.io/databricks` redirects to the company careers site; same pattern at Duolingo)
- **Inputs:** `scripts/ats/providers/greenhouse.mjs` (read: provider derives `boards-api.greenhouse.io/v1/boards/<slug>/jobs` and fetches with `redirect: 'error'`); fetched the Databricks and Duolingo API endpoints directly
- **Outputs:** `docs/tutorials/01-first-scan.md` Step 6 rewritten (verify against the API JSON, not the board page, with explanation of the redirect pattern); new what-can-go-wrong row
- **Result:** Both APIs live and serving: Databricks ≈97 KB payload, 100+ postings; Duolingo ≈78 KB, ≈80 postings. The browser redirect is a UI relocation, not an API removal — human-facing board pages increasingly redirect to branded careers sites while the JSON API keeps serving. Scanner unaffected by design (API-only + redirect:'error'). This partially closes the prior open issue "provider fetch not verified": the endpoint is confirmed reachable and serving from this environment's fetch tool, though still not via the scanner process itself.
- **Open issues:** Job counts are approximate (counted from match listings, not a parsed total). If Greenhouse ever moves or gates boards-api, the provider fails loudly (`fetch failed` / redirect error) — correct behavior, but worth a tutorial-02 liveness note. Some companies may genuinely leave Greenhouse; a redirected board page plus a 404 from boards-api is the signature of that case.

## 2026-06-12 — Added tutorials layer (docs/tutorials/)

- **Recipe:** manual
- **Inputs:** `data/ats/portals.example.yml`, `scripts/ats/scan.mjs` (usage header, flags, default paths), `package.json`, MYCROFT.md conventions
- **Outputs:** `docs/tutorials/01-first-scan.md` (full predict→run→inspect→judge→record walkthrough with 6 graduated exercises and a what-can-go-wrong table), `docs/tutorials/README.md` (index; tutorials 02–05 marked planned), `DOMAIN.md` first-win section now points to the tutorial
- **Result:** The first-win command is no longer a bare one-liner; a student can complete the scan loop unassisted. Exercise 6 rehearses the attestation format; exercise 4 teaches the conformance/adequacy boundary by deliberate breakage.
- **Open issues:** Sample output numbers in Step 5 are illustrative (live fetch is blocked in this sandbox — could not capture a real success report). Tutorials 02–05 are titles only. Exercise 4's typo-provider behavior was not executed; the tutorial asks the student to discover it, but an instructor should verify the actual error message once on an unrestricted machine.

## 2026-06-12 — First honest run: BLS extract + ATS scan dry-run

- **Recipe:** manual (pre-recipe verification run under MYCROFT.md contract)
- **Inputs:** `scripts/bls/extract-soc-occupation-table.py` against `data/bls/db-30-2-text/` + `data/bls/oesm24nat/`; `npm run ats:scan -- --dry-run` with `REALLOCATION_ENGINE_PORTALS=data/ats/portals.example.yml`
- **Outputs:** `data/bls/compact/soc_occupation_compact.csv` (1,016 occupations; SHA-256 recorded in audit), `data/bls/bls-audit.md` (962/1,016 = 94.7% matched to OEWS 2024 detailed SOC rows)
- **Result:** BLS extractor runs clean after the `Skills.txt` fix; audit generated and read; CSV schema unchanged (`skill_*` columns intact). ATS scan loaded the example portal config, matched the Greenhouse provider, ran filter/dedup/report logic, and wrote nothing in dry-run mode — machinery verified.
- **Open issues:** ATS scan's live fetch failed in the sandboxed environment (network egress blocked) — provider fetch is **not** verified end-to-end; rerun on an unrestricted machine. BLS extractor was not executed pre-fix, so "failed before fix" is inferred from the missing `Recipes.txt` file, not observed. `playwright`/`sharp` not installed; only `js-yaml`/`glob` were needed for this run.

## 2026-06-12 — Fixed rename-shrapnel bugs; added lifecycle frontmatter

- **Recipe:** manual
- **Inputs:** `scripts/bls/extract-soc-occupation-table.py`, `scripts/ats/analyze-patterns.py`, `scripts/ats/README.md`, 8 core recipe files
- **Outputs:** three one-line fixes (`Recipes.txt`→`Skills.txt`; `modes/RUN_LOG.md`→`logs/RUN_LOG.md` in script and README; audit prose "recipe Level scores"→"skill Level scores"); MYCROFT.md lifecycle frontmatter added to `_shared` (type: contract) and `scan`, `pipeline`, `oferta`, `tracker`, `pdf`, `patterns`, `update` (status: DRAFT, todos_open: 11 each)
- **Result:** Known defects 1–2 from DOMAIN.md closed. Recipe status is now machine-readable.
- **Open issues:** `scripts/cowork-agentic-repo.py` still contains mangled prose ("Recipes and recipes…") — cosmetic, not load-bearing. The 33 non-core recipes have no frontmatter yet.

## 2026-06-11 — Established MYCROFT.md as source of truth

- **Recipe:** manual
- **Inputs:** architecture review of the full repo; Codex cross-review; Gru SDD; principles discussion (Cowork session)
- **Outputs:** `MYCROFT.md` (new — constitution v0.1.0: 8 principles, verification stack, recipe lifecycle, TODO-closure evidence, attestation format), `DOMAIN.md` (new — domain manifest: actual layout, runnable command surface, known gaps/defects), `CLAUDE.md` (rewritten as pointer to MYCROFT.md), `AGENTS.md` (rewritten as pointer; also removed "recipes, recipes" rename shrapnel)
- **Result:** One governing file; precedence rule explicit; current-vs-planned architecture separated (domain layout is current; `data/raw`/`data/verified`/snickerdoodle CLI marked roadmap). Claude Code named as v0 runtime.
- **Open issues:** Known defects listed in DOMAIN.md §Known gaps: BLS `Recipes.txt` bug, `modes/RUN_LOG.md` path bug, scorer unimplemented, no recipe has a logged run, doctor script not built, person-named recipes need privacy review, skill/recipe terminology in manuscript unreconciled. README and `docs/` not yet updated to cite MYCROFT.md.

## 2026-05-28 — Recipe folder converted to verified-data workflows

- **Recipe:** manual
- **Inputs:** `recipes/`, `scripts/`, `README.md`, `DATA_CONTRACT.md`
- **Outputs:** `recipes/_shared.md`, `recipes/README.md`, active recipes, and draft/helper recipe files
- **Result:** Recipes now point students toward repo scripts, audits, and logs instead of prompt-only recipes.
- **Open issues:** Some workflows remain intentionally marked as draft until supporting scripts exist.

## 2026-05-28 — Removed copied Job-Ops source tree

- **Recipe:** manual
- **Inputs:** `data/career-ops-main/`, `scripts/ats/`, `recipes/`, `resumes/`
- **Outputs:** `.gitignore`, `README.md`, `DATA_CONTRACT.md`, provider docs
- **Result:** Removed the copied reference directory after useful pieces had been adapted into maintained repo paths.
- **Open issues:** Provenance now lives in docs and adapted files, not in a local source copy.

## 2026-05-28 — Normalized data directory names

- **Recipe:** manual
- **Inputs:** old mixed-case 80 Days and BLS data directories, `data/sec/form-d/`
- **Outputs:** `data/80-days-to-stay/`, `data/bls/`, lower-kebab SEC extracted folders, updated docs/scripts
- **Result:** Source/reference data directories now use lower-case kebab-case names. Maintained automation now uses lowercase `scripts/` by repo convention.
- **Open issues:** Some source data filenames and JSON field values still preserve upstream naming.

## 2026-06-13 -- Context parity + privacy pass + doctor (consolidated; re-logged after a git reset dropped prior entries)

- **Parity:** brought this repo to the Madison/Mycroft context architecture — ported `conformance.mjs`/`to-markdown.mjs`/`build-instructions.mjs`, added `instructions/` (6 shared rule modules + `reallocation-engine.md` + manifest) compiling to generated root `AGENTS.md`/`CLAUDE.md`, plus `.claude/` hooks (archive-guard + conformance-check) and `.github/workflows/verify.yml` (conformance + instruction drift guard). `MYCROFT.md` confirmed identical to the other Mycroft-domain repos.
- **Privacy pass (gap #6):** 14 person-named case-study recipes anonymized -> `case-*.md` role slugs; student names + Canvas submission-IDs scrubbed. Verified zero residual PII repo-wide. Git **history** also purged via `git filter-repo` (--invert-paths on the 14 old paths + --replace-text on names/IDs); force-pushed.
- **doctor (gap #5):** `scripts/doctor.mjs` (`npm run doctor`) — environment + npm-command-target + domain-dir checks + recipe-status dashboard. Surfaced gap #8: only 7/42 recipes carry lifecycle frontmatter; declared todos_open (77) vs 518 body `[TODO` markers.
- **Note:** a later `git reset`/`filter-repo` reverted edits to pre-existing tracked files (DOMAIN.md gaps reconciliation, this log, package.json scripts, generated AGENTS/CLAUDE) while new files survived; re-applied 2026-06-13. New files were unaffected.
- **Result:** doctor + conformance green; DOMAIN.md known-gaps reconciled (#1,#2,#5,#6 resolved; #3,#4,#7,#8 open).

## 2026-06-13 -- Backfill recipe lifecycle frontmatter (gap #8)

- **Commands:** One-off migration over recipes/ (excl. README + templates): prepended a `status/todos_open/last_gate/attestation/recipe_version` block to the 34 recipes that lacked one, injected the lifecycle keys into `_shared.md` (kept `type: contract`), and reconciled `todos_open` to the true `[TODO`-marker body count everywhere. 7 already-stamped recipes unchanged (idempotent).
- **Result:** doctor now reports 42/42 recipes with frontmatter, 0 missing; declared todos_open == body markers (518 = 518, mismatch gone). Conformance clean. DOMAIN gap #8 resolved.
- **Open issues:** All 42 remain `status: DRAFT` — promotion past DRAFT still requires a real gated run (gap #4) + attestation. Frontmatter is now the substrate for that lifecycle tracking.

## 2026-06-13 -- Build the Bayesian Role Scorer (gap #3)

- **Skill:** Implement the book's Chapter-11 decision core — the composite role scorer / combiner.
- **Inputs:** spec from `chapters/11-the-bayesian-role-scorer.md` (composite form, weights sponsorship 0.35 / fit 0.30, multiplicative liveness+timeline gates, threshold ~0.3, Apply/Consider/Skip, override discipline, auditability thesis) + `docs/search-profile-design.md` (weights are a function of the profile, not constants). Confirmed exact structure by reproducing the chapter's worked example backward.
- **Commands:** Wrote `scripts/score/role-scorer.mjs` — combiner only (reads per-role evidence records; does not compute components). Multiplicative gates × weighted votes; profile-conditional sponsorship weight (→0 when authorization doesn't need sponsorship); per-term audit trace with source labels (record / model-judgment / your-input); documented-override support (override without a reason is ignored, per Ch.11); JSON + Markdown report + skip-rate summary. Config block annotates every weight/threshold with provenance; role_quality weight + Consider floor left as documented `[VERIFY]` defaults (not pinned by the chapter). Built fixture `data/examples/ch11-roles.json` reproducing the chapter's two roles + gate/Consider/override cases. Wired `npm run score`.
- **Result:** Verified against the book — Cambridge biotech composite 0.446 → Apply; identical-fit non-sponsor 0.178 → Skip; ghost posting gated to 0 → Skip; Likely-tier → Consider; documented override flips Skip→Apply and records the reason. Conformance clean; doctor sees the new command. DOMAIN gap #3 resolved.
- **Open issues:** `[VERIFY]` weights (role_quality, Consider floor) need confirmation vs the system design document before real decisions. The scorer is a pure combiner — wiring the upstream feeds (Ch.7/8/9/10) to emit the per-role evidence envelope is separate (the run-envelope schema is still `[TODO: DEFINE]` in recipes/pipeline.md) and tied to the honest run (gap #4).

## 2026-06-14 -- The honest run (gap #4): first gated, logged recipe run

- **Recipe:** `oferta` (Ch.11 Bayesian role scorer), **sample mode**, run id `oferta-2026-06-14-001`.
- **Command:** `npm run score data/examples/ch11-roles.json` (stored script; no ad-hoc code).
- **Inputs:** verified fixture `data/examples/ch11-roles.json` + run-envelope (`mode: sample`).
- **Gates:** 1 Source ✓ · 2 Scope ✓ (sample) · 3 Data-shape ✓ · 4 Script-readiness ✓ · 5 Approval n/a (no live network/writes/model) · 6 Report ✓. Human adequacy gate: **PENDING attestation.**
- **Result:** 5 roles → Apply 2 · Consider 1 · Skip 2 (skip 40%). Cambridge 0.446 / non-sponsor 0.178 reproduce Ch.11. Output fully sourced (record / model-judgment / your-input).
- **Artifacts:** `logs/oferta-2026-06-14.json`, `reports/generated/oferta-2026-06-14.md`, `data/examples/role-scores.{json,md}`.
- **Flags:** skip-rate 40% < 50% (curated fixture, expected); `role_quality` weight 0 [VERIFY] drops the Ch.9 signal (gap #3); 1 documented override.
- **Open:** machine half of P4 done; **human adequacy (P4 second half) outstanding** — attest to promote `oferta` past DRAFT.

## 2026-06-14 -- Rename MYCROFT.md → SNICKERDOODLE.md (constitution rebrand)

- **Why:** disambiguate this repo's constitution from the shared **Mycroft** agent-OS frame it was forked from. Renamed to a cookie-recipe name fitting the book's "recipe" vocabulary.
- **Did:** `git mv MYCROFT.md SNICKERDOODLE.md`; rebranded the file's own identity (`# SNICKERDOODLE`, "Snickerdoodle is an agent-operating system…", lineage line preserved). Swapped every `MYCROFT.md` path/governance reference (instructions/ source, `conformance.mjs` required-files list, `manifest.yml` `@import`, CI comment, `DOMAIN.md`, `status.md`, `archive/README.md`, docs/). Rebranded this-repo "Mycroft" prose (P4, "a Snickerdoodle domain", audit doc); **kept** the cross-repo "Madison and Mycroft" shared-library mention.
- **Rebuilt:** `node scripts/build-instructions.mjs --promote` → `AGENTS.md` + `CLAUDE.md` regenerated; `CLAUDE.md` now imports `@SNICKERDOODLE.md`.
- **Untouched:** `data/` CSVs (real company names containing "mycroft") and prior RUN_LOG history (append-only).
- **Result:** conformance + doctor green; no stale `MYCROFT.md` outside data/history.

## 2026-08-16 — gate-behaviour harness: first tests in the repo, two live scorer defects found

- **Recipe:** case-gate-behavior-harness v0.1.0 (new; status RUNNABLE-SAMPLE)
- **Inputs:** `npm run score:gates -- --audit reports/generated/gate-harness-2026-08-16.md`; fixtures = `data/examples/ch11-roles.json` (Ch.11 worked example, fictional) + synthetic roles built in the harness. No private data, no `data/ats/`, no network.
- **Outputs:** `reports/generated/gate-harness-2026-08-16.{md,json}`, `reports/gate-harness-honest-run-2026-08-16.md` (attestation + honest run), `scripts/score/gate-harness.mjs`, `scripts/score/gate-harness.card.md`, `npm run score:gates`
- **Gap closed:** the repository has **zero tests under `scripts/`** and no JavaScript test file anywhere; nothing covered the decision core. (Correction, after blind review: an earlier version of this entry said "zero test files" full stop. That was false — `data/80-days-to-stay/ats-scripts/tests/` holds 45 Python test functions. The `find` behind the claim used JS-only patterns and could not see them.) Ch.11's central claim about the decision core is structural — liveness and timeline are multipliers, not addends — and nothing checked it. The harness asserts 17 properties and then runs 19 mutants (deliberately broken scorer copies) to prove the properties would notice the regression coming back.
- **Result:** properties 17/17 · mutation score 19/19 · survivors 0 · not-applied 0 · exit 0. Scorer CLI unchanged: `✓ scored 5 roles → Apply 2 · Consider 1 · Skip 2 (skip 40%)` before and after.
- **Found — live defect 1 (override truthiness).** First run failed property G8 against the shipped scorer: an override whose `reason` is whitespace received the "ignored" warning and was then **applied anyway**, because the emitted recommendation was selected with `overridden && overridden.reason` — falsy under `.trim()`, truthy on its own. The record said ignored; the decision said Apply. Fixed (`overrideDocumented` computed once, used for both the recommendation and the `⟵ override` render cell). Mutant `M8` re-injects it.
- **Found — live defect 2 (defaulted gate labelled as a record).** Deliberate break attempt: a role with **no `liveness` field at all** scored `Apply 0.4995`, reason `gates healthy`, trace `liveness 1 [record]` — but no record produced that 1; it is the `?? 1` default. Absence of evidence printing as evidence, inside the component meant to enforce the opposite. Fixed the **label only**: defaulted gates now carry `source: "missing"` and appear in `trace.gates_defaulted`. **Deliberately did not change the default from open to closed** — that flips real Apply/Skip decisions wherever the scanner has not run, and is a maintainer's design call. Property `G12` + mutant `M10` pin the labelling. Raised as the open question in the PR.
- **Found — hole in my own suite.** The first mutation run had `M5` **surviving**: property G6 read `CONFIG.gate_zero` *from the module under test*, so when the mutant lowered the threshold the property lowered with it. A test that re-derives its expectation from its subject cannot fail. G6 now pins absolute probes (0.02 near-dead, 0.9 healthy) and asserts the configured threshold sits between them.
- **Verified:** exit codes captured without pipes; `reports/generated/gate-harness-2026-08-16.json` parses (`python3 -m json.tool`); anchor-drift path exercised for real — the G8 fix moved `M8`'s anchor and the run reported `ERROR ... anchor matched 0 times` and failed, rather than silently shrinking the denominator; mutants written to `mkdtemp` and removed in a `finally` (no `gate-harness-*` directory left in `os.tmpdir()`, which on this platform is not `/tmp` — the earlier form of this check looked in `/tmp` and could therefore never fail); `npm run verify` + `npm run doctor` green (43/43 recipes tracked, same 4 pre-existing warnings as baseline).
- **Scorer edits, sanctioned and bounded (5):** `export` block, `main()` guard (CLI unchanged on direct run, silent on import), the G8 bugfix, the G12 provenance fix, and the G13 range clamp — gate factors are clamped to [0,1] and out-of-range inputs recorded in `trace.gates_out_of_range`, since Ch.11 gives a gate no power to amplify a composite. No weight, threshold, or classification logic touched.
- **Third review round — the prose, not the tool.** A blind grader found the instrument clean (no hand-typed count anywhere in `renderAudit()`) and the documents around it stale: five mutation scores left at the pre-`M11` value, a regression count still spelled out in the old number, a reproduce instruction quoting a properties result that no run produces, and a pasted `doctor` transcript one recipe higher than this branch reports. Also: the summary line previously printed a mutation score with "none survived" while three mutant anchors had failed to apply, which reads clean when it is not.
- **Fixed structurally, not by hand.** Added `scripts/score/check-doc-counts.mjs` (`npm run score:gates:docs`): it reads the generated audit JSON as the source of truth, diffs every count quoted in the recipe, card, attestation, portfolio and this log against it, verifies every `G`/`M` id named in prose exists in the code, and flags any property or mutant that exists but is described in no document. It found five more problems on first run than the manual sweep had. Historical figures were previously allowlisted individually with a stated reason. That design is gone: an allowlist is a place to write down the exact value a reviewer just flagged, and it was, so the checker now has no list of permitted values at all — a non-current number must sit in a sentence that says it is history. The mutation summary now names unapplied anchors on the same line as the score.
- **Open issues:** whether an unchecked gate should open or close is unresolved and is a maintainer decision, not a testing one. `role_quality: 0.0` remains `[VERIFY]` — the Ch.9 signal still contributes nothing to any recommendation. The mutant library covers nineteen regressions somebody thought of; a perfect mutation score is not evidence the scorer is correct. Every defect above was found by writing a *new* probe, never by the existing suite going red on its own.

**Later the same day — the checker got audited too.** `npm run score:gates:selftest` plants twenty-six defects
in the documents and requires `check-doc-counts.mjs` to report each one. On its first run it previously
caught only ten of them. The four it missed then were live holes: the file-count check read the whole line where the slash check correctly read the sentence,
so a claim sharing a paragraph with the word "previously" was exempt; inverted ratios were skipped wholesale
as dates, letting an impossible score through; counts written in digits rather than words went unchecked; and
the Python-test baseline was a number nobody re-measured. All four fixed; the suite now catches twenty-five, and the recorded result is written to `reports/generated/doc-checker-selftest.json`. The one it does not catch is a
valid identifier substituted for another valid identifier, which an existence check cannot see by
construction; it is documented in the card and the attestation rather than closed.

Two smaller things the self-test caught in itself, both worth recording because they are the same failure
class the harness exists to name: an early version previously scored the checker as catching every single injection while it was in fact throwing
`ReferenceError` on every run — a crash was being counted as a catch — and one injection anchor went stale
the moment the file count changed, silently turning that attack into a no-op. A crash is now a miss, and an
unmatched anchor is an ERROR that fails the run.

A fifth defect in the checker surfaced with no injection involved: it flagged a RUN_LOG sentence whose
qualifying phrase sat one line above the number, because the scanner read physical lines and Markdown
hard-wraps paragraphs. Every context test in the checker had been operating on sentence fragments.
Paragraphs are now joined before scanning.

**An independent adversarial review then found the two worst things in this contribution, and both were transcripts.**
Attestation §4.4, the section headed "Final run", previously pasted a property table one row short of the total it claimed underneath it — output no run
has ever produced. The ethics-gate paste in §2 listed eleven paths and concluded
in the surrounding prose that the change set was larger than the paste showed, in the very paragraph that criticises an earlier
version of itself for pasting a stale snapshot. Neither was catchable by counting numbers near a fence, which is
all the checker did.

Both transcripts are now captured output. More usefully, `check-doc-counts.mjs` **re-executes** pasted
transcripts: a fence whose first line begins with `$ ` has its commands run against an allowlist of read-only
forms and its output diffed. Excerpts must say they are excerpts with a `...` line; a command that cannot be
re-executed must be marked as history or it fails the run. This converts the loudest claim in the contribution —
that a pasted transcript is a claim that rots — from an assertion into a gate with a failure path.

The same review ran nineteen attacks on the checker and only one was caught. The rest are now closed: Markdown
emphasis and Unicode fraction slashes made a ratio invisible to the regex meant to read it; the amnesty for the
documented break state was triggered by the word "mutation", which appears in every sentence quoting a mutation
score, so the headline could have been falsified anywhere in the corpus; the JSON audit — the artifact the *agent*
consumer reads — was not checked at all while the human's copy was; a fabricated `killed_by` list of valid
identifiers passed; the repository's own README was unscanned; percentages, word forms outside nine-to-fourteen,
and nouns outside a four-word whitelist all slipped. The audits are now compared whole against a fresh
regeneration rather than scanned for numbers.

**The suite was, at that point, also missing four realistic regressions**, one of them the same class as the defect this
contribution is proudest of finding. `G10` checked that every provenance label is *in* the allowed vocabulary;
a label that is valid but **wrong** — a model judgment re-emitted as `record` — passed it. Decision thresholds
and per-channel weights were uncovered entirely: the Apply boundary could move from 0.30 to 0.90, or the
sponsorship weight from 0.35 to 0.30, with every gate property still green. `G14`, `G15` and `G16` close those,
each pinned to absolute values rather than to `CONFIG`, and `M12`, `M13` and `M14` prove they fire. Seventeen
properties, nineteen mutants.

Two further corrections from the same review. A mutant that fails to parse was being **counted as killed** on
the reasoning that it "cannot ship" — but it was detected by the parser, not by the property suite, which put an
inflation path directly into the headline number. It is now reported STILLBORN and fails the run. And both new
npm scripts hardcoded a path under `$HOME/Desktop`, so they failed on any other machine; the package location is
opt-in through `CAPSTONE_PACKAGE_DIR` and its absence now shrinks the self-test denominator instead of aborting
the run.

**A further review found worse, and most of it was in the checker rather than the harness.** The transcript
allowlist matched the test-baseline command with a `.*`, and `.*` spans `;` and `$(...)`: a document could append
any shell it liked, and the checker would execute it through `bash -lc` and then report green. The comment four
lines above that regex says a document is data and nothing in it should be able to execute a shell line. It could.
The allowlist is now a map of exact literals to argv-based runners, with no shell at all. Separately, transcript
re-execution tested only the *first* line of a fence for a `$` prompt, so one leading comment line switched it off
for the whole block — a fabricated run under a sentence claiming it was captured verbatim went straight through.
Any `$` line in a fence now makes it a transcript.

Five stale counts were live in the documents at that point, including one in the recipe — a customer-facing
artifact — which is a contract violation by the card's own F3 definition. They survived because a single "each"
anywhere in a sentence disabled the total check for that whole sentence, because the noun whitelist was a list and
a list is a thing to walk around, and because the self-test trigger matched "planted" but not "plants". All three
are scoped or widened now, and the sentences are corrected.

The property suite was also thinner than its own names claimed. `G14` said "a supplied source label is preserved"
and checked one of the two gates. `G16` said "each vote channel" and checked two of three. `G15` carried a
tolerance nine times coarser than its own sweep, so a threshold could move without it noticing, and it asserted
`consider_floor` as a Ch.11 value when the scorer marks it `[VERIFY]` — a property about provenance discipline
dressing a placeholder as a chapter-pinned constant. All three are widened, `G15` now also hits the boundary
exactly (a swept grid cannot see `>=` become `>`), and `G17` covers the soft-spot demotion, which had no coverage
at all because every fixture in the suite carried tier `Proven`.

**And defect 2 was only half fixed for four drafts.** The trace stopped claiming a record produced a defaulted
gate; the `reason` string a human actually reads went on saying "gates healthy" about that same gate. I had
written in this attestation that the old transcript "does not reproduce today" — three of its four lines did.
`G12` now pins the sentence as well as the trace. Seventeen properties, nineteen mutants.
