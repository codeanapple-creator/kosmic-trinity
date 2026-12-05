// Development database only. Never contact a payment gateway or send real mail.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { db, pool, ordersTable, bookingsTable } from '@workspace/db';
import { InitiateTangoBody, GetTangoOfferResponse, GetTangoEnrollmentResponse } from '@workspace/api-zod';
import { TANGO, TANGO_GROUP_INVITE, validateTangoPayment } from '../src/tangoOffer.ts';
import { validRoadmapBirthDate } from '../src/roadmapOffer.ts';
import {
  createTangoOrder, settleTangoPayment, tangoOrderFilter, tangoEnrollmentResponse,
} from '../src/tangoPayments.ts';

if (process.env.NODE_ENV === 'production') throw new Error('Use the development DB for tests.');
const merchant = 'dummy-tango-merchant';
const ids = [];
const customer = {
  clientName: 'Tango Integration Test', clientEmail: 'tango-test@example.invalid',
  dateOfBirth: '1992-02-29', birthTime: '14:35', birthPlace: 'Pune, Maharashtra, India',
};
const noEmail = async () => {};
async function create(extra = {}) {
  const id = `TW27-${randomBytes(12).toString('hex')}`;
  ids.push(id);
  await createTangoOrder({ ...customer, ...extra }, id);
  return id;
}
async function order(id) {
  return (await db.select().from(ordersTable).where(tangoOrderFilter(id)))[0];
}
async function booking(id) {
  return (await db.select().from(bookingsTable).where(eq(bookingsTable.orderId, id)))[0];
}
function callback(id, status = 'Success') {
  return new URLSearchParams({
    order_id: id, amount: '25000.00', currency: 'INR', order_status: status,
    merchant_param1: TANGO.productId, merchant_param2: 'tango', merchant_param4: merchant,
    tracking_id: 'DUMMY-TANGO-TRACKING',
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

test('course offer has full fee and included gifts, never the private invite', () => {
  const offer = GetTangoOfferResponse.parse(TANGO);
  assert.equal(offer.amountPaise, 2500000);
  assert.equal(offer.roadmapValuePaise, 350000);
  assert.equal(offer.referralRefundPercent, 27);
  assert.equal(offer.referralRefundPaise, 675000);
  assert.equal(offer.batch, 'January 2027');
  assert.equal(JSON.stringify(offer).includes('chat.whatsapp.com'), false);
});

test('enrollment requires all five details and validates email and birth-time shape', () => {
  assert.equal(InitiateTangoBody.safeParse(customer).success, true);
  for (const key of Object.keys(customer)) {
    const incomplete = { ...customer };
    delete incomplete[key];
    assert.equal(InitiateTangoBody.safeParse(incomplete).success, false, key);
  }
  assert.equal(InitiateTangoBody.safeParse({ ...customer, birthTime: '25:90' }).success, false);
  assert.equal(InitiateTangoBody.safeParse({ ...customer, clientEmail: 'invalid' }).success, false);
  assert.equal(validRoadmapBirthDate('1993-02-29'), false);
  assert.equal(validRoadmapBirthDate('2099-01-01'), false);
});

test('details persist before payment and client prices or referral discounts cannot reduce the fee', async () => {
  const id = await create({ amountPaise: 1, amount: 1, currency: 'USD', discount: 27, couponCode: 'KOSNAV90' });
  const saved = await order(id);
  const enrollment = await booking(id);
  assert.equal(saved.amountPaise, 2500000);
  assert.equal(saved.currency, 'INR');
  assert.equal(saved.itemType, TANGO.productId);
  assert.equal(enrollment.paymentAmount, 2500000);
  assert.equal(enrollment.customerEmail, customer.clientEmail);
  assert.equal(enrollment.dateOfBirth, customer.dateOfBirth);
  assert.equal(enrollment.birthTime, customer.birthTime);
  assert.equal(enrollment.birthPlace, customer.birthPlace);
  assert.equal(enrollment.bookingStatus, 'pending_payment');
  assert.equal(enrollment.sessionDate, null);
  assert.equal(enrollment.googleCalendarEventId, null);
});

test('pending status does not reveal the group invite, personal data or birth details', async () => {
  const id = await create();
  assert.deepEqual(GetTangoEnrollmentResponse.parse(tangoEnrollmentResponse(await order(id))), {
    status: 'pending', productName: TANGO.productName, amountPaise: 2500000,
    currency: 'INR', whatsappUrl: null,
  });
});

test('duplicate creation rolls back and preserves the original birth details', async () => {
  const id = await create();
  await assert.rejects(createTangoOrder({ ...customer, birthPlace: 'Different place' }, id));
  assert.equal((await db.select().from(ordersTable).where(tangoOrderFilter(id))).length, 1);
  assert.equal((await booking(id)).birthPlace, customer.birthPlace);
});

test('wrong amount, currency, product, merchant or status cannot unlock WhatsApp access', async () => {
  const id = await create();
  for (const [field, value] of [
    ['amount', '18250.00'], ['amount', '25000.001'], ['currency', 'USD'],
    ['merchant_param1', 'roadmap-2027'], ['merchant_param2', 'roadmap'],
    ['merchant_param4', 'wrong-merchant'], ['merchant_id', 'wrong-merchant'],
    ['order_id', `RM27-${randomBytes(12).toString('hex')}`], ['order_status', 'unknown'],
  ]) {
    const params = callback(id);
    params.set(field, value);
    assert.throws(() => validateTangoPayment(params, {
      providerOrderId: id, amountPaise: 2500000, currency: 'INR',
    }, merchant));
    await assert.rejects(settleTangoPayment(params, merchant, noEmail));
  }
  assert.equal((await order(id)).status, 'created');
  assert.equal(tangoEnrollmentResponse(await order(id)).whatsappUrl, null);
});

test('verified concurrent callbacks create one enrollment, notify once and unlock the group', async () => {
  const id = await create();
  const receipts = [];
  const notify = async receipt => { receipts.push(receipt); };
  const paths = await Promise.all([
    settleTangoPayment(callback(id), merchant, notify),
    settleTangoPayment(callback(id), merchant, notify),
  ]);
  assert.equal(paths[0], `/tango-with-tarot/success?ref=${id}`);
  assert.equal(paths[1], paths[0]);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].birthPlace, customer.birthPlace);
  assert.equal(receipts[0].birthTime, customer.birthTime);
  assert.equal((await booking(id)).paymentStatus, 'SUCCESS');
  assert.equal((await booking(id)).bookingStatus, 'course_enrolled');
  assert.equal((await booking(id)).sessionDate, null);
  assert.equal((await booking(id)).googleCalendarEventId, null);
  assert.equal((await db.select().from(bookingsTable).where(eq(bookingsTable.orderId, id))).length, 1);
  const response = GetTangoEnrollmentResponse.parse(tangoEnrollmentResponse(await order(id)));
  assert.equal(response.status, 'paid');
  assert.equal(response.whatsappUrl, TANGO_GROUP_INVITE);
  assert.equal(Object.keys(response).length, 5);
  // A late callback must not revoke paid access or notify twice.
  await settleTangoPayment(callback(id, 'Aborted'), merchant, notify);
  assert.equal(tangoEnrollmentResponse(await order(id)).whatsappUrl, TANGO_GROUP_INVITE);
  assert.equal(receipts.length, 1);
});

test('failed or cancelled payments never unlock the group or send confirmations', async () => {
  for (const status of ['Failure', 'Aborted', 'Timeout']) {
    const id = await create();
    let notified = false;
    const path = await settleTangoPayment(callback(id, status), merchant, async () => { notified = true; });
    assert.equal(path, `/tango-with-tarot?error=${status === 'Aborted' ? 'cancelled' : 'payment_failed'}`);
    assert.equal(tangoEnrollmentResponse(await order(id)).whatsappUrl, null);
    assert.equal((await booking(id)).bookingStatus, 'payment_failed');
    assert.equal(notified, false);
  }
});

test('an email outage cannot undo payment or withhold the on-page group link', async () => {
  const id = await create();
  const path = await settleTangoPayment(callback(id), merchant, async () => { throw new Error('fixture SMTP timeout'); });
  assert.equal(path, `/tango-with-tarot/success?ref=${id}`);
  assert.equal((await order(id)).status, 'paid');
  assert.equal(tangoEnrollmentResponse(await order(id)).whatsappUrl, TANGO_GROUP_INVITE);
});

test('unknown enrollment references cannot create or settle an order', async () => {
  const id = `TW27-${randomBytes(12).toString('hex')}`;
  await assert.rejects(settleTangoPayment(callback(id), merchant, noEmail));
  assert.equal(await order(id), undefined);
});
