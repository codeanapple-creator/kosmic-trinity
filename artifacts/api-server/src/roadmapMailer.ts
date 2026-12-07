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
  const complete = !!(receipt.dateOfBirth && receipt.birthTime && receipt.birthPlace);
  const formUrl = `${(process.env.SITE_URL || 'https://kosmictrinity.in').replace(/\/$/, '')}/2027-road-map/success?ref=${encodeURIComponent(receipt.orderId)}`;
  const nextStep = complete
    ? 'We have saved your name and birth details. Your personalised Astrology + Tarot PDF will be prepared and sent to the email you provided.'
    : `Please complete your name, date of birth, birth time and birthplace using this private form:\n${formUrl}\n\nYou have already paid. Do not pay again. Keep this link private. Your personalised PDF can be prepared once we receive your details.`;
  // Plain text deliberately avoids rendering user-supplied markup.
  const results = await Promise.allSettled([
    transport.sendMail({
      from, to: receipt.clientEmail,
      subject: complete ? 'Birth details received — The 2027 Road Map' : 'Payment confirmed — Complete your 2027 Road Map details',
      text: `Hello${complete ? ` ${receipt.clientName}` : ''},\n\nYour ${amount} payment for The 2027 Road Map is confirmed.\n\n${nextStep}\n\nThis purchase does not require an appointment or calendar booking.\n\nReference: ${receipt.orderId}\n\nWith love,\nKosmic Trinity`,
    }),
    transport.sendMail({
      from, to: 'kosmictrinity@gmail.com',
      subject: complete ? 'PDF details received — The 2027 Road Map' : 'Paid order awaiting birth details — The 2027 Road Map',
      text: complete
        ? `A paid ${amount} Road Map PDF order is ready for preparation.\n\nName: ${receipt.clientName}\nEmail: ${receipt.clientEmail}\nDate of birth: ${receipt.dateOfBirth}\nLocal birth time: ${receipt.birthTime}\nBirthplace: ${receipt.birthPlace}\nReference: ${receipt.orderId}\n\nPrepare the personalised Astrology + Tarot PDF and email it to the customer. No calendar appointment is required.`
        : `Payment of ${amount} received for The 2027 Road Map.\nEmail: ${receipt.clientEmail}\nReference: ${receipt.orderId}\n\nAwaiting the customer's name and birth details. A form link has been included in their confirmation email. Do not begin preparation until the details are received.`,
    }),
  ]);
  if (results.some(result => result.status === 'rejected')) {
    throw new Error('One or more Road Map confirmation emails could not be sent.');
  }
}
