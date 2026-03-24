import { Badge } from "@/components/ui/badge";

type Recommendation = "buy" | "sell" | "hold" | "grade";

export function RecommendationBadge({ rec, className = "" }: { rec: Recommendation | string, className?: string }) {
  const styles: Record<string, string> = {
    buy: "bg-success/20 text-success hover:bg-success/30 border-success/30",
    sell: "bg-destructive/20 text-destructive hover:bg-destructive/30 border-destructive/30",
    hold: "bg-warning/20 text-warning hover:bg-warning/30 border-warning/30",
    grade: "bg-purple-500/20 text-purple-400 hover:bg-purple-500/30 border-purple-500/30",
  };

  return (
    <Badge variant="outline" className={`uppercase tracking-widest font-mono font-bold ${styles[rec.toLowerCase()] || ""} ${className}`}>
      {rec}
    </Badge>
  );
}
