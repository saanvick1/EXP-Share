import { Link } from "wouter";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] text-center px-4">
      <AlertCircle className="w-16 h-16 text-destructive mb-6" />
      <h1 className="text-4xl font-display font-bold text-white mb-2">404 - Signal Lost</h1>
      <p className="text-muted-foreground text-lg mb-8 max-w-md">
        The data stream you're looking for doesn't exist or has been relocated.
      </p>
      <Button asChild className="bg-primary text-primary-foreground font-bold">
        <Link href="/">Return to Terminal</Link>
      </Button>
    </div>
  );
}
