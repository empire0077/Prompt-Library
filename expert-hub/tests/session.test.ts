import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SESSION_MAX_AGE_MS, createSessionToken, isAdminEmail, verifySessionToken } from '../server/session';

const SECRET = 'test-secret';
const NOW = 1_800_000_000_000;

test('a signed token returns its user id', () => {
  const token = createSessionToken('42', SECRET, NOW);
  assert.equal(verifySessionToken(token, SECRET, NOW), '42');
});

test('a changed payload is rejected', () => {
  const [, signature] = createSessionToken('42', SECRET, NOW).split('.');
  const forged = Buffer.from(JSON.stringify({ uid: '1', exp: NOW + 1000 })).toString('base64url');
  assert.equal(verifySessionToken(`${forged}.${signature}`, SECRET, NOW), null);
});

test('a token signed with another secret is rejected', () => {
  assert.equal(verifySessionToken(createSessionToken('42', 'other', NOW), SECRET, NOW), null);
});

test('an expired token is rejected', () => {
  const token = createSessionToken('42', SECRET, NOW);
  assert.equal(verifySessionToken(token, SECRET, NOW + SESSION_MAX_AGE_MS), null);
});

test('missing and malformed tokens are rejected', () => {
  for (const value of [undefined, null, '', 'admin@example.com', '.', 'a.b', 'a.b.c', { uid: '1' }]) {
    assert.equal(verifySessionToken(value, SECRET, NOW), null);
  }
});

test('only an exact email address is an admin', () => {
  const admins = ['admin@example.com'];
  assert.equal(isAdminEmail('Admin@Example.com', admins), true);
  assert.equal(isAdminEmail('admin@example.com.attacker.test', admins), false);
  assert.equal(isAdminEmail('admin@example.community', admins), false);
});
