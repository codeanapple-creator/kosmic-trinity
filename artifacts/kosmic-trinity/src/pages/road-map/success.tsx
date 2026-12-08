import { Link, useSearch } from "wouter";
import { CheckCircle2, Clock, XCircle, RefreshCw, AlertTriangle, Mail, ExternalLink } from "lucide-react";
import { useGetRoadmapOrder, getGetRoadmapOrderQueryKey } from "@workspace/api-client-react";
import { errorMessage, formatRupees, isNotFound } from "@/lib/navratri";
import { isValidRef } from "@/lib/roadmap";

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="pt-32 md:pt-40 pb-24 px-4">
      <div className="max-w-xl mx-auto border border-primary/40 bg-card/40 p-6 sm:p-10 text-center animate-in fade-in zoom-in-95 duration-500">{children}</div>
    </div>
  );
}
const btn = "inline-flex items-center justify-center gap-2 px-6 py-3 text-xs uppercase tracking-widest font-serif";

export default function RoadMapSuccess() {
  const raw = new URLSearchParams(useSearch()).get("ref")?.trim() ?? "";
  const ref = isValidRef(raw) ? raw : "";
  const q = useGetRoadmapOrder(ref, {
    query: {
      enabled: !!ref,
      queryKey: getGetRoadmapOrderQueryKey(ref),
      retry: false,
      refetchInterval: (query) => (query.state.data?.status === "pending" ? 4000 : false),
    },
  });
  const data = q.data;

  if (!ref) {
    return (
      <Shell>
        <AlertTriangle className="mx-auto text-primary" />
        <h1 className="font-serif text-2xl mt-4">No valid payment reference</h1>
        <p className="text-muted-foreground mt-3 text-sm" data-testid="text-missing-ref">We cannot confirm a Road Map order without a valid payment reference.</p>
        <Link href="/2027-road-map" className={`${btn} mt-6 bg-primary text-primary-foreground`} data-testid="link-back-roadmap">Go to the 2027 Road Map</Link>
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
          <div className="h-4 w-4/5 mx-auto bg-primary/10 animate-pulse" />
        </div>
      </Shell>
    );
  }
  if (q.isError || !data) {
    const nf = isNotFound(q.error);
    return (
      <Shell>
        <AlertTriangle className="mx-auto text-primary" />
        <h1 className="font-serif text-2xl mt-4">{nf ? "We could not find this order" : "We could not check your payment"}</h1>
        <p className="text-muted-foreground mt-3 text-sm" data-testid="text-success-error">
          {nf ? "This reference does not match any Road Map order. Please check your link, or write to us with your payment receipt."
              : errorMessage(q.error, "Something went wrong while checking.")}
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          {!nf && (
            <button onClick={() => q.refetch()} disabled={q.isFetching} className={`${btn} bg-primary text-primary-foreground disabled:opacity-60`} data-testid="button-retry-status">
              <RefreshCw size={13} className={q.isFetching ? "animate-spin" : ""} /> Check again
            </button>
          )}
          <Link href="/2027-road-map" className={`${btn} border border-primary text-primary`} data-testid="link-back-roadmap">Back to the Road Map</Link>
        </div>
      </Shell>
    );
  }

  if (data.status === "paid") {
    return (
      <Shell>
        <CheckCircle2 size={40} className="mx-auto text-primary" />
        <p className="text-[10px] uppercase tracking-[0.3em] text-primary mt-5" data-testid="status-payment">Payment confirmed</p>
        <h1 className="font-serif text-3xl mt-2">Your Road Map is booked</h1>
        <p className="text-foreground/80 mt-4 text-sm leading-relaxed" data-testid="text-paid-message">
          We received {formatRupees(data.amountPaise)} for {data.productName}. {data.detailsSubmitted ? "Your name and birth details are saved." : "Please fill in your name and birth details using the form below."}
        </p>
        {!data.detailsSubmitted && data.detailsFormUrl && (
          <div className="mt-6 border border-primary/40 bg-primary/10 p-5 text-left space-y-4" data-testid="card-roadmap-google-form">
            <div>
              <p className="text-[10px] uppercase tracking-[0.25em] text-primary">Next step</p>
              <h2 className="font-serif text-xl mt-1">Fill in your birth details</h2>
              <p className="text-sm text-foreground/80 mt-2 leading-relaxed">
                You have already paid. Open the form to share your name, date of birth, birth time and place of birth so the sisters can prepare your personalised PDF.
              </p>
            </div>
            <a
              href={data.detailsFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="link-roadmap-google-form"
              className={`${btn} w-full py-4 bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-colors`}
            >
              Open details form <ExternalLink size={14} />
            </a>
            <p className="text-[11px] text-muted-foreground">
              Payment reference: <span className="text-foreground/90 font-mono" data-testid="text-roadmap-ref">{ref}</span>
            </p>
          </div>
        )}
        <div className="mt-6 flex items-start gap-3 text-left border border-primary/25 bg-background/40 p-4">
          <Mail size={16} className="text-primary shrink-0 mt-0.5" />
          <p className="text-sm text-foreground/80 leading-relaxed">
            {data.detailsSubmitted
              ? "Your personalised PDF will be prepared by the sisters and sent to the email address you supplied."
              : "We have also sent this form link to your email address so you can complete it anytime without paying again."}
          </p>
        </div>
        {data.detailsSubmitted && <p className="mt-6 text-primary" role="status" data-testid="text-roadmap-details-saved">Details received. Thank you!</p>}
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
        <p className="text-muted-foreground mt-3 text-sm">We are checking automatically. This can take a minute. You can keep this page open or reload it later.</p>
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
      <h1 className="font-serif text-2xl mt-2">Your Road Map is not booked yet</h1>
      <p className="text-muted-foreground mt-3 text-sm">The payment did not go through. You can try again with your details.</p>
      <Link href="/2027-road-map?error=payment_failed" className={`${btn} mt-6 bg-primary text-primary-foreground`} data-testid="link-retry-payment">Try again</Link>
    </Shell>
  );
}
