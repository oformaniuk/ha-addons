#!/usr/bin/env node
'use strict';

// Merge add-on-managed settings into Pi's persistent settings without deleting
// values or packages managed by Pi itself. All validation precedes writes.
const fs = require('node:fs');
const path = require('node:path');
const [optionsPath, agentDir] = process.argv.slice(2);
const settingsPath = path.join(agentDir, 'settings.json');
const statePath = path.join(agentDir, '.ha-managed.json');
function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (err) { if (err.code === 'ENOENT') return fallback; throw err; }
}
function object(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} must be an object`);
  return value;
}
function atomicWrite(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
    fs.renameSync(tmp, file);
  } finally { try { fs.unlinkSync(tmp); } catch (err) { if (err.code !== 'ENOENT') throw err; } }
}
try {
  const options = object(readJson(optionsPath, {}), 'options');
  const settings = object(readJson(settingsPath, {}), 'settings.json');
  const state = object(readJson(statePath, {}), 'managed state');
  const entries = options.pi_settings ?? [];
  const packages = options.pi_packages ?? [];
  if (!Array.isArray(entries) || !Array.isArray(packages)) throw new Error('pi_settings and pi_packages must be lists');
  const managed = {};
  for (const entry of entries) {
    const name = entry?.name;
    if (typeof name !== 'string' || !name || ['packages', '__proto__', 'prototype', 'constructor'].includes(name)) throw new Error(`Invalid or reserved setting name: ${name}`);
    if (Object.hasOwn(managed, name)) throw new Error(`Duplicate setting: ${name}`);
    try { managed[name] = JSON.parse(entry.value); }
    catch { throw new Error(`Invalid JSON value for setting ${name}`); }
  }
  if (packages.some(p => typeof p !== 'string' || !p.trim())) throw new Error('Package sources must be non-empty strings');
  if (new Set(packages).size !== packages.length) throw new Error('Duplicate package source');
  const oldKeys = Array.isArray(state.keys) ? state.keys : [];
  const oldPackages = Array.isArray(state.packages) ? state.packages : [];
  if (settings.packages !== undefined && !Array.isArray(settings.packages)) throw new Error('settings.json packages must be an array');
  for (const key of oldKeys) if (typeof key === 'string') delete settings[key];
  Object.assign(settings, managed);
  const unmanaged = (settings.packages ?? []).filter(p => !oldPackages.includes(typeof p === 'string' ? p : p?.source));
  // Existing identical packages remain user-managed and are not removed later.
  const present = new Set(unmanaged.map(p => typeof p === 'string' ? p : p?.source));
  const added = packages.filter(p => !present.has(p));
  settings.packages = [...unmanaged, ...added];
  fs.mkdirSync(agentDir, { recursive: true, mode: 0o700 });
  atomicWrite(settingsPath, settings);
  atomicWrite(statePath, { keys: Object.keys(managed), packages: added });
} catch (err) {
  console.error(`Pi settings: ${err.message}`);
  process.exitCode = 1;
}
