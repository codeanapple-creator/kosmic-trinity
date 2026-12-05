import { paymentAmountPaise } from './navratriOffer.js';

export const TANGO = {
  productId: 'tango-with-tarot-january-2027',
  productName: 'Tango with Tarot',
  batch: 'January 2027',
  amountPaise: 2500000,
  currency: 'INR',
  format: 'Live Online Classes',
  roadmapValuePaise: 350000,
  referralRefundPercent: 27,
  referralRefundPaise: 675000,
} as const;

export const TANGO_ORDER_PATTERN = /^TW27-[a-f0-9]{24}$/;

// Server-only: never put the invite in the public offer, gateway metadata,
// client bundle, or an unpaid enrollment response.
export const TANGO_GROUP_INVITE = 'https://chat.whatsapp.com/Gm6Cwg0iuOD1ascIgNZoir?s=cl&p=a&iam=2';

export function validateTangoPayment(
  params: URLSearchParams,
  order: { providerOrderId: string; amountPaise: number; currency: string },
  merchantId: string,
) {
  if (
    !TANGO_ORDER_PATTERN.test(order.providerOrderId) ||
    params.get('order_id') !== order.providerOrderId ||
    params.get('merchant_param1') !== TANGO.productId ||
    params.get('merchant_param2') !== 'tango' ||
    params.get('merchant_param4') !== merchantId ||
    (params.has('merchant_id') && params.get('merchant_id') !== merchantId) ||
    order.amountPaise !== TANGO.amountPaise ||
    order.currency !== TANGO.currency ||
    params.get('currency') !== order.currency ||
    paymentAmountPaise(params.get('amount') || '') !== order.amountPaise
  ) throw new Error('Tango payment verification failed.');
  const status = params.get('order_status') || '';
  if (!['Success', 'Failure', 'Aborted', 'Invalid', 'Timeout'].includes(status)) {
    throw new Error('Unknown Tango payment status.');
  }
  return status;
}
