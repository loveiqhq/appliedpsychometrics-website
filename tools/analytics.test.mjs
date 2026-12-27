// What public/analytics.js gives PostHog after a yes, on each kind of page: node --test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const SCRIPT = fs.readFileSync(new URL('../public/analytics.js', import.meta.url), 'utf8');
const SITE = 'phc_ogCDyxQnZsX2zGg57oNSJCBSuXAbzauJvrFCkqoDPBgJ';
const LOVEIQ = 'phc_B8z78Nhg8xYipys4bKMDhcFcayiCN2FQM8LtBXg8ENvT';

const start = (pathname) => {
  let given;
  const window = {
    location: { hostname: 'appliedpsychometrics.org', pathname },
    liqConsent: { analytics: () => true },
    addEventListener() {},
    posthog: { init: (...args) => (given = args) },
  };
  const document = { createElement: () => ({}), head: { appendChild: (script) => script.onload?.() } };
  vm.runInNewContext(SCRIPT, { window, document });
  return given;
};

test('the pages about the Libido test send to the project the test itself uses, the others to their own', () => {
  for (const page of ['/libido-test', '/libido-test/methodology', '/challenges/low-libido', '/glossary', '/glossary/desire'])
    assert.equal(start(page)[0], LOVEIQ, page);
  for (const page of ['/', '/privacy', '/cookie-settings', '/libido-tests']) assert.equal(start(page)[0], SITE, page);
});

test('what the privacy policy promises holds in our own settings', () => {
  const options = start('/libido-test')[1];
  assert.equal(options.session_recording.maskAllInputs, true);
  assert.equal(options.session_recording.recordBody, false, 'nor what a page sends');
  assert.equal(options.advanced_disable_feature_flags, true, 'no request that before_send can\u2019t stop');
  assert.equal(options.cross_subdomain_cookie, false, 'one cookie with the test');
  let label;
  options.loaded({ register: (properties) => (label = properties) });
  assert.equal(label.deploy_env, 'production');
});
