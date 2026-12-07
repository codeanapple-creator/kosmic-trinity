import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db, ordersTable, bookingsTable } from '@workspace/db';
import type { RoadmapInput } from '@workspace/api-zod';
import { ROADMAP, ROADMAP_ORDER_PATTERN, validateRoadmapPayment } from './roadmapOffer.js';
import { sendRoadmapConfirmation } from './roadmapMailer.js';
import { logger } from './lib/logger.js';

export function roadmapOrderFilter(orderId: string) {
  return and(eq(ordersTable.providerOrderId, orderId),
    eq(ordersTable.provider, 'ccavenue'), eq(ordersTable.itemType, ROADMAP.productId));
}

export function roadmapOrderResponse(order: { status: string; amountPaise: number; currency: string }) {
  return {
    status: order.status === 'paid' ? 'paid' as const : order.status === 'created' ? 'pending' as const : 'failed' as const,
    productName: ROADMAP.productName, amountPaise: order.amountPaise, currency: order.currency,
  };
}

export async function createRoadmapOrder(input: RoadmapInput, orderId: string) {
  if (!ROADMAP_ORDER_PATTERN.test(orderId)) throw new Error('Invalid Road Map reference.');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bookingId = `KT-${[...randomBytes(8)].map(byte => alphabet[byte % alphabet.length]).join('')}`;
  await db.transaction(async tx => {
    await tx.insert(ordersTable).values({
      provider: 'ccavenue', providerOrderId: orderId,
      itemName: ROADMAP.productName, itemType: ROADMAP.productId,
      clientName: input.clientName.trim(), clientEmail: input.clientEmail.trim(),
      amountPaise: ROADMAP.amountPaise, currency: ROADMAP.currency, status: 'created',
    });
    // Save all details before redirecting, in the same transaction as the order.
    await tx.insert(bookingsTable).values({
      bookingId, orderId,
      customerName: input.clientName.trim(), customerEmail: input.clientEmail.trim(),
      serviceName: ROADMAP.productName, paymentStatus: 'PENDING',
      paymentAmount: ROADMAP.amountPaise, paymentCurrency: ROADMAP.currency,
      dateOfBirth: input.dateOfBirth, birthTime: input.birthTime,
      birthPlace: input.birthPlace.trim(), bookingStatus: 'pending_payment',
    });
  });
}

export async function settleRoadmapPayment(
  params: URLSearchParams, merchantId: string,
  notify: typeof sendRoadmapConfirmation = sendRoadmapConfirmation,
) {
  const orderId = params.get('order_id') || '';
  if (!ROADMAP_ORDER_PATTERN.test(orderId)) throw new Error('Invalid Road Map reference.');
  const result = await db.transaction(async tx => {
    const [order] = await tx.select().from(ordersTable).where(roadmapOrderFilter(orderId)).for('update');
    if (!order) throw new Error('Unknown Road Map order.');
    const status = validateRoadmapPayment(params, order, merchantId);
    if (order.status === 'paid') return { newlyPaid: false, status: 'Success', receipt: null };
    const [booking] = await tx.select().from(bookingsTable).where(eq(bookingsTable.orderId, orderId));
    if (!booking?.dateOfBirth || !booking.birthTime || !booking.birthPlace) {
      throw new Error('Saved Road Map details are incomplete.');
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
      bookingStatus: 'pdf_pending', updatedAt: now,
    }).where(eq(bookingsTable.id, booking.id));
    return {
      newlyPaid: true, status,
      receipt: {
        clientName: order.clientName, clientEmail: order.clientEmail, orderId, amountPaise: order.amountPaise,
        dateOfBirth: booking.dateOfBirth, birthTime: booking.birthTime, birthPlace: booking.birthPlace,
      },
    };
  });
  if (result.newlyPaid && result.receipt) {
    // Email failure must not turn a verified payment into a failed checkout.
    void notify(result.receipt).catch(() => logger.warn({ orderId }, 'Road Map confirmation email failed'));
  }
  return result.status === 'Success'
    ? `/2027-road-map/success?ref=${encodeURIComponent(orderId)}`
    : `/2027-road-map?error=${result.status === 'Aborted' ? 'cancelled' : 'payment_failed'}`;
}
