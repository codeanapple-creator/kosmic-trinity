import { useEffect, useRef, useState } from "react";
import { Loader2, Lock, RefreshCw } from "lucide-react";
import { useGetRoadmapOffer, useInitiateRoadmap, useSubmitRoadmapDetails, getGetRoadmapOrderQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { errorMessage, formatRupees } from "@/lib/navratri";
import { isValidDob, isValidTime, todayISO } from "@/lib/roadmap";

const field =
  "w-full min-w-0 px-4 py-3 bg-background/70 border border-border/50 rounded text-base sm:text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary focus:bg-background transition-colors disabled:opacity-50 [color-scheme:dark]";
const label = "text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-1.5 block";
const hint = "text-[11px] text-muted-foreground/80 mt-1.5 leading-relaxed";

export function RoadMapForm() {
  const offerQ = useGetRoadmapOffer();
  const initiate = useInitiateRoadmap();
  const [form, setForm] = useState({ clientEmail: "" });
  const [error, setError] = useState("");
  const [redirecting, setRedirecting] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    const h = (e: PageTransitionEvent) => {
      if (e.persisted) { lock.current = false; setRedirecting(false); initiate.reset(); }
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
    lock.current = true;
    try {
      const pay = await initiate.mutateAsync({
        data: {
          clientEmail: form.clientEmail.trim(),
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
      <div className="space-y-4" aria-busy="true" data-testid="roadmap-loading">
        <div className="h-12 bg-primary/10 animate-pulse rounded" />
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-12 bg-primary/5 animate-pulse rounded" />)}
      </div>
    );
  }
  if (offerQ.isError || !offerQ.data) {
    return (
      <div className="border border-red-500/30 bg-red-900/20 p-4 text-sm" role="alert" data-testid="roadmap-offer-error">
        <p className="text-red-300">{errorMessage(offerQ.error, "We could not load the Road Map details.")}</p>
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
    <form onSubmit={submit} className="space-y-5" data-testid="form-roadmap">
      <div className="flex items-end justify-between border-b border-primary/30 pb-4">
        <div>
          <span className="block text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{offer.productName}</span>
          <span className="block text-xs text-foreground/70 mt-1" data-testid="text-roadmap-format">{offer.format}</span>
        </div>
        <span className="font-serif text-3xl text-primary" data-testid="text-roadmap-price">{price}</span>
      </div>

      <fieldset className="space-y-4" disabled={busy}>
        <legend className="text-[10px] uppercase tracking-[0.3em] text-primary mb-3">About you</legend>
        <div>
          <label htmlFor="rm-email" className={label}>Email</label>
          <input id="rm-email" data-testid="input-roadmap-email" type="email" className={field} required maxLength={254} autoComplete="email" inputMode="email"
            value={form.clientEmail} onChange={set("clientEmail")} placeholder="your@email.com" aria-describedby="rm-email-hint" />
          <p id="rm-email-hint" className={hint}>Your payment confirmation, birth-details form link and personalised PDF will be sent here. Please double-check it.</p>
        </div>
      </fieldset>

      <p className="text-sm text-foreground/80 leading-relaxed">Pay first, then complete your name and birth details on the confirmation page. We will also email you a private link to the form.</p>

      <div aria-live="polite">
        {error && (
          <p className="text-sm text-red-300 bg-red-900/20 border border-red-500/20 rounded px-3 py-2" role="alert" data-testid="text-roadmap-error">{error}</p>
        )}
      </div>

      <button type="submit" disabled={busy} data-testid="button-roadmap-pay"
        className="group w-full py-4 bg-primary text-primary-foreground font-serif tracking-[0.18em] uppercase text-sm rounded hover:bg-primary/90 active:scale-[0.99] transition-all disabled:opacity-60 flex items-center justify-center gap-2">
        {busy && <Loader2 size={14} className="animate-spin" />}
        {redirecting ? "Taking you to secure payment" : initiate.isPending ? "Starting checkout" : `Book my Road Map  ${price}`}
      </button>
      <p className="text-[11px] text-muted-foreground text-center leading-relaxed flex items-start justify-center gap-1.5">
        <Lock size={11} className="mt-0.5 shrink-0" />
        <span>Paid securely on CCAvenue ({offer.currency}). Name and birth details are collected after successful payment. The sisters prepare your PDF personally.</span>
      </p>
    </form>
  );
}

export function RoadMapDetailsForm({ orderId }: { orderId: string }) {
  const [form, setForm] = useState({ clientName: "", dateOfBirth: "", birthTime: "", birthPlace: "" });
  const [error, setError] = useState("");
  const mutation = useSubmitRoadmapDetails();
  const client = useQueryClient();
  const lock = useRef(false);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setError("");
    setForm(value => ({ ...value, [key]: e.target.value }));
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (lock.current) return;
    setError("");
    if (form.clientName.trim().length < 2 || form.birthPlace.trim().length < 2) {
      setError("Please enter your full name and birthplace."); return;
    }
    if (!isValidDob(form.dateOfBirth)) { setError("Please enter a valid date of birth that is not in the future."); return; }
    if (!isValidTime(form.birthTime)) { setError("Please enter your birth time in 24-hour format."); return; }
    lock.current = true;
    try {
      const result = await mutation.mutateAsync({ orderId, data: {
        ...form, clientName: form.clientName.trim(), birthPlace: form.birthPlace.trim(),
      } });
      client.setQueryData(getGetRoadmapOrderQueryKey(orderId), result);
    } catch (err) {
      lock.current = false;
      setError(errorMessage(err, "We could not save your details. Please try again; do not pay again."));
    }
  }
  return (
    <form onSubmit={submit} className="mt-7 space-y-5 text-left" data-testid="form-roadmap-details">
      <h2 className="font-serif text-2xl text-primary">Complete your birth details</h2>
      <p className="text-sm text-muted-foreground">You have already paid. Send these details so the sisters can prepare your personalised PDF.</p>
      <fieldset disabled={mutation.isPending} className="space-y-4">
        <legend className="sr-only">Name and birth details</legend>
        <div>
          <label htmlFor="rm-name" className={label}>Full name</label>
          <input id="rm-name" data-testid="input-roadmap-name" className={field} required minLength={2} maxLength={100}
            autoComplete="name" value={form.clientName} onChange={set("clientName")} placeholder="As you would like it on your PDF" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="rm-dob" className={label}>Date of birth</label>
            <input id="rm-dob" data-testid="input-roadmap-dob" type="date" className={field} required min="1900-01-01"
              max={todayISO()} value={form.dateOfBirth} onChange={set("dateOfBirth")} />
          </div>
          <div>
            <label htmlFor="rm-time" className={label}>Birth time (24-hour)</label>
            <input id="rm-time" data-testid="input-roadmap-time" type="time" className={field} required step={60}
              value={form.birthTime} onChange={set("birthTime")} aria-describedby="rm-time-hint" />
            <p id="rm-time-hint" className={hint}>Local time where you were born. As exact as you can.</p>
          </div>
        </div>
        <div>
          <label htmlFor="rm-place" className={label}>Place of birth</label>
          <input id="rm-place" data-testid="input-roadmap-place" className={field} required minLength={2} maxLength={300}
            value={form.birthPlace} onChange={set("birthPlace")} placeholder="City, State, Country" aria-describedby="rm-place-hint" />
          <p id="rm-place-hint" className={hint}>Please include city, state and country.</p>
        </div>
      </fieldset>
      {error && <p className="text-red-300 text-sm" role="alert">{error}</p>}
      <button type="submit" disabled={mutation.isPending} data-testid="button-roadmap-save-details"
        className="w-full py-4 bg-primary text-primary-foreground font-serif uppercase tracking-widest text-sm rounded disabled:opacity-60">
        {mutation.isPending ? "Saving your details…" : "Submit birth details"}
      </button>
      <p className={hint}>Please double-check before submitting. To correct details afterwards, contact us with your payment reference.</p>
    </form>
  );
}
