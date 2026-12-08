// Development DB only. No real gateway requests or emails.
import assert from 'node:assert/strict';
import { after, test, mock } from 'node:test';
import { randomBytes } from 'node:crypto';
import express from 'express';
import nodemailer from 'nodemailer';
import tangoRouter from '../src/routes/tango.ts';
import { eq, inArray } from 'drizzle-orm';
import { db, pool, ordersTable, bookingsTable } from '@workspace/db';
import { TANGO, TANGO_WHATSAPP_INVITE, validateTangoPayment } from '../src/tangoOffer.ts';
import {
  settleTangoPayment,
  tangoEnrollmentResponse,
  tangoOrderFilter,
} from '../src/tangoPayments.ts';

if (process.env.NODE_ENV === 'production') throw new Error('Use the development DB for tests.');

const merchant = 'dummy-tango-merchant';
const ids = [];
const participant = {
  clientName: 'Tango Test Student',
  clientEmail: 'tango-test@example.invalid',
  clientPhone: '9876543210',
};
const noEmail = async () => {};

async function createOrder() {
  const id = `TANGO-${randomBytes(12).toString('hex')}`;
  ids.push(id);
  await db.insert(ordersTable).values({
    provider: 'ccavenue',
    providerOrderId: id,
    itemName: TANGO.productName,
    itemType: TANGO.productId,
    clientName: participant.clientName,
    clientEmail: participant.clientEmail,
    amountPaise: TANGO.amountPaise,
    currency: TANGO.currency,
    status: 'created',
  });
  return id;
}

async function getOrder(id) {
  return (await db.select().from(ordersTable).where(tangoOrderFilter(id)))[0];
}

async function getBooking(id) {
  return (await db.select().from(bookingsTable).where(eq(bookingsTable.orderId, id)))[0];
}

function callback(id, status = 'Success') {
  return new URLSearchParams({
    order_id: id,
    amount: '25000.00',
    currency: 'INR',
    order_status: status,
    billing_tel: participant.clientPhone,
    merchant_param1: TANGO.productId,
    merchant_param2: 'tango',
    merchant_param4: merchant,
    tracking_id: 'DUMMY-TANGO-TRACKING',
  });
}

after(async () => {
  try {
    if (ids.length) {
      await db.delete(bookingsTable).where(inArray(bookingsTable.orderId, ids));
      await db.delete(ordersTable).where(inArray(ordersTable.providerOrderId, ids));
    }
  } finally {
    await pool.end();
  }
});

test('public offer is ₹25,000 INR and never exposes the WhatsApp invite', () => {
  assert.equal(TANGO.amountPaise, 2500000);
  assert.equal(TANGO.currency, 'INR');
  assert.equal(JSON.stringify(TANGO).includes('whatsapp'), false);
});

test('enrollment status unlocks the WhatsApp link only when paid', () => {
  assert.equal(
    tangoEnrollmentResponse({ status: 'created', amountPaise: 2500000, currency: 'INR' }).whatsappUrl,
    null,
  );
  assert.equal(
    tangoEnrollmentResponse({ status: 'failed', amountPaise: 2500000, currency: 'INR' }).whatsappUrl,
    null,
  );
  assert.equal(
    tangoEnrollmentResponse({ status: 'paid', amountPaise: 2500000, currency: 'INR' }).whatsappUrl,
    TANGO_WHATSAPP_INVITE,
  );
});

test('tampered callbacks cannot mark a course order paid', async () => {
  const id = await createOrder();
  for (const [field, value] of [
    ['amount', '1.00'],
    ['amount', '2500.00'],
    ['currency', 'USD'],
    ['merchant_param4', 'wrong-merchant'],
    ['merchant_id', 'wrong-merchant'],
    ['merchant_param1', 'roadmap-2027'],
    ['merchant_param2', 'navratri'],
    ['order_status', 'unknown'],
  ]) {
    const params = callback(id);
    params.set(field, value);
    assert.throws(() =>
      validateTangoPayment(
        params,
        { providerOrderId: id, amountPaise: 2500000, currency: 'INR' },
        merchant,
      ),
    );
    await assert.rejects(settleTangoPayment(params, merchant, noEmail));
  }
  assert.equal((await getOrder(id)).status, 'created');
  assert.equal(await getBooking(id), undefined);
});

test('verified payment is idempotent under concurrent callbacks and creates one booking', async () => {
  const id = await createOrder();
  const receipts = [];
  const notify = async receipt => {
    receipts.push(receipt);
  };
  const [pathA, pathB] = await Promise.all([
    settleTangoPayment(callback(id), merchant, notify),
    settleTangoPayment(callback(id), merchant, notify),
  ]);
  assert.equal(pathA, `/journal/success?ref=${id}`);
  assert.equal(pathA, pathB);
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].amountPaise, 2500000);
  assert.equal(receipts[0].whatsappUrl, TANGO_WHATSAPP_INVITE);
  assert.equal((await getOrder(id)).status, 'paid');
  const booking = await getBooking(id);
  assert.equal(booking.paymentStatus, 'SUCCESS');
  assert.equal(booking.bookingStatus, 'confirmed');
  assert.equal(booking.paymentAmount, 2500000);
  // A late cancellation must not undo confirmed payment.
  assert.equal(await settleTangoPayment(callback(id, 'Aborted'), merchant, notify), pathA);
  assert.equal((await getOrder(id)).status, 'paid');
  assert.equal(receipts.length, 1);
});

test('failure and cancellation never confirm payment or release the WhatsApp link', async () => {
  for (const status of ['Failure', 'Aborted']) {
    const id = await createOrder();
    let sent = false;
    const path = await settleTangoPayment(callback(id, status), merchant, async () => {
      sent = true;
    });
    assert.equal(path, `/journal?error=${status === 'Aborted' ? 'cancelled' : 'payment_failed'}`);
    const response = tangoEnrollmentResponse(await getOrder(id));
    assert.equal(response.status, 'failed');
    assert.equal(response.whatsappUrl, null);
    assert.equal(await getBooking(id), undefined);
    assert.equal(sent, false);
  }
});

test('HTTP routes hide WhatsApp link before payment and reveal it only after settlement', async () => {
  const messages = [];
  const transport = mock.method(nodemailer, 'createTransport', () => ({
    sendMail: async message => {
      messages.push(message);
      return {};
    },
  }));
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.log = { error() {}, warn() {} };
    next();
  });
  app.use('/api', tangoRouter);
  const server = await new Promise(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const base = `http://127.0.0.1:${server.address().port}/api/tango`;
  const id = await createOrder();
  try {
    const offer = await (await fetch(`${base}/offer`)).json();
    assert.equal(offer.amountPaise, 2500000);
    assert.equal(JSON.stringify(offer).includes('whatsapp'), false);

    const beforePay = await (await fetch(`${base}/enrollment/${id}`)).json();
    assert.equal(beforePay.status, 'pending');
    assert.equal(beforePay.whatsappUrl, null);

    await settleTangoPayment(callback(id), merchant);

    const afterPay = await (await fetch(`${base}/enrollment/${id}`)).json();
    assert.equal(afterPay.status, 'paid');
    assert.equal(afterPay.whatsappUrl, TANGO_WHATSAPP_INVITE);
    assert.equal(JSON.stringify(afterPay).includes(participant.clientEmail), false);

    if (messages.length) {
      assert.equal(messages.length, 2);
      assert.equal(messages[0].text.includes(TANGO_WHATSAPP_INVITE), true);
      assert.equal(messages[1].to, 'kosmictrinity@gmail.com');
    }
  } finally {
    await new Promise((resolve, reject) => server.close(err => (err ? reject(err) : resolve())));
    transport.mock.restore();
  }
});
