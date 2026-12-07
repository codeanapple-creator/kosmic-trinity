import nodemailer from 'nodemailer';

export interface RoadmapReceipt {
  clientName: string;
  clientEmail: string;
  orderId: string;
  amountPaise: number;
  dateOfBirth: string;
  birthTime: string;
  birthPlace: string;
}

/** This is a made-to-order PDF, never an appointment or instant download. */
export async function sendRoadmapConfirmation(receipt: RoadmapReceipt) {
  const user = process.env.GMAIL_USER;
  if (!user || !process.env.GMAIL_APP_PASSWORD) throw new Error('Road Map email is not configured.');
  const transport = nodemailer.createTransport({
    service: 'gmail', connectionTimeout: 10000, socketTimeout: 15000,
    auth: { user, pass: process.env.GMAIL_APP_PASSWORD },
  });
  const from = `"Kosmic Trinity" <${user}>`;
  const amount = new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(receipt.amountPaise / 100);
  // Plain text deliberately avoids rendering user-supplied markup.
  const results = await Promise.allSettled([
    transport.sendMail({
      from, to: receipt.clientEmail,
      subject: 'Payment confirmed — The 2027 Road Map',
      text: `Hello ${receipt.clientName},\n\nYour ${amount} payment for The 2027 Road Map is confirmed. We have saved your birth details.\n\nYour personalised Astrology + Tarot PDF will be prepared and sent to the email you provided. This purchase does not require an appointment or calendar booking.\n\nReference: ${receipt.orderId}\n\nWith love,\nKosmic Trinity`,
    }),
    transport.sendMail({
      from, to: user,
      subject: 'Paid PDF order — The 2027 Road Map',
      text: `A paid ${amount} Road Map PDF order is ready for preparation.\n\nName: ${receipt.clientName}\nEmail: ${receipt.clientEmail}\nDate of birth: ${receipt.dateOfBirth}\nLocal birth time: ${receipt.birthTime}\nBirthplace: ${receipt.birthPlace}\nReference: ${receipt.orderId}\n\nPrepare the personalised Astrology + Tarot PDF and email it to the customer. No calendar appointment is required.`,
    }),
  ]);
  if (results.some(result => result.status === 'rejected')) {
    throw new Error('One or more Road Map confirmation emails could not be sent.');
  }
}
