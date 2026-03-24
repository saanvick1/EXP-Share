import { useGetMarketMovers } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/formatters";
import { TrendBadge } from "@/components/ui-custom/trend-badge";
import { RecommendationBadge } from "@/components/ui-custom/recommendation-badge";
import { Link } from "wouter";
import { TrendingDown, TrendingUp, Radio } from "lucide-react";
import type { MarketMover } from "@workspace/api-client-react";
import { useState, useEffect } from "react";
import { CardImage } from "@/components/ui-custom/card-image";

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

function MoversTable({ data, type }: { data?: MarketMover[], type: 'rising' | 'falling' }) {
  if (!data) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="rounded-xl border border-white/10 overflow-hidden bg-black/20">
      <Table>
        <TableHeader className="bg-white/5">
          <TableRow className="border-white/10 hover:bg-transparent">
            <TableHead className="w-[300px]">Asset</TableHead>
            <TableHead className="text-right">Current Price</TableHead>
            <TableHead className="text-right">Change ($)</TableHead>
            <TableHead className="text-right">Change (%)</TableHead>
            <TableHead className="text-right">AI Signal</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((item, idx) => (
            <TableRow key={idx} className="border-white/5 hover:bg-white/5 cursor-pointer transition-colors">
              <TableCell>
                <Link href={`/cards/${item.card.id}`} className="flex items-center gap-3">
                  <div className="w-10 h-14 rounded shrink-0 overflow-hidden">
                    <CardImage imageUrl={item.card.imageUrl} name={item.card.name} set={item.card.set} type={item.card.type ?? ""} />
                  </div>
                  <div>
                    <div className="font-semibold text-white hover:text-primary transition-colors">{item.card.name}</div>
                    <div className="text-xs text-muted-foreground">{item.card.set}</div>
                  </div>
                </Link>
              </TableCell>
              <TableCell className="text-right font-mono font-medium">
                {formatCurrency(item.card.currentPrice)}
              </TableCell>
              <TableCell className={`text-right font-mono ${type === 'rising' ? 'text-success' : 'text-destructive'}`}>
                {type === 'rising' ? '+' : '-'}{formatCurrency(Math.abs(item.changeAmount))}
              </TableCell>
              <TableCell className="text-right">
                <TrendBadge value={item.changePercent} />
              </TableCell>
              <TableCell className="text-right">
                <RecommendationBadge rec={item.card.recommendation} />
              </TableCell>
            </TableRow>
          ))}
          {data.length === 0 && (
            <TableRow>
              <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                No major movements detected.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  );
}

export function Market() {
  const { data, isLoading } = useGetMarketMovers(
    { limit: 15 },
    { query: { refetchInterval: 60_000, staleTime: 55_000 } }
  );

  return (
    <div className="space-y-8">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-white mb-2">Market Movers</h1>
          <p className="text-muted-foreground">Tracking the most volatile assets across the collectibles market.</p>
        </div>
        <div className="pt-2">
          <LiveClock generatedAt={data?.generatedAt} />
        </div>
      </div>

      <div className="space-y-12">
        <section>
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-success/10 rounded-lg text-success">
              <TrendingUp className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-display font-bold text-white">Top Gainers</h2>
          </div>
          {isLoading ? <Skeleton className="h-96 w-full" /> : <MoversTable data={data?.rising} type="rising" />}
        </section>

        <section>
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-destructive/10 rounded-lg text-destructive">
              <TrendingDown className="w-6 h-6" />
            </div>
            <h2 className="text-2xl font-display font-bold text-white">Top Losers</h2>
          </div>
          {isLoading ? <Skeleton className="h-96 w-full" /> : <MoversTable data={data?.falling} type="falling" />}
        </section>
      </div>
    </div>
  );
}
