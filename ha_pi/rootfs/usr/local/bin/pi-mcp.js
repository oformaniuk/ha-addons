#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');

function request(url, token, json = true) {
  return new Promise(resolve => {
    const client = url.startsWith('https:') ? https : http;
    const req = client.get(url, { headers: { Authorization: `Bearer ${token}` }, timeout: 3000 }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; if (body.length > 2_000_000) req.destroy(); });
      res.on('end', () => {
        if (res.statusCode !== 200) return resolve(null);
        if (!json) return resolve(body);
        try { resolve(JSON.parse(body)); } catch { resolve(null); }
      });
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(null));
  });
}
function read(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (err) { if (err.code === 'ENOENT') return fallback; throw err; }
}
function object(x) { return x && typeof x === 'object' && !Array.isArray(x); }
function save(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  try { fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 }); fs.renameSync(tmp, file); }
  finally { try { fs.unlinkSync(tmp); } catch (err) { if (err.code !== 'ENOENT') throw err; } }
}
async function discover(base, token) {
  if (!token) return {};
  const result = {};
  const get = async endpoint => (await request(base + endpoint, token))?.data;
  const coreResponse = await request(base + '/core/api/config', token);
  const core = coreResponse?.data ?? coreResponse;
  if (Array.isArray(core?.components) && core.components.includes('mcp_server')) {
    // The Core endpoint uses Pi's normal MCP OAuth flow; never embed a Supervisor token.
    result.ha_official = { url: 'http://homeassistant.local:8123/api/mcp', description: 'Home Assistant official MCP server' };
  }
  const addons = await get('/addons');
  const matches = (Array.isArray(addons?.addons) ? addons.addons : [])
    .filter(a => typeof a.slug === 'string' && /^(?:[a-z0-9]+_)?ha_mcp(?:_dev)?$/.test(a.slug))
    .sort((a, b) => Number(a.slug.endsWith('_dev')) - Number(b.slug.endsWith('_dev')));
  for (const addon of matches) {
    const info = await get(`/addons/${addon.slug}/info`);
    if (info?.state !== 'started') continue;
    let secret = typeof info.options?.secret_path === 'string' ? info.options.secret_path.trim() : '';
    if (!secret) {
      for (const suffix of ['/logs', '/logs/latest', '/logs/boots/0']) {
        const logs = await request(base + `/addons/${addon.slug}` + suffix, token, false);
        const match = logs?.match(/\/private_[A-Za-z0-9_-]+/);
        if (match) { secret = match[0]; break; }
      }
    }
    if (secret && !secret.startsWith('/')) secret = '/' + secret;
    if (!/^\/private_[A-Za-z0-9_-]+$/.test(secret)) {
      console.warn('HA-MCP is running but its private path could not be discovered; configure it manually.');
      continue;
    }
    // Host-networked add-ons need a host address reachable from this container.
    const host = info.host_network ? 'homeassistant.local' : info.ip_address;
    if (typeof host !== 'string' || !/^[A-Za-z0-9.:-]+$/.test(host)) continue;
    const hostname = host.includes(':') ? `[${host}]` : host;
    result.ha_mcp = { url: `http://${hostname}:9583${secret}`, description: 'HA-MCP Home Assistant server' };
    break;
  }
  return result;
}
async function main() {
  const [optionsPath, agentDir] = process.argv.slice(2);
  const options = read(optionsPath, {});
  const file = path.join(agentDir, 'mcp.json');
  const stateFile = path.join(agentDir, '.ha-mcp-managed.json');
  const existing = read(file, {});
  const state = read(stateFile, {});
  if (!object(options) || !object(existing) || !object(state) || (existing.mcpServers !== undefined && !object(existing.mcpServers))) throw new Error('Invalid MCP configuration file');
  const entries = options.mcp_servers ?? [];
  if (!Array.isArray(entries)) throw new Error('mcp_servers must be a list');
  const manual = Object.create(null);
  for (const entry of entries) {
    if (typeof entry?.name !== 'string' || !/^[A-Za-z0-9_-]+$/.test(entry.name) || ['__proto__', 'constructor', 'prototype'].includes(entry.name)) throw new Error('Invalid MCP server name');
    if (Object.hasOwn(manual, entry.name)) throw new Error(`Duplicate MCP server: ${entry.name}`);
    let config;
    try { config = JSON.parse(entry.config); } catch { throw new Error(`Invalid JSON for MCP server ${entry.name}`); }
    if (!object(config) || (typeof config.url !== 'string' && typeof config.command !== 'string')) throw new Error(`MCP server ${entry.name} requires a URL or command`);
    manual[entry.name] = config;
  }
  const servers = { ...existing.mcpServers };
  for (const name of Array.isArray(state.names) ? state.names : []) delete servers[name];
  const found = options.mcp_auto_discovery === false ? {} : await discover(process.env.SUPERVISOR_URL || 'http://supervisor', process.env.SUPERVISOR_TOKEN);
  const managed = { ...found, ...manual };
  const identities = new Set();
  for (const name of Object.keys(managed)) {
    const identity = name.replaceAll('-', '_');
    if (identities.has(identity)) throw new Error(`Conflicting MCP server name: ${name}`);
    identities.add(identity);
  }
  for (const [name, config] of Object.entries(managed)) {
    // Preserve servers created through Pi unless explicitly configured in the add-on.
    if (Object.hasOwn(manual, name) || !Object.hasOwn(servers, name)) servers[name] = config;
    else delete managed[name];
  }
  existing.mcpServers = servers;
  save(file, existing);
  save(stateFile, { names: Object.keys(managed) });
  console.log(`MCP configuration updated (${Object.keys(manual).length} configured, ${Object.keys(managed).filter(n => !Object.hasOwn(manual, n)).length} discovered).`);
}
main().catch(err => { console.error(`MCP configuration: ${err.message}`); process.exitCode = 1; });
