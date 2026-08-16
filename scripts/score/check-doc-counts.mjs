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
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');


// Markdown hard-wraps a paragraph over several lines, so one sentence can begin
// on one line and finish on the next. Scanning line by line therefore split
// sentences in half and made a historical marker invisible to the number it
// qualified -- clause-bleed's mirror image: not too much context, too little.
// Join wrapped prose into logical lines, keeping the line number it starts on.
// Fences, blank lines, headings and table rows end a join; a list marker starts
// a new logical line rather than being stranded on its own.
function joinWrapped(lines) {
  const out = []; let buf = null, inFence = false;
  lines.forEach((line, i) => {
    const flush = () => { if (buf) { out.push(buf); buf = null; } };
    if (/^\s*```/.test(line)) { flush(); out.push({ text: line, line: i + 1 }); inFence = !inFence; return; }
    if (inFence || !line.trim() || /^\s*(\||#|>)/.test(line)) { flush(); out.push({ text: line, line: i + 1 }); return; }
    if (/^\s*([-*+]\s|\d+\.\s)/.test(line)) { flush(); buf = { text: line, line: i + 1 }; return; }
    if (buf) buf.text += ' ' + line; else buf = { text: line, line: i + 1 };
  });
  if (buf) out.push(buf);
  return out;
}


// ── Transcript re-execution ───────────────────────────────────────────────
// The loudest claim in this contribution is that a pasted transcript is a claim
// about what a command printed, and that those claims rot. Two of the ones this
// package shipped had rotted -- a "Final run" fence listing twelve properties
// under a 13/13 footer, and a change-set paste of eleven paths under a sentence
// saying thirteen. Pattern-matching the numbers around a fence could not see
// either. So the fences are re-executed and diffed.
//
// Only read-only commands on an explicit allowlist are run: a document is data,
// and nothing in it should be able to execute an arbitrary shell line.
// EXACT literals, not patterns. A previous version allowlisted the test-baseline
// command with a `.*` in the middle, and `.*` spans `;` and `$(...)` -- so a
// document could append any shell it liked and the checker would run it and then
// report green. A document is data. Matching a command against a fixed string
// removes the injection surface entirely: an unrecognised command is refused,
// never executed, and the fence must instead be marked as history.

// A maintainer's clone has no `upstream` remote, and the previous version hard-
// coded `upstream/main` in four places: on their machine this script reported
// four false failures, including a PII count of 4 where the truth is 0. Resolve
// the comparison base instead, and when none exists say so and skip the checks
// that need one rather than inventing failures.
// Only `upstream/main` will do. A maintainer's clone resolves `origin/main` to a
// DIFFERENT commit, and the diff-derived claims in these documents -- the file
// count, the privacy transcripts -- are statements about this PR's diff against
// the canonical upstream. Comparing them to some other base does not test them,
// it manufactures failures, which is what the previous fallback chain did: four
// false problems on a fresh clone, including a PII count of 4 where it is 0.
function resolveBase() {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', 'upstream/main'], { cwd: REPO, stdio: 'ignore' });
    return 'upstream/main';
  } catch { return null; }
}
const BASE = resolveBase();

const TRANSCRIPT_ALLOW = new Map([
  ['git diff upstream/main...HEAD --name-only',
   () => run('git', ['diff', `${BASE}...HEAD`, '--name-only'])],
  ['git diff upstream/main...HEAD --name-only | grep -cE "^(data/ats/|private/)"',
   () => String(run('git', ['diff', `${BASE}...HEAD`, '--name-only'])
     .split('\n').filter((f) => /^(data\/ats\/|private\/)/.test(f)).length)],
  ['grep -rilE "@(gmail|northeastern|yahoo|outlook)\\." $(git diff upstream/main...HEAD --name-only) | wc -l',
   () => {
     const files = run('git', ['diff', `${BASE}...HEAD`, '--name-only']).split('\n').filter(Boolean);
     const re = /@(gmail|northeastern|yahoo|outlook)\./i;
     return String(files.filter((f) => {
       try { return re.test(fs.readFileSync(path.join(REPO, f), 'utf8')); } catch { return false; }
     }).length);
   }],
  ['find . -path ./node_modules -prune -o \\( -name "*.test.*" -o -name "*.spec.*" -o -name test -type d \\) -print',
   () => run('find', ['.', '-path', './node_modules', '-prune', '-o', '(', '-name', '*.test.*',
     '-o', '-name', '*.spec.*', '-o', '-name', 'test', '-type', 'd', ')', '-print'])],
  ['npm run score:gates', () => run('npm', ['run', 'score:gates'])],
  ['npm run doctor', () => run('npm', ['run', 'doctor'])],
  ['npm run verify', () => run('npm', ['run', 'verify'])],
  ['node scripts/score/gate-harness.mjs', () => run('node', ['scripts/score/gate-harness.mjs'])],
]);


// `npm run X` prints a two-line banner before the script's own output. Nobody
// pastes it, so strip it before diffing rather than demanding it be pasted.
const stripNpmBanner = (t) => t.replace(/^\s*>\s+\S+@\S+\s+\S+\n\s*>\s+.*\n/, '');

function reexecuteTranscripts(label, lines, problems, fenceIsHistorical) {
  let i = 0;
  while (i < lines.length) {
    if (!/^\s*```/.test(lines[i])) { i++; continue; }
    const open = i; let j = i + 1;
    while (j < lines.length && !/^\s*```/.test(lines[j])) j++;
    const body = lines.slice(open + 1, j);
    i = j + 1;
    // Any `$` line anywhere in the fence makes it a transcript. Testing only the
    // first line meant a single leading comment ("# terminal — 2026-08-16")
    // disabled re-execution for the entire block, which is exactly how a
    // fabricated transcript would be dressed.
    if (!body.some((l) => /^\s*\$\s/.test(l))) continue;
    if (fenceIsHistorical(open)) continue;                        // prose says it is history

    // Split into (command, expected-output) pairs.
    const pairs = []; let cur = null;
    // Shell line-continuations belong to the command, not to its output; and a
    // `$` line that is only a comment ("# no output") is annotation, not a command.
    const joined = [];
    for (const line of body) {
      if (joined.length && /\\$/.test(joined[joined.length - 1])) {
        joined[joined.length - 1] = joined[joined.length - 1].replace(/\\$/, '') + ' ' + line.trim();
      } else joined.push(line);
    }
    for (const line of joined) {
      if (/^\s*\$\s*#/.test(line)) continue;
      if (/^\s*\$\s/.test(line)) { if (cur) pairs.push(cur); cur = { cmd: line.replace(/^\s*\$\s*/, '').replace(/\s+/g, ' ').trim(), out: [] }; }
      else if (cur) cur.out.push(line);
    }
    if (cur) pairs.push(cur);
    const preamble = [];
    for (const line of joined) { if (/^\s*\$\s/.test(line)) break; preamble.push(line); }
    if (preamble.some((l) => l.trim())) {
      problems.push([label, open + 1,
        'this transcript has output above its first command, which nothing produced and nothing can check ' +
        '- move it below the prompt it belongs to, or out of the fence']);
    }

    for (const { cmd, out } of pairs) {
      // Transcripts that compare against upstream can only be checked where
      // upstream exists. Skipping is honest; failing them is not.
      if (!BASE && /upstream\/main/.test(cmd)) continue;
      const runner = TRANSCRIPT_ALLOW.get(cmd);
      if (!runner) {
        problems.push([label, open + 1,
          (cmd.includes('...')
            ? `pasted transcript runs an elided command (\`${cmd}\`), which by construction cannot be re-executed`
            : `pasted transcript runs \`${cmd}\`, which is not on the re-execution allowlist`) + ' ' +
          `- add it to the allowlist or mark the fence as history; an unverifiable transcript is a claim, not evidence`]);
        continue;
      }
      let actual;
      try { actual = runner(); } catch (e) { actual = ((e.stdout || '') + (e.stderr || '')).toString(); }
      actual = stripNpmBanner(String(actual));
      const norm = (t) => t.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
      const wl = norm(out.join('\n')), gl = norm(actual);
      if (!wl.length) continue;

      // An excerpt must SAY it is an excerpt: a line of "..." marks the elision.
      // Without one, the paste claims to be the whole output and is compared as
      // such -- otherwise dropping the last two lines of a transcript would pass.
      const isExcerpt = wl.some((l) => /^\s*(\.\.\.|…)\s*$/.test(l));
      let mismatch = null;
      if (!isExcerpt) {
        const k = wl.findIndex((l, n) => l !== gl[n]);
        if (k !== -1 || wl.length !== gl.length) {
          const d = k === -1 ? Math.min(wl.length, gl.length) : k;
          mismatch = `(${wl.length} line(s) pasted, ${gl.length} produced; first difference at line ${d + 1}: ` +
            `pasted ${JSON.stringify(wl[d] ?? null)}, live ${JSON.stringify(gl[d] ?? null)})`;
        }
      } else {
        // Each block between elisions must appear as a contiguous run, in order.
        const blocks = []; let b = [];
        for (const l of wl) { if (/^\s*(\.\.\.|…)\s*$/.test(l)) { if (b.length) blocks.push(b); b = []; } else b.push(l); }
        if (b.length) blocks.push(b);
        let from = 0;
        for (const blk of blocks) {
          let at = -1;
          for (let p = from; p + blk.length <= gl.length; p++) {
            if (blk.every((l, q) => l === gl[p + q])) { at = p; break; }
          }
          if (at === -1) { mismatch = `(excerpt block starting ${JSON.stringify(blk[0])} appears nowhere in the live output)`; break; }
          from = at + blk.length;
        }
      }
      if (mismatch) {
        problems.push([label, open + 1, `pasted output of \`${cmd}\` no longer matches a live run ` + mismatch]);
      }
    }
  }
}

const DOCS = [
  'README.md',
  'recipes/case-gate-behavior-harness.md',
  'scripts/score/gate-harness.card.md',
  'reports/gate-harness-honest-run-2026-08-16.md',
  'reports/gate-harness-portfolio-piece.md',
  'reports/generated/gate-harness-2026-08-16.md',
  'logs/RUN_LOG.md',
];
// The submission package lives outside the repo but quotes the same numbers.
// The submission package is a local artifact of one machine. Hardcoding a path
// under $HOME/Desktop made `npm run score:gates:docs` fail for every other
// clone of this repository -- a merge blocker in a script a maintainer inherits.
// It is opt-in now: set CAPSTONE_PACKAGE_DIR to check a package, or leave it
// unset and the repository checks stand on their own.
const PKG = process.env.CAPSTONE_PACKAGE_DIR ||
  path.join(os.homedir(), 'Desktop', 'capstone-submission');
const PKG_PRESENT = fs.existsSync(PKG);
// EVERY prose file in the shipped package, not just its README. The package is
// what the grader actually reads; checking one of its eleven files and calling
// the documents covered was the largest hole in the previous version.
const EXTRA = !PKG_PRESENT ? [] : ['README.md', 'PORTFOLIO-PIECE.md', 'ATTESTATION-AND-HONEST-RUN.md',
  'case-gate-behavior-harness.md', 'gate-harness.card.md', 'generated-audit.md']
  .map((f) => path.join(PKG, f));

// A non-current count is legitimate only as history. These markers must appear
// in the SAME sentence. This is a context test, not a value allowlist.
// A fence is a block of machine output, and exempting one is a bigger claim than
// exempting a number in a sentence. "I ran this earlier" must not buy it: only a
// phrase that actually asserts the output is superseded will do.
const FENCE_MARKER =
  /\b(at (that|the) (time|point)|from that (earlier|previous) run|when the library held|no longer (?:reproduces|matches|holds)|used to|superseded|an? (earlier|previous) (draft|version)|the (earlier|previous) version|before the [\w.]{0,12} ?(fix|change)|prior to the [\w.]{0,12} ?(fix|change)|state at that time|this is history|pre-fix|does not reproduce)\b/i;

// A history marker cannot rescue a sentence that also asserts the value is
// current. "Historically and today the suite reports 99/99" carries a marker and
// makes a present-tense claim; the claim wins.
const PRESENT_TENSE = /\b(today|now|currently|at present|as it stands|still (?:reports|asserts|holds))\b/i;

const HISTORICAL_MARKER =
  // "before", "prior" and "stopped" are ordinary words, not claims about time.
  // "...12/12 before you touch anything" is a present-tense claim that used to be
  // waved through. A marker now has to actually assert that the value is history.
  /\b(an? earlier|earlier (draft|version|run)|previously|used to|no longer|at (that|the) (time|point)|(on|the) (its |the )?first run|originally|then reported|was wrong|had been|now stale|superseded|an? (earlier|previous) (draft|version)|the (earlier|previous) version|stated at the time|this is history|pre-fix|before the [\w.]{0,12} ?(fix|change)|prior to the [\w.]{0,12} ?(fix|change))\b/i;

// The old map ran nine..fourteen, so "eight properties" and "twenty mutants"
// were both outside it and both slipped. One..thirty now, in both directions.
const WORD = {};
const WORDS = ['one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve',
  'thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty','twenty-one',
  'twenty-two','twenty-three','twenty-four','twenty-five','twenty-six','twenty-seven','twenty-eight',
  'twenty-nine','thirty'];
WORDS.forEach((w, k) => { WORD[k + 1] = w; });
const WORD_VALUE = (w) => WORDS.indexOf(String(w).toLowerCase()) + 1;
// Longest-first, or the alternation matches "twenty" inside "twenty-six".
const WORDS_RE = [...WORDS].sort((a, b) => b.length - a.length).join('|');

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
  // The break step overwrites role-scorer.mjs and restores it in a `finally`.
// `finally` does not run on SIGINT, so a maintainer who interrupts a DOCUMENTATION
// check could be left with a corrupted decision core and no warning. Restore on
// the signals too, then re-raise.
let pendingRestore = null;
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(sig, () => {
    if (pendingRestore) {
      try { fs.writeFileSync(pendingRestore.file, pendingRestore.bytes);
            console.error(`\nrestored ${pendingRestore.file} before exiting on ${sig}`); }
      catch (e) { console.error(`\nFAILED to restore ${pendingRestore.file}: ${e.message}`); }
    }
    process.exit(130);
  });
}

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
  const doctorTotal = dm ? Number(dm[2]) : -1;

  // ── 2c. the doc-checker's own self-test score ────────────────────────────
  // Not re-run here (that would recurse). Instead the recorded result is keyed
  // to a hash of the suite; if the suite changed, the record is stale and any
  // score quoted from it is unsupported.
  let selfTestCaught = null, selfTestTotal = null, selfTestStale = null;
  const stPath = path.join(REPO, 'reports/doc-checker-selftest.json');
  const stSrc  = path.join(REPO, 'scripts/score/check-doc-counts.injections.mjs');
  const asChild = process.env.DOC_CHECK_SELFTEST_CHILD === '1';
  if (!asChild && fs.existsSync(stPath) && fs.existsSync(stSrc)) {
    const rec = JSON.parse(fs.readFileSync(stPath, 'utf8'));
    const sha = createHash('sha256').update(fs.readFileSync(stSrc, 'utf8')).digest('hex').slice(0, 12);
    if (rec.suite_sha !== sha) {
      selfTestStale = 'the recorded self-test result predates the current injection suite'
        + ' - run: npm run score:gates:selftest';
    } else {
      if (rec.skipped || rec.scope === 'partial') {
        selfTestStale = `the recorded self-test skipped ${rec.skipped} injection(s), so its score covers less than the suite`
          + ' - re-run with the package present, or quote no self-test score';
      } else if (rec.stale) {
        selfTestStale = `the recorded self-test ran with ${rec.stale} stale anchor(s), so its score is not comparable`
          + ' - repair the anchors and re-run: npm run score:gates:selftest';
      } else { selfTestCaught = rec.caught; selfTestTotal = rec.total; }
    }
  }

  // ── 2b. the Python-test baseline, measured rather than remembered ────────
  // "45 Python test functions" was prose nobody re-counted; 46 slipped through.
  const nPy = Number(run('bash', ['-c',
    "grep -rhoE '^ *def test_[A-Za-z0-9_]+' data/80-days-to-stay/ats-scripts/tests/ 2>/dev/null | wc -l"]).trim());


  const CURRENT = new Set([`${PP}/${P}`, `${MK}/${M}`]);

  if (recipeCount) CURRENT.add(recipeCount);

  // ── the reproduce section quotes what happens when the scorer is BROKEN on
  //    purpose. Those figures are neither current nor history, so they are
  //    verified the only honest way: by performing the break and reading the
  //    result. Restored in a finally -- the working tree must be untouched.
  const scorer = path.join(REPO, 'scripts/score/role-scorer.mjs');
  const pristine = fs.readFileSync(scorer, 'utf8');
  const BROKEN = new Set();
  pendingRestore = { file: scorer, bytes: pristine };   // armed for the signal handlers
  try {
    fs.writeFileSync(scorer, pristine.replace(
      'const composite = voteSum * gateProduct;', 'const composite = voteSum + gateProduct;'));
    const out = run('node', ['scripts/score/gate-harness.mjs']);
    for (const m of out.matchAll(/→\s*(\d+)\/(\d+)\s*passed/g)) BROKEN.add(`${m[1]}/${m[2]}`);
    for (const m of out.matchAll(/mutation score\s*(\d+)\/(\d+)/g)) BROKEN.add(`${m[1]}/${m[2]}`);
  } finally {
    fs.writeFileSync(scorer, pristine);
    pendingRestore = null;
  }
  if (fs.readFileSync(scorer, 'utf8') !== pristine) {
    console.error('FATAL: failed to restore role-scorer.mjs'); process.exit(2);
  }
  console.log(`under the documented break: ${[...BROKEN].join(', ')}`);

  const ids = new Set([...data.properties.map((p) => p.id), ...data.mutants.map((m) => m.id)]);

  console.log(`live source of truth (regenerated): properties ${PP}/${P} · mutants ${MK}/${M}` +
    (recipeCount ? ` · doctor recipes ${recipeCount}` : '') + '\n');

  const problems = [];

  // ── 1b. the committed audits must EQUAL a fresh regeneration ─────────────
  // Counting numbers inside the audit could not see a rewritten `killed_by`
  // list or a tampered JSON field. Comparing whole artifacts can. Only the
  // timestamp may differ -- it is the one field a regeneration must change.
  {
    const stampless = (t) => t.replace(/"generated_at":\s*"[^"]*"/g, '"generated_at":"-"')
                              .replace(/\b\d{4}-\d{2}-\d{2}T[\d:.]+Z\b/g, '-');
    const pairs = [
      ['reports/generated/gate-harness-2026-08-16.md', auditMd],
      ['reports/generated/gate-harness-2026-08-16.json', jsonPath],
    ];
    for (const [rel, fresh] of pairs) {
      const shipped = path.join(REPO, rel);
      if (!fs.existsSync(shipped) || !fs.existsSync(fresh)) continue;
      if (stampless(fs.readFileSync(shipped, 'utf8')) !== stampless(fs.readFileSync(fresh, 'utf8'))) {
        problems.push([rel, 0, 'the committed audit differs from a fresh regeneration by more than its timestamp']);
      }
      const pkg = path.join(PKG, 'generated-audit' + path.extname(rel));
      if (fs.existsSync(pkg) && stampless(fs.readFileSync(pkg, 'utf8')) !== stampless(fs.readFileSync(fresh, 'utf8'))) {
        problems.push([`generated-audit${path.extname(rel)} (package)`, 0,
          'the shipped audit differs from a fresh regeneration by more than its timestamp']);
      }
    }
  }
  if (selfTestStale) problems.push(['(self-test)', 0, selfTestStale]);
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
    reexecuteTranscripts(label, all, problems,
      // Only the line that introduces the fence may mark it as history. A
      // three-line lookback meant a paragraph honestly disclosing a PAST mistake
      // exempted the CURRENT transcript printed beneath it -- the disclosure
      // bought amnesty for the thing it was disclosing.
      (openIdx) => {
        for (let k = openIdx - 1; k >= 0 && openIdx - k <= 2; k--) {
          if (!all[k].trim()) continue;
          // The LAST sentence before the fence is the one that introduces it.
          // Testing the whole paragraph meant a lead sentence disclosing a past
          // mistake exempted the current transcript printed underneath.
          const ss = sentences(all[k]).filter((x) => x.trim());
          const lead = ss.length ? ss[ss.length - 1] : all[k];
          return FENCE_MARKER.test(lead) && !PRESENT_TENSE.test(lead);
        }
        return false;
      });
    // A fenced transcript cannot carry a marker inside its own sentence -- it is
    // machine output. It is annotated by the prose that introduces it, so a fence
    // inherits "historical" from the three lines above its opening delimiter.
    // This is still a context test: the document must SAY the transcript is old.
    let fenceHistorical = false, inFence = false;
    joinWrapped(all).forEach((entry) => {
      const line = entry.text, i = entry.line - 1;
      if (/^\s*```/.test(line)) {
        if (!inFence) {
          // Same rule as re-execution: only the sentence that introduces the
          // fence may mark it. This scanner was left on the old three-line,
          // whole-line lookback, so a disclosure sentence still bought amnesty
          // for the numbers in the fence below it.
          fenceHistorical = false;
          for (let k = i - 1; k >= 0 && i - k <= 2; k--) {
            if (!all[k].trim()) continue;
            const ss = sentences(all[k]).filter((x) => x.trim());
            const lead = ss.length ? ss[ss.length - 1] : all[k];
            fenceHistorical = FENCE_MARKER.test(lead) && !PRESENT_TENSE.test(lead);
            break;
          }
        }
        inFence = !inFence;
        return;
      }
      // Markdown emphasis and Unicode fraction slashes are invisible to a reader
      // and fatal to a regex: **12**/**11** and 13⁄13 both walked through a check
      // that 12/11 and 13/13 would have failed. Flatten before scanning.
      const flat = (t) => t.replace(/[*_`~]+/g, '').replace(/[\u2044\u2215\uFF0F]/g, '/');
      for (const rawSent of sentences(line)) {
        const sent = flat(rawSent);
        const historical = (HISTORICAL_MARKER.test(sent) && !PRESENT_TENSE.test(sent)) || (inFence && fenceHistorical);
        // score-shaped tokens, spaced or not. Fences are NOT skipped.
        for (const m of sent.matchAll(/(?<![\w.\/-])(\d{1,3})\s*\/\s*(\d{1,3})(?![\w.\/-])/g)) {
          const tok = `${m[1]}/${m[2]}`;
          if (CURRENT.has(tok)) continue;
          // The break-state values (6/13, 8/11) are legitimate only in a sentence
          // that is explicitly ABOUT the documented break. The trigger list used to
          // include "mutation" and "fail", which appear in every sentence quoting a
          // mutation score -- so the headline could be falsified to 8/11 anywhere.
          if (BROKEN.has(tok) && /\b(documented break|break attempt|on purpose|deliberat\w*|broken copy|sed\b)/i.test(sent)) continue;
          // An inverted ratio used to be skipped as "a date". But 12/11 is not a
          // date, it is an impossible score, and skipping it let one through.
          // Only skip when it really looks like a date (d/m or m/d).
          // A ratio may be a date (8/16). But if the denominator is one of the
          // live totals, it is a score, and 12/11 is an impossible one. Skipping
          // every inverted pair as "a date" let 12/11 through.
          const denomIsTotal = [P, M, doctorTotal].includes(Number(m[2]));
          if (!denomIsTotal && Number(m[1]) > Number(m[2]) && Number(m[1]) <= 31 && Number(m[2]) <= 12) continue;
          if (historical) continue;                              // allowed only as stated history
          problems.push([label, i + 1,
            `"${m[0]}" is not a current value (${[...CURRENT].join(', ')}) and its sentence carries no historical marker`]);
        }
        // "each mutant carries one real regression" and "three were demanded by a
        // property" are not claims about the size of the suite. A total is plural,
        // is at least five, and does not sit in a distributive clause.
        const DISTRIBUTIVE = /\b(each|per|apiece|carries|carrying|demanded|exit code)\b/i;
        // Scoped to the four words before the number, not the whole sentence:
        // "asserts 12 properties, each drawn from Ch.11" used to disable the check
        // on "12" because the word "each" appeared later in a different clause.
        // Twelve characters, not forty: "each of the" qualifies a number, "Each run
        // asserts 99 properties" does not.
        const notATotalAt = (idx) => DISTRIBUTIVE.test(sent.slice(Math.max(0, idx - 12), idx))
          || /^\s*\S+\s+(were|was)\s+demanded/i.test(sent.slice(idx));
        // Digit form as well as word form: "12 mutants" used to slip because
        // only nine..fourteen were covered.
        // The self-test score, quoted in words, checked against the recorded run.
        // It is deliberately not written as a ratio: a bare N/M would have to be
        // a "current value" for the ratio check, and the two scores are unrelated.
        // Only sentences that are actually about the self-test. Keying on "caught" or
        // "defects" alone made every ordinary sentence a candidate; keying on
        // "planted" alone let "plants" walk through.
        if (!asChild && /(self-?test|injection|inject\w*|plant\w*|check-doc-counts|score:gates:selftest)/i.test(sent)) {
          for (const m of sent.matchAll(new RegExp(String.raw`\b(${WORDS_RE})\b`, 'gi'))) {
            const n = WORD_VALUE(m[1]);
            if (n < 5) continue;   // small numbers in these sentences are prose, not scores
            const claimsCaught = /\b(caught|catches|detected)\b/i.test(sent.slice(m.index));
            const ok = claimsCaught
              ? n === selfTestCaught || (n === selfTestTotal && /^\s*(planted|defects|injections)/i.test(sent.slice(m.index + m[1].length)))
              : n === selfTestCaught || n === selfTestTotal;
            if (!ok && (!HISTORICAL_MARKER.test(sent) || PRESENT_TENSE.test(sent))) {
              problems.push([label, i + 1, `self-test sentence says "${m[1]}" but the recorded run is ` +
                (selfTestCaught == null ? 'absent - run npm run score:gates:selftest' : `${selfTestCaught} caught of ${selfTestTotal}`)]);
            }
          }
        }
        // A ratio expressed as a percentage was unchecked entirely.
        for (const m of sent.matchAll(/\b(\d{1,3})\s*(?:%|percent)\s+of\s+(?:the\s+)?((?:\w+\s+){0,3}?)(propert\w+|mutants?|regressions?|invariants?)/gi)) {
          const want = /propert|invariant/i.test(m[3]) ? P : M;
          const pct = Math.round(100 * (/propert|invariant/i.test(m[3]) ? PP / P : MK / M));
          if (Number(m[1]) !== pct && (!HISTORICAL_MARKER.test(sent) || PRESENT_TENSE.test(sent))) {
            problems.push([label, i + 1, `says "${m[0].trim()}" but the live figure is ${pct}% (${/propert|invariant/i.test(m[3]) ? PP : MK} of ${want})`]);
          }
        }
        for (const m of sent.matchAll(/\b(\d{1,3})\s+Python test functions?\b/g)) {
          if (Number(m[1]) !== nPy && (!HISTORICAL_MARKER.test(sent) || PRESENT_TENSE.test(sent))) {
            problems.push([label, i + 1, `says "${m[0]}" but a live count finds ${nPy}`]);
          }
        }
        for (const m of sent.matchAll(/\b(\d{1,3})\s+((?:\w+\s+){0,3}?)(propert(?:ies)|propert(?:y|ies)[ -](?:checks|probes|tests)|mutants|regressions|invariants|assertions|gate[ -](?:checks|probes|tests)|probes|scenarios|cases)\b/gi)) {
          if (notATotalAt(m.index)) continue;
          if (/\bfiles?\b/i.test(m[2])) continue;
          if (Number(m[1]) < 2) continue;
          const want = /propert|invariant/i.test(m[3]) ? P : M;
          if (Number(m[1]) !== want && (!HISTORICAL_MARKER.test(sent) || PRESENT_TENSE.test(sent))) {
            problems.push([label, i + 1, `says "${m[0].trim()}" but the harness has ${want}`]);
          }
        }
        // Allow up to three intervening words: "twelve gate properties" used to slip.
        for (const m of sent.matchAll(new RegExp(String.raw`\b(${WORDS_RE})\s+((?:\w+\s+){0,5}?)(propert(?:ies)|propert(?:y|ies)[ -](?:checks|probes|tests)|mutants|regressions|invariants|assertions|gate[ -](?:checks|probes|tests)|probes|scenarios|cases)`, 'gi'))) {
          if (notATotalAt(m.index)) continue;
          if (WORD_VALUE(m[1]) < 2) continue;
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

  // ── 2d. kill attributions asserted in prose must match the report ────────
  // "M1 is killed by G7 alone" used every-id-exists and said something false.
  const killedBy = new Map(data.mutants.map((m) => [m.id, new Set(m.killed_by || [])]));
  for (const [label, abs] of files) {
    if (!fs.existsSync(abs)) continue;
    fs.readFileSync(abs, 'utf8').split('\n').forEach((line, i) => {
      for (const m of line.matchAll(/\b(M\d{1,2})\b[^.\n]{0,60}?\bkilled by\b([^.\n]*)/gi)) {
        const want = killedBy.get(m[1].toUpperCase());
        if (!want) continue;
        const claimed = [...m[2].matchAll(/\b(G\d{1,2})\b/g)].map((x) => x[1]);
        if (!claimed.length) continue;
        const wrong = claimed.filter((g) => !want.has(g));
        if (wrong.length) {
          problems.push([label, i + 1,
            `says ${m[1]} is killed by ${wrong.join(', ')}, but the run reports ${[...want].join(', ') || 'no killer'}`]);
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
  // Without upstream there is no meaningful file count to compare against, and
  // manufacturing one is worse than skipping the check.
  const skipDiffChecks = !BASE;
  const nFiles = BASE
    ? run('git', ['diff', `${BASE}...HEAD`, '--name-only']).trim().split('\n').filter(Boolean).length
    : null;
  if (nFiles === null) {
    console.log('note: no upstream/main, origin/main or main to compare against — file-count and');
    console.log('      transcript checks that need a base are skipped on this clone.\n');
  }
  for (const [label, abs] of files) {
    if (skipDiffChecks || !fs.existsSync(abs)) continue;
    fs.readFileSync(abs, 'utf8').split('\n').forEach((line, i) => {
      // Scope the marker test to the SENTENCE, not the line. Testing the whole
      // line let one clause's "previously" excuse a stale claim in another --
      // the same clause-bleed bug fixed in the slash check above and left here.
      // It was live: the package README's only file-count claim sat in a
      // paragraph containing "previously", so the check exempted it.
      // Markdown emphasis and Unicode fraction slashes are invisible to a reader
      // and fatal to a regex: **12**/**11** and 13⁄13 both walked through a check
      // that 12/11 and 13/13 would have failed. Flatten before scanning.
      const flat = (t) => t.replace(/[*_`~]+/g, '').replace(/[\u2044\u2215\uFF0F]/g, '/');
      for (const rawSent of sentences(line)) {
        const sent = flat(rawSent);
        // Only sentences actually talking about the change set. "0 files matching
        // *.test.*" is a statement about the test baseline, not about the diff.
        if (!/\b(diff|PR|pull request|branch|change ?set|contribution|commit|adds?|added|this work|touches)\b/i.test(sent)) continue;
        for (const m of sent.matchAll(/\b(\d{1,3})\s+files\b/g)) {
          if (Number(m[1]) !== nFiles && (!HISTORICAL_MARKER.test(sent) || PRESENT_TENSE.test(sent))) {
            problems.push([label, i + 1, `claims "${m[0]}" but the diff against ${BASE} has ${nFiles}`]);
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
  if (!PKG_PRESENT) {
    console.log('note: CAPSTONE_PACKAGE_DIR is not set and no package was found, so the six package');
    console.log('      documents were NOT scanned. This run covers the repository only.\n');
  }
  console.log(`ok — every count in ${PKG_PRESENT ? 'every document' : 'every repository document'} matches a live run;`);
  console.log('     non-current values appear only in sentences marked as history;');
  console.log('     every property/mutant referenced exists, and every one that exists is described.');
}

main();
