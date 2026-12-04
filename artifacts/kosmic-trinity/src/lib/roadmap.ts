export const ROADMAP_PATH = "/2027-road-map";

export const ROADMAP_RETURN_ERRORS: Record<string, string> = {
  cancelled: "Your payment was cancelled and your order is not yet confirmed. If your bank shows a debit, contact us before paying again.",
  payment_failed: "The payment did not go through. Please check your details and try again.",
  verification_failed: "We could not verify the payment response. If money left your account, write to us with your receipt before paying again.",
};

export function todayISO(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function isValidDob(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const t = Date.parse(v + "T00:00:00");
  return !isNaN(t) && v <= todayISO() && v >= "1900-01-01";
}

export const isValidTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

export function isValidRef(ref: string): boolean {
  return /^RM27-[0-9a-f]{24}$/i.test(ref);
}

export const ROADMAP_INCLUDES = [
  { k: "Themes", t: "Understand the major 2027 themes in your chart and cards" },
  { k: "Priorities", t: "Identify what deserves your energy, and what is draining it" },
  { k: "Signals", t: "Recognise opportunities, challenges and red flags early" },
  { k: "Strategy", t: "Leave with a practical action strategy, not a wish list" },
];
