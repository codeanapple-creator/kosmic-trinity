import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { db, ordersTable, bookingsTable } from '@workspace/db';
import { eq } from 'drizzle-orm';
import {
  GetRoadmapOfferResponse, InitiateRoadmapBody, InitiateRoadmapResponse, GetRoadmapOrderResponse,
  SubmitRoadmapDetailsBody,
} from '@workspace/api-zod';
import { ROADMAP, ROADMAP_ORDER_PATTERN, validRoadmapBirthDate } from '../roadmapOffer.js';
import { createRoadmapOrder, roadmapOrderFilter, roadmapOrderResponse, settleRoadmapPayment, roadmapHasDetails, saveRoadmapDetails } from '../roadmapPayments.js';
import { ccavenueDecrypt, ccavenueEncrypt } from '../ccavenueClient.js';

const router = Router();

router.get('/roadmap/offer', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(GetRoadmapOfferResponse.parse(ROADMAP));
});

router.post('/roadmap/initiate', async (req, res): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  const parsed = InitiateRoadmapBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email address.' }); return;
  }
  const input = parsed.data;
  try {
    const workingKey = process.env.CCAVENUE_WORKING_KEY;
    const merchantId = process.env.CCAVENUE_MERCHANT_ID;
    const accessCode = process.env.CCAVENUE_ACCESS_CODE;
    if (!workingKey || !merchantId || !accessCode) {
      res.status(503).json({ error: 'Checkout is temporarily unavailable. Please try again later.' }); return;
    }
    const orderId = `RM27-${randomBytes(12).toString('hex')}`;
    const base = (process.env.SITE_URL || 'https://kosmictrinity.in').replace(/\/$/, '');
    // Do not put birth details in gateway metadata or URLs.
    const params = new URLSearchParams({
      merchant_id: merchantId, order_id: orderId,
      amount: (ROADMAP.amountPaise / 100).toFixed(2), currency: ROADMAP.currency,
      redirect_url: `${base}/api/roadmap/response`, cancel_url: `${base}/api/roadmap/response`,
      language: 'EN', billing_email: input.clientEmail.trim(),
      billing_country: 'India', merchant_param1: ROADMAP.productId,
      merchant_param2: 'roadmap', merchant_param4: merchantId,
    });
    const response = InitiateRoadmapResponse.parse({
      encryptedData: ccavenueEncrypt(params.toString(), workingKey), accessCode, orderId,
      ccavenueUrl: process.env.CCAVENUE_MODE === 'production'
        ? 'https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction'
        : 'https://test.ccavenue.com/transaction/transaction.do?command=initiateTransaction',
      amountPaise: ROADMAP.amountPaise, currency: ROADMAP.currency,
    });
    await createRoadmapOrder(input, orderId);
    res.json(response);
  } catch {
    req.log.error('Road Map checkout initiation failed');
    res.status(503).json({ error: 'Could not start checkout. Please try again later.' });
  }
});

router.post('/roadmap/response', async (req, res): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  try {
    const workingKey = process.env.CCAVENUE_WORKING_KEY;
    const merchantId = process.env.CCAVENUE_MERCHANT_ID;
    const encrypted = req.body?.encResp;
    if (!workingKey || !merchantId || typeof encrypted !== 'string' || !/^(?:[0-9a-f]{32})+$/i.test(encrypted)) {
      throw new Error('Invalid callback.');
    }
    const params = new URLSearchParams(ccavenueDecrypt(encrypted, workingKey));
    res.redirect(303, await settleRoadmapPayment(params, merchantId));
  } catch {
    // Never log the decrypted gateway payload or customer birth details.
    req.log.warn('Road Map callback could not be verified');
    res.redirect(303, '/2027-road-map?error=verification_failed');
  }
});

router.get('/roadmap/orders/:orderId', async (req, res): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  const orderId = String(req.params.orderId);
  if (!ROADMAP_ORDER_PATTERN.test(orderId)) {
    res.status(404).json({ error: 'Order not found. Please check your payment reference.' }); return;
  }
  try {
    const [order] = await db.select().from(ordersTable).where(roadmapOrderFilter(orderId));
    if (!order) {
      res.status(404).json({ error: 'Order not found. Please check your payment reference.' }); return;
    }
    const [booking] = order.status === 'paid'
      ? await db.select().from(bookingsTable).where(eq(bookingsTable.orderId, orderId)) : [];
    res.json(GetRoadmapOrderResponse.parse(roadmapOrderResponse(order, roadmapHasDetails(booking))));
  } catch {
    req.log.error('Road Map order lookup failed');
    res.status(503).json({ error: 'Could not check payment. Please try again shortly.' });
  }
});

router.post('/roadmap/orders/:orderId/details', async (req, res): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  const parsed = SubmitRoadmapDetailsBody.safeParse(req.body);
  if (!parsed.success || parsed.data.clientName.trim().length < 2 ||
      parsed.data.birthPlace.trim().length < 2 || !validRoadmapBirthDate(parsed.data.dateOfBirth)) {
    res.status(400).json({ error: 'Please enter a valid name, birth date, birth time and birthplace. Birth date cannot be in the future.' }); return;
  }
  try {
    const result = await saveRoadmapDetails(String(req.params.orderId), parsed.data);
    if ('error' in result) { res.status(result.status!).json({ error: result.error }); return; }
    res.json(GetRoadmapOrderResponse.parse(result.data));
  } catch {
    req.log.error('Road Map details could not be saved');
    res.status(503).json({ error: 'Could not save your details. Please try again. Your payment is safe; do not pay again.' });
  }
});

export default router;
