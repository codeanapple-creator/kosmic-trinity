// Transport is mocked; fixture credentials cannot authenticate or send mail.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import nodemailer from 'nodemailer';
import { sendTangoConfirmation } from '../src/tangoMailer.ts';
import { TANGO_GROUP_INVITE } from '../src/tangoOffer.ts';

process.env.GMAIL_USER = 'fixture-sender@example.invalid';
process.env.GMAIL_APP_PASSWORD = 'fixture-not-a-real-password';
const receipt = {
  clientName: 'Tarot Mail Test', clientEmail: 'fixture-buyer@example.invalid',
  orderId: 'TW27-0123456789abcdef01234567',
  dateOfBirth: '1992-02-29', birthTime: '14:35', birthPlace: 'Pune',
};

test('course receipts notify both the buyer and the Kosmic Trinity business inbox', async t => {
  const messages = [];
  let closed = false;
  t.mock.method(nodemailer, 'createTransport', () => ({
    sendMail: async message => { messages.push(message); },
    close: () => { closed = true; },
  }));
  await sendTangoConfirmation(receipt);
  assert.equal(messages.length, 2);
  assert.equal(messages[0].to, receipt.clientEmail);
  assert.equal(messages[1].to, 'kosmictrinity@gmail.com');
  assert.ok(messages[0].text.includes(TANGO_GROUP_INVITE));
  assert.ok(messages[0].text.includes('₹25,000'));
  assert.ok(messages[0].text.includes('₹6,750'));
  assert.ok(messages[1].text.includes(receipt.dateOfBirth));
  assert.ok(messages[1].text.includes(receipt.birthTime));
  assert.ok(messages[1].text.includes(receipt.birthPlace));
  assert.equal(closed, true);
});

test('one failed recipient does not prevent attempting the other notification', async t => {
  const recipients = [];
  let closed = false;
  t.mock.method(nodemailer, 'createTransport', () => ({
    sendMail: async message => {
      recipients.push(message.to);
      if (message.to === receipt.clientEmail) {
        throw Object.assign(new Error('fixture failure'), { code: 'ETIMEDOUT' });
      }
    },
    close: () => { closed = true; },
  }));
  await assert.rejects(sendTangoConfirmation(receipt));
  assert.deepEqual(recipients, [receipt.clientEmail, 'kosmictrinity@gmail.com']);
  assert.equal(closed, true);
});
