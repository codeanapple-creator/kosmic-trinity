import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db, ordersTable, bookingsTable } from '@workspace/db';
import {
  TANGO,
  TANGO_ORDER_PATTERN,
  TANGO_WHATSAPP_INVITE,
  validateTangoPayment,
} from './tangoOffer.js';
import { sendTangoConfirmation } from './tangoMailer.js';
import { logger } from './lib/logger.js';

export function tangoOrderFilter(orderId: string) {
  return and(
    eq(ordersTable.providerOrderId, orderId),
    eq(ordersTable.provider, 'ccavenue'),
    eq(ordersTable.itemType, TANGO.productId),
  );
}

export function tangoEnrollmentResponse(order: {
  status: string;
  amountPaise: number;
  currency: string;
}) {
  const status =
    order.status === 'paid'
      ? ('paid' as const)
      : order.status === 'created'
        ? ('pending' as const)
        : ('failed' as const);
  return {
    status,
    productName: TANGO.productName,
    amountPaise: order.amountPaise,
    currency: order.currency,
    whatsappUrl: status === 'paid' ? TANGO_WHATSAPP_INVITE : null,
  };
}

function bookingReference(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return 'KT-' + [...randomBytes(8)].map(byte => alphabet[byte % alphabet.length]).join('');
}

/** Called only after CCAvenue's response has been decrypted with the working key. */
export async function settleTangoPayment(
  params: URLSearchParams,
  merchantId: string,
  sendConfirmation: typeof sendTangoConfirmation = sendTangoConfirmation,
): Promise<string> {
  const orderId = params.get('order_id') || '';
  if (!TANGO_ORDER_PATTERN.test(orderId)) {
    throw new Error('Invalid course order reference.');
  }
  const result = await db.transaction(async tx => {
    const [order] = await tx
      .select()
      .from(ordersTable)
      .where(tangoOrderFilter(orderId))
      .for('update');
    if (!order) throw new Error('Course order not found.');
    const status = validateTangoPayment(params, order, merchantId);
    if (order.status === 'paid') return { order, newlyPaid: false, status: 'Success' };
    if (status !== 'Success') {
      await tx.update(ordersTable).set({ status: 'failed' }).where(eq(ordersTable.id, order.id));
      return { order, newlyPaid: false, status };
    }
    const now = new Date();
    await tx
      .update(ordersTable)
      .set({
        status: 'paid',
        providerPaymentId: params.get('tracking_id') || '',
        paidAt: now,
      })
      .where(eq(ordersTable.id, order.id));
    await tx
      .insert(bookingsTable)
      .values({
        bookingId: bookingReference(),
        orderId,
        customerName: order.clientName,
        customerEmail: order.clientEmail,
        phone: params.get('billing_tel') || null,
        serviceName: TANGO.productName,
        paymentStatus: 'SUCCESS',
        paymentAmount: order.amountPaise,
        paymentCurrency: order.currency,
        paymentTransactionId: params.get('tracking_id') || null,
        paymentDate: now,
        bookingStatus: 'confirmed',
      })
      .onConflictDoNothing({ target: bookingsTable.orderId });
    return { order, newlyPaid: true, status };
  });

  if (result.newlyPaid) {
    void sendConfirmation({
      clientName: result.order.clientName,
      clientEmail: result.order.clientEmail,
      clientPhone: params.get('billing_tel') || '',
      orderId,
      amountPaise: result.order.amountPaise,
      whatsappUrl: TANGO_WHATSAPP_INVITE,
    }).catch(err => logger.warn({ err, orderId }, 'Course confirmation email failed'));
  }
  return result.status === 'Success'
    ? `/journal/success?ref=${encodeURIComponent(orderId)}`
    : `/journal?error=${result.status === 'Aborted' ? 'cancelled' : 'payment_failed'}`;
}
