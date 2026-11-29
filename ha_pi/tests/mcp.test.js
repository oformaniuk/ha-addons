'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const http = require('node:http');
const script = path.resolve(__dirname, '../rootfs/usr/local/bin/pi-mcp.js');
test('discovers HA servers, merges custom entries and removes managed entries', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ha-pi-mcp-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const server = http.createServer((req, res) => {
    assert.equal(req.headers.authorization, 'Bearer test-token');
    if (req.url.endsWith('/logs')) return res.end('Secret Path: /private_abc123\n');
    const data = req.url === '/core/api/config' ? { components: ['mcp_server'] } : req.url === '/addons' ? { addons: [{ slug: 'abcd_ha_mcp' }] } : { state: 'started', host_network: false, ip_address: '172.30.0.2', options: {} };
    res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ data }));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const file = path.join(dir, 'mcp.json');
  const options = path.join(dir, 'options.json');
  fs.writeFileSync(file, JSON.stringify({ mcpServers: { other: { command: 'node' } } }));
  async function run(value) {
    fs.writeFileSync(options, JSON.stringify(value));
    return await new Promise(resolve => {
      const p = spawn(process.execPath, [script, options, dir], { env: { ...process.env, SUPERVISOR_URL: `http://127.0.0.1:${server.address().port}`, SUPERVISOR_TOKEN: 'test-token' } });
      p.on('exit', resolve);
    });
  }
  assert.equal(await run({ mcp_servers: [{ name: 'custom', config: '{"url":"https://example.com/mcp"}' }] }), 0);
  let config = JSON.parse(fs.readFileSync(file));
  assert.equal(config.mcpServers.ha_mcp.url, 'http://172.30.0.2:9583/private_abc123');
  assert.equal(config.mcpServers.ha_official.url, 'http://homeassistant.local:8123/api/mcp');
  assert.ok(config.mcpServers.other && config.mcpServers.custom);
  const before = fs.readFileSync(file, 'utf8');
  assert.equal(await run({ mcp_servers: [{ name: 'bad', config: '{' }] }), 1);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  assert.equal(await run({ mcp_auto_discovery: false }), 0);
  config = JSON.parse(fs.readFileSync(file));
  assert.deepEqual(config.mcpServers, { other: { command: 'node' } });
});
