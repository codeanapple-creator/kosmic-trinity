export const TANGO_PATH = "/tango-with-tarot";

export const isValidTangoRef = (ref: string) => /^TW27-[a-f0-9]{24}$/.test(ref);

export const TANGO_RETURN_ERRORS: Record<string, string> = {
  cancelled: "Your payment was cancelled and your seat is not yet confirmed. If your bank shows a debit, contact us before paying again.",
  payment_failed: "The payment did not go through. Please check your details and try again.",
  verification_failed: "We could not verify the payment response. If money left your account, write to us with your receipt before paying again.",
};

export const TANGO_LEARN = [
  { k: "The 78", t: "Learn all 78 Tarot cards, Major and Minor Arcana, one by one." },
  { k: "Behaviour", t: "Decode human behaviour through symbolism and psychology." },
  { k: "Intuition", t: "Develop your intuition until the cards start speaking back." },
  { k: "Spreads", t: "Create your own Tarot spreads for the questions that matter." },
  { k: "Beyond", t: "Carry the skill through 2027, and well beyond it." },
];
