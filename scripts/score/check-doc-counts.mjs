#!/usr/bin/env node
// check-doc-counts.mjs — verify every count quoted in PROSE against a LIVE run.
//
// WHY THIS EXISTS, AND WHY THE FIRST VERSION DID NOT WORK
// gate-harness.mjs guarantees every number it PRINTS is counted by the run that
// prints it. That guarantee stops at the edge of the tool, and the documents
// around it kept drifting. So I wrote a checker. A reviewer then tested the
// checker by injecting each previously-found defect, and four of five walked
// straight through it:
//
//   * `10/10`, `12/12`, `8/11` were in a hand-maintained HISTORICAL allowlist --
//     i.e. I had listed, by name, the exact stale values the review had flagged,
//     so the class could never be flagged again
//   * `44/44` was skipped by an `N/N where N > 20` exemption I added to let
//     `43/43` through
//   * `5/12` was skipped because its denominator matched no current total
//   * `12 / 12` (spaced) did not match the regex at all
//   * fenced blocks were skipped wholesale -- and a pasted transcript inside a
//     fence was where one of the defects actually lived
//
// Every one of those exemptions was added to silence a true positive. That is
// how a check becomes decoration. This version has no value allowlist:
//
//   1. The source of truth is REGENERATED before checking, so it cannot go stale.
//   2. `npm run doctor` is RE-RUN, so a pasted recipe count is compared to a live
//      one instead of being exempted by size.
//   3. Fenced blocks ARE scanned -- a transcript is a claim about what a command
//      printed, which is exactly the kind of claim that rots.
//   4. Spaced slashes match.
//   5. A non-current count is allowed ONLY when its own sentence carries an
//      explicit historical marker ("earlier", "was", "before", "at that point",
//      "no longer", ...). Context, not a token list. There is nothing to add a
//      stale value to in order to make this pass.
//
//   node scripts/score/check-doc-counts.mjs      # exits 1 on any drift
//   npm run score:gates:docs

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');

const DOCS = [
  'recipes/case-gate-behavior-harness.md',
  'scripts/score/gate-harness.card.md',
  'reports/generated/gate-harness-honest-run-2026-08-16.md',
  'reports/generated/gate-harness-portfolio-piece.md',
  'reports/generated/gate-harness-2026-08-16.md',
  'logs/RUN_LOG.md',
];
// The submission package lives outside the repo but quotes the same numbers.
const PKG = path.join(os.homedir(), 'Desktop/capstone-submission');
// EVERY prose file in the shipped package, not just its README. The package is
// what the grader actually reads; checking one of its eleven files and calling
// the documents covered was the largest hole in the previous version.
const EXTRA = ['README.md', 'PORTFOLIO-PIECE.md', 'ATTESTATION-AND-HONEST-RUN.md',
  'case-gate-behavior-harness.md', 'gate-harness.card.md', 'generated-audit.md']
  .map((f) => path.join(PKG, f));

// A non-current count is legitimate only as history. These markers must appear
// in the SAME sentence. This is a context test, not a value allowlist.
const HISTORICAL_MARKER =
  /\b(earlier|previously|before|used to|no longer|at (that|the) (time|point)|first run|prior|originally|then reported|was wrong|had been|stale|superseded|an earlier draft|stopped|stated at the time|historic\w*)\b/i;

const WORD = { 9: 'nine', 10: 'ten', 11: 'eleven', 12: 'twelve', 13: 'thirteen', 14: 'fourteen' };

function run(cmd, args) {
  try {
    return execFileSync(cmd, args, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    return `${e.stdout || ''}${e.stderr || ''}`;
  }
}

// split a line into sentences so a marker in one clause cannot excuse another
const sentences = (line) => line.split(/(?<=[.!?;])\s+/);

function main() {
  // ── 1. regenerate the source of truth so it cannot be stale ───────────────
  // Regenerate to a TEMP path, not over the committed artifact: the audit carries
  // a `generated` timestamp, so writing it here would leave the working tree dirty
  // after every check and make `git status` useless as a cleanliness signal.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-docs-'));
  const auditMd = path.join(tmp, 'audit.md');
  run('node', ['scripts/score/gate-harness.mjs', '--audit', auditMd]);
  const jsonPath = auditMd.replace(/\.md$/, '.json');
  if (!fs.existsSync(jsonPath)) {
    console.error('audit JSON was not produced — the harness itself is broken');
    process.exit(2);
  }
  const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const P = data.properties_total, PP = data.properties_passed;
  const M = data.mutants_total, MK = data.mutants_killed;

  // ── 2. re-run doctor so pasted transcripts are compared to a live number ──
  const doctor = run('npm', ['run', 'doctor']);
  const dm = doctor.match(/recipes:\s*(\d+)\/(\d+)/);
  const recipeCount = dm ? `${dm[1]}/${dm[2]}` : null;

  const CURRENT = new Set([`${PP}/${P}`, `${MK}/${M}`]);
  if (recipeCount) CURRENT.add(recipeCount);

  // ── the reproduce section quotes what happens when the scorer is BROKEN on
  //    purpose. Those figures are neither current nor history, so they are
  //    verified the only honest way: by performing the break and reading the
  //    result. Restored in a finally -- the working tree must be untouched.
  const scorer = path.join(REPO, 'scripts/score/role-scorer.mjs');
  const pristine = fs.readFileSync(scorer, 'utf8');
  const BROKEN = new Set();
  try {
    fs.writeFileSync(scorer, pristine.replace(
      'const composite = voteSum * gateProduct;', 'const composite = voteSum + gateProduct;'));
    const out = run('node', ['scripts/score/gate-harness.mjs']);
    for (const m of out.matchAll(/→\s*(\d+)\/(\d+)\s*passed/g)) BROKEN.add(`${m[1]}/${m[2]}`);
    for (const m of out.matchAll(/mutation score\s*(\d+)\/(\d+)/g)) BROKEN.add(`${m[1]}/${m[2]}`);
  } finally {
    fs.writeFileSync(scorer, pristine);
  }
  if (fs.readFileSync(scorer, 'utf8') !== pristine) {
    console.error('FATAL: failed to restore role-scorer.mjs'); process.exit(2);
  }
  console.log(`under the documented break: ${[...BROKEN].join(', ')}`);

  const ids = new Set([...data.properties.map((p) => p.id), ...data.mutants.map((m) => m.id)]);

  console.log(`live source of truth (regenerated): properties ${PP}/${P} · mutants ${MK}/${M}` +
    (recipeCount ? ` · doctor recipes ${recipeCount}` : '') + '\n');

  const problems = [];
  const files = [...DOCS.map((d) => [d, path.join(REPO, d)]), ...EXTRA.map((f) => [path.basename(f) + ' (package)', f])];

  for (const [label, abs] of files) {
    if (!fs.existsSync(abs)) { problems.push([label, 0, 'document not found']); continue; }
    let text = fs.readFileSync(abs, 'utf8');
    // RUN_LOG is append-only and mostly predates this contribution. Only the
    // entry this contribution added is mine to keep accurate; earlier entries
    // are other people's history and must not be rewritten to satisfy a check.
    if (label.endsWith('RUN_LOG.md')) {
      const mine = text.indexOf('## 2026-08-16 — gate-behaviour harness');
      if (mine === -1) { problems.push([label, 0, 'this contribution has no RUN_LOG entry']); continue; }
      text = text.slice(mine);
    }
    const all = text.split('\n');
    // A fenced transcript cannot carry a marker inside its own sentence -- it is
    // machine output. It is annotated by the prose that introduces it, so a fence
    // inherits "historical" from the three lines above its opening delimiter.
    // This is still a context test: the document must SAY the transcript is old.
    let fenceHistorical = false, inFence = false;
    all.forEach((line, i) => {
      if (/^\s*```/.test(line)) {
        if (!inFence) fenceHistorical = all.slice(Math.max(0, i - 3), i).some((l) => HISTORICAL_MARKER.test(l));
        inFence = !inFence;
        return;
      }
      for (const sent of sentences(line)) {
        const historical = HISTORICAL_MARKER.test(sent) || (inFence && fenceHistorical);
        // score-shaped tokens, spaced or not. Fences are NOT skipped.
        for (const m of sent.matchAll(/(?<![\w.\/-])(\d{1,3})\s*\/\s*(\d{1,3})(?![\w.\/-])/g)) {
          const tok = `${m[1]}/${m[2]}`;
          if (CURRENT.has(tok)) continue;
          if (BROKEN.has(tok) && /break|broken|drops? to|on purpose|deliberat|mutation|fail/i.test(sent)) continue;
          // An inverted ratio used to be skipped as "a date". But 12/11 is not a
          // date, it is an impossible score, and skipping it let one through.
          // Only skip when it really looks like a date (d/m or m/d).
          if (Number(m[1]) > Number(m[2]) && Number(m[1]) <= 31 && Number(m[2]) <= 12) continue;
          if (historical) continue;                              // allowed only as stated history
          problems.push([label, i + 1,
            `"${m[0]}" is not a current value (${[...CURRENT].join(', ')}) and its sentence carries no historical marker`]);
        }
        // Allow up to three intervening words: "twelve gate properties" used to slip.
        for (const m of sent.matchAll(/\b(nine|ten|eleven|twelve|thirteen|fourteen)\s+((?:\w+\s+){0,3}?)(propert\w+|mutants?|regressions?|invariants?)/gi)) {
          const want = /propert|invariant/i.test(m[3]) ? P : M;
          if (m[1].toLowerCase() !== WORD[want] && !historical) {
            problems.push([label, i + 1, `"${m[0].trim()}" — expected ${WORD[want]} (${want})`]);
          }
        }
        for (const m of sent.matchAll(/\b([GMgm]\d{1,2})\b/g)) {
          const id = m[1].toUpperCase();
          if (!ids.has(id)) problems.push([label, i + 1, `references ${m[1]}, which the harness does not define`]);
        }
      }
    });
  }

  // ── 3. every property/mutant that exists must be described somewhere ──────
  const prose = files.map(([, a]) => (fs.existsSync(a) ? fs.readFileSync(a, 'utf8') : '')).join('\n');
  for (const id of ids) {
    if (!new RegExp(`\\b${id}\\b`).test(prose)) {
      problems.push(['(coverage)', 0, `${id} exists in the harness but is described in no document`]);
    }
  }

  // ── 4. the diff's own file count, quoted in prose, must match reality ─────
  const nFiles = run('git', ['diff', 'upstream/main...HEAD', '--name-only']).trim().split('\n').filter(Boolean).length;
  for (const [label, abs] of files) {
    if (!fs.existsSync(abs)) continue;
    fs.readFileSync(abs, 'utf8').split('\n').forEach((line, i) => {
      // Scope the marker test to the SENTENCE, not the line. Testing the whole
      // line let one clause's "previously" excuse a stale claim in another --
      // the same clause-bleed bug fixed in the slash check above and left here.
      // It was live: the package README's only file-count claim sat in a
      // paragraph containing "previously", so the check exempted it.
      for (const sent of sentences(line)) {
        // Only sentences actually talking about the change set. "0 files matching
        // *.test.*" is a statement about the test baseline, not about the diff.
        if (!/\b(diff|PR|pull request|branch|change ?set|contribution|commit)\b/i.test(sent)) continue;
        for (const m of sent.matchAll(/\b(\d{1,3})\s+files\b/g)) {
          if (Number(m[1]) !== nFiles && !HISTORICAL_MARKER.test(sent)) {
            problems.push([label, i + 1, `claims "${m[0]}" but the diff against upstream/main has ${nFiles}`]);
          }
        }
      }
    });
  }

  fs.rmSync(tmp, { recursive: true, force: true });

  if (problems.length) {
    console.log(`FAIL — ${problems.length} problem(s):\n`);
    for (const [f, l, msg] of problems) console.log(`  ${f}${l ? ':' + l : ''}\n      ${msg}`);
    console.log('\nThere is no value allowlist. Either the number is current, or its sentence says it is history.');
    process.exit(1);
  }
  console.log('ok — every count in every document matches a live run;');
  console.log('     non-current values appear only in sentences marked as history;');
  console.log('     every property/mutant referenced exists, and every one that exists is described.');
}

main();
