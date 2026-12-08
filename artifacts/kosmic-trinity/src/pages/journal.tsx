import { MotionSection } from "@/components/ui/motion-section";
import { Link, useSearch } from "wouter";
import { BookOpen, FileText, ArrowRight, AlertTriangle } from "lucide-react";
import { TangoCheckoutForm } from "@/components/journal/tango-checkout-form";

const RETURN_ERRORS: Record<string, string> = {
  cancelled: "Your payment was cancelled before it completed. You have not been charged — you can try again whenever you are ready.",
  payment_failed: "The payment did not go through. Please try again or contact us if any amount was deducted.",
  verification_failed: "We could not verify the payment response from the gateway. If an amount was deducted, please contact us before paying again.",
};

const blogs = [
  {
    href: "/journal/eclipse-art-ritual",
    category: "Rituals & Magic",
    title: "An Art Ritual for the Lunar Eclipse",
    excerpt: "The August 28 Lunar Eclipse activates the tension between order and surrender, analysis and intuition. A guided watercolour and reflection ritual - with two full video walkthroughs - to help you listen to what your inner world has been saying all along.",
    featured: true,
  },
  {
    href: "/journal/rising-sign",
    category: "Astrology",
    title: "Stop Fixating at Your Sun Sign, Unlock Your Rising Sign First",
    excerpt: "Beyond horoscopes and mercury retrograde memes - your Rising Sign (Ascendant) is the first lens astrologers read. Discover what it is, how to find it, and why it explains more about you than your Sun Sign ever could.",
  },
  {
    href: "/journal/elemental-magic",
    category: "Rituals & Magic",
    title: "Harnessing the Elemental Magic for Manifestation & Release",
    excerpt: "Fire, Earth, Air, Water - the four elements are fundamental forces that govern the flow of energy in your life. Learn how to use them intentionally in your rituals to manifest desires and release what no longer serves you.",
  },
  {
    href: "/journal/summer-solstice",
    category: "Cosmic Events",
    title: "Summer Solstice: When the Sun Stands Still and the Soul Steps Forward",
    excerpt: "The longest day of the year is not just a geographical event - it is a cosmic spotlight on everything growing within you. Includes a 6-card spread to align with the Solstice energy.",
  },
  {
    href: "/journal/tarot-yearbook",
    category: "Kosmic Journal",
    title: "The Year Book for 2026 - Themes, Timing & Inner Alignment",
    excerpt: "Calculate your Personal Year Card and discover the overarching theme life is inviting you into this year. All 21 Major Arcana themes for 2026, written by Kriti. An anchor for the year ahead.",
  },
];

export default function Journal() {
  const err = new URLSearchParams(useSearch()).get("error") ?? "";
  const errMsg = err ? RETURN_ERRORS[err] ?? RETURN_ERRORS.payment_failed : "";

  return (
    <div className="w-full pt-32 pb-24 relative min-h-screen">
      <div className="star-bg" />
      
      <div className="container mx-auto px-4 max-w-5xl">
        <MotionSection className="text-center mb-16">
          <h1 className="text-4xl md:text-6xl font-serif gold-gradient-text mb-4">Swadhyay</h1>
          <p className="text-muted-foreground uppercase tracking-widest text-sm">Musings, Poetry, Courses & Free Resources</p>
        </MotionSection>

        {/* Let's Tango with Intuition - Course */}
        <MotionSection delay={0.05} className="mb-12">
          {errMsg && (
            <div className="mb-5 flex gap-3 border border-red-500/30 bg-red-900/20 p-4 rounded text-sm text-red-200" role="alert" data-testid="text-tango-return-error">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <p>{errMsg}</p>
            </div>
          )}
          <div className="bg-card/30 backdrop-blur border border-border p-8 md:p-12 rounded glow-hover relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-bl-full" />
            <div className="flex items-start justify-between gap-4 mb-2 flex-wrap">
              <h2 className="text-2xl font-serif text-foreground">Let's Tango with Intuition</h2>
              <span className="px-3 py-1 bg-primary/10 text-primary border border-primary/20 text-[10px] uppercase tracking-widest rounded shrink-0">Course · 1:1 Coaching</span>
            </div>
            <p className="text-primary text-xs uppercase tracking-widest mb-4">Learn & Serve · Personalised Coaching</p>
            <p className="text-muted-foreground leading-relaxed mb-6 font-light">
              Learn to access your own intuitive intelligence and read cards beyond the obvious meanings. Learning this art will not only help you reveal your own purpose - it will also equip you to serve others in finding theirs. Taught as personalised 1:1 coaching. Full course details in the attached brochure.
            </p>
            <div className="flex flex-wrap gap-3 mb-2">
              <span className="px-3 py-1 bg-secondary text-xs rounded border border-primary/20 text-primary">Intuitive Mastery</span>
              <span className="px-3 py-1 bg-secondary text-xs rounded border border-primary/20 text-primary">1:1 Coaching</span>
              <span className="px-3 py-1 bg-secondary text-xs rounded border border-primary/20 text-primary">Intuitive Intelligence</span>
            </div>
            <TangoCheckoutForm />
          </div>
        </MotionSection>

        <div className="w-full h-px bg-gradient-to-r from-transparent via-primary/30 to-transparent mb-12" />

        <div className="grid md:grid-cols-12 gap-8">
          
          {/* Main Content */}
          <div className="md:col-span-8 space-y-8">

            {/* Blog Articles */}
            <MotionSection delay={0.1}>
              <div className="border border-border bg-card/40 p-8 rounded glow-hover">
                <div className="flex items-center gap-3 mb-8">
                  <BookOpen className="text-primary" size={24} />
                  <h2 className="text-2xl font-serif">Recent Transmissions</h2>
                </div>
                
                <div className="space-y-8">
                  {blogs.map((post, i) => (
                    <article key={i} className={`pb-8 ${i < blogs.length - 1 ? "border-b border-border/50" : ""}`}>
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-[10px] text-foreground/50 uppercase tracking-widest">{post.category}</span>
                        {post.featured && (
                          <span className="text-[9px] px-2 py-0.5 bg-primary/10 text-primary border border-primary/20 rounded uppercase tracking-widest">Featured</span>
                        )}
                      </div>
                      <Link href={post.href}>
                        <h3 className="text-xl font-serif text-foreground mt-1 mb-3 hover:text-primary transition-colors cursor-pointer leading-snug">
                          {post.title}
                        </h3>
                      </Link>
                      <p className="text-muted-foreground text-base leading-relaxed mb-4">
                        {post.excerpt}
                      </p>
                      <Link href={post.href} className="inline-flex items-center gap-2 text-xs tracking-widest uppercase border-b border-foreground/30 pb-1 hover:border-primary hover:text-primary transition-colors">
                        Read Full Article <ArrowRight size={10} />
                      </Link>
                    </article>
                  ))}
                </div>
              </div>
            </MotionSection>


          </div>

          {/* Resources Sidebar */}
          <MotionSection delay={0.3} className="md:col-span-4 space-y-8">
            <div className="bg-secondary border border-primary/20 p-6 rounded sticky top-28">
              <div className="flex items-center gap-2 mb-6">
                <FileText className="text-primary" size={20} />
                <h3 className="text-lg font-serif">Free Resources</h3>
              </div>
              <ul className="space-y-3">
                <li>
                  <Link href="/journal/eclipse-art-ritual" className="block p-3 border border-border bg-card/50 rounded hover:border-primary/50 transition-colors group">
                    <h4 className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">Lunar Eclipse Art Ritual</h4>
                    <p className="text-xs text-muted-foreground mt-1">Free Ritual · Rituals & Magic</p>
                  </Link>
                </li>
                <li>
                  <Link href="/journal/rising-sign" className="block p-3 border border-border bg-card/50 rounded hover:border-primary/50 transition-colors group">
                    <h4 className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">Unlock Your Rising Sign</h4>
                    <p className="text-xs text-muted-foreground mt-1">Free Article · Astrology</p>
                  </Link>
                </li>
                <li>
                  <Link href="/journal/elemental-magic" className="block p-3 border border-border bg-card/50 rounded hover:border-primary/50 transition-colors group">
                    <h4 className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">Elemental Magic Ritual Guide</h4>
                    <p className="text-xs text-muted-foreground mt-1">Free Guide · Rituals</p>
                  </Link>
                </li>
                <li>
                  <Link href="/journal/tarot-yearbook" className="block p-3 border border-border bg-card/50 rounded hover:border-primary/50 transition-colors group">
                    <h4 className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">Year Book 2026</h4>
                    <p className="text-xs text-muted-foreground mt-1">Free Guidebook · Kosmic Journal</p>
                  </Link>
                </li>
                <li>
                  <Link href="/journal/summer-solstice" className="block p-3 border border-border bg-card/50 rounded hover:border-primary/50 transition-colors group">
                    <h4 className="text-sm font-medium text-foreground group-hover:text-primary transition-colors">Summer Solstice Card Spread</h4>
                    <p className="text-xs text-muted-foreground mt-1">Free Article · Cosmic Events</p>
                  </Link>
                </li>
              </ul>

              <div className="mt-8 pt-8 border-t border-border/50 text-center">
                <h4 className="font-serif text-sm mb-3">Join the Newsletter</h4>
                <p className="text-xs text-muted-foreground mb-4">Receive cosmic updates and poetic musings directly in your inbox.</p>
                <div className="flex flex-col gap-2">
                  <input 
                    type="email" 
                    placeholder="Your email address" 
                    className="w-full bg-background border border-border p-2 rounded text-sm focus:outline-none focus:border-primary"
                  />
                  <button className="w-full bg-primary/10 text-primary border border-primary p-2 rounded text-xs uppercase tracking-widest hover:bg-primary hover:text-primary-foreground transition-colors">
                    Subscribe
                  </button>
                </div>
              </div>
            </div>
          </MotionSection>

        </div>
      </div>
    </div>
  );
}
