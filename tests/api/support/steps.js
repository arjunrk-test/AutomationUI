// @ts-check

// The step registry: every reusable step from every method folder, by name.
// This is what lets flows link tests across method folders: a flow lists step names
// ("POST create user", "GET user by id", "DELETE user", ...) and this file finds the
// code for each one.
//
// Steps files are found automatically: any *.steps.js file under tests/api/ that
// exports an object of named steps, e.g.
//   export const postSteps = { 'POST create user': async (api, params) => { ... } };

import fs from 'fs';
import path from 'path';

/** @typedef {(api: import('@playwright/test').APIRequestContext, params?: any) => Promise<any>} Step */

const API_DIR = path.resolve(__dirname, '..');

/** @param {string} dir @returns {string[]} */
const findStepsFiles = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return findStepsFiles(full);
  return entry.name.endsWith('.steps.js') ? [full] : [];
});

/** @type {Record<string, Step>} */
const STEPS = {};
for (const file of findStepsFiles(API_DIR).sort()) {
  const exported = require(file);
  for (const group of Object.values(exported)) {
    if (!group || typeof group !== 'object') continue;
    for (const [name, step] of Object.entries(group)) {
      if (typeof step !== 'function') continue;
      if (STEPS[name]) throw new Error(`Two steps are named "${name}". Step names must be unique across all method folders.`);
      STEPS[name] = step;
    }
  }
}

/**
 * Runs a step by name.
 * @param {string} name
 * @param {import('@playwright/test').APIRequestContext} api
 * @param {any} [params]
 */
export async function runStep(name, api, params) {
  const step = STEPS[name];
  if (!step) {
    const known = Object.keys(STEPS);
    throw new Error(`Unknown step "${name}". ${known.length ? `Available steps:\n${known.map((s) => `  - ${s}`).join('\n')}` : 'No steps found: add *.steps.js files under tests/api/.'}`);
  }
  return step(api, params);
}
