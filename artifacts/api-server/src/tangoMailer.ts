import nodemailer from 'nodemailer';
import { TANGO_GROUP_INVITE } from './tangoOffer.js';
import { logger } from './lib/logger.js';

export interface TangoReceipt {
  clientName: string;
  clientEmail: string;
  orderId: string;
  dateOfBirth: string;
  birthTime: string;
  birthPlace: string;
}

export async function sendTangoConfirmation(receipt: TangoReceipt): Promise<void> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) throw new Error('Tango email is not configured.');
  const transport = nodemailer.createTransport({
    service: 'gmail', connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    auth: { user, pass },
  });
  const from = `"Kosmic Trinity" <${user}>`;
  try {
    const results = await Promise.allSettled([
      transport.sendMail({
        from, to: receipt.clientEmail,
        subject: 'Enrollment confirmed — Tango with Tarot, January 2027',
        text: `Hello ${receipt.clientName},\n\nYour ₹25,000 payment for Tango with Tarot, January 2027, is confirmed.\n\nLive Online Classes\nLearn all 78 Tarot cards, symbolism and psychology, develop intuition and create your own spreads.\n\nJoin the course WhatsApp group:\n${TANGO_GROUP_INVITE}\n\nYour personalised 2027 Road Map worth ₹3,500 is included. Your birth details are saved, and your PDF will be prepared and emailed to you.\n\nBring a friend to learn along and get 27% of the course fee (₹6,750) refunded at course completion. This is not an upfront discount or an automatic refund.\n\nReference: ${receipt.orderId}\n\nWith love,\nKosmic Trinity`,
      }),
      transport.sendMail({
        from, to: 'kosmictrinity@gmail.com',
        subject: 'Paid course enrollment — Tango with Tarot, January 2027',
        text: `A ₹25,000 Tango with Tarot enrollment is confirmed.\n\nName: ${receipt.clientName}\nEmail: ${receipt.clientEmail}\nDate of birth: ${receipt.dateOfBirth}\nLocal birth time: ${receipt.birthTime}\nBirthplace: ${receipt.birthPlace}\nReference: ${receipt.orderId}\n\nThe personalised 2027 Road Map worth ₹3,500 is included. Prepare it using the saved birth details and email it to the participant.\n\nThis is a live online course, not an individual appointment. The participant can access the course WhatsApp group on their verified payment-status page even if email delivery fails.\n\nThe bring-a-friend offer is a 27% (₹6,750) fee refund at course completion; no automatic refund has been issued.`,
      }),
    ]);
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        const failure = result.reason as { code?: unknown; responseCode?: unknown } | undefined;
        logger.warn({
          orderId: receipt.orderId, recipient: index === 0 ? 'customer' : 'business',
          smtpCode: typeof failure?.code === 'string' && /^[A-Z_]+$/.test(failure.code) ? failure.code : 'DELIVERY_FAILED',
          smtpStatus: typeof failure?.responseCode === 'number' ? failure.responseCode : undefined,
        }, 'Tango confirmation email delivery failed');
      }
    });
    if (results.some(result => result.status === 'rejected')) {
      throw new Error('One or more Tango confirmation emails could not be sent.');
    }
  } finally {
    transport.close();
  }
}
