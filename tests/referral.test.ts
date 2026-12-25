import test from 'node:test';
import assert from 'node:assert/strict';
import { makeReferralCode, normalizeReferralCode } from '../src/lib/referral.ts';

test('code is ADV + 5 upper-case letters/digits from the id', () => {
  assert.equal(makeReferralCode('aB3dE9xyz'), 'ADVAB3DE');
  assert.match(makeReferralCode('q'), /^ADV[A-Z0-9]{5}$/);
});
test('same id always gives the same code', () => {
  assert.equal(makeReferralCode('uid12345'), makeReferralCode('uid12345'));
});
test('normalize cleans user input', () => {
  assert.equal(normalizeReferralCode(' adv-ab3 de '), 'ADVAB3DE');
  assert.equal(normalizeReferralCode(null), '');
});
