import { useEffect, useRef, useState } from "react";
import { Loader2, Lock, RefreshCw } from "lucide-react";
import { useGetTangoOffer, useInitiateTango } from "@workspace/api-client-react";
import { errorMessage, formatRupees } from "@/lib/navratri";
import { isValidDob, isValidTime, todayISO } from "@/lib/roadmap";

const field =
  "w-full min-w-0 px-4 py-3 bg-background/70 border border-border/50 rounded text-base sm:text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-accent focus:bg-background focus:shadow-[0_0_0_3px_hsl(var(--accent)/0.12)] transition-all duration-300 disabled:opacity-50 [color-scheme:dark]";
const label = "text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-1.5 block";
const hint = "text-[11px] text-muted-foreground/80 mt-1.5 leading-relaxed";

export function TangoForm() {
  const offerQ = useGetTangoOffer();
  const initiate = useInitiateTango();
  const [form, setForm] = useState({ clientName: "", clientEmail: "", dateOfBirth: "", birthTime: "", birthPlace: "" });
  const [error, setError] = useState("");
  const [redirecting, setRedirecting] = useState(false);
  const lock = useRef(false);
  const resetRef = useRef(initiate.reset);
  resetRef.current = initiate.reset;
  const max = todayISO();

  useEffect(() => {
    const h = (e: PageTransitionEvent) => {
      if (e.persisted) { lock.current = false; setRedirecting(false); resetRef.current(); }
    };
    window.addEventListener("pageshow", h);
    return () => window.removeEventListener("pageshow", h);
  }, []);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setError("");
    setForm((f) => ({ ...f, [k]: e.target.value }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    setError("");
    if (form.clientName.trim().length < 2) { setError("Please enter your full name."); return; }
    if (!isValidDob(form.dateOfBirth)) { setError("Please enter a valid date of birth that is not in the future."); return; }
    if (!isValidTime(form.birthTime)) { setError("Please enter your birth time as HH:MM (24-hour)."); return; }
    if (form.birthPlace.trim().length < 2) { setError("Please enter your place of birth."); return; }
    lock.current = true;
    try {
      const pay = await initiate.mutateAsync({
        data: {
          clientName: form.clientName.trim(),
          clientEmail: form.clientEmail.trim(),
          dateOfBirth: form.dateOfBirth,
          birthTime: form.birthTime,
          birthPlace: form.birthPlace.trim(),
        },
      });
      setRedirecting(true);
      const f = document.createElement("form");
      f.method = "POST";
      f.action = pay.ccavenueUrl;
      for (const [n, v] of [["encRequest", pay.encryptedData], ["access_code", pay.accessCode]]) {
        const i = document.createElement("input");
        i.type = "hidden"; i.name = n; i.value = v;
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
      <div className="space-y-4" aria-busy="true" data-testid="tango-loading">
        <div className="h-14 bg-accent/10 animate-pulse rounded" />
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-12 bg-primary/5 animate-pulse rounded" style={{ animationDelay: `${i * 90}ms` }} />)}
      </div>
    );
  }
  if (offerQ.isError || !offerQ.data) {
    return (
      <div className="border border-red-500/30 bg-red-900/20 p-4 text-sm" role="alert" data-testid="tango-offer-error">
        <p className="text-red-300">{errorMessage(offerQ.error, "We could not load the course details.")}</p>
        <button type="button" onClick={() => offerQ.refetch()} className="mt-3 inline-flex items-center gap-2 text-primary text-xs uppercase tracking-widest" data-testid="button-retry-offer">
          <RefreshCw size={13} className={offerQ.isFetching ? "animate-spin" : ""} /> Try again
        </button>
      </div>
    );
  }

  const offer = offerQ.data;
  const price = formatRupees(offer.amountPaise);
  const busy = initiate.isPending || redirecting;

  return (
    <form onSubmit={submit} className="space-y-5" noValidate={false} data-testid="form-tango">
      <div className="border-b border-primary/30 pb-4">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <span className="block text-[10px] uppercase tracking-[0.25em] text-accent">{offer.batch}</span>
            <span className="block text-xs text-foreground/70 mt-1" data-testid="text-tango-format">{offer.format}</span>
          </div>
          <span className="font-serif text-3xl text-primary shrink-0" data-testid="text-tango-price">{price}</span>
        </div>
        <p className="mt-3 text-[11px] text-foreground/65 leading-relaxed">
          Includes your personalised 2027 Road Map (worth {formatRupees(offer.roadmapValuePaise)}), prepared from the birth details below.
        </p>
      </div>

      <fieldset className="space-y-4" disabled={busy}>
        <legend className="text-[10px] uppercase tracking-[0.3em] text-primary mb-3">About you</legend>
        <div>
          <label htmlFor="tw-name" className={label}>Full name</label>
          <input id="tw-name" data-testid="input-tango-name" className={field} required minLength={2} maxLength={100} autoComplete="name"
            value={form.clientName} onChange={set("clientName")} placeholder="Your full name" />
        </div>
        <div>
          <label htmlFor="tw-email" className={label}>Email</label>
          <input id="tw-email" data-testid="input-tango-email" type="email" className={field} required maxLength={254} autoComplete="email" inputMode="email"
            value={form.clientEmail} onChange={set("clientEmail")} placeholder="your@email.com" aria-describedby="tw-email-hint" />
          <p id="tw-email-hint" className={hint}>Your Road Map PDF will be emailed here. Please double-check it.</p>
        </div>
      </fieldset>

      <fieldset className="space-y-4 pt-2" disabled={busy}>
        <legend className="text-[10px] uppercase tracking-[0.3em] text-primary mb-3">Birth details for your Road Map</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="tw-dob" className={label}>Date of birth</label>
            <input id="tw-dob" data-testid="input-tango-dob" type="date" className={field} required min="1900-01-01" max={max}
              value={form.dateOfBirth} onChange={set("dateOfBirth")} />
          </div>
          <div>
            <label htmlFor="tw-time" className={label}>Birth time (24-hour)</label>
            <input id="tw-time" data-testid="input-tango-time" type="time" className={field} required step={60}
              value={form.birthTime} onChange={set("birthTime")} aria-describedby="tw-time-hint" />
            <p id="tw-time-hint" className={hint}>Local time where you were born.</p>
          </div>
        </div>
        <div>
          <label htmlFor="tw-place" className={label}>Place of birth</label>
          <input id="tw-place" data-testid="input-tango-place" className={field} required minLength={2} maxLength={300} autoComplete="off"
            value={form.birthPlace} onChange={set("birthPlace")} placeholder="City, State, Country" />
        </div>
      </fieldset>

      <div aria-live="polite">
        {error && (
          <p className="text-sm text-red-300 bg-red-900/20 border border-red-500/20 rounded px-3 py-2 animate-in fade-in slide-in-from-top-1" role="alert" data-testid="text-tango-error">{error}</p>
        )}
      </div>

      <button type="submit" disabled={busy} data-testid="button-tango-pay"
        className="group relative overflow-hidden w-full py-4 bg-primary text-primary-foreground font-serif tracking-[0.18em] uppercase text-sm rounded hover:bg-primary/90 active:scale-[0.99] transition-all disabled:opacity-60 flex items-center justify-center gap-2">
        <span aria-hidden className="absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent -skew-x-12 translate-x-0 group-hover:translate-x-[420%] transition-transform duration-1000" />
        {busy && <Loader2 size={14} className="animate-spin" />}
        <span className="relative">{redirecting ? "Taking you to secure payment" : initiate.isPending ? "Saving your details" : `Enrol now  ${price}`}</span>
      </button>
      <p className="text-[11px] text-muted-foreground text-center leading-relaxed flex items-start justify-center gap-1.5">
        <Lock size={11} className="mt-0.5 shrink-0" />
        <span>The full fee is paid securely on CCAvenue ({offer.currency}). Your details are saved with your enrolment.</span>
      </p>
    </form>
  );
}
