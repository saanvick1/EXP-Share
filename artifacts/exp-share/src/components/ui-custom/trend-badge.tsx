import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { formatPercent } from "@/lib/formatters";

interface TrendBadgeProps {
  value: number;
  showIcon?: boolean;
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function TrendBadge({ value, showIcon = true, className = "", size = "md" }: TrendBadgeProps) {
  const isPositive = value > 0;
  const isNegative = value < 0;
  
  const colors = isPositive 
    ? "text-success bg-success/10 border-success/20" 
    : isNegative 
      ? "text-destructive bg-destructive/10 border-destructive/20"
      : "text-muted-foreground bg-muted border-border";

  const Icon = isPositive ? TrendingUp : isNegative ? TrendingDown : Minus;
  
  const sizeClasses = {
    sm: "px-1.5 py-0.5 text-xs",
    md: "px-2 py-1 text-sm",
    lg: "px-3 py-1.5 text-base font-semibold"
  };

  return (
    <span className={`inline-flex items-center gap-1 font-mono rounded-md border ${colors} ${sizeClasses[size]} ${className}`}>
      {showIcon && <Icon className={size === "sm" ? "w-3 h-3" : size === "lg" ? "w-5 h-5" : "w-4 h-4"} />}
      {formatPercent(value)}
    </span>
  );
}
