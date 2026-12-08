// Development DB only. No real gateway requests or emails.
import assert from 'node:assert/strict';
import { after, test, mock } from 'node:test';
import { randomBytes } from 'node:crypto';
import express from 'express';
import nodemailer from 'nodemailer';
import roadmapRouter from '../src/routes/roadmap.ts';
import { InitiateRoadmapBody } from '@workspace/api-zod';
import { eq, inArray } from 'drizzle-orm';
import { db, pool, ordersTable, bookingsTable } from '@workspace/db';
import { ROADMAP, ROADMAP_DETAILS_FORM_URL, validRoadmapBirthDate, validateRoadmapPayment } from '../src/roadmapOffer.ts';
import {
  createRoadmapOrder, settleRoadmapPayment, roadmapOrderFilter, roadmapOrderResponse,
  saveRoadmapDetails, roadmapHasDetails,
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
    order_id: id, amount: '3500.00', currency: 'INR', order_status: status,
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

test('checkout contract requires only email and strips pre-payment natal details', () => {
  assert.deepEqual(InitiateRoadmapBody.parse(customer), { clientEmail: customer.clientEmail });
  assert.equal(InitiateRoadmapBody.safeParse({ clientEmail: 'invalid' }).success, false);
});

test('email-only checkout reserves the fixed ₹3,500 price without collecting natal details', async () => {
  const id = await create({ amountPaise: 1, amount: 1, currency: 'USD' });
  const savedOrder = await order(id);
  const savedBooking = await booking(id);
  assert.equal(savedOrder.amountPaise, 350000);
  assert.equal(savedOrder.currency, 'INR');
  assert.equal(savedBooking.paymentAmount, 350000);
  assert.equal(savedBooking.dateOfBirth, null);
  assert.equal(savedBooking.birthTime, null);
  assert.equal(savedBooking.birthPlace, null);
  assert.equal(savedOrder.clientName, '');
  assert.equal(savedBooking.customerEmail, customer.clientEmail);
  assert.equal(savedBooking.paymentStatus, 'PENDING');
  assert.equal(savedBooking.bookingStatus, 'pending_payment');
  assert.equal(savedBooking.sessionDate, null);
  assert.equal(savedBooking.googleCalendarEventId, null);
});

test('public status contains no personal or birth details and never fakes payment', async () => {
  const id = await create();
  assert.deepEqual(roadmapOrderResponse(await order(id)), {
    status: 'pending', productName: ROADMAP.productName, amountPaise: 350000, currency: 'INR',
    detailsSubmitted: false, detailsFormUrl: null,
  });
});

test('duplicate insertion rolls back without adding an orphan order or changing saved details', async () => {
  const id = await create();
  await assert.rejects(createRoadmapOrder({ ...customer, birthPlace: 'Different place' }, id));
  assert.equal((await db.select().from(ordersTable).where(roadmapOrderFilter(id))).length, 1);
  assert.equal((await booking(id)).birthPlace, null);
});

test('amount, merchant, currency and product mismatches cannot mark an order paid', async () => {
  const id = await create();
  for (const [field, value] of [
    ['amount', '0.01'], ['amount', '1.00'], ['amount', '3500.001'], ['currency', 'USD'],
    ['merchant_param4', 'wrong-merchant'], ['merchant_id', 'wrong-merchant'],
    ['merchant_param1', 'navratri-2026'], ['merchant_param2', 'service'],
    ['order_id', 'NV26-1234567890abcdef12345678'], ['order_status', 'unknown'],
  ]) {
    const params = callback(id);
    params.set(field, value);
    assert.throws(() => validateRoadmapPayment(params, {
      providerOrderId: id, amountPaise: 350000, currency: 'INR',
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
  assert.equal(receipts[0].birthPlace, '');
  assert.equal(receipts[0].birthTime, '');
  assert.equal(receipts[0].amountPaise, 350000);
  const saved = await booking(id);
  assert.equal((await order(id)).status, 'paid');
  assert.equal(saved.bookingStatus, 'pending_birth_details');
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
    assert.equal((await booking(id)).dateOfBirth, null);
    assert.equal(sent, false);
  }
});

test('pending, failed and unknown orders cannot submit birth details', async () => {
  const id = await create();
  assert.equal((await saveRoadmapDetails(id, customer, noEmail)).status, 409);
  await settleRoadmapPayment(callback(id, 'Failure'), merchant, noEmail);
  assert.equal((await saveRoadmapDetails(id, customer, noEmail)).status, 409);
  assert.equal((await saveRoadmapDetails(`RM27-${randomBytes(12).toString('hex')}`, customer, noEmail)).status, 404);
  assert.equal((await saveRoadmapDetails('invalid', customer, noEmail)).status, 404);
  assert.equal((await booking(id)).dateOfBirth, null);
});

test('paid customers submit details once; retries and concurrent submissions never overwrite or resend', async () => {
  const id = await create();
  await settleRoadmapPayment(callback(id), merchant, noEmail);
  const receipts = [];
  const notify = async receipt => { receipts.push(receipt); };
  const results = await Promise.all([
    saveRoadmapDetails(id, customer, notify),
    saveRoadmapDetails(id, customer, notify),
  ]);
  assert.equal(results.every(result => result.data?.detailsSubmitted === true), true);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].clientName, customer.clientName);
  assert.equal(receipts[0].birthPlace, customer.birthPlace);
  const saved = await booking(id);
  assert.equal(saved.dateOfBirth, customer.dateOfBirth);
  assert.equal(saved.birthTime, customer.birthTime);
  assert.equal(saved.bookingStatus, 'pdf_pending');
  assert.equal(saved.customerName, customer.clientName);
  assert.equal((await order(id)).clientName, customer.clientName);
  assert.equal(saved.sessionDate, null);
  assert.equal(saved.googleCalendarEventId, null);
  const response = roadmapOrderResponse(await order(id), roadmapHasDetails(saved));
  assert.deepEqual(Object.keys(response).sort(), ['amountPaise', 'currency', 'detailsFormUrl', 'detailsSubmitted', 'productName', 'status'].sort());
  assert.equal(response.detailsSubmitted, true);
  assert.equal(response.detailsFormUrl, ROADMAP_DETAILS_FORM_URL);
  await saveRoadmapDetails(id, { ...customer, clientName: 'Overwritten name', birthPlace: 'Changed' }, notify);
  assert.equal((await booking(id)).birthPlace, customer.birthPlace);
  assert.equal(receipts.length, 1);
  await settleRoadmapPayment(callback(id, 'Aborted'), merchant, noEmail);
  assert.equal((await booking(id)).bookingStatus, 'pdf_pending');
});

test('legacy orders with birth details remain complete after payment', async () => {
  const id = await create();
  await db.update(bookingsTable).set({
    customerName: customer.clientName, dateOfBirth: customer.dateOfBirth,
    birthTime: customer.birthTime, birthPlace: customer.birthPlace,
  }).where(eq(bookingsTable.orderId, id));
  await settleRoadmapPayment(callback(id), merchant, noEmail);
  const saved = await booking(id);
  assert.equal(saved.bookingStatus, 'pdf_pending');
  assert.equal(roadmapOrderResponse(await order(id), roadmapHasDetails(saved)).detailsSubmitted, true);
  await saveRoadmapDetails(id, { ...customer, birthPlace: 'Changed' }, noEmail);
  assert.equal((await booking(id)).birthPlace, customer.birthPlace);
});

test('HTTP form is payment-gated, validates details and shows persisted completion without exposing PII', async () => {
  const messages = [];
  // Never send real mail during this test, including the staff notification.
  const transport = mock.method(nodemailer, 'createTransport', () => ({
    sendMail: async message => { messages.push(message); return {}; },
  }));
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.log = { error() {}, warn() {} };
    next();
  });
  app.use('/api', roadmapRouter);
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const base = `http://127.0.0.1:${server.address().port}/api/roadmap/orders`;
  const id = await create();
  const submit = body => fetch(`${base}/${id}/details`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  try {
    assert.equal((await (await fetch(`${base}/${id}`)).json()).detailsFormUrl, null);
    assert.equal((await submit(customer)).status, 409);
    assert.equal(messages.length, 0);
    await settleRoadmapPayment(callback(id), merchant);
    if (messages.length) {
      assert.equal(messages.length, 2);
      assert.equal(messages[0].text.includes(ROADMAP_DETAILS_FORM_URL), true);
      assert.match(messages[0].text, /You have already paid/);
      assert.equal(messages[1].to, 'kosmictrinity@gmail.com');
      assert.match(messages[1].text, /Awaiting the customer's name and birth details/);
    }
    messages.length = 0;
    const paidOrder = await (await fetch(`${base}/${id}`)).json();
    assert.equal(paidOrder.detailsSubmitted, false);
    assert.equal(paidOrder.detailsFormUrl, ROADMAP_DETAILS_FORM_URL);
    for (const bad of [
      { dateOfBirth: '2027-01-01' }, { dateOfBirth: '1993-02-29' },
      { birthTime: '25:00' }, { clientName: '  ' }, { birthPlace: '  ' },
    ]) assert.equal((await submit({ ...customer, ...bad })).status, 400);
    assert.equal((await booking(id)).dateOfBirth, null);
    const response = await submit(customer);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.equal(data.detailsSubmitted, true);
    assert.equal(JSON.stringify(data).includes(customer.clientEmail), false);
    assert.deepEqual(await (await fetch(`${base}/${id}`)).json(), data);
    const sent = messages.length;
    assert.equal((await submit({ ...customer, birthPlace: 'Changed' })).status, 200);
    assert.equal((await booking(id)).birthPlace, customer.birthPlace);
    assert.equal(messages.length, sent);
    if (messages.length) {
      assert.equal(messages.length, 2);
      assert.match(messages[0].text, /saved your name and birth details/);
      assert.match(messages[1].text, /ready for preparation/);
      assert.equal(messages[1].to, 'kosmictrinity@gmail.com');
      assert.match(messages[1].text, /1992-02-29/);
      assert.match(messages[1].text, /14:35/);
      assert.match(messages[1].text, /Pune, Maharashtra, India/);
    }
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    transport.mock.restore();
  }
});

test('unknown references are rejected without creating any order', async () => {
  const unknown = `RM27-${randomBytes(12).toString('hex')}`;
  await assert.rejects(settleRoadmapPayment(callback(unknown), merchant, noEmail));
  assert.equal(await order(unknown), undefined);
});

test('older ₹1 orders retain their saved price and cannot be paid with the new higher amount', async () => {
  const id = await create();
  await db.update(ordersTable).set({ amountPaise: 100 }).where(roadmapOrderFilter(id));
  await db.update(bookingsTable).set({ paymentAmount: 100 }).where(eq(bookingsTable.orderId, id));
  await assert.rejects(settleRoadmapPayment(callback(id), merchant, noEmail));
  assert.equal((await order(id)).status, 'created');
  const oldCallback = callback(id);
  oldCallback.set('amount', '1.00');
  let receiptAmount = 0;
  await settleRoadmapPayment(oldCallback, merchant, async receipt => { receiptAmount = receipt.amountPaise; });
  assert.equal((await order(id)).status, 'paid');
  assert.equal(receiptAmount, 100);
  assert.equal((await booking(id)).paymentAmount, 100);
});
