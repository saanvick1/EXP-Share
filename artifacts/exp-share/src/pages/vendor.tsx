import { useState } from "react";
import { useGetVendorInventory, useAddToInventory, useGetVendorPricingSuggestions } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { formatCurrency, formatPercent } from "@/lib/formatters";
import { Store, Tag, AlertTriangle, Zap, Check, ArrowRight } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

const addInventorySchema = z.object({
  cardId: z.coerce.number().min(1),
  quantity: z.coerce.number().min(1),
  costBasis: z.coerce.number().min(0),
  listedPrice: z.coerce.number().min(0),
  condition: z.string().min(1),
});

export function Vendor() {
  const { data: inventory, isLoading: invLoading } = useGetVendorInventory();
  const { data: suggestions, isLoading: sugLoading } = useGetVendorPricingSuggestions();
  const [isAddOpen, setIsAddOpen] = useState(false);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const addMutation = useAddToInventory();

  const form = useForm<z.infer<typeof addInventorySchema>>({
    resolver: zodResolver(addInventorySchema),
    defaultValues: { cardId: 0, quantity: 1, costBasis: 0, listedPrice: 0, condition: "Near Mint" }
  });

  const onSubmit = (data: z.infer<typeof addInventorySchema>) => {
    addMutation.mutate({ data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["/api/vendor/inventory"] });
        setIsAddOpen(false);
        toast({ title: "Added to Inventory" });
      }
    });
  };

  const strategyColors = {
    competitive: "bg-blue-500/20 text-blue-400 border-blue-500/30",
    undercut: "bg-warning/20 text-warning border-warning/30",
    premium: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-display font-bold text-white mb-2 flex items-center gap-3">
            <Store className="w-8 h-8 text-primary" /> Vendor Station
          </h1>
          <p className="text-muted-foreground">Manage inventory and automate pricing strategies.</p>
        </div>
        
        <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground font-bold">
              <Tag className="w-4 h-4 mr-2" /> List Item
            </Button>
          </DialogTrigger>
          <DialogContent className="bg-card border border-white/10">
            <DialogHeader>
              <DialogTitle>Add to Inventory</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField control={form.control} name="cardId" render={({ field }) => (
                  <FormItem><FormLabel>Card ID</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>
                )} />
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="costBasis" render={({ field }) => (
                    <FormItem><FormLabel>Cost Basis</FormLabel><FormControl><Input type="number" step="0.01" {...field} /></FormControl></FormItem>
                  )} />
                  <FormField control={form.control} name="listedPrice" render={({ field }) => (
                    <FormItem><FormLabel>Listed Price</FormLabel><FormControl><Input type="number" step="0.01" {...field} /></FormControl></FormItem>
                  )} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={form.control} name="quantity" render={({ field }) => (
                    <FormItem><FormLabel>Quantity</FormLabel><FormControl><Input type="number" {...field} /></FormControl></FormItem>
                  )} />
                  <FormField control={form.control} name="condition" render={({ field }) => (
                    <FormItem><FormLabel>Condition</FormLabel><FormControl><Input {...field} /></FormControl></FormItem>
                  )} />
                </div>
                <Button type="submit" className="w-full" disabled={addMutation.isPending}>Submit</Button>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      {/* AI Suggestions Top Panel */}
      <Card className="glass-panel border-l-4 border-l-accent overflow-hidden relative">
        <div className="absolute right-0 top-0 w-64 h-64 bg-accent/5 rounded-bl-full -z-10 blur-2xl" />
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <Zap className="w-5 h-5 text-accent" /> AI Pricing Suggestions
          </CardTitle>
          <CardDescription>Based on real-time market velocity and competitor listings</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
            {sugLoading ? <p>Loading suggestions...</p> : suggestions?.suggestions.slice(0, 3).map((s, i) => (
              <div key={i} className="p-4 rounded-xl bg-black/40 border border-white/5 space-y-3">
                <div className="flex justify-between items-start">
                  <p className="font-semibold text-sm line-clamp-1">{s.card.name}</p>
                  <Badge variant="outline" className={`text-[10px] uppercase font-mono px-1 py-0 ${strategyColors[s.strategy as keyof typeof strategyColors]}`}>
                    {s.strategy}
                  </Badge>
                </div>
                <div className="flex items-center gap-3 font-mono text-sm">
                  <span className="text-muted-foreground line-through">{formatCurrency(s.currentListedPrice)}</span>
                  <ArrowRight className="w-3 h-3 text-muted-foreground" />
                  <span className="text-accent font-bold">{formatCurrency(s.suggestedPrice)}</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{s.reasoning}</p>
                <Button size="sm" variant="secondary" className="w-full h-7 text-xs bg-white/10 hover:bg-white/20">
                  <Check className="w-3 h-3 mr-1" /> Apply Price
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="glass-panel">
        <CardHeader className="border-b border-white/5 pb-4">
          <CardTitle>Active Inventory</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-black/40">
              <TableRow className="border-none">
                <TableHead>Asset</TableHead>
                <TableHead className="text-center">Status</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead className="text-right">Listed Price</TableHead>
                <TableHead className="text-right">Mkt Price</TableHead>
                <TableHead className="text-center">Strategy</TableHead>
                <TableHead className="text-right">Projected P&L</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invLoading ? (
                <TableRow><TableCell colSpan={7} className="text-center py-8">Loading inventory...</TableCell></TableRow>
              ) : inventory?.items.map(item => {
                const profit = item.listedPrice - item.costBasis;
                const isUnderMarket = item.listedPrice < item.card.currentPrice;
                
                return (
                  <TableRow key={item.id} className="border-white/5 hover:bg-white/5">
                    <TableCell>
                      <div className="font-semibold">{item.card.name}</div>
                      <div className="text-xs text-muted-foreground">Qty: {item.quantity} • {item.condition}</div>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className={item.status === 'active' ? 'bg-success/10 text-success border-success/20' : ''}>
                        {item.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground">{formatCurrency(item.costBasis)}</TableCell>
                    <TableCell className="text-right font-mono">
                      <div className="flex items-center justify-end gap-2">
                        {isUnderMarket && <AlertTriangle className="w-3 h-3 text-warning" title="Listed below market value" />}
                        <span className="text-white">{formatCurrency(item.listedPrice)}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground">{formatCurrency(item.card.currentPrice)}</TableCell>
                    <TableCell className="text-center">
                      <Badge variant="outline" className={`font-mono text-xs ${strategyColors[item.pricingStrategy as keyof typeof strategyColors]}`}>
                        {item.pricingStrategy}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold">
                      <span className={profit >= 0 ? "text-success" : "text-destructive"}>
                        {profit >= 0 ? "+" : ""}{formatCurrency(profit)}
                      </span>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
