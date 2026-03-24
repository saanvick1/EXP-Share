import { useAuth } from "@workspace/replit-auth-web";
import { useGetPortfolio } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LogIn, LogOut, User, Mail, LayoutList, TrendingUp, Wallet } from "lucide-react";
import { Link } from "wouter";
import { formatCurrency } from "@/lib/formatters";

export function Profile() {
  const { user, isLoading, isAuthenticated, login, logout } = useAuth();
  const { data: portfolio, isLoading: portfolioLoading } = useGetPortfolio({
    query: { enabled: isAuthenticated }
  });

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-2xl">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-6 text-center">
        <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-primary to-purple-500 p-1 shadow-2xl shadow-primary/20">
          <div className="w-full h-full rounded-full bg-card flex items-center justify-center">
            <User className="w-10 h-10 text-muted-foreground" />
          </div>
        </div>
        <div>
          <h1 className="text-3xl font-display font-bold text-white mb-2">Sign In to EXP Share</h1>
          <p className="text-muted-foreground max-w-md">
            Sign in to save your portfolio, track your collection, and get personalized AI recommendations.
          </p>
        </div>
        <Button
          size="lg"
          onClick={login}
          className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold shadow-lg shadow-primary/20 px-8"
        >
          <LogIn className="w-5 h-5 mr-2" />
          Sign In
        </Button>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4 w-full max-w-2xl">
          {[
            { icon: LayoutList, title: "Portfolio Tracking", desc: "Track your card collection and P&L in real-time" },
            { icon: TrendingUp, title: "AI Predictions", desc: "Get personalized buy/sell signals for your holdings" },
            { icon: Wallet, title: "Market Insights", desc: "Real-time market data across Pokemon, MTG, sports cards and more" },
          ].map((item, i) => (
            <Card key={i} className="glass-panel text-center p-4 border-white/5">
              <item.icon className="w-8 h-8 text-primary mx-auto mb-2" />
              <h3 className="font-semibold text-white text-sm mb-1">{item.title}</h3>
              <p className="text-xs text-muted-foreground">{item.desc}</p>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const fullName = user?.firstName && user?.lastName
    ? `${user.firstName} ${user.lastName}`
    : user?.firstName || user?.name || "Collector";

  const initials = user?.firstName && user?.lastName
    ? `${user.firstName[0]}${user.lastName[0]}`
    : (user?.firstName || user?.name || "C").slice(0, 2).toUpperCase();

  const items = portfolio?.items ?? [];
  const totalCards = items.reduce((s, i) => s + (i.quantity ?? 0), 0);
  const totalValue = items.reduce((s, i) => s + (i.currentValue ?? 0), 0);
  const unrealizedPnL = items.reduce((s, i) => s + (i.profitLoss ?? 0), 0);

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-3xl font-display font-bold text-white mb-2">My Profile</h1>
        <p className="text-muted-foreground">Your account and portfolio overview.</p>
      </div>

      <Card className="glass-panel border-white/5">
        <CardContent className="pt-6">
          <div className="flex items-center gap-6">
            <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-primary to-purple-500 p-[3px] shadow-xl shadow-primary/20 shrink-0">
              <div className="w-full h-full rounded-full bg-card border border-white/20 flex items-center justify-center overflow-hidden">
                {user?.profileImageUrl ? (
                  <img
                    src={user.profileImageUrl}
                    alt={fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-2xl font-bold font-mono text-white uppercase">
                    {initials}
                  </span>
                )}
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <h2 className="text-2xl font-display font-bold text-white truncate">{fullName}</h2>
              {user?.email && (
                <div className="flex items-center gap-2 text-muted-foreground text-sm mt-1">
                  <Mail className="w-4 h-4 shrink-0" />
                  <span className="truncate">{user.email}</span>
                </div>
              )}
              {user?.id && (
                <div className="text-xs text-muted-foreground/50 font-mono mt-1">
                  ID: {String(user.id).slice(0, 16)}
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="glass-panel border-white/5">
          <CardContent className="pt-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-mono text-muted-foreground uppercase mb-1">Portfolio Cards</p>
                {portfolioLoading ? (
                  <Skeleton className="h-8 w-16" />
                ) : (
                  <p className="text-2xl font-mono font-bold text-white">{totalCards}</p>
                )}
                <p className="text-xs text-muted-foreground mt-1">Total cards held</p>
              </div>
              <LayoutList className="w-5 h-5 text-primary mt-1 shrink-0" />
            </div>
          </CardContent>
        </Card>

        <Card className="glass-panel border-white/5">
          <CardContent className="pt-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-mono text-muted-foreground uppercase mb-1">Portfolio Value</p>
                {portfolioLoading ? (
                  <Skeleton className="h-8 w-24" />
                ) : (
                  <p className="text-2xl font-mono font-bold text-white">
                    {totalValue > 0 ? formatCurrency(totalValue) : "$0.00"}
                  </p>
                )}
                <p className="text-xs text-muted-foreground mt-1">Current market value</p>
              </div>
              <Wallet className="w-5 h-5 text-accent mt-1 shrink-0" />
            </div>
          </CardContent>
        </Card>

        <Card className="glass-panel border-white/5">
          <CardContent className="pt-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-mono text-muted-foreground uppercase mb-1">Unrealized P&L</p>
                {portfolioLoading ? (
                  <Skeleton className="h-8 w-24" />
                ) : (
                  <p className={`text-2xl font-mono font-bold ${unrealizedPnL > 0 ? "text-success" : unrealizedPnL < 0 ? "text-destructive" : "text-white"}`}>
                    {unrealizedPnL === 0 ? "$0.00" : (unrealizedPnL > 0 ? "+" : "") + formatCurrency(unrealizedPnL)}
                  </p>
                )}
                <p className="text-xs text-muted-foreground mt-1">vs. purchase cost</p>
              </div>
              <TrendingUp className="w-5 h-5 text-success mt-1 shrink-0" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="glass-panel border-white/5">
        <CardHeader>
          <CardTitle className="text-lg">Quick Actions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Link href="/portfolio">
            <Button variant="outline" className="w-full justify-start border-white/10 hover:bg-white/5">
              <LayoutList className="w-4 h-4 mr-2 text-primary" />
              View My Portfolio
            </Button>
          </Link>
          <Link href="/cards">
            <Button variant="outline" className="w-full justify-start border-white/10 hover:bg-white/5">
              <TrendingUp className="w-4 h-4 mr-2 text-accent" />
              Browse Card Catalog
            </Button>
          </Link>
          <Button
            variant="outline"
            className="w-full justify-start border-destructive/30 text-destructive hover:bg-destructive/10"
            onClick={logout}
          >
            <LogOut className="w-4 h-4 mr-2" />
            Sign Out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
