// Isolated HTTP server, fixture gateway keys and mocked SMTP. Development DB only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import nodemailer from 'nodemailer';
import { eq, inArray } from 'drizzle-orm';
import { db, pool, ordersTable, bookingsTable } from '@workspace/db';
import { TANGO } from '../src/tangoOffer.ts';
import { ccavenueEncrypt, ccavenueDecrypt } from '../src/ccavenueClient.ts';

if (process.env.NODE_ENV === 'production') throw new Error('Use the development DB for tests.');

test('HTTP enrollment, gateway callback and protected admin actions use the course contract', async t => {
  Object.assign(process.env, {
    ADMIN_TOKEN: 'fixture-tango-admin', CCAVENUE_WORKING_KEY: 'fixture-tango-working-key',
    CCAVENUE_MERCHANT_ID: 'fixture-tango-merchant', CCAVENUE_ACCESS_CODE: 'fixture-tango-access',
    CCAVENUE_MODE: 'test', SITE_URL: 'https://fixture.example.invalid',
    GMAIL_USER: 'fixture-sender@example.invalid', GMAIL_APP_PASSWORD: 'fixture-not-a-real-password',
  });
  const mail = [];
  t.mock.method(nodemailer, 'createTransport', () => ({
    sendMail: async message => { mail.push(message); }, close: () => {},
  }));
  const { default: app } = await import('../src/app.ts');
  const server = await new Promise(resolve => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const ids = [];
  const customer = {
    clientName: 'Tango HTTP Test',
    clientEmail: `tango-http-${randomBytes(6).toString('hex')}@example.invalid`,
    dateOfBirth: '1992-02-29', birthTime: '14:35', birthPlace: 'Pune, Maharashtra, India',
  };
  const json = body => ({
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  let handoff;
  let enrollment;
  try {
    await t.test('public offer has no private group link and incomplete input is rejected', async () => {
      const offer = await (await fetch(`${base}/tango/offer`)).json();
      assert.equal(offer.amountPaise, 2500000);
      assert.equal(JSON.stringify(offer).includes('chat.whatsapp.com'), false);
      assert.equal((await fetch(`${base}/tango/initiate`, json({ clientName: customer.clientName }))).status, 400);
      assert.equal((await fetch(`${base}/tango/initiate`, json({ ...customer, dateOfBirth: '2099-01-01' }))).status, 400);
    });
    await t.test('checkout ignores client discounts and keeps birth details out of gateway metadata', async () => {
      const response = await fetch(`${base}/tango/initiate`, json({
        ...customer, amountPaise: 1, amount: '1', currency: 'USD', couponCode: 'KOSNAV90',
      }));
      assert.equal(response.status, 200);
      handoff = await response.json();
      ids.push(handoff.orderId);
      assert.match(handoff.orderId, /^TW27-[a-f0-9]{24}$/);
      assert.equal(handoff.amountPaise, 2500000);
      assert.equal(handoff.currency, 'INR');
      const gateway = new URLSearchParams(ccavenueDecrypt(handoff.encryptedData, 'fixture-tango-working-key'));
      assert.equal(gateway.get('amount'), '25000.00');
      assert.equal(gateway.get('currency'), 'INR');
      assert.equal(gateway.get('redirect_url'), 'https://fixture.example.invalid/api/tango/response');
      assert.equal(gateway.get('merchant_param1'), TANGO.productId);
      for (const value of [customer.dateOfBirth, customer.birthTime, customer.birthPlace]) {
        assert.equal([...gateway.values()].includes(value), false);
      }
      [enrollment] = await db.select().from(bookingsTable).where(eq(bookingsTable.orderId, handoff.orderId));
      assert.equal(enrollment.birthPlace, customer.birthPlace);
      const pending = await (await fetch(`${base}/tango/enrollment/${handoff.orderId}?status=paid`)).json();
      assert.equal(pending.status, 'pending');
      assert.equal(pending.whatsappUrl, null);
    });
    await t.test('admin requires authentication and unpaid course receipts cannot be sent', async () => {
      const path = `${base}/admin/bookings/${enrollment.bookingId}`;
      assert.equal((await fetch(path)).status, 401);
      const response = await fetch(`${path}/resend-email`, {
        method: 'POST', headers: { 'x-admin-token': 'fixture-tango-admin' },
      });
      assert.equal(response.status, 409);
      assert.equal(mail.length, 0);
    });
    await t.test('invalid encrypted callbacks cannot unlock enrollment', async () => {
      const response = await fetch(`${base}/tango/response`, {
        ...json({ encResp: 'not-hex' }), redirect: 'manual',
      });
      assert.equal(response.status, 303);
      assert.equal(response.headers.get('location'), '/tango-with-tarot?error=verification_failed');
      const status = await (await fetch(`${base}/tango/enrollment/${handoff.orderId}`)).json();
      assert.equal(status.whatsappUrl, null);
    });
    await t.test('a verified form callback unlocks the invite and sends course-specific receipts', async () => {
      const params = new URLSearchParams({
        order_id: handoff.orderId, amount: '25000.00', currency: 'INR', order_status: 'Success',
        merchant_param1: TANGO.productId, merchant_param2: 'tango',
        merchant_param4: 'fixture-tango-merchant', tracking_id: 'FIXTURE-HTTP-PAYMENT',
      });
      const encrypted = ccavenueEncrypt(params.toString(), 'fixture-tango-working-key');
      const response = await fetch(`${base}/tango/response`, {
        method: 'POST', redirect: 'manual',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ encResp: encrypted }),
      });
      assert.equal(response.status, 303);
      assert.equal(response.headers.get('location'), `/tango-with-tarot/success?ref=${handoff.orderId}`);
      const paid = await (await fetch(`${base}/tango/enrollment/${handoff.orderId}`)).json();
      assert.equal(paid.status, 'paid');
      assert.match(paid.whatsappUrl, /^https:\/\/chat\.whatsapp\.com\//);
      assert.equal(Object.keys(paid).length, 5);
      assert.equal(mail.length, 2);
      assert.equal(mail[1].to, 'kosmictrinity@gmail.com');
      // Legacy callback routing cannot accidentally turn this into an appointment.
      const repeated = await fetch(`${base}/ccavenue/response`, {
        method: 'POST', redirect: 'manual',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ encResp: encrypted }),
      });
      assert.equal(repeated.headers.get('location'), `/tango-with-tarot/success?ref=${handoff.orderId}`);
      assert.equal(mail.length, 2);
    });
    await t.test('course details appear in admin without allowing appointment or birth-detail replacement', async () => {
      const path = `${base}/admin/bookings/${enrollment.bookingId}`;
      const headers = { 'x-admin-token': 'fixture-tango-admin', 'content-type': 'application/json' };
      const detail = await (await fetch(path, { headers })).json();
      assert.equal(detail.bookingStatus, 'course_enrolled');
      assert.equal(detail.dateOfBirth, customer.dateOfBirth);
      assert.equal(detail.birthTime, customer.birthTime);
      assert.equal(detail.birthPlace, customer.birthPlace);
      assert.equal((await fetch(`${path}/session`, {
        method: 'PUT', headers, body: JSON.stringify({ sessionDate: '2027-01-20T12:00:00Z' }),
      })).status, 409);
      assert.equal((await fetch(`${path}/retry-calendar`, { method: 'POST', headers })).status, 409);
      assert.equal((await fetch(`${base}/booking/birth-details`, json({
        bookingId: enrollment.bookingId, fullName: customer.clientName, ...customer, birthPlace: 'Changed place',
      }))).status, 409);
      assert.equal((await fetch(`${path}/resend-email`, { method: 'POST', headers })).status, 200);
      assert.equal(mail.length, 4);
      assert.ok(mail[3].text.includes(customer.birthPlace));
    });
  } finally {
    try {
      if (ids.length) {
        await db.delete(bookingsTable).where(inArray(bookingsTable.orderId, ids));
        await db.delete(ordersTable).where(inArray(ordersTable.providerOrderId, ids));
      }
    } finally {
      await new Promise(resolve => server.close(resolve));
      await pool.end();
    }
  }
});
