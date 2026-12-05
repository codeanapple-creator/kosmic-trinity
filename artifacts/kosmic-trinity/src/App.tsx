import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEffect } from "react";
import NotFound from "@/pages/not-found";
import { OverlayProvider } from "@/contexts/overlay-context";

import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { GaneshaChat } from "@/components/ui/ganesha-chat";

import Navratri from "@/pages/navratri/index";
import NavratriSuccess from "@/pages/navratri/success";
import { NavratriPromotion } from "@/components/navratri/navratri-popup";

import RoadMap from "@/pages/road-map/index";
import RoadMapSuccess from "@/pages/road-map/success";
import TangoWithTarot from "@/pages/tango-with-tarot/index";
import TangoSuccess from "@/pages/tango-with-tarot/success";

import Home from "@/pages/home";
import About from "@/pages/about";
import Dharma from "@/pages/dharma";
import Artha from "@/pages/artha";
import Kaam from "@/pages/kaam";
import Storefront from "@/pages/storefront";
import Journal from "@/pages/journal";
import Abhivyakti from "@/pages/abhivyakti";
import Triveni from "@/pages/triveni";
import Disclaimer from "@/pages/disclaimer";
import Terms from "@/pages/terms";
import Booking from "@/pages/booking";
import BookingSuccess from "@/pages/booking-success";
import ThankYou from "@/pages/thank-you";
import BookingConfirmed from "@/pages/booking-confirmed";
import AdminBookings from "@/pages/admin/bookings";
import RisingSign from "@/pages/blog/rising-sign";
import ElementalMagic from "@/pages/blog/elemental-magic";
import SummerSolstice from "@/pages/blog/summer-solstice";
import TarotYearbook from "@/pages/blog/tarot-yearbook";
import EclipseArtRitual from "@/pages/blog/eclipse-art-ritual";

const queryClient = new QueryClient();

function ScrollToTop() {
  const [location] = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [location]);
  return null;
}

function Router() {
  const [location] = useLocation();
  return (
    <div className="flex flex-col min-h-[100dvh]">
      <ScrollToTop />
      <Navbar />
      <main className="flex-grow">
        <Switch>
          <Route path="/" component={Home} />
          <Route path="/about" component={About} />
          <Route path="/dharma" component={Dharma} />
          <Route path="/artha" component={Artha} />
          <Route path="/kaam" component={Kaam} />
          <Route path="/storefront" component={Storefront} />
          <Route path="/journal" component={Journal} />
          <Route path="/abhivyakti" component={Abhivyakti} />
          <Route path="/triveni" component={Triveni} />
          <Route path="/disclaimer" component={Disclaimer} />
          <Route path="/terms" component={Terms} />
          <Route path="/booking" component={Booking} />
          <Route path="/booking/success" component={BookingSuccess} />
          <Route path="/thank-you" component={ThankYou} />
          <Route path="/booking-confirmed" component={BookingConfirmed} />
          <Route path="/navratri" component={Navratri} />
          <Route path="/navratri/success" component={NavratriSuccess} />
          <Route path="/2027-road-map" component={RoadMap} />
          <Route path="/2027-road-map/success" component={RoadMapSuccess} />
          <Route path="/tango-with-tarot" component={TangoWithTarot} />
          <Route path="/tango-with-tarot/success" component={TangoSuccess} />
          <Route path="/admin/bookings" component={AdminBookings} />
          <Route path="/journal/rising-sign" component={RisingSign} />
          <Route path="/journal/elemental-magic" component={ElementalMagic} />
          <Route path="/journal/summer-solstice" component={SummerSolstice} />
          <Route path="/journal/tarot-yearbook" component={TarotYearbook} />
          <Route path="/journal/eclipse-art-ritual" component={EclipseArtRitual} />
          <Route component={NotFound} />
        </Switch>
      </main>
      <Footer />
      {!location.startsWith("/navratri") && !location.startsWith("/2027-road-map") && !location.startsWith("/tango-with-tarot") && <GaneshaChat />}
      <NavratriPromotion />
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <OverlayProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />
        </OverlayProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
