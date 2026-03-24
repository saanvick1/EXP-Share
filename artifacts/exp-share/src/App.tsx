import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppLayout } from "./components/layout/app-layout";

// Pages
import { Dashboard } from "./pages/dashboard";
import { Market } from "./pages/market";
import { Cards } from "./pages/cards";
import { CardDetail } from "./pages/card-detail";
import { Portfolio } from "./pages/portfolio";
import { Scanner } from "./pages/scanner";
import { Vendor } from "./pages/vendor";
import { Profile } from "./pages/profile";
import NotFound from "./pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  return (
    <Switch>
      <Route path="/" component={Dashboard} />
      <Route path="/market" component={Market} />
      <Route path="/cards" component={Cards} />
      <Route path="/cards/:id" component={CardDetail} />
      <Route path="/portfolio" component={Portfolio} />
      <Route path="/scanner" component={Scanner} />
      <Route path="/vendor" component={Vendor} />
      <Route path="/profile" component={Profile} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AppLayout>
            <Router />
          </AppLayout>
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
