import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db, ordersTable, bookingsTable } from '@workspace/db';
import type { RoadmapInput, RoadmapDetailsInput } from '@workspace/api-zod';
import { ROADMAP, ROADMAP_DETAILS_FORM_URL, ROADMAP_ORDER_PATTERN, validateRoadmapPayment } from './roadmapOffer.js';
import { sendRoadmapConfirmation } from './roadmapMailer.js';
import { logger } from './lib/logger.js';

export function roadmapOrderFilter(orderId: string) {
  return and(eq(ordersTable.providerOrderId, orderId),
    eq(ordersTable.provider, 'ccavenue'), eq(ordersTable.itemType, ROADMAP.productId));
}

export function roadmapHasDetails(booking?: { customerName: string; dateOfBirth: string | null; birthTime: string | null; birthPlace: string | null }) {
  return !!(booking?.customerName.trim() && booking.dateOfBirth && booking.birthTime && booking.birthPlace?.trim());
}

export function roadmapOrderResponse(order: { status: string; amountPaise: number; currency: string }, detailsSubmitted = false) {
  return {
    status: order.status === 'paid' ? 'paid' as const : order.status === 'created' ? 'pending' as const : 'failed' as const,
    productName: ROADMAP.productName, amountPaise: order.amountPaise, currency: order.currency,
    detailsSubmitted: order.status === 'paid' && detailsSubmitted,
    detailsFormUrl: order.status === 'paid' ? ROADMAP_DETAILS_FORM_URL : null,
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
      clientName: '', clientEmail: input.clientEmail.trim(),
      amountPaise: ROADMAP.amountPaise, currency: ROADMAP.currency, status: 'created',
    });
    // Reserve the purchase before redirecting. Natal details are collected only after payment.
    await tx.insert(bookingsTable).values({
      bookingId, orderId,
      customerName: 'Awaiting details', customerEmail: input.clientEmail.trim(),
      serviceName: ROADMAP.productName, paymentStatus: 'PENDING',
      paymentAmount: ROADMAP.amountPaise, paymentCurrency: ROADMAP.currency,
      bookingStatus: 'pending_payment',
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
    if (!booking) throw new Error('Saved Road Map booking is missing.');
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
      bookingStatus: roadmapHasDetails(booking) ? 'pdf_pending' : 'pending_birth_details', updatedAt: now,
    }).where(eq(bookingsTable.id, booking.id));
    return {
      newlyPaid: true, status,
      receipt: {
        clientName: order.clientName, clientEmail: order.clientEmail, orderId, amountPaise: order.amountPaise,
        dateOfBirth: booking.dateOfBirth || '', birthTime: booking.birthTime || '', birthPlace: booking.birthPlace || '',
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

/** The random order reference is a private capability; never return natal details publicly. */
export async function saveRoadmapDetails(
  orderId: string, input: RoadmapDetailsInput,
  notify: typeof sendRoadmapConfirmation = sendRoadmapConfirmation,
) {
  if (!ROADMAP_ORDER_PATTERN.test(orderId)) return { error: 'Order not found.', status: 404 as const };
  const result = await db.transaction(async tx => {
    // Same lock order as payment settlement; repeated submissions cannot overwrite a completed form.
    const [order] = await tx.select().from(ordersTable).where(roadmapOrderFilter(orderId)).for('update');
    if (!order) return { error: 'Order not found.', status: 404 as const };
    if (order.status !== 'paid') return { error: 'Payment must be confirmed before submitting details.', status: 409 as const };
    const [booking] = await tx.select().from(bookingsTable).where(eq(bookingsTable.orderId, orderId));
    if (!booking || booking.paymentStatus !== 'SUCCESS') {
      return { error: 'Payment details could not be confirmed. Please contact us with your reference.', status: 409 as const };
    }
    if (roadmapHasDetails(booking)) return { data: roadmapOrderResponse(order, true), receipt: null };
    const details = {
      customerName: input.clientName.trim(), dateOfBirth: input.dateOfBirth,
      birthTime: input.birthTime, birthPlace: input.birthPlace.trim(),
    };
    await tx.update(bookingsTable).set({
      ...details, bookingStatus: 'pdf_pending', updatedAt: new Date(),
    }).where(eq(bookingsTable.id, booking.id));
    await tx.update(ordersTable).set({ clientName: details.customerName }).where(eq(ordersTable.id, order.id));
    return {
      data: roadmapOrderResponse(order, true),
      receipt: {
        clientName: details.customerName, clientEmail: order.clientEmail, orderId,
        amountPaise: order.amountPaise, dateOfBirth: details.dateOfBirth,
        birthTime: details.birthTime, birthPlace: details.birthPlace,
      },
    };
  });
  if ('receipt' in result && result.receipt) {
    void notify(result.receipt).catch(() => logger.warn({ orderId }, 'Road Map details email failed'));
  }
  return result;
}
