import { useSearch } from "wouter";
import { AlertTriangle, Gift, Users, Video } from "lucide-react";
import { useGetTangoOffer } from "@workspace/api-client-react";
import { TangoForm } from "@/components/tango/tango-form";
import { formatRupees } from "@/lib/navratri";
import { TANGO_LEARN, TANGO_RETURN_ERRORS } from "@/lib/tango";
import { usePageMeta } from "@/hooks/use-page-meta";

const CARDS = [
  { n: "0", t: "The Fool", r: -14, x: -46 },
  { n: "XVII", t: "The Star", r: 0, x: 0 },
  { n: "XXI", t: "The World", r: 14, x: 46 },
];

function CardFan() {
  return (
    <div aria-hidden className="relative h-56 w-56 sm:h-64 sm:w-64 mx-auto lg:mx-0 group">
      {CARDS.map((c, i) => (
        <div key={c.t}
          className="absolute left-1/2 top-2 w-28 sm:w-32 aspect-[2/3.3] -ml-14 sm:-ml-16 border border-primary/60 bg-gradient-to-b from-card to-background rounded-md p-2 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.8)] transition-transform duration-700 ease-out animate-in fade-in slide-in-from-bottom-6 fill-mode-both"
          style={{ transform: `translateX(${c.x}px) rotate(${c.r}deg)`, transformOrigin: "50% 120%", animationDelay: `${200 + i * 140}ms`, zIndex: i === 1 ? 2 : 1 }}>
          <div className="h-full border border-primary/30 rounded-sm flex flex-col items-center justify-between py-2">
            <span className="font-serif text-[10px] text-primary tracking-[0.2em]">{c.n}</span>
            <div className="relative w-10 h-10">
              <div className="absolute inset-0 rounded-full border border-primary/50" />
              <div className="absolute inset-2 rotate-45 border border-accent/60" />
              <div className="absolute inset-[18px] rounded-full bg-primary/80" />
            </div>
            <span className="font-serif text-[9px] uppercase tracking-[0.15em] text-foreground/80">{c.t}</span>
          </div>
        </div>
      ))}
      <style>{`.group:hover > div:nth-child(1){transform:translateX(-62px) rotate(-20deg)!important}.group:hover > div:nth-child(3){transform:translateX(62px) rotate(20deg)!important}.group:hover > div:nth-child(2){transform:translateY(-8px)!important}`}</style>
    </div>
  );
}

export default function TangoWithTarot() {
  usePageMeta(
    "Tango with Tarot | January 2027 Live Tarot Course | Kosmic Trinity",
    "Learn all 78 Tarot cards in live online classes from Kosmic Trinity. January 2027 batch, with a personalised 2027 Road Map included.",
  );
  const err = new URLSearchParams(useSearch()).get("error") ?? "";
  const errMsg = err ? TANGO_RETURN_ERRORS[err] ?? TANGO_RETURN_ERRORS.payment_failed : "";
  const offer = useGetTangoOffer().data;
  const fee = offer ? formatRupees(offer.amountPaise) : "\u20B925,000";
  const rmValue = offer ? formatRupees(offer.roadmapValuePaise) : "\u20B93,500";
  const refPct = offer ? offer.referralRefundPercent : 27;
  const refAmt = offer ? formatRupees(offer.referralRefundPaise) : "\u20B96,750";

  return (
    <div className="pt-32 md:pt-40 pb-24 px-4 relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -top-6 left-[-10%] font-serif text-[40vw] md:text-[24vw] leading-none text-accent/[0.05] select-none">78</div>

      <div className="container mx-auto max-w-6xl grid lg:grid-cols-[1.1fr_1fr] gap-12 lg:gap-16 relative">
        <div className="min-w-0">
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
            <p className="text-[10px] uppercase tracking-[0.4em] text-accent" data-testid="text-enrollment-status">Enrollments open &middot; Limited seats</p>
            <h1 className="font-serif text-3xl sm:text-4xl md:text-5xl mt-4 leading-[1.1]">
              What if you could read your <span className="gold-gradient-text">own Road Map</span>?
            </h1>
            <p className="mt-4 text-lg text-foreground/80 font-serif tracking-wide italic">And help others with theirs too.</p>
          </div>

          <div className="mt-10 grid sm:grid-cols-[auto_1fr] gap-8 items-center">
            <CardFan />
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-700 delay-300 fill-mode-both">
              <p className="font-serif text-2xl sm:text-3xl tracking-[0.12em] text-primary">TANGO WITH TAROT</p>
              <p className="mt-2 text-xs uppercase tracking-[0.25em] text-muted-foreground">January 2027 batch</p>
              <p className="mt-4 text-sm text-foreground/75 leading-relaxed max-w-sm">
                A live course from Kosmic Trinity for anyone who wants to stop waiting for a reading and start giving one.
              </p>
            </div>
          </div>

          <ol className="mt-12 border-t border-primary/25">
            {TANGO_LEARN.map((it, i) => (
              <li key={it.k} className="group flex gap-5 py-4 border-b border-primary/15 transition-colors hover:bg-card/20 px-2 -mx-2 animate-in fade-in slide-in-from-left-2 fill-mode-both duration-500"
                style={{ animationDelay: `${400 + i * 80}ms` }} data-testid={`text-learn-${i}`}>
                <span className="font-serif text-primary/70 text-xs tracking-[0.2em] pt-0.5 w-6 shrink-0 transition-colors group-hover:text-primary">0{i + 1}</span>
                <div className="min-w-0">
                  <span className="font-serif text-sm tracking-[0.15em] uppercase text-foreground transition-transform inline-block group-hover:translate-x-1 duration-300">{it.k}</span>
                  <p className="mt-1 text-sm text-foreground/70 leading-relaxed">{it.t}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-10 grid sm:grid-cols-2 gap-px bg-primary/20 border border-primary/20">
            <div className="bg-background p-5">
              <Video size={16} className="text-primary" />
              <p className="mt-3 font-serif text-sm tracking-[0.15em] uppercase">Live online classes</p>
              <p className="mt-1 text-sm text-foreground/70">Learn in real time, ask in real time. Fee {fee}.</p>
            </div>
            <div className="bg-background p-5">
              <Gift size={16} className="text-primary" />
              <p className="mt-3 font-serif text-sm tracking-[0.15em] uppercase">2027 Road Map included</p>
              <p className="mt-1 text-sm text-foreground/70" data-testid="text-roadmap-included">
                Your personalised 2027 Road Map, worth {rmValue}, is part of the course. No separate order: it is prepared from your birth details and emailed to you.
              </p>
            </div>
          </div>

          <div className="mt-6 relative border border-accent/40 bg-accent/[0.06] p-5 sm:p-6 overflow-hidden">
            <div aria-hidden className="absolute -right-6 -bottom-8 font-serif text-8xl text-accent/10 select-none">{refPct}%</div>
            <Users size={16} className="text-accent" />
            <p className="mt-3 font-serif text-lg">Bring a friend to learn along</p>
            <p className="mt-2 text-sm text-foreground/75 leading-relaxed max-w-md relative" data-testid="text-referral">
              Get {refPct}% of your fee ({refAmt}) refunded when you complete the course. The full fee is charged now; the refund is processed at course completion, not as an upfront discount.
            </p>
          </div>
        </div>

        <div className="lg:sticky lg:top-32 self-start animate-in fade-in slide-in-from-bottom-6 duration-700 delay-150 fill-mode-both min-w-0">
          {errMsg && (
            <div className="mb-5 flex gap-3 border border-red-500/30 bg-red-900/20 p-4 text-sm text-red-200" role="alert" data-testid="text-return-error">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <p>{errMsg}</p>
            </div>
          )}
          <div className="border border-primary/40 bg-card/40 p-5 sm:p-8 shadow-[0_20px_60px_-30px_rgba(196,126,142,0.45)]">
            <h2 className="font-serif text-xl mb-6">Reserve your seat</h2>
            <TangoForm />
          </div>
        </div>
      </div>
    </div>
  );
}
