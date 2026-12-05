import { Link, useSearch } from "wouter";
import { CheckCircle2, Clock, XCircle, RefreshCw, AlertTriangle, Mail, MessageCircle } from "lucide-react";
import { useGetTangoEnrollment, getGetTangoEnrollmentQueryKey } from "@workspace/api-client-react";
import { errorMessage, formatRupees, isNotFound } from "@/lib/navratri";
import { isValidTangoRef } from "@/lib/tango";
import { usePageMeta } from "@/hooks/use-page-meta";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="pt-32 md:pt-40 pb-24 px-4">
      <div className="max-w-xl mx-auto border border-primary/40 bg-card/40 p-6 sm:p-10 text-center animate-in fade-in zoom-in-95 duration-500">{children}</div>
    </div>
  );
}
const btn = "inline-flex items-center justify-center gap-2 px-6 py-3 text-xs uppercase tracking-widest font-serif transition-all active:scale-[0.98]";

export default function TangoSuccess() {
  usePageMeta("Enrolment status | Tango with Tarot | Kosmic Trinity", "Check your Tango with Tarot enrolment and payment status.");
  const raw = new URLSearchParams(useSearch()).get("ref")?.trim() ?? "";
  const ref = isValidTangoRef(raw) ? raw : "";
  const q = useGetTangoEnrollment(ref, {
    query: {
      enabled: !!ref,
      queryKey: getGetTangoEnrollmentQueryKey(ref),
      retry: false,
      refetchInterval: (query) => (query.state.data?.status === "pending" ? 4000 : false),
    },
  });
  const data = q.data;

  if (!ref) {
    return (
      <Shell>
        <AlertTriangle className="mx-auto text-primary" />
        <h1 className="font-serif text-2xl mt-4">No valid enrolment reference</h1>
        <p className="text-muted-foreground mt-3 text-sm" data-testid="text-missing-ref">We cannot confirm an enrolment without a valid payment reference.</p>
        <Link href="/tango-with-tarot" className={`${btn} mt-6 bg-primary text-primary-foreground`} data-testid="link-back-tango">Go to Tango with Tarot</Link>
      </Shell>
    );
  }
  if (q.isLoading) {
    return (
      <Shell>
        <div className="space-y-3" aria-busy="true" data-testid="success-loading">
          <div className="h-10 w-10 mx-auto rounded-full bg-primary/10 animate-pulse" />
          <div className="h-8 w-2/3 mx-auto bg-primary/10 animate-pulse" />
          <div className="h-4 bg-primary/10 animate-pulse" />
          <div className="h-12 bg-accent/10 animate-pulse" />
        </div>
      </Shell>
    );
  }
  if (q.isError || !data) {
    const nf = isNotFound(q.error);
    return (
      <Shell>
        <AlertTriangle className="mx-auto text-primary" />
        <h1 className="font-serif text-2xl mt-4">{nf ? "We could not find this enrolment" : "We could not check your payment"}</h1>
        <p className="text-muted-foreground mt-3 text-sm" data-testid="text-success-error">
          {nf ? "This reference does not match any Tango with Tarot enrolment. Please check your link, or write to us with your payment receipt."
              : errorMessage(q.error, "Something went wrong while checking.")}
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          {!nf && (
            <button onClick={() => q.refetch()} disabled={q.isFetching} className={`${btn} bg-primary text-primary-foreground disabled:opacity-60`} data-testid="button-retry-status">
              <RefreshCw size={13} className={q.isFetching ? "animate-spin" : ""} /> Check again
            </button>
          )}
          <Link href="/tango-with-tarot" className={`${btn} border border-primary text-primary`} data-testid="link-back-tango">Back to the course</Link>
        </div>
      </Shell>
    );
  }

  if (data.status === "paid") {
    return (
      <Shell>
        <CheckCircle2 size={40} className="mx-auto text-primary animate-in zoom-in-50 duration-700" />
        <p className="text-[10px] uppercase tracking-[0.3em] text-primary mt-5" data-testid="status-payment">Payment confirmed</p>
        <h1 className="font-serif text-3xl mt-2">You are enrolled</h1>
        <p className="text-foreground/80 mt-4 text-sm leading-relaxed" data-testid="text-paid-message">
          We received {formatRupees(data.amountPaise)} for {data.productName}. Welcome to the January 2027 batch.
        </p>
        {data.whatsappUrl ? (
          <div className="mt-7 border border-accent/40 bg-accent/[0.07] p-5 animate-in fade-in slide-in-from-bottom-2 duration-700 delay-200 fill-mode-both">
            <p className="text-[10px] uppercase tracking-[0.3em] text-accent">Step one</p>
            <p className="mt-2 text-sm text-foreground/85">Join the course WhatsApp group. Class updates are shared there.</p>
            <a href={data.whatsappUrl} target="_blank" rel="noopener noreferrer" className={`${btn} mt-4 w-full bg-primary text-primary-foreground hover:bg-primary/90`} data-testid="link-whatsapp-group">
              <MessageCircle size={14} /> Join the WhatsApp group
            </a>
            <p className="mt-3 text-[11px] text-muted-foreground">Bookmark this page. The button stays available here whenever you return.</p>
          </div>
        ) : (
          <p className="mt-6 text-sm text-muted-foreground" data-testid="text-whatsapp-unavailable">Your group access is being set up. Please write to us if it does not appear here shortly.</p>
        )}
        <div className="mt-5 flex items-start gap-3 text-left border border-primary/25 bg-background/40 p-4">
          <Mail size={16} className="text-primary shrink-0 mt-0.5" />
          <p className="text-sm text-foreground/80 leading-relaxed">
            Your included 2027 Road Map will be prepared using the birth details you saved, and emailed to the address you supplied.
          </p>
        </div>
        <Link href="/" className={`${btn} mt-7 border border-primary text-primary`} data-testid="link-home">Return home</Link>
      </Shell>
    );
  }
  if (data.status === "pending") {
    return (
      <Shell>
        <Clock size={36} className="mx-auto text-primary animate-pulse" />
        <p className="text-[10px] uppercase tracking-[0.3em] text-primary mt-5" data-testid="status-payment">Payment pending</p>
        <h1 className="font-serif text-2xl mt-2">Waiting for the bank to confirm</h1>
        <p className="text-muted-foreground mt-3 text-sm">We are checking automatically. Your group access appears here once payment is confirmed. You can keep this page open or reload it later.</p>
        <button onClick={() => q.refetch()} disabled={q.isFetching} className={`${btn} mt-6 border border-primary text-primary disabled:opacity-60`} data-testid="button-refresh-status">
          <RefreshCw size={13} className={q.isFetching ? "animate-spin" : ""} /> Refresh status
        </button>
      </Shell>
    );
  }
  return (
    <Shell>
      <XCircle size={36} className="mx-auto text-red-300" />
      <p className="text-[10px] uppercase tracking-[0.3em] text-red-300 mt-5" data-testid="status-payment">Payment not completed</p>
      <h1 className="font-serif text-2xl mt-2">Your seat is not confirmed yet</h1>
      <p className="text-muted-foreground mt-3 text-sm">The payment did not go through. If your bank shows a debit, contact us before paying again.</p>
      <Link href="/tango-with-tarot?error=payment_failed" className={`${btn} mt-6 bg-primary text-primary-foreground`} data-testid="link-retry-payment">Try again</Link>
    </Shell>
  );
}
