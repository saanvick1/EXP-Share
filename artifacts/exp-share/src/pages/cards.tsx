import { useState, useEffect, useRef } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/formatters";
import { TrendBadge } from "@/components/ui-custom/trend-badge";
import { RecommendationBadge } from "@/components/ui-custom/recommendation-badge";
import { Link, useSearch, useLocation } from "wouter";
import { Search, ChevronRight, Filter, Loader2, Globe } from "lucide-react";
import { CardImage } from "@/components/ui-custom/card-image";

const PAGE_SIZE = 50;

async function fetchCardsPage(params: { search?: string; rarity?: string; offset: number }) {
  const url = new URL("/api/cards", window.location.origin);
  if (params.search) url.searchParams.set("search", params.search);
  if (params.rarity) url.searchParams.set("rarity", params.rarity);
  url.searchParams.set("limit", PAGE_SIZE.toString());
  url.searchParams.set("offset", params.offset.toString());
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error("Failed to fetch cards");
  return res.json() as Promise<{ cards: any[]; total: number }>;
}

export function Cards() {
  const searchString = useSearch();
  const urlSearch = new URLSearchParams(searchString).get("search") ?? "";
  const [, navigate] = useLocation();

  const [search, setSearch] = useState(urlSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(urlSearch);
  const [rarity, setRarity] = useState<string>("");
  const [isTyping, setIsTyping] = useState(false);

  useEffect(() => {
    if (urlSearch && urlSearch !== search) {
      setSearch(urlSearch);
      setDebouncedSearch(urlSearch);
    }
  }, [urlSearch]);

  useEffect(() => {
    setIsTyping(true);
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setIsTyping(false);
    }, 400);
    return () => clearTimeout(handler);
  }, [search]);

  const searchParam = debouncedSearch || undefined;
  const rarityParam = rarity && rarity !== "all" ? rarity : undefined;

  const {
    data,
    isLoading,
    isFetching,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
  } = useInfiniteQuery({
    queryKey: ["/api/cards/infinite", debouncedSearch, rarity],
    queryFn: ({ pageParam }) =>
      fetchCardsPage({ search: searchParam, rarity: rarityParam, offset: pageParam as number }),
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((acc, p) => acc + p.cards.length, 0);
      return loaded < lastPage.total ? loaded : undefined;
    },
    initialPageParam: 0,
  });

  const seenIds = new Set<number>();
  const allCards = (data?.pages.flatMap((p) => p.cards) ?? []).filter((card) => {
    if (seenIds.has(card.id)) return false;
    seenIds.add(card.id);
    return true;
  });
  const total = data?.pages[0]?.total ?? 0;

  const searching = isTyping || (isFetching && !isFetchingNextPage && debouncedSearch.length > 0);

  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bottomRef.current;
    if (!el) return;
    const scrollRoot = document.querySelector("main") ?? undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { root: scrollRoot, rootMargin: "400px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-white mb-2">Card Catalog</h1>
          <p className="text-muted-foreground">
            Search across Pokémon TCG, Magic: The Gathering, Yu-Gi-Oh!, and Sports Cards — any card, any set.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            {searching ? (
              <Loader2 className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-primary animate-spin" />
            ) : null}
            <Input
              placeholder="Search any card..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full md:w-72 pl-9 pr-9 bg-black/40 border-white/10"
            />
          </div>
          <Select value={rarity} onValueChange={setRarity}>
            <SelectTrigger className="w-[140px] bg-black/40 border-white/10">
              <Filter className="w-4 h-4 mr-2 text-muted-foreground" />
              <SelectValue placeholder="All Rarities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Rarities</SelectItem>
              <SelectItem value="Holo Rare">Holo Rare</SelectItem>
              <SelectItem value="Ultra Rare">Ultra Rare</SelectItem>
              <SelectItem value="Secret Rare">Secret Rare</SelectItem>
              <SelectItem value="Promo">Promo</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {debouncedSearch && isFetching && !isFetchingNextPage && !isLoading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground px-1">
          <Globe className="w-4 h-4 text-primary animate-pulse" />
          <span>
            Searching global card database for{" "}
            <span className="text-white font-medium">"{debouncedSearch}"</span>...
          </span>
        </div>
      )}

      <Card className="glass-panel overflow-hidden border-white/10">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-black/40 border-b border-white/10">
              <TableRow className="border-none hover:bg-transparent">
                <TableHead className="w-[300px]">Asset</TableHead>
                <TableHead>Set Details</TableHead>
                <TableHead className="text-right">Current Market</TableHead>
                <TableHead className="text-right">7D Trend</TableHead>
                <TableHead className="text-right">30D Trend</TableHead>
                <TableHead className="text-center">AI Signal</TableHead>
                <TableHead className="w-[50px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                [...Array(8)].map((_, i) => (
                  <TableRow key={i} className="border-white/5">
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Skeleton className="w-10 h-14 rounded" />
                        <div className="space-y-1">
                          <Skeleton className="h-4 w-32" />
                          <Skeleton className="h-3 w-20" />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell><Skeleton className="h-6 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-20 ml-auto" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-16 ml-auto" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-16 ml-auto" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-16 mx-auto" /></TableCell>
                    <TableCell></TableCell>
                  </TableRow>
                ))
              ) : allCards.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-16 text-muted-foreground">
                    <div className="flex flex-col items-center gap-3">
                      <Search className="w-8 h-8 text-muted-foreground/30" />
                      <div>
                        <p className="font-medium text-white/60">No cards found</p>
                        <p className="text-sm mt-1">Try a different name or check spelling</p>
                      </div>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                allCards.map((card) => (
                  <TableRow
                    key={card.id}
                    className="border-white/5 hover:bg-white/5 group cursor-pointer"
                    onClick={() => navigate(`/cards/${card.id}`)}
                  >
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-14 rounded bg-black/60 border border-white/10 shrink-0 overflow-hidden shadow-lg group-hover:shadow-primary/20 transition-shadow">
                          <CardImage
                            imageUrl={card.imageUrl}
                            name={card.name}
                            set={card.set}
                            type={card.type ?? ""}
                          />
                        </div>
                        <div>
                          <div className="font-semibold text-white group-hover:text-primary transition-colors leading-tight">
                            {card.name}
                          </div>
                          <div className="text-xs text-muted-foreground mt-0.5">{card.type}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm leading-tight">{card.set}</div>
                      <div className="text-xs font-mono text-muted-foreground mt-0.5">
                        {card.setCode} • #{card.number} • {card.rarity}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono font-medium text-white">
                      {formatCurrency(card.currentPrice)}
                    </TableCell>
                    <TableCell className="text-right">
                      <TrendBadge value={card.priceChange7d} size="sm" className="bg-transparent border-none px-0" />
                    </TableCell>
                    <TableCell className="text-right">
                      <TrendBadge value={card.priceChange30d} size="sm" className="bg-transparent border-none px-0" />
                    </TableCell>
                    <TableCell className="text-center">
                      <RecommendationBadge rec={card.recommendation} />
                    </TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      <Link
                        href={`/cards/${card.id}`}
                        className="flex items-center justify-center w-8 h-8 rounded-md text-muted-foreground hover:text-white hover:bg-primary/20 transition-colors"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Footer with count + infinite scroll sentinel */}
        <div className="px-4 py-3 border-t border-white/5 space-y-3">
          {total > 0 && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground font-mono">
                Showing {allCards.length.toLocaleString()} of {total.toLocaleString()} card{total !== 1 ? "s" : ""}
                {debouncedSearch ? ` matching "${debouncedSearch}"` : ""}
              </p>
              {hasNextPage && (
                <p className="text-xs text-muted-foreground font-mono">Scroll to load more</p>
              )}
              {!hasNextPage && allCards.length > 0 && (
                <p className="text-xs text-primary/60 font-mono">All cards loaded</p>
              )}
            </div>
          )}

          {/* Intersection observer target */}
          <div ref={bottomRef} className="h-px" />

          {isFetchingNextPage && (
            <div className="flex items-center justify-center gap-2 py-3 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              <span>Loading more cards...</span>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
