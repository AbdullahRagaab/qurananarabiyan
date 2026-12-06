import test from 'node:test';
import assert from 'node:assert/strict';
import { tempPasswordProblem } from '../src/helpers/tempPassword.js';

const now = Date.parse('2026-12-06T12:00:00Z');
const base = { mustChangePassword: true, tempPasswordUsedAt: null, tempPasswordExpiresAt: new Date(now + 86400000) };

test('a fresh temporary password is accepted', () => {
  assert.equal(tempPasswordProblem(base, now), null);
});
test('a used temporary password is refused', () => {
  assert.equal(tempPasswordProblem({ ...base, tempPasswordUsedAt: new Date(now - 1000) }, now), 'used');
});
test('an expired temporary password is refused', () => {
  assert.equal(tempPasswordProblem({ ...base, tempPasswordExpiresAt: new Date(now - 1) }, now), 'expired');
});
test('a normal account is never blocked by these rules', () => {
  assert.equal(tempPasswordProblem({ mustChangePassword: false }, now), null);
});
test('an older temp password with no window keeps working once', () => {
  assert.equal(tempPasswordProblem({ mustChangePassword: true }, now), null);
});
