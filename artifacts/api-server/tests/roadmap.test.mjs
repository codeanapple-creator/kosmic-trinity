// Development DB only. No real gateway requests or emails.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { db, pool, ordersTable, bookingsTable } from '@workspace/db';
import { ROADMAP, validRoadmapBirthDate, validateRoadmapPayment } from '../src/roadmapOffer.ts';
import {
  createRoadmapOrder, settleRoadmapPayment, roadmapOrderFilter, roadmapOrderResponse,
} from '../src/roadmapPayments.ts';

if (process.env.NODE_ENV === 'production') throw new Error('Use the development DB for tests.');
const merchant = 'dummy-roadmap-merchant';
const ids = [];
const customer = {
  clientName: 'Road Map Integration Test',
  clientEmail: 'roadmap-test@example.invalid',
  dateOfBirth: '1992-02-29', birthTime: '14:35', birthPlace: 'Pune, Maharashtra, India',
};
const noEmail = async () => {};
async function create(extra = {}) {
  const id = `RM27-${randomBytes(12).toString('hex')}`;
  ids.push(id);
  await createRoadmapOrder({ ...customer, ...extra }, id);
  return id;
}
async function order(id) {
  return (await db.select().from(ordersTable).where(roadmapOrderFilter(id)))[0];
}
async function booking(id) {
  return (await db.select().from(bookingsTable).where(eq(bookingsTable.orderId, id)))[0];
}
function callback(id, status = 'Success') {
  return new URLSearchParams({
    order_id: id, amount: '1.00', currency: 'INR', order_status: status,
    merchant_param1: ROADMAP.productId, merchant_param2: 'roadmap',
    merchant_param4: merchant, tracking_id: 'DUMMY-ROADMAP-TRACKING',
  });
}
after(async () => {
  try {
    if (ids.length) {
      await db.delete(bookingsTable).where(inArray(bookingsTable.orderId, ids));
      await db.delete(ordersTable).where(inArray(ordersTable.providerOrderId, ids));
    }
  } finally { await pool.end(); }
});

test('real calendar dates are required and future birth dates are rejected', () => {
  const now = new Date('2026-10-08T12:00:00Z');
  assert.equal(validRoadmapBirthDate('1992-02-29', now), true);
  for (const bad of ['1993-02-29', '2026-02-31', '2027-01-01', 'not-a-date', '1992-2-9']) {
    assert.equal(validRoadmapBirthDate(bad, now), false, bad);
  }
});

test('birth details are saved atomically before payment at the fixed ₹1 price', async () => {
  const id = await create({ amountPaise: 1, amount: 1, currency: 'USD' });
  const savedOrder = await order(id);
  const savedBooking = await booking(id);
  assert.equal(savedOrder.amountPaise, 100);
  assert.equal(savedOrder.currency, 'INR');
  assert.equal(savedBooking.paymentAmount, 100);
  assert.equal(savedBooking.dateOfBirth, customer.dateOfBirth);
  assert.equal(savedBooking.birthTime, customer.birthTime);
  assert.equal(savedBooking.birthPlace, customer.birthPlace);
  assert.equal(savedBooking.customerEmail, customer.clientEmail);
  assert.equal(savedBooking.paymentStatus, 'PENDING');
  assert.equal(savedBooking.bookingStatus, 'pending_payment');
  assert.equal(savedBooking.sessionDate, null);
  assert.equal(savedBooking.googleCalendarEventId, null);
});

test('public status contains no personal or birth details and never fakes payment', async () => {
  const id = await create();
  assert.deepEqual(roadmapOrderResponse(await order(id)), {
    status: 'pending', productName: ROADMAP.productName, amountPaise: 100, currency: 'INR',
  });
});

test('duplicate insertion rolls back without adding an orphan order or changing saved details', async () => {
  const id = await create();
  await assert.rejects(createRoadmapOrder({ ...customer, birthPlace: 'Different place' }, id));
  assert.equal((await db.select().from(ordersTable).where(roadmapOrderFilter(id))).length, 1);
  assert.equal((await booking(id)).birthPlace, customer.birthPlace);
});

test('amount, merchant, currency and product mismatches cannot mark an order paid', async () => {
  const id = await create();
  for (const [field, value] of [
    ['amount', '0.01'], ['amount', '1.001'], ['amount', '3500.00'], ['currency', 'USD'],
    ['merchant_param4', 'wrong-merchant'], ['merchant_id', 'wrong-merchant'],
    ['merchant_param1', 'navratri-2026'], ['merchant_param2', 'service'],
    ['order_id', 'NV26-1234567890abcdef12345678'], ['order_status', 'unknown'],
  ]) {
    const params = callback(id);
    params.set(field, value);
    assert.throws(() => validateRoadmapPayment(params, {
      providerOrderId: id, amountPaise: 100, currency: 'INR',
    }, merchant));
    await assert.rejects(settleRoadmapPayment(params, merchant, noEmail));
  }
  assert.equal((await order(id)).status, 'created');
  assert.equal((await booking(id)).paymentStatus, 'PENDING');
});

test('verified payment is idempotent even for concurrent callbacks and does not schedule a session', async () => {
  const id = await create();
  const receipts = [];
  const notify = async receipt => { receipts.push(receipt); };
  const [pathA, pathB] = await Promise.all([
    settleRoadmapPayment(callback(id), merchant, notify),
    settleRoadmapPayment(callback(id), merchant, notify),
  ]);
  assert.equal(pathA, `/2027-road-map/success?ref=${id}`);
  assert.equal(pathA, pathB);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].birthPlace, customer.birthPlace);
  assert.equal(receipts[0].birthTime, customer.birthTime);
  assert.equal(receipts[0].amountPaise, 100);
  const saved = await booking(id);
  assert.equal((await order(id)).status, 'paid');
  assert.equal(saved.bookingStatus, 'pdf_pending');
  assert.equal(saved.paymentStatus, 'SUCCESS');
  assert.equal(saved.sessionDate, null);
  assert.equal(saved.googleCalendarEventLink, null);
  assert.equal((await db.select().from(bookingsTable).where(eq(bookingsTable.orderId, id))).length, 1);
  // A late cancellation must not undo confirmed payment.
  assert.equal(await settleRoadmapPayment(callback(id, 'Aborted'), merchant, notify), pathA);
  assert.equal((await order(id)).status, 'paid');
  assert.equal(receipts.length, 1);
});

test('failure and cancellation never confirm payment or send a receipt', async () => {
  for (const status of ['Failure', 'Aborted']) {
    const id = await create();
    let sent = false;
    const path = await settleRoadmapPayment(callback(id, status), merchant, async () => { sent = true; });
    assert.equal(path, `/2027-road-map?error=${status === 'Aborted' ? 'cancelled' : 'payment_failed'}`);
    assert.equal(roadmapOrderResponse(await order(id)).status, 'failed');
    assert.equal((await booking(id)).bookingStatus, 'payment_failed');
    assert.equal((await booking(id)).dateOfBirth, customer.dateOfBirth);
    assert.equal(sent, false);
  }
});

test('unknown references are rejected without creating any order', async () => {
  const unknown = `RM27-${randomBytes(12).toString('hex')}`;
  await assert.rejects(settleRoadmapPayment(callback(unknown), merchant, noEmail));
  assert.equal(await order(unknown), undefined);
});

test('older orders retain their saved price and cannot be paid with the new lower amount', async () => {
  const id = await create();
  await db.update(ordersTable).set({ amountPaise: 350000 }).where(roadmapOrderFilter(id));
  await db.update(bookingsTable).set({ paymentAmount: 350000 }).where(eq(bookingsTable.orderId, id));
  await assert.rejects(settleRoadmapPayment(callback(id), merchant, noEmail));
  assert.equal((await order(id)).status, 'created');
  const oldCallback = callback(id);
  oldCallback.set('amount', '3500.00');
  let receiptAmount = 0;
  await settleRoadmapPayment(oldCallback, merchant, async receipt => { receiptAmount = receipt.amountPaise; });
  assert.equal((await order(id)).status, 'paid');
  assert.equal(receiptAmount, 350000);
  assert.equal((await booking(id)).paymentAmount, 350000);
});
