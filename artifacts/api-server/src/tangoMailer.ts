import nodemailer from 'nodemailer';
import { TANGO } from './tangoOffer.js';

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character]!));
}

export interface TangoReceipt {
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  orderId: string;
  amountPaise: number;
  whatsappUrl: string;
}

export async function sendTangoConfirmation(receipt: TangoReceipt) {
  const user = process.env.GMAIL_USER;
  if (!user || !process.env.GMAIL_APP_PASSWORD) {
    throw new Error('Course confirmation email is not configured.');
  }
  const transport = nodemailer.createTransport({
    service: 'gmail',
    connectionTimeout: 10000,
    socketTimeout: 15000,
    auth: { user, pass: process.env.GMAIL_APP_PASSWORD },
  });
  const from = `"Kosmic Trinity" <${user}>`;
  const amount = new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(receipt.amountPaise / 100);

  const results = await Promise.allSettled([
    transport.sendMail({
      from,
      to: receipt.clientEmail,
      subject: `Payment confirmed — ${TANGO.productName}`,
      text: `Hello ${receipt.clientName},\n\nYour ${amount} payment for ${TANGO.productName} is confirmed.\n\nJoin the WhatsApp group here:\n${receipt.whatsappUrl}\n\nReference: ${receipt.orderId}\n\nWith love,\nKosmic Trinity`,
      html: `<div style="font-family:Georgia,serif;background:#250815;color:#f5e8c8;padding:32px">
        <h1 style="color:#C9A84C">Welcome to ${escapeHtml(TANGO.productName)}</h1>
        <p>Hello ${escapeHtml(receipt.clientName)}, your payment of ${amount} is confirmed.</p>
        <p>Join the WhatsApp group using the link below:</p>
        <p><a href="${escapeHtml(receipt.whatsappUrl)}" style="display:inline-block;background:#C9A84C;color:#250815;padding:14px 22px;text-decoration:none;font-weight:bold">Join the WhatsApp Group</a></p>
        <p>Reference: ${escapeHtml(receipt.orderId)}</p>
        <p>With love,<br>Kosmic Trinity</p>
      </div>`,
    }),
    transport.sendMail({
      from,
      to: 'kosmictrinity@gmail.com',
      subject: `New enrollment (${amount}) — ${TANGO.productName}`,
      text: `A paid enrollment has been confirmed for ${TANGO.productName}.\n\nName: ${receipt.clientName}\nEmail: ${receipt.clientEmail}\nPhone: ${receipt.clientPhone || 'Not provided'}\nAmount: ${amount}\nReference: ${receipt.orderId}\n\nThe WhatsApp group invite link has been shown on the confirmation page and emailed to the participant.`,
    }),
  ]);
  if (results.some(result => result.status === 'rejected')) {
    throw new Error('One or more course confirmation emails could not be sent.');
  }
}
