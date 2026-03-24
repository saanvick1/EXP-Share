import { useState, useEffect, useRef } from "react";
import { useGetPortfolio, useAddToPortfolio, useRemoveFromPortfolio, useListCards } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatCurrency, formatPercent } from "@/lib/formatters";
import { TrendBadge } from "@/components/ui-custom/trend-badge";
import { RecommendationBadge } from "@/components/ui-custom/recommendation-badge";
import { Wallet, Plus, Trash2, TrendingUp, AlertCircle, LogIn, Star, Shield } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { useAuth } from "@workspace/replit-auth-web";
import { Badge } from "@/components/ui/badge";

const addPortfolioSchema = z.object({
  cardId: z.coerce.number().min(1, "Please select a card"),
  quantity: z.coerce.number().min(1, "Quantity must be at least 1"),
  purchasePrice: z.coerce.number().min(0, "Price cannot be negative"),
  purchaseDate: z.string(),
  condition: z.string().min(1, "Condition is required"),
  notes: z.string().optional(),
});

function CardSearchInput({ onSelect }: { onSelect: (id: number, label: string) => void }) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  const { data: cardsData, isLoading } = useListCards(
    debouncedQuery.length >= 2 ? { search: debouncedQuery, limit: 10 } : { limit: 0 }
  );

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <input
        className="w-full rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        placeholder="Search by card name..."
        value={selected || query}
        onChange={(e) => { setQuery(e.target.value); setSelected(""); setOpen(true); }}
        onFocus={() => { if (query.length >= 2) setOpen(true); }}
        autoComplete="off"
      />
      {open && debouncedQuery.length >= 2 && (
        <div className="absolute z-50 mt-1 w-full rounded-md border border-white/10 bg-card shadow-xl max-h-56 overflow-y-auto">
          {isLoading && <div className="p-3 text-sm text-muted-foreground">Searching...</div>}
          {!isLoading && (!cardsData?.cards?.length) && (
            <div className="p-3 text-sm text-muted-foreground">No cards found</div>
          )}
          {cardsData?.cards?.map((c) => (
            <button
              key={c.id}
              type="button"
              className="w-full text-left px-3 py-2 text-sm hover:bg-white/10 transition-colors flex items-center gap-2"
              onClick={() => {
                const label = `${c.name} (${c.set})`;
                setSelected(label);
                setQuery("");
                setOpen(false);
                onSelect(c.id, label);
              }}
            >
              {c.imageUrl && <img src={c.imageUrl} className="w-6 h-6 object-cover rounded shrink-0" alt="" />}
              <div>
                <div className="text-white font-medium">{c.name}</div>
                <div className="text-xs text-muted-foreground">{c.set} • {c.rarity}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AddCardForm({ onSuccess }: { onSuccess: () => void }) {
  const addMutation = useAddToPortfolio();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const form = useForm<z.infer<typeof addPortfolioSchema>>({
    resolver: zodResolver(addPortfolioSchema),
    defaultValues: {
      cardId: 0,
      quantity: 1,
      purchasePrice: 0,
      purchaseDate: format(new Date(), "yyyy-MM-dd"),
      condition: "Near Mint",
      notes: ""
    }
  });

  const onSubmit = (data: z.infer<typeof addPortfolioSchema>) => {
    addMutation.mutate({ data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/portfolio"] });
        toast({ title: "Card added to portfolio", description: "Your portfolio has been updated." });
        onSuccess();
      },
      onError: (err: any) => {
        toast({ title: "Error", description: err.message || "Failed to add card", variant: "destructive" });
      }
    });
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="cardId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Search Card</FormLabel>
              <FormControl>
                <CardSearchInput onSelect={(id) => field.onChange(id)} />
              </FormControl>
              {field.value > 0 && (
                <p className="text-xs text-primary font-mono mt-1">Card ID #{field.value} selected</p>
              )}
              <FormMessage />
            </FormItem>
          )}
        />
        
        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="purchasePrice"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Purchase Price ($)</FormLabel>
                <FormControl>
                  <Input type="number" step="0.01" {...field} className="bg-black/40 border-white/10 font-mono" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="quantity"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Quantity</FormLabel>
                <FormControl>
                  <Input type="number" {...field} className="bg-black/40 border-white/10 font-mono" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="condition"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Condition</FormLabel>
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <FormControl>
                    <SelectTrigger className="bg-black/40 border-white/10">
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="Mint">Mint</SelectItem>
                    <SelectItem value="Near Mint">Near Mint</SelectItem>
                    <SelectItem value="Lightly Played">Lightly Played</SelectItem>
                    <SelectItem value="Moderately Played">Moderately Played</SelectItem>
                    <SelectItem value="Heavily Played">Heavily Played</SelectItem>
                    <SelectItem value="Damaged">Damaged</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="purchaseDate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Purchase Date</FormLabel>
                <FormControl>
                  <Input type="date" {...field} className="bg-black/40 border-white/10 font-mono" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <Button type="submit" className="w-full bg-primary text-primary-foreground mt-4" disabled={addMutation.isPending}>
          {addMutation.isPending ? "Adding..." : "Add to Portfolio"}
        </Button>
      </form>
    </Form>
  );
}

export function Portfolio() {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const { isAuthenticated, isLoading: authLoading, login } = useAuth();
  const { data, isLoading } = useGetPortfolio();
  const removeMutation = useRemoveFromPortfolio();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  if (authLoading) {
    return <div className="space-y-6"><Skeleton className="h-48 w-full" /></div>;
  }

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-6 text-center">
        <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-primary to-purple-500 p-[3px] shadow-xl">
          <div className="w-full h-full rounded-full bg-card flex items-center justify-center">
            <Wallet className="w-9 h-9 text-muted-foreground" />
          </div>
        </div>
        <div>
          <h1 className="text-3xl font-display font-bold text-white mb-2">My Portfolio</h1>
          <p className="text-muted-foreground max-w-md">
            Sign in to track your card collection, monitor P&L, and get AI-powered buy/sell signals for your holdings.
          </p>
        </div>
        <Button
          size="lg"
          onClick={login}
          className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold shadow-lg shadow-primary/20 px-8"
        >
          <LogIn className="w-5 h-5 mr-2" /> Sign In to View Portfolio
        </Button>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-2 w-full max-w-2xl">
          {[
            { icon: Star, title: "Track Any Card", desc: "Add cards you own at your purchase price" },
            { icon: TrendingUp, title: "Live P&L", desc: "See your real-time profit and loss" },
            { icon: Shield, title: "AI Signals", desc: "Get hold/sell signals for each position" },
          ].map((item, i) => (
            <Card key={i} className="glass-panel text-center p-4 border-white/5">
              <item.icon className="w-7 h-7 text-primary mx-auto mb-2" />
              <h3 className="font-semibold text-white text-sm mb-1">{item.title}</h3>
              <p className="text-xs text-muted-foreground">{item.desc}</p>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const handleRemove = (id: number) => {
    if(confirm("Remove this item from your portfolio?")) {
      removeMutation.mutate({ id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/portfolio"] });
          toast({ title: "Removed", description: "Item removed from portfolio." });
        }
      });
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-white mb-2 flex items-center gap-3">
            <Wallet className="w-8 h-8 text-primary" /> My Portfolio
          </h1>
          <p className="text-muted-foreground">Track your collection's value and performance.</p>
        </div>
        
        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold shadow-lg shadow-primary/20">
              <Plus className="w-4 h-4 mr-2" /> Add Card
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[425px] bg-card border border-white/10">
            <DialogHeader>
              <DialogTitle>Add to Portfolio</DialogTitle>
              <DialogDescription>Add a new card to track its performance.</DialogDescription>
            </DialogHeader>
            <AddCardForm onSuccess={() => setIsAddOpen(false)} />
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="glass-panel border-l-4 border-l-accent">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-mono tracking-wider">Total Value</CardDescription>
            <CardTitle className="text-4xl font-mono text-white mt-1">
              {isLoading ? <Skeleton className="h-10 w-32" /> : formatCurrency(data?.totalValue || 0)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="glass-panel border-l-4 border-l-muted">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-mono tracking-wider">Total Cost Basis</CardDescription>
            <CardTitle className="text-3xl font-mono text-muted-foreground mt-1">
              {isLoading ? <Skeleton className="h-10 w-32" /> : formatCurrency(data?.totalCost || 0)}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className={`glass-panel border-l-4 ${!data || data.totalProfitLoss >= 0 ? 'border-l-success' : 'border-l-destructive'}`}>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs uppercase font-mono tracking-wider">Total Profit/Loss</CardDescription>
            <div className="flex items-end gap-3 mt-1">
              <CardTitle className={`text-4xl font-mono ${!data || data.totalProfitLoss >= 0 ? 'text-success' : 'text-destructive'}`}>
                {isLoading ? <Skeleton className="h-10 w-32" /> : formatCurrency(data?.totalProfitLoss || 0)}
              </CardTitle>
              {data && <TrendBadge value={data.totalProfitLossPercent} size="md" className="mb-1 bg-transparent border-none px-0" />}
            </div>
          </CardHeader>
        </Card>
      </div>

      <Card className="glass-panel overflow-hidden border-white/10">
        <CardHeader className="border-b border-white/5 pb-4">
          <CardTitle>Holdings</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-black/40">
              <TableRow className="border-none hover:bg-transparent">
                <TableHead>Asset</TableHead>
                <TableHead className="text-center">Condition</TableHead>
                <TableHead className="text-right">Qty</TableHead>
                <TableHead className="text-right">Cost/ea</TableHead>
                <TableHead className="text-right">Current/ea</TableHead>
                <TableHead className="text-right">P&L</TableHead>
                <TableHead className="text-center">Action Plan</TableHead>
                <TableHead className="w-[50px]"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={8}><Skeleton className="h-40 w-full" /></TableCell></TableRow>
              ) : data?.items?.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-12">
                    <div className="flex flex-col items-center gap-3 text-muted-foreground">
                      <AlertCircle className="w-8 h-8" />
                      <p>Your portfolio is empty. Add a card to start tracking.</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                data?.items?.map((item) => (
                  <TableRow key={item.id} className="border-white/5 hover:bg-white/5">
                    <TableCell>
                      <div className="font-semibold text-white">{item.card.name}</div>
                      <div className="text-xs text-muted-foreground">{item.card.set} • {item.card.rarity}</div>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className="font-mono text-xs">{item.condition}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono">{item.quantity}</TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground">{formatCurrency(item.purchasePrice)}</TableCell>
                    <TableCell className="text-right font-mono text-white">{formatCurrency(item.card.currentPrice)}</TableCell>
                    <TableCell className="text-right">
                      <div className="font-mono font-bold flex flex-col items-end">
                        <span className={item.profitLoss >= 0 ? "text-success" : "text-destructive"}>
                          {item.profitLoss >= 0 ? "+" : ""}{formatCurrency(item.profitLoss)}
                        </span>
                        <span className={`text-xs ${item.profitLossPercent >= 0 ? "text-success/70" : "text-destructive/70"}`}>
                          {formatPercent(item.profitLossPercent)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <RecommendationBadge rec={item.recommendation} />
                    </TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" onClick={() => handleRemove(item.id)} className="text-muted-foreground hover:text-destructive hover:bg-destructive/10">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
