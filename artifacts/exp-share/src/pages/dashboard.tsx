import { useGetMarketSummary, useGetMarketMovers } from "@workspace/api-client-react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, formatNumber } from "@/lib/formatters";
import { TrendBadge } from "@/components/ui-custom/trend-badge";
import { RecommendationBadge } from "@/components/ui-custom/recommendation-badge";
import { Link } from "wouter";
import { ArrowRight, BarChart2, Activity, Layers, Coins, TrendingUp, TrendingDown, Radio, RefreshCw, Zap } from "lucide-react";
import { CardImage } from "@/components/ui-custom/card-image";
import { motion } from "framer-motion";
import { useState, useEffect } from "react";

interface CatalogStats {
  total: number;
  breakdown: { pokemon: number; mtg: number; ygo: number; sports: number };
  lastSyncTime: string | null;
  nextSyncTime: string | null;
  generatedAt: string;
}

function useCatalogStats() {
  return useQuery<CatalogStats>({
    queryKey: ["catalog-stats"],
    queryFn: async () => {
      const res = await fetch("/api/admin/catalog/stats");
      if (!res.ok) throw new Error("Failed to fetch catalog stats");
      return res.json();
    },
    refetchInterval: 30_000,
    staleTime: 25_000,
  });
}

function SyncBadge({ lastSyncTime, nextSyncTime }: { lastSyncTime?: string | null; nextSyncTime?: string | null }) {
  const [label, setLabel] = useState("");
  useEffect(() => {
    const update = () => {
      if (!nextSyncTime) { setLabel(""); return; }
      const ms = new Date(nextSyncTime).getTime() - Date.now();
      if (ms <= 0) { setLabel("syncing now…"); return; }
      const h = Math.floor(ms / 3600000);
      const m = Math.floor((ms % 3600000) / 60000);
      setLabel(`Next sync in ${h}h ${m}m`);
    };
    update();
    const t = setInterval(update, 60_000);
    return () => clearInterval(t);
  }, [nextSyncTime]);

  return (
    <span className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
      <RefreshCw className="w-3 h-3 text-primary" />
      {label || "Auto-syncing daily"}
    </span>
  );
}

function LiveClock({ generatedAt }: { generatedAt?: string }) {
  const [secondsAgo, setSecondsAgo] = useState(0);

  useEffect(() => {
    if (!generatedAt) return;
    const updateAge = () => {
      setSecondsAgo(Math.floor((Date.now() - new Date(generatedAt).getTime()) / 1000));
    };
    updateAge();
    const t = setInterval(updateAge, 1000);
    return () => clearInterval(t);
  }, [generatedAt]);

  const label = secondsAgo < 5 ? "just now" : secondsAgo < 60 ? `${secondsAgo}s ago` : `${Math.floor(secondsAgo / 60)}m ago`;

  return (
    <span className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
      <Radio className="w-3 h-3 text-success animate-pulse" />
      LIVE · updated {label}
    </span>
  );
}

export function Dashboard() {
  const { data: summary, isLoading: loadingSummary } = useGetMarketSummary({
    query: { refetchInterval: 60_000, staleTime: 55_000 }
  });
  const { data: movers, isLoading: loadingMovers } = useGetMarketMovers(
    { limit: 4 },
    { query: { refetchInterval: 60_000, staleTime: 55_000 } }
  );
  const { data: catalog, isLoading: loadingCatalog } = useCatalogStats();

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-white mb-2">Market Intelligence</h1>
          <p className="text-muted-foreground">Real-time collectibles data and AI analysis.</p>
        </div>
        <div className="pt-2">
          <LiveClock generatedAt={summary?.generatedAt} />
        </div>
      </div>

      {/* Hero Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="glass-panel relative overflow-hidden group">
          <div className="absolute right-0 top-0 w-24 h-24 bg-primary/10 rounded-bl-full -z-10 transition-transform group-hover:scale-110" />
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2 font-mono text-xs uppercase text-muted-foreground tracking-wider">
              <Layers className="w-4 h-4 text-primary" /> Tracked Assets
            </CardDescription>
            <CardTitle className="text-4xl font-mono mt-1">
              {loadingSummary ? <Skeleton className="h-10 w-24" /> : formatNumber(summary?.totalCards || 0)}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="glass-panel relative overflow-hidden group">
          <div className="absolute right-0 top-0 w-24 h-24 bg-accent/10 rounded-bl-full -z-10 transition-transform group-hover:scale-110" />
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2 font-mono text-xs uppercase text-muted-foreground tracking-wider">
              <Activity className="w-4 h-4 text-accent" /> Market 7D Trend
            </CardDescription>
            <CardTitle className="text-4xl font-mono mt-1 flex items-center gap-3">
              {loadingSummary ? (
                <Skeleton className="h-10 w-32" />
              ) : (
                <TrendBadge value={summary?.avgPriceChange7d || 0} size="lg" className="border-none bg-transparent px-0" />
              )}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="glass-panel relative overflow-hidden group">
          <div className="absolute right-0 top-0 w-24 h-24 bg-success/10 rounded-bl-full -z-10 transition-transform group-hover:scale-110" />
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2 font-mono text-xs uppercase text-muted-foreground tracking-wider">
              <BarChart2 className="w-4 h-4 text-success" /> Sentiment
            </CardDescription>
            <CardTitle className={`text-3xl font-display uppercase tracking-widest mt-1 ${
              summary?.marketSentiment === "bullish" ? "text-success" :
              summary?.marketSentiment === "bearish" ? "text-destructive" :
              "text-yellow-400"
            }`}>
              {loadingSummary ? <Skeleton className="h-10 w-32" /> : summary?.marketSentiment}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="glass-panel relative overflow-hidden group bg-gradient-to-br from-card to-primary/5">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2 font-mono text-xs uppercase text-primary tracking-wider">
              <Coins className="w-4 h-4" /> Top Gainer (7D)
            </CardDescription>
            {loadingSummary ? (
              <Skeleton className="h-14 w-full mt-2" />
            ) : summary?.topGainer ? (
              <div className="mt-2">
                <Link href={`/cards/${summary.topGainer.id}`} className="hover:underline font-semibold block truncate">
                  {summary.topGainer.name}
                </Link>
                <div className="flex items-center justify-between mt-1">
                  <span className="font-mono text-sm">{formatCurrency(summary.topGainer.currentPrice)}</span>
                  <TrendBadge value={summary.topGainer.priceChange7d} size="sm" />
                </div>
              </div>
            ) : (
              <span className="text-sm text-muted-foreground mt-2 block">No data</span>
            )}
          </CardHeader>
        </Card>
      </div>

      {/* Catalog Breakdown */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
        <Card className="glass-panel border-white/5">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <Zap className="w-4 h-4 text-primary" /> Catalog Sources
                </CardTitle>
                <CardDescription className="text-xs mt-0.5">Real-time counts across all tracked card types</CardDescription>
              </div>
              <SyncBadge lastSyncTime={catalog?.lastSyncTime} nextSyncTime={catalog?.nextSyncTime} />
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: "Pokémon TCG", key: "pokemon" as const, color: "text-yellow-400", bg: "bg-yellow-400/10", emoji: "🔴" },
                { label: "Magic: The Gathering", key: "mtg" as const, color: "text-blue-400", bg: "bg-blue-400/10", emoji: "🔵" },
                { label: "Yu-Gi-Oh!", key: "ygo" as const, color: "text-purple-400", bg: "bg-purple-400/10", emoji: "🟣" },
                { label: "Sports Cards", key: "sports" as const, color: "text-green-400", bg: "bg-green-400/10", emoji: "🟢" },
              ].map(({ label, key, color, bg, emoji }) => (
                <div key={key} className={`rounded-lg p-3 ${bg} border border-white/5`}>
                  <p className="text-xs text-muted-foreground mb-1">{emoji} {label}</p>
                  {loadingCatalog ? (
                    <Skeleton className="h-7 w-20" />
                  ) : (
                    <p className={`text-xl font-mono font-bold ${color}`}>
                      {formatNumber(catalog?.breakdown[key] ?? 0)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Market Movers Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Rising */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Card className="glass-panel h-full border-t-2 border-t-success">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-xl flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-success" /> Top Surges
                </CardTitle>
                <CardDescription>Cards with strongest upward momentum</CardDescription>
              </div>
              <Link href="/market" className="text-sm text-primary hover:underline flex items-center gap-1">
                View All <ArrowRight className="w-4 h-4" />
              </Link>
            </CardHeader>
            <CardContent>
              {loadingMovers ? (
                <div className="space-y-4">
                  {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
                </div>
              ) : (
                <div className="space-y-3">
                  {movers?.rising.map((item, idx) => (
                    <Link key={idx} href={`/cards/${item.card.id}`}>
                      <div className="flex items-center justify-between p-3 rounded-lg bg-white/5 hover:bg-white/10 transition-colors cursor-pointer border border-white/5">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-14 rounded overflow-hidden shrink-0">
                            <CardImage imageUrl={item.card.imageUrl} name={item.card.name} set={item.card.set} type={item.card.type ?? ""} />
                          </div>
                          <div>
                            <p className="font-semibold text-sm truncate max-w-[180px]">{item.card.name}</p>
                            <p className="text-xs text-muted-foreground">{item.card.set} • {item.card.rarity}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-mono font-medium">{formatCurrency(item.card.currentPrice)}</p>
                          <TrendBadge value={item.changePercent} size="sm" className="mt-1 bg-transparent border-none px-0" />
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {/* Falling */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
          <Card className="glass-panel h-full border-t-2 border-t-destructive">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-xl flex items-center gap-2">
                  <TrendingDown className="w-5 h-5 text-destructive" /> Top Drops
                </CardTitle>
                <CardDescription>Cards with strongest downward momentum</CardDescription>
              </div>
              <Link href="/market" className="text-sm text-destructive hover:underline flex items-center gap-1">
                View All <ArrowRight className="w-4 h-4" />
              </Link>
            </CardHeader>
            <CardContent>
              {loadingMovers ? (
                <div className="space-y-4">
                  {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}
                </div>
              ) : (
                <div className="space-y-3">
                  {movers?.falling.map((item, idx) => (
                    <Link key={idx} href={`/cards/${item.card.id}`}>
                      <div className="flex items-center justify-between p-3 rounded-lg bg-white/5 hover:bg-white/10 transition-colors cursor-pointer border border-white/5">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-14 rounded overflow-hidden shrink-0">
                            <CardImage imageUrl={item.card.imageUrl} name={item.card.name} set={item.card.set} type={item.card.type ?? ""} />
                          </div>
                          <div>
                            <p className="font-semibold text-sm truncate max-w-[180px]">{item.card.name}</p>
                            <p className="text-xs text-muted-foreground">{item.card.set} • {item.card.rarity}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-mono font-medium">{formatCurrency(item.card.currentPrice)}</p>
                          <TrendBadge value={item.changePercent} size="sm" className="mt-1 bg-transparent border-none px-0" />
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
