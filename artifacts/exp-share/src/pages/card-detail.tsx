import { useState } from "react";
import { useRoute } from "wouter";
import { useGetCard } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatPercent } from "@/lib/formatters";
import { TrendBadge } from "@/components/ui-custom/trend-badge";
import { RecommendationBadge } from "@/components/ui-custom/recommendation-badge";
import { ExternalLink, LineChart as ChartIcon, ShoppingCart, Cpu, Target, ShieldAlert, Zap, Search } from "lucide-react";
import { CardImage } from "@/components/ui-custom/card-image";
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
  ReferenceLine,
} from "recharts";
import { format, parseISO } from "date-fns";
import { useQuery } from "@tanstack/react-query";

type Range = "7d" | "30d" | "90d" | "1y" | "5y" | "all";
type Gran = "hourly" | "daily";

const RANGES: { label: string; value: Range; gran: Gran }[] = [
  { label: "7D", value: "7d", gran: "hourly" },
  { label: "30D", value: "30d", gran: "daily" },
  { label: "90D", value: "90d", gran: "daily" },
  { label: "1Y", value: "1y", gran: "daily" },
  { label: "5Y", value: "5y", gran: "daily" },
  { label: "ALL", value: "all", gran: "daily" },
];

function useCardHistory(cardId: number, range: Range, gran: Gran) {
  return useQuery({
    queryKey: ["/api/prices", cardId, range, gran],
    queryFn: async () => {
      const res = await fetch(`/api/prices/${cardId}/history?range=${range}&granularity=${gran}`);
      if (!res.ok) throw new Error("Failed to fetch history");
      return res.json();
    },
    enabled: !!cardId,
    staleTime: range === "7d" ? 60 * 60 * 1000 : 10 * 60 * 1000,
  });
}

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  let formatted: string;
  try {
    if (label?.length > 10) {
      formatted = format(new Date(label), "MMM d, HH:mm");
    } else {
      formatted = format(parseISO(label), "MMM d, yyyy");
    }
  } catch { formatted = label; }

  return (
    <div className="bg-card border border-border p-3 rounded-lg shadow-xl">
      <p className="text-muted-foreground text-xs mb-2 font-mono">{formatted}</p>
      {payload.map((p: any, i: number) => (
        <div key={i} className="flex items-center justify-between gap-4 font-mono text-sm mb-1">
          <span style={{ color: p.color }}>{p.name}:</span>
          <span className="font-bold text-white">{formatCurrency(p.value)}</span>
        </div>
      ))}
    </div>
  );
}

function formatXAxis(val: string, gran: Gran): string {
  try {
    if (gran === "hourly") return format(new Date(val), "ha");
    return format(parseISO(val), "MMM d");
  } catch { return val; }
}

function addBollingerBands(history: any[], window = 20): any[] {
  if (!history?.length) return [];
  return history.map((point, i, arr) => {
    const slice = arr.slice(Math.max(0, i - window + 1), i + 1).map(p => parseFloat(p.soldPrice));
    const mean = slice.reduce((s, v) => s + v, 0) / slice.length;
    const std = Math.sqrt(slice.reduce((s, v) => s + (v - mean) ** 2, 0) / slice.length);
    return {
      ...point,
      upperBand: parseFloat((mean + 1.8 * std).toFixed(2)),
      lowerBand: parseFloat(Math.max(mean - 1.8 * std, 0.01).toFixed(2)),
      band: [
        parseFloat(Math.max(mean - 1.8 * std, 0.01).toFixed(2)),
        parseFloat((mean + 1.8 * std).toFixed(2)),
      ],
    };
  });
}

export function CardDetail() {
  const [, params] = useRoute("/cards/:id");
  const cardId = Number(params?.id);
  const [range, setRange] = useState<Range>("90d");

  const gran: Gran = range === "7d" ? "hourly" : "daily";
  const { data: detail, isLoading: detailLoading } = useGetCard(cardId);
  const { data: historyData, isLoading: historyLoading } = useCardHistory(cardId, range, gran);

  if (detailLoading) return <div className="space-y-6"><Skeleton className="h-48 w-full" /><Skeleton className="h-96 w-full" /></div>;
  if (!detail) return <div className="text-center py-20 text-muted-foreground">Card not found</div>;

  const { card, analysis, ebayListings } = detail;

  const getRiskColor = (level: string) => {
    if (level === "high") return "text-destructive border-destructive/30 bg-destructive/10";
    if (level === "medium") return "text-warning border-warning/30 bg-warning/10";
    return "text-success border-success/30 bg-success/10";
  };

  const signals: string[] = (analysis as any)?.signals ?? [];
  const targetPrice: number | undefined = (analysis as any)?.targetPrice;
  const stopLoss: number | undefined = (analysis as any)?.stopLoss;
  const confidenceScore: number | undefined = (analysis as any)?.confidenceScore;

  const isSportsCard = (() => {
    const s = card.set.toLowerCase();
    return s.includes("topps") || s.includes("panini") || s.includes("bowman") || s.includes("prizm") ||
      s.includes("donruss") || s.includes("upper deck") || s.includes("mosaic") || s.includes("fleer") ||
      s.includes("score") || s.includes("leaf") || s.includes("pinnacle");
  })();

  const gameLabel = (() => {
    const s = card.set.toLowerCase();
    const t = (card.type || "").toLowerCase();
    if (isSportsCard) return "sports card";
    if (t.includes("creature") || t.includes("instant") || t.includes("sorcery") || t.includes("planeswalker") || t.includes("enchantment") || t.includes("land")) return "MTG card";
    if (t.includes("monster") || t.includes("trap") || t.includes("spell card") || t.includes("fusion") || t.includes("synchro") || s.includes("yu-gi-oh")) return "YuGiOh card";
    return "Pokemon card";
  })();

  const buildEbayUrl = () => {
    if (isSportsCard) {
      const nameWithVariant = card.name.replace(/\((.+)\)/, "$1").replace(/\s+/g, " ").trim();
      const terms = `${nameWithVariant} ${card.set} ${card.type ?? ""}`.trim();
      return `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(terms)}&_sop=12&LH_BIN=1`;
    }
    return `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(card.name + " " + card.set + " " + gameLabel)}&_sop=12`;
  };

  const ebaySearchUrl = buildEbayUrl();
  const ebaySearchTerms = isSportsCard
    ? card.name.replace(/\((.+)\)/, "$1").replace(/\s+/g, " ").trim() + " " + card.set
    : null;

  const releaseDate = historyData?.releaseDate ?? card.releaseDate;
  const dataPoints = historyData?.metrics?.dataPoints ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 bg-card border border-white/5 rounded-2xl p-6 md:p-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl -z-10" />
        <div className="flex gap-6 z-10">
          <div className="w-32 h-44 rounded-xl border border-white/10 shrink-0 overflow-hidden shadow-2xl">
            <CardImage imageUrl={card.imageUrl} name={card.name} set={card.set} type={card.type ?? ""} />
          </div>
          <div>
            <div className="flex items-center gap-3 mb-2 flex-wrap">
              <Badge variant="outline" className="font-mono text-xs border-primary/30 text-primary bg-primary/10">{card.set}</Badge>
              <span className="text-sm font-mono text-muted-foreground">{card.setCode} • #{card.number}</span>
              {releaseDate && (
                <span className="text-xs font-mono text-muted-foreground/60">Released {releaseDate.slice(0, 4)}</span>
              )}
            </div>
            <h1 className="text-3xl md:text-4xl font-display font-bold text-white mb-2">{card.name}</h1>
            <p className="text-muted-foreground mb-4">{card.rarity} • {card.type}</p>

            <div className="flex items-center gap-4 flex-wrap">
              <div>
                <p className="text-xs text-muted-foreground font-mono uppercase mb-1">Market Price</p>
                <div className="flex items-end gap-3">
                  <span className="text-3xl font-mono font-bold text-white">{formatCurrency(card.currentPrice)}</span>
                  <TrendBadge value={card.priceChange7d} size="lg" className="mb-1" />
                </div>
              </div>
              {targetPrice && (
                <div className="pl-4 border-l border-white/10">
                  <p className="text-xs text-muted-foreground font-mono uppercase mb-1">AI Target</p>
                  <span className="text-xl font-mono font-bold text-primary">{formatCurrency(targetPrice)}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end gap-4 z-10 shrink-0">
          <div className="text-right">
            <p className="text-xs font-mono text-muted-foreground uppercase mb-2">AI Signal</p>
            <RecommendationBadge rec={card.recommendation} className="text-xl px-6 py-2" />
          </div>
          {confidenceScore !== undefined && (
            <div className="text-right">
              <p className="text-xs font-mono text-muted-foreground uppercase mb-1">Confidence</p>
              <div className="flex items-center gap-2 justify-end">
                <div className="w-24 h-2 rounded-full bg-black/60 overflow-hidden">
                  <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${confidenceScore}%` }} />
                </div>
                <span className="text-sm font-mono font-bold text-white">{confidenceScore}%</span>
              </div>
            </div>
          )}
          {isSportsCard ? (
            <a href={ebaySearchUrl} target="_blank" rel="noopener noreferrer" className="w-full block group">
              <div className="w-full rounded-lg border border-primary/40 bg-primary/10 hover:bg-primary/20 transition-all p-3">
                <div className="flex items-center gap-2 mb-1">
                  <Search className="w-4 h-4 text-primary shrink-0" />
                  <span className="text-sm font-bold text-primary">Search on eBay</span>
                  <ExternalLink className="w-3 h-3 text-primary/60 ml-auto group-hover:text-primary transition-colors" />
                </div>
                <p className="text-[10px] font-mono text-muted-foreground leading-tight truncate">
                  {ebaySearchTerms}
                </p>
              </div>
            </a>
          ) : (
            <a href={ebaySearchUrl} target="_blank" rel="noopener noreferrer" className="w-full">
              <Button className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold shadow-lg shadow-primary/20">
                <ShoppingCart className="w-4 h-4 mr-2" /> Buy on eBay
              </Button>
            </a>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Chart */}
        <Card className="glass-panel lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between pb-2 border-b border-white/5">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <ChartIcon className="w-5 h-5 text-accent" />
                {range === "7d" ? "7-Day Hourly" : range === "all" ? "Full History" : `${range.toUpperCase()} Price`} Chart
              </CardTitle>
              {releaseDate && range === "all" && (
                <p className="text-xs text-muted-foreground mt-1 font-mono">
                  {dataPoints} data points • Since {releaseDate}
                </p>
              )}
            </div>
            <div className="flex gap-1 flex-wrap justify-end">
              {RANGES.map((r) => (
                <button
                  key={r.value}
                  onClick={() => setRange(r.value)}
                  className={`px-2.5 py-1 rounded text-xs font-mono font-medium transition-colors ${
                    range === r.value
                      ? "bg-primary text-primary-foreground"
                      : "bg-black/40 text-muted-foreground hover:text-white border border-white/10"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            {historyLoading ? (
              <Skeleton className="h-[380px] w-full" />
            ) : (
              <div className="h-[380px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={addBollingerBands(historyData?.history ?? [], range === "7d" ? 12 : 20)}
                    margin={{ top: 5, right: 5, bottom: 5, left: 0 }}
                  >
                    <defs>
                      <linearGradient id="priceGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.15} />
                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="bandGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--accent))" stopOpacity={0.07} />
                        <stop offset="95%" stopColor="hsl(var(--accent))" stopOpacity={0.03} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                    <XAxis
                      dataKey="date"
                      stroke="#71717a"
                      fontSize={11}
                      tickFormatter={(val) => formatXAxis(val, gran)}
                      minTickGap={range === "all" ? 60 : range === "5y" ? 40 : 30}
                    />
                    <YAxis
                      stroke="#71717a"
                      fontSize={11}
                      tickFormatter={(val) => `$${val}`}
                      domain={["auto", "auto"]}
                    />
                    <RechartsTooltip content={<CustomTooltip />} />
                    <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }} />
                    {targetPrice && (
                      <ReferenceLine y={targetPrice} stroke="hsl(var(--primary))" strokeDasharray="4 4" opacity={0.7} label={{ value: "Target", fill: "hsl(var(--primary))", fontSize: 10 }} />
                    )}
                    {stopLoss && (
                      <ReferenceLine y={stopLoss} stroke="hsl(var(--destructive))" strokeDasharray="4 4" opacity={0.5} label={{ value: "Stop", fill: "hsl(var(--destructive))", fontSize: 10 }} />
                    )}
                    <Area
                      type="monotone"
                      dataKey="upperBand"
                      name="Upper Band"
                      stroke="hsl(var(--accent))"
                      strokeWidth={1}
                      strokeOpacity={0.4}
                      strokeDasharray="3 3"
                      fill="url(#bandGradient)"
                      dot={false}
                      legendType="none"
                    />
                    <Area
                      type="monotone"
                      dataKey="lowerBand"
                      name="Lower Band"
                      stroke="hsl(var(--accent))"
                      strokeWidth={1}
                      strokeOpacity={0.4}
                      strokeDasharray="3 3"
                      fill="white"
                      fillOpacity={0}
                      dot={false}
                      legendType="none"
                    />
                    <Area
                      type="monotone"
                      dataKey="soldPrice"
                      name="Sold Price"
                      stroke="hsl(var(--primary))"
                      strokeWidth={range === "all" || range === "5y" ? 1.5 : 2.5}
                      fill="url(#priceGradient)"
                      dot={false}
                      activeDot={{ r: 4, fill: "hsl(var(--primary))", stroke: "#000", strokeWidth: 2 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="movingAverage"
                      name="MA(20)"
                      stroke="hsl(var(--accent))"
                      strokeWidth={range === "all" || range === "5y" ? 1 : 1.5}
                      strokeDasharray="5 5"
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        {/* AI Analysis Sidebar */}
        <div className="space-y-4">
          <Card className="glass-panel bg-gradient-to-b from-card to-black/60">
            <CardHeader className="pb-2 border-b border-white/5">
              <CardTitle className="text-lg flex items-center gap-2">
                <Cpu className="w-5 h-5 text-primary" /> AI Intelligence
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <p className="text-sm text-white/90 leading-relaxed">{analysis.summary}</p>

              <div className="space-y-2">
                <div className="flex justify-between items-center p-3 rounded-lg bg-black/40 border border-white/5">
                  <span className="text-xs font-mono text-muted-foreground uppercase">Risk Level</span>
                  <Badge variant="outline" className={`font-mono uppercase text-xs ${getRiskColor(analysis.riskLevel)}`}>
                    {analysis.riskLevel}
                  </Badge>
                </div>
                <div className="flex justify-between items-center p-3 rounded-lg bg-black/40 border border-white/5">
                  <span className="text-xs font-mono text-muted-foreground uppercase">7D Momentum</span>
                  <span className={`font-mono text-sm font-bold ${analysis.momentum > 0 ? "text-success" : "text-destructive"}`}>
                    {formatPercent(analysis.momentum)}
                  </span>
                </div>
                <div className="flex justify-between items-center p-3 rounded-lg bg-black/40 border border-white/5">
                  <span className="text-xs font-mono text-muted-foreground uppercase">Acceleration</span>
                  <span className={`font-mono text-sm font-bold ${analysis.acceleration > 0 ? "text-success" : "text-destructive"}`}>
                    {formatPercent(analysis.acceleration)}
                  </span>
                </div>
                {targetPrice && (
                  <div className="flex justify-between items-center p-3 rounded-lg bg-primary/10 border border-primary/20">
                    <span className="text-xs font-mono text-primary uppercase flex items-center gap-1">
                      <Target className="w-3 h-3" /> Target
                    </span>
                    <span className="font-mono text-sm font-bold text-primary">{formatCurrency(targetPrice)}</span>
                  </div>
                )}
                {stopLoss && (
                  <div className="flex justify-between items-center p-3 rounded-lg bg-destructive/10 border border-destructive/20">
                    <span className="text-xs font-mono text-destructive uppercase flex items-center gap-1">
                      <ShieldAlert className="w-3 h-3" /> Stop Loss
                    </span>
                    <span className="font-mono text-sm font-bold text-destructive">{formatCurrency(stopLoss)}</span>
                  </div>
                )}
              </div>

              {signals.length > 0 && (
                <div className="pt-3 border-t border-white/5">
                  <p className="text-xs font-mono text-muted-foreground uppercase mb-2 flex items-center gap-1">
                    <Zap className="w-3 h-3 text-primary" /> Market Signals
                  </p>
                  <div className="space-y-1.5">
                    {signals.map((signal, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                        <span className="text-primary mt-0.5 shrink-0">›</span>
                        <span>{signal}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-white/5">
                <p className="text-xs font-mono text-muted-foreground uppercase mb-2">AI Reasoning</p>
                <p className="text-sm text-muted-foreground leading-relaxed">"{analysis.reasoning}"</p>
              </div>
            </CardContent>
          </Card>

          {/* eBay Listings */}
          <Card className="glass-panel">
            <CardHeader className="pb-2 border-b border-white/5">
              <CardTitle className="text-lg flex items-center justify-between">
                Live eBay Listings
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="font-mono text-xs">Updated Daily</Badge>
                </div>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 px-2 space-y-1">
              {ebayListings?.length === 0 ? (
                <p className="text-sm text-center text-muted-foreground py-4">No listings found.</p>
              ) : (
                (ebayListings ?? []).map((listing: any, i: number) => (
                  <a
                    key={i}
                    href={listing.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3 rounded-lg hover:bg-white/5 transition-colors group"
                  >
                    <div className="flex-1 pr-3 min-w-0">
                      <p className="text-sm font-medium text-white group-hover:text-primary transition-colors truncate">{listing.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{listing.condition} • {listing.listingType?.replace(/_/g, " ")}</p>
                    </div>
                    <div className="text-right shrink-0 flex items-center gap-1.5">
                      <div>
                        <p className="font-mono font-bold text-white text-sm">{formatCurrency(listing.price)}</p>
                      </div>
                      <ExternalLink className="w-3 h-3 text-muted-foreground group-hover:text-primary transition-colors" />
                    </div>
                  </a>
                ))
              )}
              <div className="pt-2 px-3">
                <a href={ebaySearchUrl} target="_blank" rel="noopener noreferrer">
                  <Button variant="outline" size="sm" className="w-full border-white/10 hover:bg-white/5 text-xs font-mono">
                    View All on eBay <ExternalLink className="w-3 h-3 ml-1" />
                  </Button>
                </a>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
