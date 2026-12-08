import { paymentAmountPaise } from './navratriOffer.js';

export const ROADMAP = {
  productId: 'roadmap-2027',
  productName: 'The 2027 Road Map',
  year: 2027,
  amountPaise: 350000,
  currency: 'INR',
  format: 'Personalised PDF',
} as const;
export const ROADMAP_ORDER_PATTERN = /^RM27-[a-f0-9]{24}$/;
export const ROADMAP_DETAILS_FORM_URL =
  process.env.ROADMAP_DETAILS_FORM_URL?.trim() ||
  'https://docs.google.com/forms/d/e/1FAIpQLScu5qEkul784d1Hwkeh_P1hGmJ4eNF26p1O8chPzl1Fqt-rRA/viewform?usp=publish-editor';

export function validRoadmapBirthDate(value: string, now = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return false;
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  return value >= '1900-01-01' && value <= today;
}

export function validateRoadmapPayment(
  params: URLSearchParams,
  order: { providerOrderId: string; amountPaise: number; currency: string },
  merchantId: string,
) {
  if (
    !ROADMAP_ORDER_PATTERN.test(order.providerOrderId) ||
    params.get('order_id') !== order.providerOrderId ||
    params.get('merchant_param1') !== ROADMAP.productId ||
    params.get('merchant_param2') !== 'roadmap' ||
    params.get('merchant_param4') !== merchantId ||
    (params.has('merchant_id') && params.get('merchant_id') !== merchantId) ||
    // Honour the price saved on older ₹1 test orders already at the gateway.
    ![ROADMAP.amountPaise, 100].includes(order.amountPaise) ||
    order.currency !== ROADMAP.currency ||
    params.get('currency') !== order.currency ||
    paymentAmountPaise(params.get('amount') || '') !== order.amountPaise
  ) throw new Error('Road Map payment verification failed.');
  const status = params.get('order_status') || '';
  if (!['Success', 'Failure', 'Aborted', 'Invalid', 'Timeout'].includes(status)) {
    throw new Error('Unknown Road Map payment status.');
  }
  return status;
}
