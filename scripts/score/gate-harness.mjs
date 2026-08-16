#!/usr/bin/env node
// gate-harness.mjs — gate-behaviour test harness for the Bayesian Role Scorer.
// Book chapters: Ch.11 (the scorer and why gates are multipliers) + Ch.16 (the
// honest run, and "if a gate has no failure path, it is not a gate, it is
// decoration").
//
// THE GAP THIS CLOSES
// The repo ships a decision core (scripts/score/role-scorer.mjs) and no tests.
// Ch.11's central claim is structural, not numeric: liveness and timeline are
// GATES — multipliers — so a ghost posting or an impossible start date zeroes
// the composite no matter how strong the votes. Nothing in the repo checked
// that this stayed true. The named build failure is the "gate-as-vote" bug:
// gates quietly demoted to weighted addends, at which point a dead posting with
// strong sponsorship scores Apply and the pipeline recommends a job that does
// not exist.
//
// WHY A PLAIN TEST FILE WOULD NOT HAVE BEEN HONEST
// role-scorer.mjs is currently CORRECT. Assertions written against correct code
// pass on the day they are written and prove nothing about whether they would
// notice the bug returning. So this harness has two halves:
//
//   1. PROPERTIES — invariants asserted against the real scorer.
//   2. MUTANTS    — deliberately broken copies of the scorer, each carrying one
//                   real regression. A property suite that does not KILL every
//                   mutant is decoration. Mutation score is reported, not
//                   claimed.
//
// Every number this script prints is counted by this script from its own run.
// Nothing here is estimated, remembered, or copied from prose.
//
//   node scripts/score/gate-harness.mjs                 # properties + mutants
//   node scripts/score/gate-harness.mjs --properties    # properties only
//   node scripts/score/gate-harness.mjs --mutants       # mutation run only
//   node scripts/score/gate-harness.mjs --audit reports/gate-harness-audit.md
//   node scripts/score/gate-harness.mjs --json          # machine-readable
//
// Exit 0 only when every property passes on the real scorer AND every mutant
// is killed. Any surviving mutant is a hole in the suite and fails the run.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCORER = path.join(HERE, 'role-scorer.mjs');
const REPO = path.resolve(HERE, '..', '..');

// ───────────────────────────────────────────────────────────────────────────
// Fixtures. Fictional/public only — the Ch.11 worked example plus synthetic
// roles built here. No data/ats/ content, no real employer, no PII.
// ───────────────────────────────────────────────────────────────────────────
const role = (over = {}) => ({
  role_id: 'synthetic',
  company: 'Fictional Corp',
  title: 'Synthetic role',
  sponsorship: { p: 0.9, tier: 'Proven', source: 'record' },
  fit: { p: 0.8, source: 'model-judgment' },
  liveness: { factor: 1.0, source: 'record' },
  timeline: { factor: 1.0, source: 'your-input' },
  ...over,
});

// the vote grid used by the "no vote combination can outvote a closed gate"
// properties: 0, 0.5, 1 on each of the three vote channels = 27 combinations.
const VOTE_GRID = [];
for (const s of [0, 0.5, 1]) {
  for (const f of [0, 0.5, 1]) {
    for (const q of [0, 0.5, 1]) {
      VOTE_GRID.push({ s, f, q });
    }
  }
}
const gridRole = ({ s, f, q }, over = {}) => role({
  sponsorship: { p: s, tier: 'Proven', source: 'record' },
  fit: { p: f, source: 'model-judgment' },
  role_quality: { p: q, source: 'record' },
  ...over,
});

const NEEDS_SPONSOR_PROFILE = { authorization: 'F-1 STEM OPT, needs H-1B sponsorship' };
const NO_SPONSOR_PROFILE = { authorization: 'US citizen' };

// ───────────────────────────────────────────────────────────────────────────
// PROPERTIES. Each is a named invariant from Ch.11. `mod` is the scorer under
// test — the real one, or a mutant. Returning a string = failure message.
// ───────────────────────────────────────────────────────────────────────────
const PROPERTIES = [
  {
    id: 'G1',
    name: 'a closed liveness gate zeroes the composite for every vote combination',
    chapter: 'Ch.11 — gates are multipliers',
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      for (const v of VOTE_GRID) {
        const r = mod.scoreRole(gridRole(v, { liveness: { factor: 0, source: 'record' } }), w, needsSponsor);
        if (r.composite !== 0) {
          return `votes(s=${v.s},f=${v.f},q=${v.q}) with liveness 0 gave composite ${r.composite}, expected 0`;
        }
      }
      return null;
    },
  },
  {
    id: 'G2',
    name: 'a closed timeline gate zeroes the composite for every vote combination',
    chapter: 'Ch.11 — an impossible start date is not a penalty, it is a stop',
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      for (const v of VOTE_GRID) {
        const r = mod.scoreRole(gridRole(v, { timeline: { factor: 0, source: 'your-input' } }), w, needsSponsor);
        if (r.composite !== 0) {
          return `votes(s=${v.s},f=${v.f},q=${v.q}) with timeline 0 gave composite ${r.composite}, expected 0`;
        }
      }
      return null;
    },
  },
  {
    id: 'G3',
    name: 'a closed gate forces Skip — it cannot be outvoted',
    chapter: 'Ch.11 — the gate-as-vote bug',
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      const best = { s: 1, f: 1, q: 1 };
      for (const gate of ['liveness', 'timeline']) {
        const r = mod.scoreRole(
          gridRole(best, { [gate]: { factor: 0, source: 'record' } }), w, needsSponsor);
        if (r.machine_recommendation !== 'Skip') {
          return `maximum votes with ${gate}=0 recommended ${r.machine_recommendation}, expected Skip`;
        }
        if (!/gated/i.test(r.reason)) {
          return `${gate}=0 produced reason "${r.reason}" — it should name the closed gate`;
        }
      }
      return null;
    },
  },
  {
    id: 'G4',
    name: 'the gate acts multiplicatively: halving a gate halves the composite',
    chapter: 'Ch.11 — multiplier, not addend',
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      for (const gate of ['liveness', 'timeline']) {
        const full = mod.scoreRole(role({ [gate]: { factor: 1.0, source: 'record' } }), w, needsSponsor);
        const half = mod.scoreRole(role({ [gate]: { factor: 0.5, source: 'record' } }), w, needsSponsor);
        const expected = full.composite / 2;
        if (Math.abs(half.composite - expected) > 1e-9) {
          return `${gate} 1.0→0.5 moved composite ${full.composite}→${half.composite}, expected ${expected} (multiplicative)`;
        }
      }
      return null;
    },
  },
  {
    id: 'G5',
    name: 'both gates compose: the composite scales by their product',
    chapter: 'Ch.11 — Composite = Σ(vote·weight) × liveness × timeline',
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      const open = mod.scoreRole(role(), w, needsSponsor);
      const both = mod.scoreRole(role({
        liveness: { factor: 0.5, source: 'record' },
        timeline: { factor: 0.4, source: 'your-input' },
      }), w, needsSponsor);
      const expected = open.composite * 0.5 * 0.4;
      if (Math.abs(both.composite - expected) > 1e-9) {
        return `gates 0.5×0.4 gave ${both.composite}, expected ${expected.toFixed(6)}`;
      }
      if (Math.abs(both.trace.gate_product - 0.2) > 1e-9) {
        return `trace.gate_product ${both.trace.gate_product}, expected 0.2`;
      }
      return null;
    },
  },
  {
    id: 'G6',
    name: 'a near-dead posting is gated, and a healthy one is not',
    chapter: 'Ch.16 — a gate with no failure path is decoration',
    // NOTE: this property deliberately pins ABSOLUTE liveness values rather than
    // reading CONFIG.gate_zero from the module under test. The first version read
    // the config — so when mutant M5 lowered gate_zero to 0, the property moved
    // with the bug and M5 survived the mutation run. A test that re-derives its
    // expectation from the code it is testing cannot fail. See the audit's
    // "break attempt" section.
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      // 2% liveness is a posting the scanner has all but declared dead.
      const nearDead = mod.scoreRole(role({ liveness: { factor: 0.02, source: 'record' } }), w, needsSponsor);
      if (nearDead.machine_recommendation !== 'Skip' || !/gated/i.test(nearDead.reason)) {
        return `liveness 0.02 (near-dead) was not gated: ${nearDead.machine_recommendation} — "${nearDead.reason}"`;
      }
      // a healthy posting must not trip the gate, or the gate is not a gate.
      const healthy = mod.scoreRole(role({ liveness: { factor: 0.9, source: 'record' } }), w, needsSponsor);
      if (/gated/i.test(healthy.reason)) {
        return `liveness 0.9 (healthy) was gated — "${healthy.reason}"`;
      }
      // and the configured threshold must sit between them, or the two checks
      // above are not actually exercising the boundary they claim to.
      const z = mod.CONFIG.gate_zero;
      if (!(z >= 0.02 && z < 0.9)) {
        return `gate_zero is ${z}; the near-dead/healthy probes (0.02 / 0.9) no longer bracket it`;
      }
      return null;
    },
  },
  {
    id: 'G7',
    name: 'a profile that does not need sponsorship zeroes the sponsorship weight',
    chapter: 'Ch.11 — weights are a function of the profile, not constants',
    run(mod) {
      const needs = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      const doesnt = mod.applyProfile(mod.CONFIG.weights, NO_SPONSOR_PROFILE);
      if (needs.needsSponsor !== true) return 'an F-1 profile was read as not needing sponsorship';
      if (doesnt.needsSponsor !== false) return 'a citizen profile was read as needing sponsorship';
      if (doesnt.w.sponsorship !== 0) {
        return `citizen profile kept sponsorship weight ${doesnt.w.sponsorship}, expected 0`;
      }
      const r = mod.scoreRole(
        role({ sponsorship: { p: 0, tier: 'None', source: 'record' } }), doesnt.w, doesnt.needsSponsor);
      const sponsorContribution = r.trace.votes.find((v) => v.factor === 'sponsorship');
      if (sponsorContribution && sponsorContribution.contribution !== 0) {
        return `non-sponsor profile still gave sponsorship a contribution of ${sponsorContribution.contribution}`;
      }
      return null;
    },
  },
  {
    id: 'G8',
    name: 'an override without a documented reason is ignored and flagged',
    chapter: 'Ch.11 — an override without a reason is just ignoring the math',
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      const r = mod.scoreRole(role({
        sponsorship: { p: 0, tier: 'None', source: 'record' },
        fit: { p: 0.1, source: 'model-judgment' },
        override: { decision: 'Apply', reason: '   ' },
      }), w, needsSponsor);
      if (r.recommendation === 'Apply') return 'a reasonless override was applied';
      if (!r.override?._warning) return 'a reasonless override was dropped silently, with no warning on the record';
      return null;
    },
  },
  {
    id: 'G9',
    name: 'an override with a reason is applied but the machine call is preserved',
    chapter: 'Ch.11 — override with a documented reason; keep the arithmetic visible',
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      const r = mod.scoreRole(role({
        sponsorship: { p: 0, tier: 'None', source: 'record' },
        fit: { p: 0.1, source: 'model-judgment' },
        override: { decision: 'Apply', reason: 'Hiring manager confirmed sponsorship began last month; LCA record lags.' },
      }), w, needsSponsor);
      if (r.recommendation !== 'Apply') return `a documented override was not applied (got ${r.recommendation})`;
      if (r.machine_recommendation === 'Apply') return 'the machine recommendation was overwritten — the arithmetic is no longer auditable';
      return null;
    },
  },
  {
    id: 'G10',
    name: 'every emitted term carries a source label from the allowed vocabulary',
    chapter: 'Ch.11 — a recommendation you cannot trace to its sources is one to distrust',
    run(mod) {
      const allowed = new Set(Object.values(mod.SRC));
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      const r = mod.scoreRole(gridRole({ s: 0.9, f: 0.8, q: 0.7 }), w, needsSponsor);
      for (const v of r.trace.votes) {
        if (!allowed.has(v.source)) return `vote "${v.factor}" carried source "${v.source}", not in {${[...allowed].join(', ')}}`;
      }
      for (const g of r.trace.gates) {
        if (!allowed.has(g.source)) return `gate "${g.factor}" carried source "${g.source}", not in {${[...allowed].join(', ')}}`;
      }
      if (!r.trace.arithmetic.includes('×')) return 'trace.arithmetic does not show the gate multiplication';
      return null;
    },
  },
  {
    id: 'G13',
    name: 'a gate can dampen or zero a composite, never amplify it',
    chapter: 'Ch.11 — liveness and timeline are multipliers, not boosters',
    // A gate factor outside [0,1] is malformed input, and the scorer used to apply it
    // unchecked: liveness 5 turned a 0.555 composite into 2.775 and kept the Apply.
    // All twelve earlier properties passed while that was true, because every one of
    // them fed the gate a well-formed value between 0 and 1. This property asks the
    // question none of the others do: what does a MALFORMED upstream feed do to the
    // arithmetic? Ch.11 gives a gate no power to amplify, so anything above 1 is out
    // of contract regardless of which feed produced it.
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      const base = mod.scoreRole(role(), w, needsSponsor).composite;
      for (const bad of [1.8, 5, 100]) {
        const r = mod.scoreRole(role({ liveness: { factor: bad, source: 'record' } }), w, needsSponsor);
        if (r.composite > base + 1e-9) {
          return `liveness ${bad} AMPLIFIED the composite ${base} → ${r.composite}; a gate must never raise a score`;
        }
        if (!r.trace.gates_out_of_range?.some((g) => g.gate === 'liveness')) {
          return `liveness ${bad} was accepted without being recorded in trace.gates_out_of_range`;
        }
      }
      const neg = mod.scoreRole(role({ timeline: { factor: -1, source: 'your-input' } }), w, needsSponsor);
      if (neg.composite < 0) return `timeline -1 produced a negative composite ${neg.composite}`;
      if (neg.machine_recommendation !== 'Skip') return `timeline -1 recommended ${neg.machine_recommendation}, expected Skip`;
      // and a well-formed gate must NOT be reported as out of range
      const okr = mod.scoreRole(role({ liveness: { factor: 0.7, source: 'record' } }), w, needsSponsor);
      if (okr.trace.gates_out_of_range?.length) return 'a valid gate factor of 0.7 was flagged out-of-range';
      return null;
    },
  },
  {
    id: 'G14',
    name: 'a supplied source label is preserved, never rewritten as a record',
    chapter: 'DATA_CONTRACT.md — provenance is data, not decoration',
    // G10 only checks that every label is IN the allowed vocabulary. A label that
    // is valid but WRONG passes it: relabel a model judgment as `record` and the
    // audit trail now claims a record exists that does not. That is the same class
    // as the G12 defect this contribution already found and fixed -- absence of
    // evidence printed as evidence -- and nothing covered it.
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      const cases = [
        ['sponsorship', 'model-judgment'], ['sponsorship', 'your-input'],
        ['fit', 'record'], ['fit', 'your-input'],
      ];
      for (const [key, label] of cases) {
        const r = mod.scoreRole(role({ [key]: { p: 0.7, tier: 'Proven', source: label } }), w, needsSponsor);
        const got = r.trace.votes.find((v) => v.factor === key)?.source;
        if (got !== label) return `${key} was supplied source "${label}" but the trace reports "${got}"`;
      }
      // BOTH gates. An earlier version of this property checked liveness only,
      // and a mutant that relabelled the timeline gate survived it -- a property
      // named "a supplied source label is preserved" covering half the gates.
      for (const gate of ['liveness', 'timeline']) {
        for (const label of ['model-judgment', 'your-input', 'record']) {
          const r = mod.scoreRole(role({ [gate]: { factor: 0.8, source: label } }), w, needsSponsor);
          const got = r.trace.gates.find((g) => g.factor === gate)?.source;
          if (got !== label) return `${gate} was supplied source "${label}" but the trace reports "${got}"`;
          if (r.trace.gates.find((g) => g.factor === gate)?.defaulted) {
            return `${gate} was supplied a factor by a caller but is reported as defaulted`;
          }
        }
      }
      return null;
    },
  },
  {
    id: 'G15',
    name: 'the Apply boundary sits where Ch.11 puts it, and the Consider floor has not drifted from its shipped placeholder',
    chapter: 'Ch.11 — decision threshold near 0.3',
    // Pinned to ABSOLUTE composites. Reading the thresholds out of CONFIG would
    // reproduce the M5 failure: a property that re-derives its expectation from
    // its subject moves with the subject and can never fail.
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      // Sweep a gate to walk the composite down through both boundaries and record
      // where the recommendation actually changes.
      let applyEdge = null, considerEdge = null, prev = null;
      for (let f = 1000; f >= 0; f--) {
        const r = mod.scoreRole(role({ liveness: { factor: f / 1000, source: 'record' } }), w, needsSponsor);
        const rec = r.machine_recommendation;
        if (prev && rec !== prev.rec) {
          if (prev.rec === 'Apply' && applyEdge === null) applyEdge = prev.c;
          if (prev.rec === 'Consider' && considerEdge === null) considerEdge = prev.c;
        }
        prev = { rec, c: r.composite };
      }
      // The sweep resolves to 0.001 and therefore cannot see `>=` become `>`.
      // Hit the boundary exactly: Ch.11 says "at or above", so a composite of
      // precisely 0.30 must Apply. A mutant flipping the comparison survived
      // every swept value and died only here.
      const exact = mod.scoreRole(
        role({ sponsorship: { p: 0, tier: 'Proven', source: 'record' },
               fit: { p: 1, source: 'model-judgment' } }), w, needsSponsor);
      if (Math.abs(exact.composite - 0.30) > 1e-9) {
        return `the exact-boundary fixture produced composite ${exact.composite}, expected 0.30 — the fixture, not the scorer, is wrong`;
      }
      if (exact.machine_recommendation !== 'Apply') {
        return `a composite of exactly 0.30 gave ${exact.machine_recommendation}; Ch.11's threshold is inclusive, so it must Apply`;
      }
      if (applyEdge === null) return 'no composite in [0,1] produced an Apply — the Apply band has vanished';
      if (Math.abs(applyEdge - 0.30) > 0.0011) return `the lowest Apply sits at composite ${applyEdge}, expected the Ch.11 threshold 0.30`;
      if (considerEdge === null) return 'no composite produced a Consider — the Consider band has vanished';
      // The sweep resolves to 0.001, so the tolerance is 0.0011 and not the 0.005
      // it used to be -- a tolerance nine times coarser than the measurement lets
      // a threshold move without the property noticing, which one did.
      if (Math.abs(considerEdge - 0.20) > 0.0011) {
        return `the lowest Consider sits at composite ${considerEdge}, expected 0.20 — the SHIPPED consider_floor, ` +
          'which the scorer marks [VERIFY] as unpinned by Ch.11; this property asserts the code has not drifted from its own placeholder, not that 0.20 is correct';
      }
      return null;
    },
  },
  {
    id: 'G16',
    name: "each vote channel contributes exactly the weight Ch.11 pins to it",
    chapter: 'Ch.11 — sponsorship 0.35, fit 0.30',
    // Absolute, not read from CONFIG. Swapping two weights leaves every gate
    // property passing and every total unchanged; only the per-channel
    // contribution moves, and nothing was watching it.
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      const only = (key) => mod.scoreRole(
        role({ sponsorship: { p: key === 'sponsorship' ? 1 : 0, tier: 'Proven', source: 'record' },
               fit: { p: key === 'fit' ? 1 : 0, source: 'model-judgment' },
               role_quality: { p: key === 'role_quality' ? 1 : 0, source: 'model-judgment' } }),
        w, needsSponsor).composite;
      // All three channels, including role_quality. Its weight is 0.0 and marked
      // [VERIFY] in the scorer -- unpinned by Ch.11 -- so this asserts the value
      // the code currently ships, and says so, rather than dressing a placeholder
      // as a chapter-pinned constant. If a maintainer gives role_quality weight,
      // this property is SUPPOSED to fail: that is the conversation it forces.
      // Per-vote arithmetic, not just the total: rounding a contribution to one
      // decimal place left every composite check passing while the audit line a
      // human reads became wrong.
      const detail = mod.scoreRole(role({
        sponsorship: { p: 0.7, tier: 'Proven', source: 'record' },
        fit: { p: 0.4, source: 'model-judgment' },
      }), w, needsSponsor);
      for (const v of detail.trace.votes) {
        const want = v.value * v.weight;
        if (Math.abs(v.contribution - want) > 1e-9) {
          return `${v.factor} reports contribution ${v.contribution} but ${v.value} x ${v.weight} = ${want}`;
        }
      }
      const expected = { sponsorship: 0.35, fit: 0.30, role_quality: 0.0 };
      for (const [key, want] of Object.entries(expected)) {
        const got = only(key);
        if (Math.abs(got - want) > 1e-9) {
          return `${key} alone at p=1 contributes ${got}, expected ${want}` +
            (key === 'role_quality'
              ? ' — the shipped [VERIFY] placeholder, not a Ch.11 value; if this was changed deliberately, update the property and say so in the RUN_LOG'
              : ' — the weight Ch.11 pins');
        }
      }
      return null;
    },
  },
  {
    id: 'G17',
    name: 'an above-threshold score with a soft spot is demoted to Consider, and the reason says which',
    chapter: 'Ch.11 — sponsorship tier and timeline soften a recommendation short of blocking it',
    // Zero coverage before this: every fixture in the suite carried tier "Proven"
    // and a healthy timeline, so deleting the demotion branch entirely left the
    // whole property suite green. A fixture set that only exercises the happy
    // tier is a fixture set that cannot see the unhappy one.
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      for (const tier of ['Likely', 'Possible', 'Unknown']) {
        const r = mod.scoreRole(role({ sponsorship: { p: 0.9, tier, source: 'record' } }), w, needsSponsor);
        if (r.composite < 0.30) return `fixture for tier "${tier}" scored ${r.composite}, below the Apply band — the fixture is wrong`;
        if (r.machine_recommendation !== 'Consider') {
          return `sponsorship tier "${tier}" scored ${r.composite} and gave ${r.machine_recommendation}; a soft tier must demote to Consider`;
        }
        if (!/soft spot/i.test(r.reason) || !new RegExp(tier, 'i').test(r.reason)) {
          return `tier "${tier}" was demoted but the reason does not name the soft spot: "${r.reason}"`;
        }
      }
      // a soft TIMELINE demotes too, and a healthy role is not demoted
      // A soft TIMELINE demotes too. The earlier fixture used a gate of 0.5 on the
      // default votes, giving 0.2775 -- below the Apply band, so it reached Consider
      // through the Consider-band branch and the guard `composite >= 0.30` short-
      // circuited the assertion entirely. It could never fail: F1, vacuous green,
      // inside the property suite that names F1. Votes are maxed so the composite
      // clears 0.30 with a soft timeline, and the guard is now an assertion.
      const soft = mod.scoreRole(role({
        sponsorship: { p: 1, tier: 'Proven', source: 'record' },
        fit: { p: 1, source: 'model-judgment' },
        timeline: { factor: 0.55, source: 'your-input' },
      }), w, needsSponsor);
      if (soft.composite < 0.30) {
        return `the soft-timeline fixture scored ${soft.composite}, below the Apply band — the fixture cannot test the demotion`;
      }
      if (soft.machine_recommendation !== 'Consider') {
        return `a timeline of 0.55 scored ${soft.composite} and gave ${soft.machine_recommendation}, expected Consider`;
      }
      if (!/soft spot/i.test(soft.reason)) {
        return `a soft timeline was demoted but the reason does not say why: "${soft.reason}"`;
      }
      const healthy = mod.scoreRole(role(), w, needsSponsor);
      if (healthy.machine_recommendation !== 'Apply') {
        return `a healthy role gave ${healthy.machine_recommendation}, expected Apply — the demotion is firing when it should not`;
      }
      return null;
    },
  },
  {
    id: 'G12',
    name: 'a gate with no evidence is not labelled as though a record produced it',
    chapter: 'DATA_CONTRACT.md — never print an unsourced number as a fact',
    // This property was written after a deliberate break attempt: a role with no
    // liveness field at all scored Apply 0.4995 with reason "gates healthy" and a
    // trace claiming `liveness 1 [record]`. The 1 is a default, not a reading.
    // The DEFAULT ITSELF (open, not closed) is a maintainer's decision and this
    // harness does not assert it — see the honest-run write-up. What it does
    // assert is that the default may not masquerade as a record.
    run(mod) {
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      const bare = {
        role_id: 'no-liveness-evidence',
        company: 'Fictional Corp',
        sponsorship: { p: 0.9, tier: 'Proven', source: 'record' },
        fit: { p: 0.8, source: 'model-judgment' },
        timeline: { factor: 0.9, source: 'your-input' },
        // liveness deliberately absent — the scanner never ran
      };
      const r = mod.scoreRole(bare, w, needsSponsor);
      const live = r.trace.gates.find((g) => g.factor === 'liveness');
      if (!live) return 'no liveness gate emitted at all';
      if (live.source === mod.SRC.record) {
        return `a liveness factor that no record produced was labelled "${live.source}" (multiplier ${live.multiplier})`;
      }
      if (live.source !== mod.SRC.missing) {
        return `an absent liveness gate was labelled "${live.source}", expected "${mod.SRC.missing}"`;
      }
      if (!Array.isArray(r.trace.gates_defaulted) || !r.trace.gates_defaulted.includes('liveness')) {
        return 'the defaulted gate was not surfaced in trace.gates_defaulted';
      }
      // a gate backed by a real reading must still be labelled honestly
      const sourced = mod.scoreRole(role(), w, needsSponsor);
      const sLive = sourced.trace.gates.find((g) => g.factor === 'liveness');
      if (sLive.source === mod.SRC.missing) {
        return 'a liveness factor that WAS supplied got labelled "missing"';
      }
      // The trace was fixed and the sentence a human reads was not: a defaulted
      // gate still produced "gates healthy". Fixing one field and leaving the
      // adjacent one is how this defect survived its own fix.
      // BOTH gates. This property carried the same asymmetry G14 was already
      // corrected for: it made a claim about "a gate" and checked one of the two.
      // The timeline twin of the defect this whole contribution is built on was
      // therefore invisible -- relabelling the defaulted timeline gate as `record`
      // passed every property in the suite.
      for (const gate of ['liveness', 'timeline']) {
        const absent = mod.scoreRole(role({ [gate]: undefined }), w, needsSponsor);
        const g = absent.trace.gates.find((x) => x.factor === gate);
        if (!g) return `${gate} vanished from the trace when its field was absent`;
        if (g.source !== 'missing') {
          return `${gate} had no evidence but the trace labels it "${g.source}" — no record produced that factor`;
        }
        if (!g.defaulted) return `${gate} was defaulted but is not flagged as defaulted in the trace`;
        if (!(absent.trace.gates_defaulted || []).includes(gate)) {
          return `${gate} was defaulted but does not appear in trace.gates_defaulted`;
        }
        if (g.multiplier !== 1) return `${gate} defaulted to ${g.multiplier}; the documented default is 1`;
      }
      {
        const noLive = mod.scoreRole(role({ liveness: undefined }), w, needsSponsor);
        if (noLive.machine_recommendation === 'Apply' && /gates healthy/i.test(noLive.reason)) {
          return `a role with no liveness field was recommended ${noLive.machine_recommendation} with reason "${noLive.reason}" — no record produced that health`;
        }
        if (!/never checked|not verified|default/i.test(noLive.reason)) {
          return `a defaulted gate is not surfaced in the human-readable reason: "${noLive.reason}"`;
        }
      }
      return null;
    },
  },
  {
    id: 'G11',
    name: "the Ch.11 worked example reproduces, including the ghost posting scoring 0",
    chapter: 'Ch.11 — the worked example',
    run(mod) {
      const fixture = path.join(REPO, 'data', 'examples', 'ch11-roles.json');
      if (!fs.existsSync(fixture)) return `fixture missing: ${path.relative(REPO, fixture)}`;
      const roles = JSON.parse(fs.readFileSync(fixture, 'utf8'));
      const { w, needsSponsor } = mod.applyProfile(mod.CONFIG.weights, NEEDS_SPONSOR_PROFILE);
      const scored = roles.map((r) => mod.scoreRole(r, w, needsSponsor));
      const ghost = scored.find((s) => s.role_id === 'ghost-posting');
      if (!ghost) return 'ghost-posting role absent from the fixture';
      if (ghost.composite !== 0) return `ghost posting scored ${ghost.composite}, expected 0 — a dead posting is being recommended`;
      if (ghost.machine_recommendation !== 'Skip') return `ghost posting recommended ${ghost.machine_recommendation}, expected Skip`;
      const nonSponsor = scored.find((s) => s.role_id === 'household-nonsponsor');
      if (nonSponsor && nonSponsor.machine_recommendation === 'Apply') {
        return 'a zero-sponsorship role was recommended Apply under a profile that needs sponsorship';
      }
      return null;
    },
  },
];

// ───────────────────────────────────────────────────────────────────────────
// MUTANTS. Each is one real regression, expressed as a textual edit to the
// scorer source. `find` must appear EXACTLY once — a mutant that fails to
// apply is reported as an error, never silently skipped (a silently-skipped
// mutant would inflate the mutation score, which is the failure this whole
// harness exists to prevent).
// ───────────────────────────────────────────────────────────────────────────
const MUTANTS = [
  {
    id: 'M16',
    name: 'the defaulted timeline gate is labelled as though a record produced it',
    why: 'the mirror of the defect this contribution found on the liveness gate',
    find: "      source: timelineRaw == null ? SRC.missing : (role.timeline?.source || SRC.input),",
    replace: "      source: role.timeline?.source || SRC.record,",
  },
  {
    id: 'M17',
    name: 'an absent timeline gate defaults to 0 instead of 1',
    why: 'a silent default change turns every unchecked posting into a Skip',
    find: '  const timeline = timelineRaw ?? 1;',
    replace: '  const timeline = timelineRaw ?? 0;',
  },
  {
    id: 'M18',
    name: 'the soft-timeline half of the demotion is removed',
    why: 'half a guard is the hardest kind of missing guard to notice',
    find: '    const softTimeline = timeline < 0.6;',
    replace: '    const softTimeline = false;',
  },
  {
    id: 'M19',
    name: 'vote contributions are rounded to one decimal place in the trace',
    why: 'the composite stays right while the audit line a human reads goes wrong',
    find: 'contribution: Number((v.p * v.weight).toFixed(4))',
    replace: 'contribution: Number((v.p * v.weight).toFixed(1))',
  },
  {
    id: 'M15',
    name: 'the soft-spot demotion is removed, so a weak tier recommends Apply',
    why: 'an unproven sponsorship signal would be presented with the same confidence as a proven one',
    find: '    if (softSponsor || softTimeline) {',
    replace: '    if (false) {',
  },
  {
    id: 'M12',
    name: 'a supplied provenance label is overwritten with "record"',
    why: 'the audit trail claims a record that does not exist — the G12 defect class, generalised',
    find: 'votes.push({ key, p, weight: weights[key] ?? 0, source: obj.source || defSrc });',
    replace: 'votes.push({ key, p, weight: weights[key] ?? 0, source: SRC.record });',
  },
  {
    id: 'M13',
    name: 'the Apply threshold is raised far above Ch.11\'s value',
    why: 'a decision boundary can move without any gate property noticing',
    find: 'apply_threshold: 0.30,',
    replace: 'apply_threshold: 0.90,',
  },
  {
    id: 'M14',
    name: 'the sponsorship weight is quietly reduced',
    why: 'per-channel weights are the arithmetic every recommendation rests on',
    find: '    sponsorship: 0.35,   // [Ch.11] stated. Profile-conditional (see applyProfile).',
    replace: '    sponsorship: 0.30,   // [Ch.11] stated. Profile-conditional (see applyProfile).',
  },
  {
    id: 'M1',
    name: 'gate-as-vote: gates become weighted addends instead of multipliers',
    why: "the capstone's named build failure (Ch.11/Ch.16)",
    find: 'const composite = voteSum * gateProduct;',
    replace: 'const composite = voteSum + 0.2 * liveness + 0.15 * timeline;',
  },
  {
    id: 'M2',
    name: 'gates dropped from the composite entirely',
    why: 'a refactor that forgets the multiplier',
    find: 'const composite = voteSum * gateProduct;',
    replace: 'const composite = voteSum;',
  },
  {
    id: 'M3',
    name: 'gate floor: a gate can never pull the composite below 10%',
    why: 'a well-meaning "avoid zeroes" clamp that destroys the gate',
    find: 'const composite = voteSum * gateProduct;',
    replace: 'const composite = voteSum * Math.max(gateProduct, 0.1);',
  },
  {
    id: 'M4',
    name: 'the timeline gate is dropped from the product',
    why: 'copy-paste error leaving only one gate applied',
    find: 'const gateProduct = gates.reduce((s, g) => s * g.factor, 1);',
    replace: 'const gateProduct = liveness;',
  },
  {
    id: 'M5',
    name: 'gate_zero lowered to 0, so a near-dead posting is not gated',
    why: 'threshold drift — the gate stops having a failure path',
    find: '  gate_zero: 0.05,',
    replace: '  gate_zero: 0,',
  },
  {
    id: 'M6',
    name: 'closed-gate classification removed; only the threshold decides',
    why: 'the gate still multiplies but stops producing a named Skip reason',
    find: '  const closedGate = gates.find((g) => g.factor <= CONFIG.gate_zero);',
    replace: '  const closedGate = null;',
  },
  {
    id: 'M7',
    name: 'a profile that does not need sponsorship keeps the sponsorship weight',
    why: 'profile-conditional weighting silently reverts to constants',
    find: '  if (!needsSponsor) w.sponsorship = 0; // a perfect-fit non-sponsor is no longer a skip',
    replace: '  // profile weighting disabled',
  },
  {
    id: 'M8',
    name: 'an override without a documented reason is applied anyway',
    why: 'the audit trail stops distinguishing judgment from arithmetic',
    find: '    recommendation: overrideDocumented ? overridden.decision : rec,',
    replace: '    recommendation: overridden && overridden.reason ? overridden.decision : rec,',
    note: 'this restores the exact defect the harness found on its first run against the shipped scorer',
  },
  {
    id: 'M11',
    name: 'gate factors are used unclamped, so a bad feed can amplify a score',
    why: 'a gate that can raise a composite is not a gate -- Ch.11 gives it no amplifying power',
    find: '  const clampGate = (v) => (v == null ? null : Math.min(1, Math.max(0, v)));',
    replace: '  const clampGate = (v) => v;',
  },
  {
    id: 'M10',
    name: 'an unchecked gate is relabelled as record-sourced',
    why: 'absence of evidence printed as evidence — the DATA_CONTRACT violation found by the break attempt',
    find: "      source: livenessRaw == null ? SRC.missing : (role.liveness?.source || SRC.record),",
    replace: "      source: role.liveness?.source || SRC.record,",
  },
  {
    id: 'M9',
    name: 'source labels stripped from the emitted trace',
    why: 'the recommendation stops being traceable to record vs model-judgment',
    find: "      votes: votes.map((v) => ({ factor: v.key, value: v.p, weight: v.weight, contribution: Number((v.p * v.weight).toFixed(4)), source: v.source })),",
    replace: "      votes: votes.map((v) => ({ factor: v.key, value: v.p, weight: v.weight, contribution: Number((v.p * v.weight).toFixed(4)), source: 'unknown' })),",
  },
];

// ───────────────────────────────────────────────────────────────────────────
function runProperties(mod) {
  const results = [];
  for (const p of PROPERTIES) {
    let failure = null;
    try {
      failure = p.run(mod);
    } catch (err) {
      failure = `threw ${err.name}: ${err.message}`;
    }
    results.push({ id: p.id, name: p.name, chapter: p.chapter, pass: failure == null, failure });
  }
  return results;
}

async function loadMutant(source, mutant, tmpDir, seq) {
  const occurrences = source.split(mutant.find).length - 1;
  if (occurrences !== 1) {
    return { error: `anchor matched ${occurrences} times (need exactly 1) — mutant not applied` };
  }
  const mutated = source.replace(mutant.find, mutant.replace);
  const file = path.join(tmpDir, `mutant-${mutant.id}-${seq}.mjs`);
  fs.writeFileSync(file, mutated);
  try {
    return { mod: await import(pathToFileURL(file).href) };
  } catch (err) {
    // A mutant that will not even parse was NOT detected by the property suite --
    // it was detected by the parser. Crediting it as a kill puts an inflation path
    // straight into the headline number, in a contribution whose whole argument is
    // that the mutation score must be the honest figure. It is reported as
    // STILLBORN, excluded from the score, and it fails the run: a mutant that
    // cannot express its regression is a defect in the mutant, not evidence.
    return { loadFailure: `${err.name}: ${err.message}` };
  }
}

async function runMutants(source, tmpDir) {
  const out = [];
  let seq = 0;
  for (const m of MUTANTS) {
    const loaded = await loadMutant(source, m, tmpDir, seq++);
    if (loaded.error) {
      out.push({ ...m, applied: false, killed: false, error: loaded.error, killed_by: [] });
      continue;
    }
    if (loaded.loadFailure) {
      out.push({ ...m, applied: false, stillborn: true, killed: false, killed_by: [],
                 error: `STILLBORN: the mutant does not parse (${loaded.loadFailure}) — it tests the parser, not the suite`,
                 load_failure: loaded.loadFailure });
      continue;
    }
    const res = runProperties(loaded.mod);
    const killers = res.filter((r) => !r.pass);
    out.push({
      id: m.id, name: m.name, why: m.why, applied: true,
      killed: killers.length > 0,
      killed_by: killers.map((k) => k.id),
      first_failure: killers[0]?.failure ?? null,
    });
  }
  return out;
}

function renderAudit(report) {
  const o = [];
  o.push('# Gate-behaviour harness — audit');
  o.push(`\n*Generated by \`scripts/score/gate-harness.mjs\` on ${report.generated}. Every count below is produced by that run; none is quoted from prose.*\n`);
  o.push(`**Subject under test:** \`${report.subject}\``);
  o.push(`**Properties:** ${report.properties_passed}/${report.properties_total} passed on the real scorer.`);
  o.push(`**Mutation score:** ${report.mutants_killed}/${report.mutants_total} mutants killed` +
    (report.mutants_survived ? ` — **${report.mutants_survived} SURVIVED**` : ' — none survived') + '.');
  o.push(`**Verdict:** ${report.ok ? 'PASS' : 'FAIL'}\n`);

  o.push('## Properties (asserted against the shipped scorer)\n');
  o.push('| ID | Invariant | Chapter | Result |');
  o.push('|---|---|---|---|');
  for (const p of report.properties) {
    o.push(`| ${p.id} | ${p.name} | ${p.chapter} | ${p.pass ? 'PASS' : `**FAIL** — ${p.failure}`} |`);
  }

  o.push('\n## Mutants (deliberately broken copies — each must be killed)\n');
  o.push('| ID | Regression injected | Why it matters | Killed by |');
  o.push('|---|---|---|---|');
  for (const m of report.mutants) {
    const killed = m.error ? `**NOT APPLIED** — ${m.error}`
      : m.killed ? m.killed_by.join(', ')
      : '**SURVIVED — the suite does not detect this**';
    o.push(`| ${m.id} | ${m.name} | ${m.why} | ${killed} |`);
  }

  const m1 = report.mutants.find((m) => m.id === 'M1');
  if (m1?.first_failure) {
    o.push('\n## The named build failure, caught\n');
    o.push('`M1` is the gate-as-vote bug the book names: gates demoted from multipliers to weighted addends.');
    o.push('With it applied, the first property to fail reports:\n');
    o.push('```');
    o.push(m1.first_failure);
    o.push('```');
  }

  o.push('\n## What this harness cannot verify\n');
  o.push('- **Whether the gate INPUTS are true.** It proves a liveness factor of 0 zeroes the composite. It cannot tell you whether the posting is actually dead — that is Ch.8\'s scanner, and a wrong liveness factor propagates through a perfectly-behaved gate.');
  o.push('- **Whether the weights are right.** `role_quality: 0.0` is marked `[VERIFY]` in the scorer and is an open authorial decision. The harness asserts the arithmetic is applied consistently, not that the numbers are correct.');
  // These counts MUST be interpolated. An earlier version typed "nine" and "9/9"
  // as literals here; when M10 was added the tool began printing 9/9 in its own
  // limits section while computing 10/10 four lines above -- failure mode F3 on
  // the card, shipped by the instrument whose whole subject is unsourced numbers.
  // A blind reviewer found it. Nothing in this function may be hand-typed again.
  o.push(`- **That the mutant library is complete.** Mutation score is measured against the ` +
    `${report.mutants_total} regressions listed above. Regression number ` +
    `${report.mutants_total + 1}, which nobody thought of, is not covered — and a ` +
    `${report.mutants_killed}/${report.mutants_total} score must not be read as ` +
    `"the scorer is correct".`);
  return o.join('\n') + '\n';
}

async function main() {
  const args = process.argv.slice(2);
  const onlyProps = args.includes('--properties');
  const onlyMutants = args.includes('--mutants');
  const asJson = args.includes('--json');
  const ai = args.indexOf('--audit');
  const auditPath = ai >= 0 ? args[ai + 1] : null;

  const source = fs.readFileSync(SCORER, 'utf8');
  const real = await import(pathToFileURL(SCORER).href);

  const properties = onlyMutants ? [] : runProperties(real);
  const propsPassed = properties.filter((p) => p.pass).length;

  let mutants = [];
  let tmpDir = null;
  if (!onlyProps) {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-harness-'));
    try {
      mutants = await runMutants(source, tmpDir);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
  const killed = mutants.filter((m) => m.killed).length;
  const survived = mutants.filter((m) => m.applied && !m.killed).length;
  const notApplied = mutants.filter((m) => m.error).length;

  const ok = propsPassed === properties.length && survived === 0 && notApplied === 0;

  const report = {
    generated: new Date().toISOString(),
    subject: path.relative(REPO, SCORER),
    properties, properties_total: properties.length, properties_passed: propsPassed,
    mutants, mutants_total: mutants.length, mutants_killed: killed,
    mutants_survived: survived, mutants_not_applied: notApplied,
    ok,
  };

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`gate-harness — subject: ${report.subject}\n`);
    if (properties.length) {
      console.log('PROPERTIES (against the shipped scorer)');
      for (const p of properties) {
        console.log(`  ${p.pass ? 'PASS' : 'FAIL'}  ${p.id}  ${p.name}`);
        if (!p.pass) console.log(`         ↳ ${p.failure}`);
      }
      console.log(`  → ${propsPassed}/${properties.length} passed\n`);
    }
    if (mutants.length) {
      console.log('MUTANTS (each must be killed — a survivor is a hole in the suite)');
      for (const m of mutants) {
        const tag = m.error ? 'ERROR ' : m.killed ? 'KILLED' : 'SURVIVED';
        console.log(`  ${tag}  ${m.id}  ${m.name}`);
        if (m.error) console.log(`         ↳ ${m.error}`);
        else if (m.killed) console.log(`         ↳ caught by ${m.killed_by.join(', ')}`);
        else console.log('         ↳ NO PROPERTY DETECTED THIS REGRESSION');
      }
      // Report unapplied mutants on the SAME line as the score. Saying
      // "8/11, none survived" while three anchors failed to apply reads as a
      // clean result when it is not -- the denominator was never fully tested.
      console.log(`  → mutation score ${killed}/${mutants.length}` +
        (survived ? `, ${survived} SURVIVED` : ', none survived') +
        (notApplied ? `, ${notApplied} NOT APPLIED (anchors stale — score is not comparable)` : '') + '\n');
    }
    console.log(ok ? '✓ gate behaviour holds, and the suite detects every injected regression'
                   : '✗ FAILED — see the lines above');
  }

  if (auditPath) {
    const out = path.isAbsolute(auditPath) ? auditPath : path.join(REPO, auditPath);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, renderAudit(report));
    fs.writeFileSync(out.replace(/\.md$/, '.json'), JSON.stringify(report, null, 2));
    if (!asJson) console.log(`\n  audit → ${path.relative(REPO, out)}`);
  }

  process.exit(ok ? 0 : 1);
}

main();
