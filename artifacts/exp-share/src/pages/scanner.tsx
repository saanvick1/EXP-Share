import { useState } from "react";
import { useIdentifyCard } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScanLine, UploadCloud, Search, AlertCircle, CheckCircle2 } from "lucide-react";
import { RecommendationBadge } from "@/components/ui-custom/recommendation-badge";
import { formatCurrency, formatPercent } from "@/lib/formatters";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";

export function Scanner() {
  const [cardName, setCardName] = useState("");
  const [setName, setSetName] = useState("");
  const [condition, setCondition] = useState("");
  const { toast } = useToast();
  
  const scanMutation = useIdentifyCard();

  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardName) {
      toast({ title: "Error", description: "Card name is required", variant: "destructive" });
      return;
    }
    
    scanMutation.mutate({
      data: { cardName, setName, condition: condition || "Near Mint" }
    });
  };

  const result = scanMutation.data;

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <div className="text-center max-w-2xl mx-auto mb-10">
        <div className="w-16 h-16 bg-primary/20 text-primary rounded-full flex items-center justify-center mx-auto mb-4">
          <ScanLine className="w-8 h-8" />
        </div>
        <h1 className="text-4xl font-display font-bold text-white mb-4">AI Card Scanner</h1>
        <p className="text-muted-foreground text-lg">
          Upload an image or describe a card. Our AI will identify it, evaluate condition, and provide instant market pricing and recommendations.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <Card className="glass-panel bg-black/40 border-dashed border-2 border-white/20">
          <CardContent className="pt-6">
            <form onSubmit={handleScan} className="space-y-6">
              <div className="border-2 border-dashed border-white/10 rounded-xl p-8 text-center bg-white/5 hover:bg-white/10 transition-colors cursor-pointer group">
                <UploadCloud className="w-10 h-10 text-muted-foreground mx-auto mb-3 group-hover:text-primary transition-colors" />
                <p className="text-sm font-medium text-white mb-1">Click to upload card image</p>
                <p className="text-xs text-muted-foreground">PNG, JPG up to 10MB</p>
                <div className="my-4 flex items-center gap-2">
                  <div className="flex-1 h-px bg-white/10" />
                  <span className="text-xs text-muted-foreground uppercase tracking-widest font-mono">OR Text Search</span>
                  <div className="flex-1 h-px bg-white/10" />
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-white mb-1.5 block">Card Name / Character</label>
                  <Input 
                    placeholder="e.g. Charizard, Black Lotus" 
                    value={cardName}
                    onChange={(e) => setCardName(e.target.value)}
                    className="bg-black/60 border-white/10"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-white mb-1.5 block">Set (Optional)</label>
                    <Input 
                      placeholder="e.g. Base Set" 
                      value={setName}
                      onChange={(e) => setSetName(e.target.value)}
                      className="bg-black/60 border-white/10"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-white mb-1.5 block">Observed Condition</label>
                    <Input 
                      placeholder="e.g. Light Wear" 
                      value={condition}
                      onChange={(e) => setCondition(e.target.value)}
                      className="bg-black/60 border-white/10"
                    />
                  </div>
                </div>
              </div>

              <Button type="submit" className="w-full bg-primary hover:bg-primary/90 text-primary-foreground font-bold shadow-lg shadow-primary/20 h-12" disabled={scanMutation.isPending}>
                {scanMutation.isPending ? "Analyzing via AI..." : "Run AI Analysis"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Results Panel */}
        <div className="min-h-[400px]">
          <AnimatePresence mode="wait">
            {!result && !scanMutation.isPending && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="h-full flex flex-col items-center justify-center text-center p-8 border border-white/5 rounded-xl bg-black/20">
                <Search className="w-12 h-12 text-muted-foreground/30 mb-4" />
                <h3 className="text-lg font-medium text-white/50 mb-2">Awaiting Input</h3>
                <p className="text-sm text-muted-foreground">Run a scan to see instant AI valuation and identification results here.</p>
              </motion.div>
            )}

            {scanMutation.isPending && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="h-full flex flex-col items-center justify-center p-8 border border-white/5 rounded-xl bg-black/20 space-y-6">
                <div className="relative">
                  <div className="w-16 h-16 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
                  <ScanLine className="w-6 h-6 text-primary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-pulse" />
                </div>
                <div className="space-y-2 text-center w-full max-w-xs">
                  <p className="text-primary font-mono text-sm uppercase tracking-widest animate-pulse">Running Neural Net...</p>
                  <div className="h-1 bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full bg-primary animate-pulse w-full origin-left" />
                  </div>
                </div>
              </motion.div>
            )}

            {result && !scanMutation.isPending && (
              <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="h-full flex flex-col gap-4">
                <Card className={`glass-panel overflow-hidden border-t-4 ${result.identified ? 'border-t-success' : 'border-t-warning'}`}>
                  <CardHeader className="pb-3 bg-black/20">
                    <div className="flex justify-between items-start">
                      <div>
                        <CardTitle className="text-xl flex items-center gap-2 mb-1">
                          {result.identified ? <CheckCircle2 className="w-5 h-5 text-success" /> : <AlertCircle className="w-5 h-5 text-warning" />}
                          {result.identified ? "Match Found" : "Low Confidence Match"}
                        </CardTitle>
                        <CardDescription>Confidence Score: {formatPercent(result.confidence * 100)}</CardDescription>
                      </div>
                      <RecommendationBadge rec={result.recommendation} />
                    </div>
                  </CardHeader>
                  <CardContent className="pt-4 space-y-4">
                    {result.card ? (
                      <div className="flex items-center gap-4 p-4 rounded-xl bg-white/5 border border-white/10">
                        <div className="w-16 h-20 rounded bg-black flex-shrink-0" />
                        <div>
                          <h4 className="font-bold text-lg text-white">{result.card.name}</h4>
                          <p className="text-sm text-muted-foreground">{result.card.set} • {result.card.rarity}</p>
                          <p className="text-xl font-mono text-white mt-1">{formatCurrency(result.estimatedValue || result.card.currentPrice)}</p>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 rounded-xl bg-warning/10 text-warning border border-warning/20 text-sm">
                        Could not confidently match a specific catalog card. Values below are estimated based on textual similarity.
                      </div>
                    )}
                    
                    <div className="space-y-2">
                      <p className="text-xs font-mono text-muted-foreground uppercase">AI Reasoning</p>
                      <p className="text-sm text-white/90 bg-black/40 p-3 rounded-lg border border-white/5 leading-relaxed">
                        {result.reasoning}
                      </p>
                    </div>
                  </CardContent>
                </Card>

                {result.ebayListings && result.ebayListings.length > 0 && (
                  <Card className="glass-panel flex-1">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-mono uppercase tracking-wider text-muted-foreground">Matching Live Listings</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2">
                      {result.ebayListings.slice(0, 3).map((listing, i) => (
                        <a key={i} href={listing.url} target="_blank" rel="noreferrer" className="flex items-center justify-between p-3 rounded-lg bg-black/20 hover:bg-white/5 border border-white/5 transition-colors group">
                          <div className="truncate pr-4">
                            <p className="text-sm font-medium text-white group-hover:text-primary truncate">{listing.title}</p>
                            <p className="text-xs text-muted-foreground mt-0.5">{listing.condition}</p>
                          </div>
                          <p className="font-mono font-bold text-white shrink-0">{formatCurrency(listing.price)}</p>
                        </a>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
