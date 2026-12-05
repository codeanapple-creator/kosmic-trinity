import { useEffect, useRef } from "react";
import { Link, useLocation } from "wouter";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import logoPath from "@assets/thekosmictrinitygold_1777355949969.png";
import { useTransparentLogo } from "@/hooks/use-transparent-logo";
import { useOverlay } from "@/contexts/overlay-context";

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About Us" },
  { href: "/dharma", label: "Dharma" },
  { href: "/artha", label: "Artha" },
  { href: "/kaam", label: "Kaam" },
  { href: "/storefront", label: "Storefront" },
  { href: "/journal", label: "Journal" },
  { href: "/abhivyakti", label: "Abhivyakti" },
  { href: "/triveni", label: "Triveni" },
];

const roadMapLink = { href: "/2027-road-map", label: "2027 Road Map" };
const tangoLink = { href: "/tango-with-tarot", label: "Tarot Course" };
const isUnder = (p: string, h: string) => p === h || p.startsWith(h + "/");
const isRoadMap = (p: string) => isUnder(p, roadMapLink.href);
const isTango = (p: string) => isUnder(p, tangoLink.href);

export function Navbar() {
  const [location] = useLocation();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuCloseRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { activeOverlay, toggleOverlay, closeOverlay } = useOverlay();
  const mobileMenuOpen = activeOverlay === "nav";
  const transparentLogo = useTransparentLogo(logoPath);

  // Passive scroll listener — { passive: true } lets Android scroll freely
  useEffect(() => {
    let isScrolled = false;
    const header = document.getElementById("kt-header");
    const handleScroll = () => {
      const scrolled = window.scrollY > 20;
      if (scrolled !== isScrolled) {
        isScrolled = scrolled;
        if (header) {
          header.dataset.scrolled = String(scrolled);
        }
      }
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Close nav overlay on route change
  useEffect(() => {
    closeOverlay();
  }, [location]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const trigger = menuButtonRef.current;
    menuCloseRef.current?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeOverlay();
      }
      if (event.key === "Tab") {
        const controls = menuRef.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
        if (!controls?.length) return;
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
      trigger?.focus();
    };
  }, [mobileMenuOpen, closeOverlay]);

  // Lock body scroll on Android when menu is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = "hidden";
      document.body.style.touchAction = "none";
    } else {
      document.body.style.overflow = "";
      document.body.style.touchAction = "";
    }
    return () => {
      document.body.style.overflow = "";
      document.body.style.touchAction = "";
    };
  }, [mobileMenuOpen]);

  return (
    <>
      {/*
        id="kt-header" lets the scroll handler toggle data-scrolled without
        triggering a React re-render — avoiding an isScrolled state that
        would re-render the header (and the overlay) on every scroll event,
        which caused stutter on Android. CSS targets [data-scrolled="true"].
      */}
      <header
        id="kt-header"
        data-scrolled="false"
        className="kt-header fixed top-0 w-full z-50 transition-all duration-300 border-b border-transparent"
      >
        <div className="container mx-auto px-4 h-24 flex items-center justify-between">
          <Link href="/" className="flex flex-col items-center z-50" data-testid="link-home-logo">
            <img
              src={transparentLogo}
              alt="Kosmic Trinity Logo"
              className="h-[100px] md:h-[200px] w-auto object-contain"
            />
            <span className="text-[10px] uppercase tracking-[0.25em] text-primary/80 font-serif -mt-[35px] md:-mt-[70px]">
              Kosmic Trinity
            </span>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden xl:flex items-center gap-3 2xl:gap-5">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                data-testid={`link-nav-${link.label.toLowerCase().replace(/\s+/g, "-")}`}
                className={cn(
                  "text-[11px] 2xl:text-[13px] uppercase tracking-wider font-medium whitespace-nowrap transition-colors hover:text-primary relative group py-2",
                  location === link.href ? "text-primary" : "text-foreground/80"
                )}
              >
                {link.label}
                {location === link.href && (
                  <span className="absolute bottom-0 left-0 w-full h-[1px] bg-primary shadow-[0_0_8px_rgba(201,168,76,0.6)]" />
                )}
              </Link>
            ))}
            <Link
              href={roadMapLink.href}
              data-testid="link-nav-2027-road-map"
              className={cn(
                "ml-1 whitespace-nowrap text-[11px] 2xl:text-[13px] uppercase tracking-wider font-medium px-3 py-1.5 border rounded-full transition-all duration-300 hover:bg-primary hover:text-primary-foreground",
                isRoadMap(location) ? "bg-primary text-primary-foreground border-primary" : "border-primary/70 text-primary"
              )}
            >
              {roadMapLink.label}
            </Link>
            <Link
              href={tangoLink.href}
              data-testid="link-nav-tango-with-tarot"
              className={cn(
                "whitespace-nowrap text-[11px] 2xl:text-[13px] uppercase tracking-wider font-medium px-3 py-1.5 border rounded-full transition-all duration-300 hover:bg-accent hover:text-accent-foreground hover:border-accent",
                isTango(location) ? "bg-accent text-accent-foreground border-accent" : "border-accent/70 text-accent"
              )}
            >
              {tangoLink.label}
            </Link>
          </nav>

          {/* The opener stays in the header; closing lives inside the overlay
              because children cannot escape the header's stacking context. */}
          <button
            ref={menuButtonRef}
            className="xl:hidden p-2 text-foreground relative z-[70]"
            style={{ touchAction: "manipulation" }}
            onClick={() => toggleOverlay("nav")}
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
            aria-hidden={mobileMenuOpen}
            tabIndex={mobileMenuOpen ? -1 : 0}
            data-testid="button-mobile-menu"
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </header>

      {/*
        Mobile Nav Overlay — rendered as a Fragment sibling of <header>,
        NOT inside it, giving it its own page-level stacking context.
        z-[60]: above the entire header, including its opener.
        No backdrop-blur: GPU-intensive on Android, can prevent paint-complete.
        pointer-events-none + invisible when closed: cleanly suppresses all
        touch events so underlying content receives taps normally.
      */}
      <div
        id="mobile-navigation"
        ref={menuRef}
        className={cn(
          "fixed inset-0 bg-background z-[60] flex flex-col items-center justify-center",
          "transition-opacity duration-300 xl:hidden",
          mobileMenuOpen
            ? "opacity-100 pointer-events-auto visible"
            : "opacity-0 pointer-events-none invisible"
        )}
        aria-hidden={!mobileMenuOpen}
        aria-modal={mobileMenuOpen || undefined}
        role="dialog"
        aria-label="Navigation menu"
      >
        <button
          ref={menuCloseRef}
          type="button"
          onClick={closeOverlay}
          aria-label="Close navigation menu"
          data-testid="button-close-mobile-menu"
          className="absolute top-9 right-4 p-2 text-foreground focus-visible:outline focus-visible:outline-primary"
          style={{ touchAction: "manipulation" }}
        >
          <X size={24} />
        </button>
        <nav className="flex flex-col items-center gap-4 sm:gap-5 text-center max-h-[80dvh] overflow-y-auto px-6 py-4">
          <Link
            href={roadMapLink.href}
            onClick={closeOverlay}
            data-testid="link-mobile-2027-road-map"
            style={{ touchAction: "manipulation" }}
            className={cn(
              "mb-2 px-5 py-2 border rounded-full text-sm uppercase tracking-[0.2em] font-serif transition-colors",
              isRoadMap(location) ? "bg-primary text-primary-foreground border-primary" : "border-primary text-primary"
            )}
          >
            {roadMapLink.label}
          </Link>
          <Link
            href={tangoLink.href}
            onClick={closeOverlay}
            data-testid="link-mobile-tango-with-tarot"
            style={{ touchAction: "manipulation" }}
            className={cn(
              "-mt-2 mb-2 px-5 py-2 border rounded-full text-sm uppercase tracking-[0.2em] font-serif transition-colors",
              isTango(location) ? "bg-accent text-accent-foreground border-accent" : "border-accent text-accent"
            )}
          >
            Tango with Tarot
          </Link>
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={closeOverlay}
              style={{ touchAction: "manipulation" }}
              className={cn(
                "text-lg sm:text-xl font-serif tracking-widest transition-colors",
                location === link.href
                  ? "gold-gradient-text"
                  : "text-foreground hover:text-primary"
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="absolute bottom-10 left-0 w-full flex justify-center">
          <div className="w-12 h-12 rounded-full border border-primary/30 flex items-center justify-center">
            <div className="w-1 h-1 bg-primary rounded-full animate-pulse-glow" />
          </div>
        </div>
      </div>
    </>
  );
}
