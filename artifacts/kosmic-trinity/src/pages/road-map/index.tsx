import { useSearch } from "wouter";
import { AlertTriangle } from "lucide-react";
import { RoadMapForm } from "@/components/road-map/road-map-form";
import { ROADMAP_INCLUDES, ROADMAP_RETURN_ERRORS } from "@/lib/roadmap";

const QUESTIONS = [
  "What deserves your energy in 2027?",
  "What needs to change?",
  "Where should you exercise patience, take action, or rethink your approach?",
];

export default function RoadMap() {
  const err = new URLSearchParams(useSearch()).get("error") ?? "";
  const errMsg = err ? ROADMAP_RETURN_ERRORS[err] ?? ROADMAP_RETURN_ERRORS.payment_failed : "";

  return (
    <div className="pt-32 md:pt-40 pb-24 px-4 relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -top-10 right-[-20%] md:right-[-5%] font-serif text-[38vw] md:text-[22vw] leading-none text-primary/[0.04] select-none">2027</div>

      <div className="container mx-auto max-w-6xl grid lg:grid-cols-[1.1fr_1fr] gap-12 lg:gap-16 relative">
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
          <p className="text-[10px] uppercase tracking-[0.4em] text-primary">Bookings now open</p>
          <h1 className="font-serif text-4xl sm:text-5xl md:text-6xl mt-4 leading-[1.05]">
            The <span className="gold-gradient-text">2027</span><br />Road Map
          </h1>
          <p className="mt-6 text-lg text-foreground/90 font-serif tracking-wide">
            2027 is a Year of System Audit.
          </p>
          <p className="mt-1 text-foreground/70">It needs Direction, not more Resolutions.</p>

          <ul className="mt-8 space-y-3 border-l border-primary/40 pl-5">
            {QUESTIONS.map((q) => (
              <li key={q} className="text-foreground/85 italic">{q}</li>
            ))}
          </ul>

          <p className="mt-8 text-sm text-foreground/75 leading-relaxed max-w-lg">
            A personalised Astrology and Tarot guide from the three sisters of Kosmic Trinity, read for your chart and your cards alone.
          </p>

          <ol className="mt-8 grid sm:grid-cols-2 gap-px bg-primary/20 border border-primary/20">
            {ROADMAP_INCLUDES.map((it, i) => (
              <li key={it.k} className="bg-background p-5 transition-colors hover:bg-card/30" data-testid={`text-include-${i}`}>
                <span className="font-serif text-primary text-xs tracking-[0.2em]">0{i + 1} &middot; {it.k}</span>
                <p className="mt-2 text-sm text-foreground/80 leading-relaxed">{it.t}</p>
              </li>
            ))}
          </ol>

          <p className="mt-6 text-xs uppercase tracking-[0.25em] text-muted-foreground">Personalised PDF &middot; Rs 3,500</p>
        </div>

        <div className="lg:sticky lg:top-32 self-start animate-in fade-in slide-in-from-bottom-6 duration-700 delay-150 fill-mode-both">
          {errMsg && (
            <div className="mb-5 flex gap-3 border border-red-500/30 bg-red-900/20 p-4 text-sm text-red-200" role="alert" data-testid="text-return-error">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <p>{errMsg}</p>
            </div>
          )}
          <div className="border border-primary/40 bg-card/40 p-5 sm:p-8 shadow-[0_20px_60px_-30px_rgba(201,168,76,0.35)]">
            <h2 className="font-serif text-xl mb-6">Book your Road Map</h2>
            <RoadMapForm />
          </div>
        </div>
      </div>
    </div>
  );
}
