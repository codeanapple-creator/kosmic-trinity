import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db, ordersTable, bookingsTable } from '@workspace/db';
import type { RoadmapInput } from '@workspace/api-zod';
import { TANGO, TANGO_ORDER_PATTERN, TANGO_GROUP_INVITE, validateTangoPayment } from './tangoOffer.js';
import { sendTangoConfirmation } from './tangoMailer.js';
import { logger } from './lib/logger.js';

export function tangoOrderFilter(orderId: string) {
  return and(eq(ordersTable.providerOrderId, orderId),
    eq(ordersTable.provider, 'ccavenue'), eq(ordersTable.itemType, TANGO.productId));
}

export function tangoEnrollmentResponse(order: { status: string; amountPaise: number; currency: string }) {
  const status = order.status === 'paid' ? 'paid' as const : order.status === 'created' ? 'pending' as const : 'failed' as const;
  return {
    status, productName: TANGO.productName, amountPaise: order.amountPaise, currency: order.currency,
    whatsappUrl: status === 'paid' ? TANGO_GROUP_INVITE : null,
  };
}

export async function createTangoOrder(input: RoadmapInput, orderId: string) {
  if (!TANGO_ORDER_PATTERN.test(orderId)) throw new Error('Invalid Tango enrollment reference.');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bookingId = `KT-${[...randomBytes(8)].map(byte => alphabet[byte % alphabet.length]).join('')}`;
  await db.transaction(async tx => {
    await tx.insert(ordersTable).values({
      provider: 'ccavenue', providerOrderId: orderId,
      itemName: `${TANGO.productName} — ${TANGO.batch}`, itemType: TANGO.productId,
      clientName: input.clientName.trim(), clientEmail: input.clientEmail.trim(),
      amountPaise: TANGO.amountPaise, currency: TANGO.currency, status: 'created',
    });
    await tx.insert(bookingsTable).values({
      bookingId, orderId,
      customerName: input.clientName.trim(), customerEmail: input.clientEmail.trim(),
      serviceName: `${TANGO.productName} — ${TANGO.batch}`,
      paymentStatus: 'PENDING', paymentAmount: TANGO.amountPaise, paymentCurrency: TANGO.currency,
      dateOfBirth: input.dateOfBirth, birthTime: input.birthTime,
      birthPlace: input.birthPlace.trim(), bookingStatus: 'pending_payment',
    });
  });
}

export async function settleTangoPayment(
  params: URLSearchParams, merchantId: string,
  notify: typeof sendTangoConfirmation = sendTangoConfirmation,
) {
  const orderId = params.get('order_id') || '';
  if (!TANGO_ORDER_PATTERN.test(orderId)) throw new Error('Invalid Tango enrollment reference.');
  const result = await db.transaction(async tx => {
    const [order] = await tx.select().from(ordersTable).where(tangoOrderFilter(orderId)).for('update');
    if (!order) throw new Error('Unknown Tango enrollment.');
    const status = validateTangoPayment(params, order, merchantId);
    if (order.status === 'paid') return { newlyPaid: false, status: 'Success', receipt: null };
    const [booking] = await tx.select().from(bookingsTable).where(eq(bookingsTable.orderId, orderId));
    if (!booking?.dateOfBirth || !booking.birthTime || !booking.birthPlace) {
      throw new Error('Saved Tango enrollment details are incomplete.');
    }
    const now = new Date();
    if (status !== 'Success') {
      await tx.update(ordersTable).set({ status: 'failed' }).where(eq(ordersTable.id, order.id));
      await tx.update(bookingsTable).set({
        paymentStatus: status === 'Aborted' ? 'CANCELLED' : 'FAILED',
        bookingStatus: 'payment_failed', updatedAt: now,
      }).where(eq(bookingsTable.id, booking.id));
      return { newlyPaid: false, status, receipt: null };
    }
    await tx.update(ordersTable).set({
      status: 'paid', providerPaymentId: params.get('tracking_id') || '', paidAt: now,
    }).where(eq(ordersTable.id, order.id));
    await tx.update(bookingsTable).set({
      paymentStatus: 'SUCCESS', paymentDate: now,
      paymentTransactionId: params.get('tracking_id') || null,
      bookingStatus: 'course_enrolled', updatedAt: now,
    }).where(eq(bookingsTable.id, booking.id));
    return {
      newlyPaid: true, status,
      receipt: {
        clientName: order.clientName, clientEmail: order.clientEmail, orderId,
        dateOfBirth: booking.dateOfBirth, birthTime: booking.birthTime, birthPlace: booking.birthPlace,
      },
    };
  });
  if (result.newlyPaid && result.receipt) {
    // Persist payment before attempting email. A mail outage must not withhold
    // the WhatsApp invite available on the verified payment-status page.
    void notify(result.receipt).catch(() => logger.warn({ orderId }, 'Tango confirmation email failed'));
  }
  return result.status === 'Success'
    ? `/tango-with-tarot/success?ref=${encodeURIComponent(orderId)}`
    : `/tango-with-tarot?error=${result.status === 'Aborted' ? 'cancelled' : 'payment_failed'}`;
}
