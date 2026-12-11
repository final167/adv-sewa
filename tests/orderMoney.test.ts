// Run with:  node --test --experimental-strip-types tests/orderMoney.test.ts
// (needs Node 22.6 or newer, no extra packages)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clerkPayout, inr, advocatePaymentLabel,
  AWAITING_PAYMENT_CHECK, AWAITING_CLERK, IN_PROGRESS, WORK_DONE_REVIEW, CLOSED, PAYOUT_READY, PAID_BY_ADVOCATE,
} from '../src/lib/orderMoney.ts';

test('clerk payout is price minus platform fee', () => {
  assert.equal(clerkPayout({ price: 500, platform_fee: 90 }), 410);
  assert.equal(clerkPayout({ price: '300', platform_fee: '54' }), 246);
});

test('clerk payout never goes below zero and tolerates missing values', () => {
  assert.equal(clerkPayout({ price: 100, platform_fee: 150 }), 0);
  assert.equal(clerkPayout({ price: null, platform_fee: null }), 0);
  assert.equal(clerkPayout({ price: 200 }), 200);
});

test('inr formats rupees with Indian grouping', () => {
  assert.equal(inr(1234567.5), '₹12,34,567.5');
  assert.equal(inr(0), '₹0');
  assert.equal(inr(Number.NaN), '₹0');
});

test('advocate payment label follows the order status', () => {
  assert.equal(advocatePaymentLabel('payment_pending').label, 'Not paid');
  assert.equal(advocatePaymentLabel('payment_verification_pending').tone, 'wait');
  assert.equal(advocatePaymentLabel('payment_failed').tone, 'bad');
  assert.equal(advocatePaymentLabel('refund_pending').label, 'Refund');
  assert.equal(advocatePaymentLabel('work_in_progress').label, 'Verified');
});

test('an order waiting for a payment check is never counted as paid', () => {
  for (const s of AWAITING_PAYMENT_CHECK) assert.ok(!PAID_BY_ADVOCATE.includes(s), s);
});

test('status groups used on the Home screen do not overlap', () => {
  const groups = { AWAITING_PAYMENT_CHECK, AWAITING_CLERK, IN_PROGRESS, WORK_DONE_REVIEW, CLOSED };
  const seen = new Map<string, string>();
  for (const [name, list] of Object.entries(groups)) {
    for (const s of list) {
      assert.ok(!seen.has(s), `${s} is in both ${seen.get(s)} and ${name}`);
      seen.set(s, name);
    }
  }
});

test('every status that is ready for payout counts as work finished', () => {
  for (const s of PAYOUT_READY) assert.ok([...WORK_DONE_REVIEW, ...CLOSED].includes(s), s);
});
