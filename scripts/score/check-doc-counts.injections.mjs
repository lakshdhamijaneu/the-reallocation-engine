// Self-test for check-doc-counts.mjs: plant a known defect, require the checker
// to REPORT it, restore the file. Varies placement as well as value -- re-injecting
// the same defects into the same sentences only proves the checker remembers them.
// A crash counts as a MISS, not a catch: an early version of this file scored the
// checker 14/14 while it was throwing ReferenceError on every single run.
import { execSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
// fileURLToPath, not .pathname: a checkout path containing a space arrives
// percent-encoded and every spawn fails with ENOENT.
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// [label, file, find, replace] -- 14 injections, incl. placement variation across all 6 package docs
// The shipped package lives outside the repository. When it is absent its
// injections are SKIPPED and the denominator shrinks accordingly, so a reader
// who clones only the repository still gets a real, if smaller, score -- rather
// than the abort this used to produce.
const P = process.env.CAPSTONE_PACKAGE_DIR || path.join(os.homedir(), "Desktop", "capstone-submission");
const PKG_PRESENT = fs.existsSync(P);
// Derive the anchor from the live diff. Hardcoding "11 files" here meant that
// updating the count silently turned A1 into a SKIP -- the F2 anchor-drift
// failure, inside the tool written to demonstrate it.
// Anchors keyed to literal counts went stale the moment the suite grew: fifteen
// of them stopped matching in a single commit and the run reported a score built
// from seven. Derive every count-bearing anchor from the live audit instead.
let AUD;
try { AUD = JSON.parse(execSync('node scripts/score/gate-harness.mjs --json', {cwd:R, encoding:'utf8'})); }
catch (e) {
  console.error('cannot run the harness, so the checker cannot be self-tested:', e.message.split('\n')[0]);
  process.exit(5);
}
const NP = AUD.properties_total, NM = AUD.mutants_total;
const WORDS = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve',
  'thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
// Pick identifiers that actually appear in the file being injected. Deriving an
// id arithmetically (G[total-3]) went stale the moment the suite grew, which is
// the anchor-drift failure this suite exists to report -- committed inside it.
const idIn = (file, prefix) => {
  const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  const found = [...text.matchAll(new RegExp(`\\b(${prefix}\\d{1,2})\\b`, 'g'))].map((m) => m[1]);
  return found.length ? found[found.length - 1] : `${prefix}1`;
};
let NF = null;
try {
  NF = execSync('git diff upstream/main...HEAD --name-only', {cwd:R, encoding:'utf8'})
    .trim().split('\n').filter(Boolean).length;
} catch {
  // No upstream remote: the file-count injection cannot be built. It is skipped,
  // loudly, rather than crashing the suite on the maintainer's machine.
  NF = null;
}
const T = [
 // Each entry targets a DISTINCT rule. An earlier version of this list ran six
 // injections through the same ratio check and counted them as six results;
 // two of its labels also named classes they did not actually plant.
 ...(NF === null ? [] : [[`A1  file-count claim inside a paragraph containing a marker word`, P+'/README.md', `its diff is ${NF} files`, `its diff is ${NF-1} files`]]),
 ['A2  inverted ratio presented as a score (date heuristic must not excuse it)', R+'/reports/gate-harness-portfolio-piece.md', `mutation score ${NM}/${NM}, none survived`, `mutation score ${NM+1}/${NM}, none survived`],
 ['A3  adjective between the number and the noun it counts', R+'/scripts/score/gate-harness.card.md', `kills ${WORDS[NM]} named regressions`, `kills ${WORDS[NM+1]} named textual regressions`],
 ['A4  lowercased identifier that does not exist', R+'/recipes/case-gate-behavior-harness.md', idIn(R+'/recipes/case-gate-behavior-harness.md','G'), `g${NP+1}`],
 ['A5  stale count in a package document (not the package README)', P+'/PORTFOLIO-PIECE.md', `mutation score ${NM}/${NM}, none survived`, `mutation score ${NM-1}/${NM}, none survived`],
 ['A6  word-form count in a package document', P+'/gate-harness.card.md', `kills ${WORDS[NM]} named regressions`, `kills ${WORDS[NM-1]} named regressions`],
 ['A7  lowercased mutant identifier in the package recipe', P+'/case-gate-behavior-harness.md', idIn(P+'/case-gate-behavior-harness.md','M'), `m${NM+1}`],
 ['A8  count written with spaces around the slash', R+'/reports/gate-harness-honest-run-2026-08-16.md', `${NP}/${NP} passed`, `${NP+1} / ${NP+1} passed`],
 ['A9  tampered generated audit (markdown)', R+'/reports/generated/gate-harness-2026-08-16.md', `${NM}/${NM}`, `${NM}/${NM+1}`],
 ['A10 tampered generated audit (JSON) — the artifact the AI consumer reads', R+'/reports/generated/gate-harness-2026-08-16.json', `"mutants_killed": ${NM}`, '"mutants_killed": 4'],
 ['A11 fabricated killed_by attribution using ids that all exist', R+'/reports/generated/gate-harness-2026-08-16.md', `| ${(AUD.mutants.find((m) => m.id === 'M1').killed_by || []).join(', ')} |`, '| G7, G10, G12 |'],
 ['A12 digit-form count where only word forms used to be checked', R+'/logs/RUN_LOG.md', `${NM} mutants`, `${NM+1} mutants`],
 ['A13 Python-test baseline moved off its live count', R+'/reports/gate-harness-portfolio-piece.md', '45 Python test functions', '46 Python test functions'],
 ['A14 doctor recipe count moved off its live value', R+'/reports/gate-harness-honest-run-2026-08-16.md', 'recipes: 43/43', 'recipes: 41/43'],
 ['A15 stale ratio in a sentence whose only "marker" is the ordinary word "before"', R+'/scripts/score/gate-harness.card.md', `A mutation score of ${NM}/${NM} means`, `A clean tree reports a mutation score of ${NM+1}/${NM+1} before you touch anything, which means`],
 ['A16 the break-state value 8/11 quoted as if it were the headline', R+'/reports/gate-harness-portfolio-piece.md', `mutation score ${NM}/${NM}, none survived`, `mutation score ${AUD.mutants_total-3}/${NM}, none survived`],
 ['A17 markdown emphasis splitting a ratio: **12**/**11**', R+'/scripts/score/gate-harness.card.md', `A mutation score of ${NM}/${NM} means`, `A mutation score of **${NM+1}**/**${NM}** means`],
 ['A18 Unicode fraction slash (U+2044) instead of ASCII', R+'/scripts/score/gate-harness.card.md', `A mutation score of ${NM}/${NM} means`, `A mutation score of 2\u2044${NM} means`],
 ['A19 count expressed as a percentage', R+'/scripts/score/gate-harness.card.md', `kills ${WORDS[NM]} named regressions`, 'kills 64% of named regressions'],
 ['A20 noun outside the original whitelist ("assertions")', R+'/scripts/score/gate-harness.card.md', `kills ${WORDS[NM]} named regressions`, `ships 40 assertions and kills ${WORDS[NM]} named regressions`],
 ['A21 word-form count below the old floor of nine', R+'/scripts/score/gate-harness.card.md', `kills ${WORDS[NM]} named regressions`, 'kills six named regressions'],
 ['A22 word-form count above the old ceiling of fourteen', R+'/scripts/score/gate-harness.card.md', `kills ${WORDS[NM]} named regressions`, 'kills twenty named regressions'],
 ...(NF === null ? [] : [['A23 line deleted from a pasted git transcript, count left untouched', R+'/reports/gate-harness-honest-run-2026-08-16.md', 'scripts/score/gate-harness.card.md\nscripts/score/gate-harness.mjs\n', '']]),
 ['A24 fabricated machine output inside an unmarked fence', R+'/reports/gate-harness-honest-run-2026-08-16.md', 'PASS  G1  ', 'PASS  G1  NOT REALLY '],
 ['A25 stale count in the repository README, which used to be unscanned', R+'/README.md', '## ', '## The gate harness asserts 99 properties (mutation score 1/99)\n\n## '],
 // Kept deliberately even though it is not caught: a suite that only plants
 // defects it can detect is a suite that reports its own imagination.
 ['A26 one valid identifier written where another was meant (G3 for G13)', R+'/scripts/score/gate-harness.card.md', idIn(R+'/scripts/score/gate-harness.card.md','G'), 'G3'],
];

// Child runs are marked so the checker skips exactly one clause: the self-test
// score, which THIS run is in the middle of computing and cannot yet validate.
// Everything else in the checker is exercised normally. The consequence is
// stated plainly: the self-test-score check is the one rule this suite does not
// itself test.
const ENV = { ...process.env, DOC_CHECK_SELFTEST_CHILD: '1' };

// A dirty baseline makes every injection "fail" for free and the score meaningless.
// This is the analogue of running a test before the fix: if it is already red,
// its going red proves nothing. An earlier version of this suite scored the checker
// as perfect while the untouched tree was already failing on an unrelated line.
try { execSync('npm run score:gates:docs', {cwd:R, stdio:'pipe', env:ENV}); }
catch (e) {
  const out = ((e.stdout||'') + (e.stderr||'')).toString();
  console.error('BASELINE DIRTY - the checker already fails on the untouched tree.');
  console.error('Every injection would score as caught for the wrong reason. Fix this first:\n');
  console.error(out.split('\n').filter((l) => /^\s{2,}\S/.test(l)).slice(0, 8).join('\n'));
  process.exit(3);
}

let caught=0, stale=0, skipped=0;
for (const [label,f,find,repl] of T) {
  if (!fs.existsSync(f)) { console.log(`SKIP  ${label} (no file -- package not present)`); skipped++; continue; }
  const orig = fs.readFileSync(f,'utf8');
  // An unmatched anchor is an ERROR, never a quiet pass: it shrinks the suite
  // while the score stays flat. Same rule the mutation harness applies to itself.
  if (!orig.includes(find)) { console.log(`ERROR ${label} -- anchor "${find}" not found; injection did not run`); stale++; continue; }
  fs.writeFileSync(f, orig.replace(find, repl));
  let out='', ok=false;
  try { out = execSync('npm run score:gates:docs', {cwd:R, encoding:'utf8', stdio:'pipe', env:ENV}); ok=true; }
  catch (e) { out = (e.stdout||'') + (e.stderr||''); }
  fs.writeFileSync(f, orig);
  // Verify the restore byte-for-byte. This suite edits files inside the graded
  // submission package; leaving one corrupted because a write half-succeeded is
  // a worse outcome than any score it could report.
  if (fs.readFileSync(f, 'utf8') !== orig) {
    console.error(`FATAL: ${f} was not restored to its original bytes. Restore it before doing anything else.`);
    process.exit(4);
  }
  // A crash is NOT a catch. Only a reported problem counts.
  const detected = !ok && /FAIL — \d+ problem/.test(out);
  const crashed  = !ok && !detected;
  if (detected) caught++;
  console.log(`${detected?'caught    ':(crashed?'!!! CRASH ':'*** SLIPPED')}  ${label}`);
}
// Injections dropped at BUILD time (they need an upstream remote) never reach the
// skip counter, so the printed denominator understated its own shrinkage -- F2,
// inside the suite that names F2. Count them.
const notBuildable = 26 - T.length;
const applicable = T.length - skipped;
// Record the result so the doc checker can validate any self-test score quoted
// in prose against a real run -- keyed to a hash of THIS file, so adding an
// injection immediately makes every recorded score stale instead of silently wrong.
const suiteSha = createHash('sha256').update(fs.readFileSync(new URL(import.meta.url), 'utf8')).digest('hex').slice(0, 12);
// Write the record ONLY for a full run. A partial run on a maintainer's clone
// used to overwrite the committed record with a reduced-scope score, leaving a
// tracked file modified and making the very next `score:gates:docs` fail with an
// instruction the maintainer cannot follow ("re-run with the package present" --
// the package is the author's Desktop). A partial run now reports its score and
// leaves the record alone.
if (skipped || stale) {
  console.log('\nrecord not written: this run was partial, and a partial score must not stand in for a full one.');
} else fs.writeFileSync(path.join(R, 'reports/doc-checker-selftest.json'),
  // Deliberately no timestamp: a record that changes on every run leaves the
  // working tree dirty and makes `git status` useless as a cleanliness signal --
  // the same reason the audit is regenerated to a temp directory. The suite hash
  // is the identity that matters; if it matches, the score is current.
  JSON.stringify({ caught, total: applicable, skipped, stale, suite_sha: suiteSha,
                   // The hash covers the suite, not the environment. A run with
                   // skipped injections has a smaller denominator and the same
                   // hash, so the record must carry the skip count and the reader
                   // must refuse a reduced-scope score -- otherwise the dimension
                   // vanishes while the number stays flat, which is F2 exactly.
                   scope: 'full' }, null, 2) + '\n');
console.log(`\n${caught}/${applicable} caught` +
  (skipped ? ` (${skipped} skipped: package not on this machine)` : '') +
  (notBuildable ? ` (${notBuildable} not built: they need an upstream remote)` : '') +
  (stale ? ` -- ${stale} STALE ANCHOR(S); the score is not comparable` : ''));
process.exit(stale ? 2 : 0);
