// Unit tests for the AGENT//SIM engine. Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
global.window = { matchMedia: () => ({ matches: false }) };
require('../game.js');
const { simulate, autoPlan, LEVELS, REASONS, FOR_REAL, normSetup } = window.AgentSim._t;
const L = id => LEVELS.find(l => l.id === id);
const A = (t, extra = {}) => ({ t, lane: 0, ...extra });

// --- intended outcomes (requirements from the design brief) ---
test('short job: both succeed, solo faster and cheaper', () => {
  const lv = L('short'), p = autoPlan(lv);
  const s = simulate(lv, p, 'solo'), t = simulate(lv, p, 'team');
  assert.ok(s.ok && t.ok);
  assert.ok(s.time < t.time, 'solo should be faster');
  assert.ok(s.tokens < t.tokens, 'solo should be cheaper');
});
test('long plant: solo fails from context overload, team succeeds and is cheaper', () => {
  const lv = L('long'), p = autoPlan(lv);
  const s = simulate(lv, p, 'solo'), t = simulate(lv, p, 'team');
  assert.equal(s.ok, false);
  assert.ok(s.errors > 0 && s.spills > 0);
  assert.ok(t.ok);
  assert.ok(t.tokens < s.tokens);
});
test('twin lines: both succeed, team faster', () => {
  const lv = L('twin'), p = autoPlan(lv);
  const s = simulate(lv, p, 'solo'), t = simulate(lv, p, 'team');
  assert.ok(s.ok && t.ok);
  assert.ok(t.time < s.time);
});
test('hidden leak: solo self-inspection misses, team inspector fixes', () => {
  const lv = L('leak'), p = autoPlan(lv);
  const s = simulate(lv, p, 'solo'), t = simulate(lv, p, 'team');
  assert.equal(s.ok, false); assert.ok(s.spills > 0);
  assert.ok(t.ok); assert.equal(t.spills, 0);
});
test('user scenario: valve opened before pipe and cart are ready spills', () => {
  const lv = L('short');
  const r = simulate(lv, [A('OPEN'), A('ROT', { k: 0 }), A('CART_IN'), A('CLOSE')], 'team');
  assert.equal(r.ok, false); assert.ok(r.spills >= 2);
});

// --- negative and boundary ---
test('empty plan is never a success', () => {
  for (const lv of LEVELS) for (const m of ['solo', 'team']) {
    const r = simulate(lv, [], m);
    assert.equal(r.ok, false); assert.equal(r.frames.length, 0); assert.equal(r.time, 0);
  }
});
test('NEXT past the last cart is an error', () => {
  const lv = L('twin');
  const r = simulate(lv, [A('CART_IN'), A('NEXT'), A('NEXT')], 'team');
  assert.equal(r.errors, 1);
});
test('opening an open valve and closing a closed valve are errors', () => {
  const lv = L('short');
  assert.equal(simulate(lv, [A('CLOSE')], 'team').errors, 1);
  const r = simulate(lv, [A('CART_IN'), A('ROT', { k: 0 }), A('OPEN'), A('OPEN')], 'team');
  assert.ok(r.errors >= 1);
});
test('emptying an empty cart is an error', () => {
  assert.equal(simulate(L('short'), [A('DUMP', { k: 0 })], 'team').errors, 1);
});
test('moving the line with the valve open spills', () => {
  const r = simulate(L('short'), [A('CART_IN'), A('ROT', { k: 0 }), A('OPEN'), A('NEXT'), A('CLOSE')], 'team');
  assert.ok(r.spills >= 1); assert.equal(r.ok, false);
});
test('leaving the valve open fails the job even with no spill yet', () => {
  const r = simulate(L('twin'), [A('CART_IN'), A('ROT', { k: 0 }), A('OPEN'), { t: 'CART_IN', lane: 1 }, { t: 'ROT', k: 0, lane: 1 }, { t: 'OPEN', lane: 1 }, { t: 'CLOSE', lane: 1 }], 'team');
  assert.equal(r.ok, false);
});
test('solo context: exactly CAP (14) actions has no botch, the 15th botches', () => {
  const lv = L('long');
  const rot = Array.from({ length: 14 }, () => A('ROT', { k: 1 }));
  assert.equal(simulate(lv, rot, 'solo').errors, 0);
  assert.equal(simulate(lv, [...rot, A('ROT', { k: 1 })], 'solo').errors, 1);
});
test('team agents each have their own context limit (regression for review #8)', () => {
  const lv = L('long');
  // 14 pipe actions: the pipe agent is at its limit, no botch
  assert.equal(simulate(lv, Array.from({ length: 14 }, () => A('ROT', { k: 1 })), 'team').errors, 0);
  // 15 pipe actions: the pipe agent overflows, like the solo agent would
  const r = simulate(lv, Array.from({ length: 15 }, () => A('ROT', { k: 1 })), 'team');
  assert.equal(r.errors, 1);
  assert.match(r.frames[14].acts[0].ev.msg, /^Pipe agent/);
  // the default long plan keeps every agent under its limit
  assert.equal(simulate(lv, autoPlan(lv), 'team').errors, 0);
});
test('a cart refilled after emptying no longer counts as emptied (regression for review #13)', () => {
  const lv = L('short');
  const p = [A('CART_IN'), A('ROT', { k: 0 }), A('OPEN'), A('CLOSE'), A('NEXT'), A('OPEN'), A('CLOSE'), A('DUMP', { k: 0 })];
  assert.ok(simulate(lv, p, 'team').ok);
  // empty cart 2 (under the outlet), refill it: cart 1 goal still met; now empty cart 1 then... refill cart 1 is impossible (not under outlet),
  // so test on cart under the outlet with a level whose dump target is the current cart
  const lv2 = { ...lv, lanes: [{ ...lv.lanes[0], fill: [0], dump: [0] }] };
  const q = [A('CART_IN'), A('ROT', { k: 0 }), A('OPEN'), A('CLOSE'), A('DUMP', { k: 0 }), A('OPEN'), A('CLOSE')];
  assert.equal(simulate(lv2, q, 'team').ok, false);
});
test('botched pipe turn on a one-pipe lane says it skipped (regression for review #12)', () => {
  const lv = L('short');
  const p = Array.from({ length: 15 }, () => A('ROT', { k: 0 }));
  const r = simulate(lv, p, 'solo');
  assert.match(r.frames[14].acts[0].ev.msg, /skipped turning the pipe/);
});
test('twin team time equals the slower lane, not the sum', () => {
  const lv = L('twin'), p = autoPlan(lv);
  const a = simulate(lv, p.filter(x => x.lane === 0), 'team').time;
  const t = simulate(lv, p, 'team').time;
  assert.equal(t, a);
});
test('a dumped cart can be refilled', () => {
  const r = simulate(L('short'), [A('CART_IN'), A('ROT', { k: 0 }), A('OPEN'), A('CLOSE'), A('DUMP', { k: 0 }), A('OPEN'), A('CLOSE')], 'team');
  assert.equal(r.spills, 0); assert.equal(r.errors, 0);
});
test('stress: 2,000-step plan simulates quickly', () => {
  const lv = L('long');
  const p = Array.from({ length: 2000 }, (_, i) => A(i % 2 ? 'OPEN' : 'CLOSE'));
  const t0 = Date.now(); simulate(lv, p, 'solo'); simulate(lv, p, 'team');
  assert.ok(Date.now() - t0 < 2000, 'took ' + (Date.now() - t0) + 'ms');
});
test('simulation is deterministic', () => {
  for (const lv of LEVELS) for (const m of ['solo', 'team']) {
    const p = autoPlan(lv);
    assert.deepEqual(simulate(lv, p, m), simulate(lv, p, m));
  }
});

// ---- v3: calls, team setup, Tangled line ----
test('every mission has a valid call answer and a for-real card', () => {
  for (const lv of LEVELS) {
    assert.ok(['solo', 'team'].includes(lv.expect), lv.id);
    assert.ok(REASONS.some(r => r[0] === lv.reason), lv.id);
    assert.ok(FOR_REAL[lv.id] && FOR_REAL[lv.id].code, lv.id);
  }
  assert.equal(new Set(LEVELS.map(l => l.reason)).size, LEVELS.length, 'each mission teaches a different reason');
});
test('Tangled line: solo fits and wins, the team fails on lost hand-off detail', () => {
  const lv = L('tangle'), p = autoPlan(lv);
  assert.equal(p.length, 14);
  const s = simulate(lv, p, 'solo'), t = simulate(lv, p, 'team');
  assert.ok(s.ok); assert.equal(s.errors, 0);
  assert.equal(t.ok, false); assert.ok(t.stale > 0);
  assert.ok(t.time > s.time && t.tokens > s.tokens);
});
test('recommended setup gives the same result as no setup', () => {
  for (const lv of LEVELS) { const p = autoPlan(lv);
    const a = simulate(lv, p, 'team'), b = simulate(lv, p, 'team', { state: true, done: true, scoped: true, insp: true });
    assert.deepEqual([a.ok, a.time, a.tokens, a.errors], [b.ok, b.time, b.tokens, b.errors], lv.id); }
});
test('setup: no state in the brief breaks the team', () => {
  const lv = L('long'), t = simulate(lv, autoPlan(lv), 'team', { state: false });
  assert.equal(t.ok, false); assert.ok(t.stale > 0);
});
test('setup: no done condition makes agents keep working and fail', () => {
  const lv = L('long'), t = simulate(lv, autoPlan(lv), 'team', { done: false });
  assert.equal(t.ok, false); assert.ok(t.extra > 0);
  assert.ok(t.frames.some(f => f.acts.some(x => x.i === -1 && /kept working/.test(x.ev.msg))));
});
test('setup: shared context makes the team overflow like one agent', () => {
  const lv = L('long'), t = simulate(lv, autoPlan(lv), 'team', { scoped: false });
  assert.equal(t.ok, false); assert.ok(t.ctxBotch > 0);
});
test('setup: no separate inspector misses the crack', () => {
  const lv = L('leak'), t = simulate(lv, autoPlan(lv), 'team', { insp: false });
  assert.equal(t.ok, false);
  assert.ok(t.frames.some(f => f.acts.some(x => x.a.t === 'INSPECT' && x.agent === 'pipe')));
});
test('normSetup ignores junk', () => {
  assert.deepEqual(normSetup({ state: 'no', done: false, x: 1 }), { state: true, done: false, scoped: true, insp: true });
  assert.deepEqual(normSetup(null), { state: true, done: true, scoped: true, insp: true });
});
