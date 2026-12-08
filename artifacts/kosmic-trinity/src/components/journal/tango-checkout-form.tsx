import { useEffect, useRef, useState } from "react";
import { Loader2, Lock, RefreshCw } from "lucide-react";
import { useGetTangoOffer, useInitiateTango } from "@workspace/api-client-react";
import { errorMessage, formatRupees } from "@/lib/navratri";

const field =
  "w-full min-w-0 px-4 py-3 bg-background/70 border border-border/50 rounded text-base sm:text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary focus:bg-background transition-colors disabled:opacity-50";
const label = "text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-1.5 block";

export function TangoCheckoutForm() {
  const offerQ = useGetTangoOffer();
  const initiate = useInitiateTango();
  const [form, setForm] = useState({ clientName: "", clientEmail: "", clientPhone: "" });
  const [error, setError] = useState("");
  const [redirecting, setRedirecting] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    const h = (e: PageTransitionEvent) => {
      if (e.persisted) {
        lock.current = false;
        setRedirecting(false);
        initiate.reset();
      }
    };
    window.addEventListener("pageshow", h);
    return () => window.removeEventListener("pageshow", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setError("");
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    setError("");
    const name = form.clientName.trim();
    const digits = form.clientPhone.replace(/\D/g, "");
    if (name.length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (digits.length < 6 || digits.length > 15) {
      setError("Please enter a valid phone or WhatsApp number.");
      return;
    }
    lock.current = true;
    try {
      const pay = await initiate.mutateAsync({
        data: {
          clientName: name,
          clientEmail: form.clientEmail.trim(),
          clientPhone: form.clientPhone.trim(),
        },
      });
      setRedirecting(true);
      const f = document.createElement("form");
      f.method = "POST";
      f.action = pay.ccavenueUrl;
      for (const [n, v] of [
        ["encRequest", pay.encryptedData],
        ["access_code", pay.accessCode],
      ]) {
        const i = document.createElement("input");
        i.type = "hidden";
        i.name = n;
        i.value = v;
        f.appendChild(i);
      }
      document.body.appendChild(f);
      f.submit();
    } catch (err) {
      lock.current = false;
      setError(errorMessage(err, "We could not start your payment. Please try again."));
    }
  }

  if (offerQ.isLoading) {
    return (
      <div className="space-y-3 mt-6 pt-6 border-t border-border/60" aria-busy="true" data-testid="tango-loading">
        <div className="grid sm:grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-11 bg-primary/5 animate-pulse rounded" />
          ))}
        </div>
        <div className="h-12 bg-primary/10 animate-pulse rounded" />
      </div>
    );
  }

  if (offerQ.isError || !offerQ.data) {
    return (
      <div className="mt-6 border border-red-500/30 bg-red-900/20 p-4 rounded text-sm" role="alert" data-testid="tango-offer-error">
        <p className="text-red-300">{errorMessage(offerQ.error, "We could not load the checkout details.")}</p>
        <button
          type="button"
          onClick={() => offerQ.refetch()}
          className="mt-3 inline-flex items-center gap-2 text-primary text-xs uppercase tracking-widest"
          data-testid="button-tango-retry-offer"
        >
          <RefreshCw size={13} className={offerQ.isFetching ? "animate-spin" : ""} /> Try again
        </button>
      </div>
    );
  }

  const offer = offerQ.data;
  const price = formatRupees(offer.amountPaise);
  const busy = initiate.isPending || redirecting;

  return (
    <form onSubmit={submit} className="mt-6 pt-6 border-t border-border/60 space-y-4" data-testid="form-tango">
      <div className="flex items-baseline justify-between flex-wrap gap-2">
        <p className="text-[10px] uppercase tracking-[0.25em] text-primary">Enroll now</p>
        <p className="text-primary font-serif text-lg" data-testid="text-tango-price">
          {price} <span className="text-xs text-muted-foreground font-sans font-normal">&nbsp;&middot;&nbsp; $250 &nbsp;&middot;&nbsp; &euro;250</span>
        </p>
      </div>

      <fieldset disabled={busy} className="grid sm:grid-cols-3 gap-3">
        <legend className="sr-only">Your enrollment details</legend>
        <div>
          <label htmlFor="tango-name" className={label}>Full name</label>
          <input
            id="tango-name"
            data-testid="input-tango-name"
            className={field}
            required
            minLength={2}
            maxLength={100}
            autoComplete="name"
            value={form.clientName}
            onChange={set("clientName")}
            placeholder="Your full name"
          />
        </div>
        <div>
          <label htmlFor="tango-email" className={label}>Email</label>
          <input
            id="tango-email"
            data-testid="input-tango-email"
            type="email"
            className={field}
            required
            maxLength={254}
            autoComplete="email"
            inputMode="email"
            value={form.clientEmail}
            onChange={set("clientEmail")}
            placeholder="your@email.com"
          />
        </div>
        <div>
          <label htmlFor="tango-phone" className={label}>Phone / WhatsApp</label>
          <input
            id="tango-phone"
            data-testid="input-tango-phone"
            type="tel"
            className={field}
            required
            minLength={6}
            maxLength={30}
            autoComplete="tel"
            inputMode="tel"
            value={form.clientPhone}
            onChange={set("clientPhone")}
            placeholder="+91 98765 43210"
          />
        </div>
      </fieldset>

      <div aria-live="polite">
        {error && (
          <p className="text-sm text-red-300 bg-red-900/20 border border-red-500/20 rounded px-3 py-2" role="alert" data-testid="text-tango-error">
            {error}
          </p>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-1">
        <button
          type="submit"
          disabled={busy}
          data-testid="button-tango-pay"
          className="inline-flex items-center justify-center gap-2 px-7 py-3.5 bg-primary text-primary-foreground font-serif tracking-[0.16em] uppercase text-xs rounded hover:bg-primary/90 active:scale-[0.99] transition-all disabled:opacity-60"
        >
          {busy && <Loader2 size={14} className="animate-spin" />}
          {redirecting ? "Taking you to secure payment" : initiate.isPending ? "Starting checkout" : `Pay ${price} & Enroll`}
        </button>

        <a
          href="https://wa.me/4915213716342?text=Hi%2C%20I%27d%20like%20to%20know%20more%20about%20Let%27s%20Tango%20with%20Intuition"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-muted-foreground hover:text-primary underline underline-offset-4 transition-colors"
        >
          Questions or international payment? Message on WhatsApp
        </a>
      </div>

      <p className="text-[11px] text-muted-foreground leading-relaxed flex items-start gap-1.5">
        <Lock size={11} className="mt-0.5 shrink-0" />
        <span>
          Paid securely on CCAvenue ({offer.currency}). After payment is confirmed, you will immediately receive the link to join our WhatsApp group on the confirmation page and by email.
        </span>
      </p>
    </form>
  );
}
