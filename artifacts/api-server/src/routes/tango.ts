import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { db, ordersTable } from '@workspace/db';
import {
  GetTangoOfferResponse, InitiateTangoBody, InitiateTangoResponse,
  GetTangoEnrollmentResponse, ReceiveTangoPaymentBody,
} from '@workspace/api-zod';
import { TANGO, TANGO_ORDER_PATTERN } from '../tangoOffer.js';
import { validRoadmapBirthDate } from '../roadmapOffer.js';
import { createTangoOrder, tangoOrderFilter, tangoEnrollmentResponse, settleTangoPayment } from '../tangoPayments.js';
import { ccavenueDecrypt, ccavenueEncrypt } from '../ccavenueClient.js';

const router = Router();

router.get('/tango/offer', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(GetTangoOfferResponse.parse(TANGO));
});

router.post('/tango/initiate', async (req, res): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  const parsed = InitiateTangoBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide your name, valid email, birth date, birth time and birthplace.' }); return;
  }
  const input = parsed.data;
  if (input.clientName.trim().length < 2 || input.birthPlace.trim().length < 2 || !validRoadmapBirthDate(input.dateOfBirth)) {
    res.status(400).json({ error: 'Please provide a valid name, birthplace and birth date that is not in the future.' }); return;
  }
  try {
    const workingKey = process.env.CCAVENUE_WORKING_KEY;
    const merchantId = process.env.CCAVENUE_MERCHANT_ID;
    const accessCode = process.env.CCAVENUE_ACCESS_CODE;
    if (!workingKey || !merchantId || !accessCode) {
      res.status(503).json({ error: 'Checkout is temporarily unavailable. Please try again later.' }); return;
    }
    const orderId = `TW27-${randomBytes(12).toString('hex')}`;
    const base = (process.env.SITE_URL || 'https://kosmictrinity.in').replace(/\/$/, '');
    const params = new URLSearchParams({
      merchant_id: merchantId, order_id: orderId,
      amount: (TANGO.amountPaise / 100).toFixed(2), currency: TANGO.currency,
      redirect_url: `${base}/api/tango/response`, cancel_url: `${base}/api/tango/response`,
      language: 'EN', billing_name: input.clientName.trim(), billing_email: input.clientEmail.trim(),
      billing_country: 'India', merchant_param1: TANGO.productId,
      merchant_param2: 'tango', merchant_param4: merchantId,
    });
    const response = InitiateTangoResponse.parse({
      encryptedData: ccavenueEncrypt(params.toString(), workingKey), accessCode, orderId,
      ccavenueUrl: process.env.CCAVENUE_MODE === 'production'
        ? 'https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction'
        : 'https://test.ccavenue.com/transaction/transaction.do?command=initiateTransaction',
      amountPaise: TANGO.amountPaise, currency: TANGO.currency,
    });
    await createTangoOrder(input, orderId);
    res.json(response);
  } catch {
    req.log.error('Tango checkout initiation failed');
    res.status(503).json({ error: 'Could not start checkout. Please try again later.' });
  }
});

router.post('/tango/response', async (req, res): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  try {
    const workingKey = process.env.CCAVENUE_WORKING_KEY;
    const merchantId = process.env.CCAVENUE_MERCHANT_ID;
    const callback = ReceiveTangoPaymentBody.safeParse(req.body);
    if (!workingKey || !merchantId || !callback.success) throw new Error('Invalid callback.');
    const params = new URLSearchParams(ccavenueDecrypt(callback.data.encResp, workingKey));
    res.redirect(303, await settleTangoPayment(params, merchantId));
  } catch {
    req.log.warn('Tango callback could not be verified');
    res.redirect(303, '/tango-with-tarot?error=verification_failed');
  }
});

router.get('/tango/enrollment/:orderId', async (req, res): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  const orderId = String(req.params.orderId);
  if (!TANGO_ORDER_PATTERN.test(orderId)) {
    res.status(404).json({ error: 'Enrollment not found. Please check your payment reference.' }); return;
  }
  try {
    const [order] = await db.select().from(ordersTable).where(tangoOrderFilter(orderId));
    if (!order) {
      res.status(404).json({ error: 'Enrollment not found. Please check your payment reference.' }); return;
    }
    res.json(GetTangoEnrollmentResponse.parse(tangoEnrollmentResponse(order)));
  } catch {
    req.log.error('Tango enrollment lookup failed');
    res.status(503).json({ error: 'Could not check payment. Please try again shortly.' });
  }
});

export default router;
