// Unit tests for rig.js (detection parsing and model fit). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const Rig = require('../rig.js');
const desktop = { vram_gb: 16, ram_gb: 16, unified: false };   // RTX 4080 Super, 16 GB RAM
const laptop = { vram_gb: 6, ram_gb: 32, unified: false };     // RTX 4050 Laptop, 32 GB RAM
const mac = { vram_gb: null, ram_gb: 36, unified: true };

test('cleans real WebGL renderer strings', () => {
  assert.equal(Rig.cleanGpu('ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 SUPER (0x00002702) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'NVIDIA GeForce RTX 4080 SUPER');
  assert.equal(Rig.cleanGpu('ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU (0x000028A1) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'NVIDIA GeForce RTX 4050 Laptop GPU');
  assert.equal(Rig.cleanGpu('ANGLE (AMD, AMD Radeon RX 7900 XTX (0x0000744C) Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'AMD Radeon RX 7900 XTX');
  assert.equal(Rig.cleanGpu('Apple M3 Pro'), 'Apple M3 Pro');
  assert.equal(Rig.cleanGpu(''), '');
});
test('looks up VRAM, laptop variants before desktop ones', () => {
  assert.equal(Rig.vramFor('NVIDIA GeForce RTX 4080 SUPER'), 16);
  assert.equal(Rig.vramFor('NVIDIA GeForce RTX 4080 Laptop GPU'), 12);
  assert.equal(Rig.vramFor('NVIDIA GeForce RTX 4050 Laptop GPU'), 6);
  assert.equal(Rig.vramFor('NVIDIA GeForce RTX 4090'), 24);
  assert.equal(Rig.vramFor('NVIDIA GeForce RTX 4070 Ti SUPER'), 16);
  assert.equal(Rig.vramFor('NVIDIA GeForce RTX 4070 Ti'), 12);
  assert.equal(Rig.vramFor('AMD Radeon RX 7900 XTX'), 24);
  assert.equal(Rig.vramFor('AMD Radeon RX 7900 XT'), 20);
  assert.equal(Rig.vramFor('Some Unknown GPU'), null);
});
test('detect() with a fake browser', () => {
  const gl = { getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }), getParameter: () => 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 SUPER (0x00002702) Direct3D11 vs_5_0 ps_5_0, D3D11)', RENDERER: 2 };
  const doc = { createElement: () => ({ getContext: () => gl }) };
  const d = Rig.detect({ hardwareConcurrency: 24, deviceMemory: 8, userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, doc);
  assert.equal(d.gpu, 'NVIDIA GeForce RTX 4080 SUPER'); assert.equal(d.vram_gb, 16); assert.equal(d.threads, 24); assert.equal(d.os, 'Windows');
  assert.ok(d.notes.some(n => /cap the memory/.test(n)));
  const hidden = Rig.detect({ userAgent: 'x' }, { createElement: () => ({ getContext: () => null }) });
  assert.equal(hidden.gpu, ''); assert.ok(hidden.notes.some(n => /hides the GPU/.test(n)));
});
test('fit: small model runs fully on the GPU at Q8', () => {
  assert.equal(Rig.fit({ params_b: 8 }, desktop).level, 'gpu');
  assert.match(Rig.fit({ params_b: 8 }, desktop).label, /even at Q8/);
});
test('fit: 24B fits the 4080 Super at Q4 but not Q8', () => {
  const f = Rig.fit({ params_b: 24 }, desktop); assert.equal(f.level, 'gpu'); assert.match(f.label, /at Q4/);
});
test('fit: MoE too big for VRAM offloads at usable speed on the laptop (32 GB RAM)', () => {
  const f = Rig.fit({ params_b: 35, active_b: 3.8 }, laptop);
  assert.equal(f.level, 'offload'); assert.match(f.label, /usable speed \(only 3.8B active\)/);
});
test('fit: dense 70B is too big for the desktop with 16 GB RAM', () => {
  const f = Rig.fit({ params_b: 70 }, desktop); assert.equal(f.level, 'no'); assert.match(f.label, /needs about 42 GB/);
});
test('fit: stated file sizes override the estimate', () => {
  assert.equal(Rig.fit({ params_b: 30, q4_gb: 12 }, desktop).level, 'gpu');
});
test('fit: unified memory on Apple Silicon', () => {
  const f = Rig.fit({ params_b: 24 }, mac); assert.equal(f.level, 'gpu'); assert.match(f.label, /unified memory/);
});
test('fit: missing or hostile input never throws', () => {
  assert.equal(Rig.fit({}, desktop).level, 'unknown');
  assert.equal(Rig.fit({ params_b: 'abc' }, desktop).level, 'unknown');
  assert.equal(Rig.fit({ params_b: 1e9 }, desktop).level, 'unknown');
  assert.equal(Rig.fit({ params_b: 8 }, {}).level, 'unknown');
  assert.equal(Rig.fit(null, null).level, 'unknown');
});
