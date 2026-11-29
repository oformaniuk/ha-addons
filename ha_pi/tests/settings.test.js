'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const script = path.resolve(__dirname, '../rootfs/usr/local/bin/pi-settings.js');
test('merges settings and packages, removes managed entries and rejects invalid JSON', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ha-pi-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const agent = path.join(dir, 'agent');
  fs.mkdirSync(agent);
  const file = path.join(agent, 'settings.json');
  fs.writeFileSync(file, JSON.stringify({ theme: 'dark', packages: ['npm:manual'] }));
  const options = path.join(dir, 'options.json');
  function run(value) {
    fs.writeFileSync(options, JSON.stringify(value));
    return spawnSync(process.execPath, [script, options, agent], { encoding: 'utf8' });
  }
  assert.equal(run({ pi_settings: [{ name: 'compaction', value: '{"enabled":false}' }], pi_packages: ['npm:example', 'npm:manual'] }).status, 0);
  let settings = JSON.parse(fs.readFileSync(file));
  assert.deepEqual(settings, { theme: 'dark', packages: ['npm:manual', 'npm:example'], compaction: { enabled: false } });
  const previous = fs.readFileSync(file, 'utf8');
  assert.notEqual(run({ pi_settings: [{ name: 'theme', value: 'bad' }] }).status, 0);
  assert.equal(fs.readFileSync(file, 'utf8'), previous);
  assert.notEqual(run({ pi_settings: [{ name: 'packages', value: '[]' }] }).status, 0);
  assert.equal(run({ pi_settings: [], pi_packages: [] }).status, 0);
  settings = JSON.parse(fs.readFileSync(file));
  assert.deepEqual(settings, { theme: 'dark', packages: ['npm:manual'] });
});
