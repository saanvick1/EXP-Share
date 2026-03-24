import { ReactNode, useState, useEffect, useRef } from "react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";
import { Bell, Search, LogIn, LogOut, User, X, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useAuth } from "@workspace/replit-auth-web";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { formatCurrency } from "@/lib/formatters";
import { RecommendationBadge } from "@/components/ui-custom/recommendation-badge";

function useCardSearch(query: string) {
  return useQuery({
    queryKey: ["/api/cards/search-preview", query],
    queryFn: async () => {
      const res = await fetch(`/api/cards?search=${encodeURIComponent(query)}&limit=6`);
      if (!res.ok) throw new Error("Search failed");
      return res.json();
    },
    enabled: query.trim().length >= 2,
    staleTime: 30_000,
  });
}

function GlobalSearch() {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [, navigate] = useLocation();

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    if (debouncedQuery.trim().length >= 2) setOpen(true);
    else setOpen(false);
  }, [debouncedQuery]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const { data, isFetching } = useCardSearch(debouncedQuery);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && query.trim()) {
      navigate(`/cards?search=${encodeURIComponent(query.trim())}`);
      setOpen(false);
      setQuery("");
      inputRef.current?.blur();
    }
    if (e.key === "Escape") {
      setOpen(false);
      setQuery("");
    }
  };

  const handleSelectCard = (cardId: number) => {
    navigate(`/cards/${cardId}`);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={containerRef} className="hidden md:flex items-center relative">
      <Search className="w-4 h-4 absolute left-3 z-10 text-muted-foreground pointer-events-none" />
      {isFetching && query.length >= 2 && (
        <Loader2 className="w-4 h-4 absolute right-3 z-10 text-primary animate-spin" />
      )}
      {query && !isFetching && (
        <button
          className="absolute right-3 z-10 text-muted-foreground hover:text-white transition-colors"
          onClick={() => { setQuery(""); setOpen(false); }}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      <Input
        ref={inputRef}
        placeholder="Search cards, sets, or portfolios..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => { if (debouncedQuery.length >= 2) setOpen(true); }}
        className="w-80 pl-9 pr-9 bg-black/40 border-white/10 focus-visible:ring-primary/50 rounded-full h-9"
      />

      {open && (
        <div className="absolute top-full left-0 mt-2 w-[420px] bg-card border border-white/10 rounded-xl shadow-2xl shadow-black/60 z-50 overflow-hidden">
          {data?.cards?.length === 0 && !isFetching ? (
            <div className="px-4 py-6 text-center text-sm text-muted-foreground">
              No cards found for "<span className="text-white">{debouncedQuery}</span>"
            </div>
          ) : (
            <>
              <div className="px-3 py-2 border-b border-white/5 flex items-center justify-between">
                <span className="text-xs font-mono text-muted-foreground uppercase">Cards</span>
                {data?.total > 6 && (
                  <span className="text-xs text-muted-foreground">{data.total} results</span>
                )}
              </div>
              <div className="divide-y divide-white/5">
                {isFetching && !data?.cards?.length
                  ? [...Array(3)].map((_, i) => (
                      <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                        <Skeleton className="w-9 h-12 rounded" />
                        <div className="space-y-1.5 flex-1">
                          <Skeleton className="h-3.5 w-32" />
                          <Skeleton className="h-3 w-20" />
                        </div>
                        <Skeleton className="h-3.5 w-14" />
                      </div>
                    ))
                  : data?.cards?.map((card: any) => (
                      <button
                        key={card.id}
                        className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-white/5 transition-colors text-left group"
                        onClick={() => handleSelectCard(card.id)}
                      >
                        <div className="w-9 h-12 rounded bg-black/60 border border-white/10 shrink-0 overflow-hidden">
                          {card.imageUrl ? (
                            <img src={card.imageUrl} alt={card.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Search className="w-3 h-3 text-muted-foreground/40" />
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-white group-hover:text-primary transition-colors truncate leading-tight">
                            {card.name}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5 truncate">
                            {card.set} • {card.rarity}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-mono font-bold text-white">{formatCurrency(card.currentPrice)}</p>
                          <RecommendationBadge rec={card.recommendation} className="text-xs px-1.5 py-0 mt-0.5" />
                        </div>
                      </button>
                    ))}
              </div>
              {data?.cards?.length > 0 && (
                <div className="px-3 py-2 border-t border-white/5 bg-black/20">
                  <button
                    className="w-full text-xs text-primary hover:text-primary/80 font-mono transition-colors text-left"
                    onClick={() => {
                      navigate(`/cards?search=${encodeURIComponent(query.trim())}`);
                      setOpen(false);
                      setQuery("");
                    }}
                  >
                    View all results for "{debouncedQuery}" →
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, isLoading, isAuthenticated, login, logout } = useAuth();

  if (isLoading) return <Skeleton className="w-9 h-9 rounded-full" />;

  if (!isAuthenticated) {
    return (
      <Button
        size="sm"
        variant="outline"
        onClick={login}
        className="border-primary/40 text-primary hover:bg-primary/10 hover:text-primary gap-2"
      >
        <LogIn className="w-4 h-4" />
        Sign In
      </Button>
    );
  }

  const initials = user?.firstName && user?.lastName
    ? `${user.firstName[0]}${user.lastName[0]}`
    : user?.firstName ? user.firstName.slice(0, 2)
    : user?.email ? user.email.slice(0, 2) : "U";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex items-center gap-2 rounded-full hover:opacity-80 transition-opacity">
          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-primary to-purple-500 p-[2px] cursor-pointer">
            <div className="w-full h-full rounded-full bg-card border border-white/20 flex items-center justify-center overflow-hidden">
              {user?.profileImageUrl ? (
                <img src={user.profileImageUrl} alt={initials} className="w-full h-full object-cover rounded-full" />
              ) : (
                <span className="text-xs font-bold font-mono text-white uppercase">{initials}</span>
              )}
            </div>
          </div>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 bg-card border-white/10">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-semibold leading-none text-white">
              {user?.firstName && user?.lastName
                ? `${user.firstName} ${user.lastName}`
                : user?.firstName || "Trader"}
            </p>
            {user?.email && (
              <p className="text-xs leading-none text-muted-foreground truncate">{user.email}</p>
            )}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-white/10" />
        <DropdownMenuItem asChild className="cursor-pointer hover:bg-white/5">
          <Link href="/portfolio">
            <User className="mr-2 h-4 w-4 text-muted-foreground" />
            My Portfolio
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator className="bg-white/10" />
        <DropdownMenuItem
          onClick={logout}
          className="cursor-pointer text-destructive hover:bg-destructive/10 focus:text-destructive"
        >
          <LogOut className="mr-2 h-4 w-4" />
          Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  const style = {
    "--sidebar-width": "18rem",
    "--sidebar-width-icon": "4rem",
  } as React.CSSProperties;

  return (
    <SidebarProvider style={style}>
      <div className="flex min-h-screen w-full bg-background dark text-foreground overflow-hidden selection:bg-primary/30">
        <AppSidebar />
        <div className="flex flex-col flex-1 relative z-10">
          <header className="h-16 flex items-center justify-between px-6 border-b border-white/5 bg-background/80 backdrop-blur-md sticky top-0 z-50">
            <div className="flex items-center gap-4">
              <SidebarTrigger className="text-muted-foreground hover:text-white transition-colors" />
              <GlobalSearch />
            </div>
            <div className="flex items-center gap-3">
              <button className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/10 text-muted-foreground hover:text-white transition-colors relative">
                <Bell className="w-5 h-5" />
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-primary animate-pulse" />
              </button>
              <UserMenu />
            </div>
          </header>
          <main className="flex-1 overflow-y-auto p-6 md:p-8 scroll-smooth pb-24">
            <div className="max-w-7xl mx-auto">
              {children}
            </div>
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
