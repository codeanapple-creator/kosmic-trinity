import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { db, ordersTable } from '@workspace/db';
import {
  GetTangoOfferResponse,
  InitiateTangoBody,
  InitiateTangoResponse,
  GetTangoEnrollmentResponse,
} from '@workspace/api-zod';
import { TANGO, TANGO_ORDER_PATTERN } from '../tangoOffer.js';
import {
  settleTangoPayment,
  tangoEnrollmentResponse,
  tangoOrderFilter,
} from '../tangoPayments.js';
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
    res.status(400).json({ error: 'Please provide your name, a valid email and phone number.' });
    return;
  }
  const participant = parsed.data;
  const name = participant.clientName.trim();
  const phone = participant.clientPhone.replace(/\D/g, '');
  if (name.length < 2 || phone.length < 6 || phone.length > 15) {
    res.status(400).json({ error: 'Please provide a valid name and phone number.' });
    return;
  }
  try {
    const workingKey = process.env.CCAVENUE_WORKING_KEY;
    const merchantId = process.env.CCAVENUE_MERCHANT_ID;
    const accessCode = process.env.CCAVENUE_ACCESS_CODE;
    if (!workingKey || !merchantId || !accessCode) {
      res.status(503).json({ error: 'Checkout is temporarily unavailable. Please try again later.' });
      return;
    }
    const orderId = `TANGO-${randomBytes(12).toString('hex')}`;
    const baseUrl = (process.env.SITE_URL || 'https://kosmictrinity.in').replace(/\/$/, '');
    const requestParams = new URLSearchParams({
      merchant_id: merchantId,
      order_id: orderId,
      amount: (TANGO.amountPaise / 100).toFixed(2),
      currency: TANGO.currency,
      redirect_url: `${baseUrl}/api/tango/response`,
      cancel_url: `${baseUrl}/api/tango/response`,
      language: 'EN',
      billing_name: name,
      billing_email: participant.clientEmail.trim(),
      billing_tel: phone,
      billing_country: 'India',
      merchant_param1: TANGO.productId,
      merchant_param2: 'tango',
      merchant_param4: merchantId,
    });
    const encryptedData = ccavenueEncrypt(requestParams.toString(), workingKey);
    const response = InitiateTangoResponse.parse({
      encryptedData,
      accessCode,
      ccavenueUrl:
        process.env.CCAVENUE_MODE === 'production'
          ? 'https://secure.ccavenue.com/transaction/transaction.do?command=initiateTransaction'
          : 'https://test.ccavenue.com/transaction/transaction.do?command=initiateTransaction',
      orderId,
      amountPaise: TANGO.amountPaise,
      currency: TANGO.currency,
    });
    await db.insert(ordersTable).values({
      provider: 'ccavenue',
      providerOrderId: orderId,
      itemName: TANGO.productName,
      itemType: TANGO.productId,
      clientName: name,
      clientEmail: participant.clientEmail.trim(),
      amountPaise: TANGO.amountPaise,
      currency: TANGO.currency,
      status: 'created',
    });
    res.json(response);
  } catch (err) {
    req.log.error({ err }, 'Course checkout initiation failed');
    res.status(503).json({ error: 'Could not start checkout. Please try again later.' });
  }
});

router.post('/tango/response', async (req, res): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  try {
    const workingKey = process.env.CCAVENUE_WORKING_KEY;
    const merchantId = process.env.CCAVENUE_MERCHANT_ID;
    const encrypted = req.body?.encResp;
    if (
      !workingKey ||
      !merchantId ||
      typeof encrypted !== 'string' ||
      !/^(?:[0-9a-f]{32})+$/i.test(encrypted)
    ) {
      throw new Error('Invalid callback.');
    }
    const params = new URLSearchParams(ccavenueDecrypt(encrypted, workingKey));
    res.redirect(303, await settleTangoPayment(params, merchantId));
  } catch {
    req.log.warn('Course payment callback could not be verified');
    res.redirect(303, '/journal?error=verification_failed');
  }
});

router.get('/tango/enrollment/:orderId', async (req, res): Promise<void> => {
  res.set('Cache-Control', 'no-store');
  const orderId = String(req.params.orderId);
  if (!TANGO_ORDER_PATTERN.test(orderId)) {
    res.status(404).json({ error: 'Enrollment not found. Please check your payment reference.' });
    return;
  }
  try {
    const [order] = await db.select().from(ordersTable).where(tangoOrderFilter(orderId));
    if (!order) {
      res.status(404).json({ error: 'Enrollment not found. Please check your payment reference.' });
      return;
    }
    res.json(GetTangoEnrollmentResponse.parse(tangoEnrollmentResponse(order)));
  } catch (err) {
    req.log.error({ err }, 'Course enrollment lookup failed');
    res.status(503).json({ error: 'Could not verify payment. Please try again shortly.' });
  }
});

export default router;
