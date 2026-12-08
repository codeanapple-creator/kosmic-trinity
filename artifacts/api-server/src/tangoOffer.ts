import { paymentAmountPaise } from './navratriOffer.js';

export const TANGO = {
  productId: 'tango-intuition',
  productName: "Let's Tango with Intuition",
  amountPaise: 2500000,
  currency: 'INR',
} as const;

export const TANGO_ORDER_PATTERN = /^TANGO-[a-f0-9]{24}$/;

// Server-only: never expose this invite in the public offer, frontend bundle,
// pending enrollment status, or failed-payment redirects.
export const TANGO_WHATSAPP_INVITE =
  process.env.TANGO_WHATSAPP_INVITE?.trim() ||
  'https://chat.whatsapp.com/Gm6Cwg0iuOD1ascIgNZoir?s=cl&p=a&iam=2';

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
  ) {
    throw new Error('Course payment response does not match the enrollment order.');
  }
  const status = params.get('order_status') || '';
  if (!['Success', 'Failure', 'Aborted', 'Invalid', 'Timeout'].includes(status)) {
    throw new Error('Unrecognized course payment status.');
  }
  return status;
}
