export interface PricePoint {
  date: string;
  soldPrice: number;
  listedPrice: number;
  movingAverage: number;
  volume: number;
}

export interface CardAnalysis {
  trend: string;
  summary: string;
  riskLevel: "low" | "medium" | "high";
  momentum: number;
  acceleration: number;
  recommendation: "buy" | "sell" | "hold" | "grade";
  reasoning: string;
  signals: string[];
  targetPrice: number;
  stopLoss: number;
  confidenceScore: number;
}

function linearRegression(values: number[]): { slope: number; intercept: number; r2: number } {
  const n = values.length;
  if (n < 2) return { slope: 0, intercept: values[0] ?? 0, r2: 0 };

  const xs = values.map((_, i) => i);
  const sumX = xs.reduce((a, b) => a + b, 0);
  const sumY = values.reduce((a, b) => a + b, 0);
  const sumXY = xs.reduce((a, x, i) => a + x * values[i], 0);
  const sumX2 = xs.reduce((a, x) => a + x * x, 0);

  const denom = n * sumX2 - sumX * sumX;
  if (denom === 0) return { slope: 0, intercept: sumY / n, r2: 0 };

  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;

  const meanY = sumY / n;
  const ssTot = values.reduce((a, y) => a + Math.pow(y - meanY, 2), 0);
  const ssRes = values.reduce((a, y, i) => a + Math.pow(y - (slope * i + intercept), 2), 0);
  const r2 = ssTot === 0 ? 1 : Math.max(0, 1 - ssRes / ssTot);

  return { slope, intercept, r2 };
}

function computeRSI(prices: number[], period = 14): number {
  if (prices.length < period + 1) return 50;

  const changes = prices.slice(1).map((p, i) => p - prices[i]);
  const recent = changes.slice(-period);

  const gains = recent.filter(c => c > 0);
  const losses = recent.filter(c => c < 0).map(Math.abs);

  const avgGain = gains.length > 0 ? gains.reduce((a, b) => a + b, 0) / period : 0;
  const avgLoss = losses.length > 0 ? losses.reduce((a, b) => a + b, 0) / period : 0;

  if (avgLoss === 0) return avgGain > 0 ? 100 : 50;
  const rs = avgGain / avgLoss;
  return Math.round((100 - (100 / (1 + rs))) * 10) / 10;
}

function computeMACD(prices: number[]): { macd: number; signal: number; histogram: number } {
  if (prices.length < 26) return { macd: 0, signal: 0, histogram: 0 };

  function ema(data: number[], period: number): number[] {
    const k = 2 / (period + 1);
    const result = [data[0]];
    for (let i = 1; i < data.length; i++) {
      result.push(data[i] * k + result[i - 1] * (1 - k));
    }
    return result;
  }

  const ema12 = ema(prices, 12);
  const ema26 = ema(prices, 26);
  const macdLine = ema12.map((v, i) => v - ema26[i]);
  const signalLine = ema(macdLine.slice(-9), 9);
  const macd = macdLine[macdLine.length - 1];
  const signal = signalLine[signalLine.length - 1];

  return {
    macd: Math.round(macd * 1000) / 1000,
    signal: Math.round(signal * 1000) / 1000,
    histogram: Math.round((macd - signal) * 1000) / 1000,
  };
}

function computeVolumeSignal(volumes: number[]): "accumulation" | "distribution" | "neutral" {
  if (volumes.length < 10) return "neutral";

  const recent5 = volumes.slice(-5).reduce((a, b) => a + b, 0) / 5;
  const prev5 = volumes.slice(-10, -5).reduce((a, b) => a + b, 0) / 5;

  if (recent5 > prev5 * 1.25) return "accumulation";
  if (recent5 < prev5 * 0.75) return "distribution";
  return "neutral";
}

function computeBollingerPosition(prices: number[], period = 20): "above_upper" | "near_upper" | "middle" | "near_lower" | "below_lower" {
  if (prices.length < period) return "middle";
  const window = prices.slice(-period);
  const mean = window.reduce((a, b) => a + b, 0) / period;
  const std = Math.sqrt(window.reduce((a, v) => a + Math.pow(v - mean, 2), 0) / period);
  const upper = mean + 2 * std;
  const lower = mean - 2 * std;
  const current = prices[prices.length - 1];
  if (current > upper) return "above_upper";
  if (current > mean + std) return "near_upper";
  if (current < lower) return "below_lower";
  if (current < mean - std) return "near_lower";
  return "middle";
}

function detectCardGame(set: string, type: string, name: string): "pokemon" | "mtg" | "ygo" | "sports" | "other" {
  const s = set.toLowerCase();
  const t = (type || "").toLowerCase();
  const n = name.toLowerCase();

  if (s.includes("topps") || s.includes("panini") || s.includes("bowman") || s.includes("upper deck") || s.includes("prizm") || s.includes("donruss") || s.includes("fleer") || s.includes("score") || s.includes("mosaic")) return "sports";
  if (t.includes("creature") || t.includes("instant") || t.includes("sorcery") || t.includes("planeswalker") || t.includes("enchantment") || t.includes("artifact") || t.includes("land")) return "mtg";
  if (t.includes("monster") || t.includes("trap") || t.includes("spell card") || t.includes("fusion") || t.includes("synchro") || t.includes("xyz") || t.includes("link")) return "ygo";
  if (n.includes("pikachu") || n.includes("charizard") || n.includes("mewtwo") || s.includes("pokemon") || s.includes("base set") || s.includes("fossil") || s.includes("jungle") || s.includes("neo")) return "pokemon";
  if (t.includes("fire") || t.includes("water") || t.includes("grass") || t.includes("lightning") || t.includes("psychic") || t.includes("fighting") || t.includes("darkness") || t.includes("colorless")) return "pokemon";
  return "other";
}

export function analyzeCard(
  name: string,
  set: string,
  rarity: string,
  currentPrice: number,
  history: PricePoint[],
  storedMomentum: number,
  storedVolatility: number,
  cardType: string = "",
): CardAnalysis {
  const prices = history.map(h => h.soldPrice).filter(p => p > 0);
  const volumes = history.map(h => h.volume);
  const game = detectCardGame(set, cardType, name);

  const price7dAgo = prices.length >= 8 ? prices[prices.length - 8] : prices[0] ?? currentPrice;
  const price14dAgo = prices.length >= 15 ? prices[prices.length - 15] : prices[0] ?? currentPrice;
  const price30dAgo = prices.length >= 31 ? prices[prices.length - 31] : prices[0] ?? currentPrice;
  const price90dAgo = prices[0] ?? currentPrice;

  const change7d = price7dAgo > 0 ? ((currentPrice - price7dAgo) / price7dAgo) * 100 : storedMomentum;
  const change14d = price14dAgo > 0 ? ((currentPrice - price14dAgo) / price14dAgo) * 100 : storedMomentum * 0.5;
  const change30d = price30dAgo > 0 ? ((currentPrice - price30dAgo) / price30dAgo) * 100 : storedMomentum * 0.7;
  const change90d = price90dAgo > 0 ? ((currentPrice - price90dAgo) / price90dAgo) * 100 : storedMomentum * 2;

  const { slope: slope7, r2: r2_7 } = linearRegression(prices.slice(-7));
  const { slope: slope30, r2: r2_30 } = linearRegression(prices.slice(-30));
  const { slope: slopeAll, r2: r2_all } = linearRegression(prices);

  const macd = computeMACD(prices);
  const acceleration = change7d - change14d;
  const rsi = computeRSI(prices);
  const volumeSignal = computeVolumeSignal(volumes);
  const bollingerPos = computeBollingerPosition(prices);

  const avgPrice = prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : currentPrice;
  const priceVsAvg = avgPrice > 0 ? currentPrice / avgPrice - 1 : 0;

  const priceMin = prices.length > 0 ? Math.min(...prices) : currentPrice * 0.7;
  const priceMax = prices.length > 0 ? Math.max(...prices) : currentPrice * 1.3;
  const priceRange = priceMax - priceMin;
  const actualVolatility = avgPrice > 0 && prices.length > 1 ? priceRange / avgPrice : storedVolatility;

  const riskLevel: "low" | "medium" | "high" =
    actualVolatility > 0.45 ? "high"
    : actualVolatility > 0.2 ? "medium"
    : "low";

  const rarityLower = rarity.toLowerCase();
  const isHoloRare = rarityLower.includes("holo") || rarityLower.includes("rare") || rarityLower.includes("ultra") || rarityLower.includes("secret") || rarityLower.includes("mythic");
  const isVintageSet = ["Base Set", "Fossil", "Jungle", "Neo Genesis", "Team Rocket", "Gym Heroes", "Gym Challenge", "Legendary Collection", "Alpha", "Beta", "Unlimited", "Arabian Nights", "Antiquities", "Legends", "The Dark"].some(s => set.includes(s));
  const isRookie = name.toLowerCase().includes("(rookie)") || name.toLowerCase().includes("rc") || name.toLowerCase().includes("rookie");

  const signals: string[] = [];

  if (Math.abs(change7d) > 0.5) {
    signals.push(change7d > 0 ? `+${change7d.toFixed(1)}% gain this week` : `${change7d.toFixed(1)}% drop this week`);
  }

  if (rsi > 75) signals.push(`RSI ${rsi.toFixed(0)} — overbought, potential pullback risk`);
  else if (rsi > 60) signals.push(`RSI ${rsi.toFixed(0)} — elevated, monitor for reversal`);
  else if (rsi < 25) signals.push(`RSI ${rsi.toFixed(0)} — deeply oversold, strong rebound potential`);
  else if (rsi < 40) signals.push(`RSI ${rsi.toFixed(0)} — oversold territory, value opportunity`);
  else signals.push(`RSI ${rsi.toFixed(0)} — balanced momentum`);

  if (macd.histogram > 0 && macd.macd > macd.signal) signals.push("MACD bullish crossover — upside momentum building");
  else if (macd.histogram < 0 && macd.macd < macd.signal) signals.push("MACD bearish crossover — downside pressure confirmed");

  if (volumeSignal === "accumulation") signals.push("Rising volume: strong buying interest detected");
  else if (volumeSignal === "distribution") signals.push("Declining volume: sellers exiting positions");

  if (bollingerPos === "above_upper") signals.push("Price above upper Bollinger Band — statistically extended");
  else if (bollingerPos === "below_lower") signals.push("Price at lower Bollinger Band — oversold extreme");
  else if (bollingerPos === "near_lower") signals.push("Approaching lower Bollinger Band — potential support zone");

  if (r2_30 > 0.65 && slope30 > 0) signals.push(`Confirmed uptrend (R²=${r2_30.toFixed(2)}) — regression supports continued rise`);
  else if (r2_30 > 0.65 && slope30 < 0) signals.push(`Confirmed downtrend (R²=${r2_30.toFixed(2)}) — regression supports continued decline`);

  if (acceleration > 4) signals.push("Momentum accelerating — trend gaining strength");
  else if (acceleration < -4) signals.push("Momentum decelerating — watch for trend reversal");

  if (change90d > 30) signals.push(`+${change90d.toFixed(0)}% 90-day run — long-term bullish structural trend`);
  else if (change90d < -25) signals.push(`${change90d.toFixed(0)}% 90-day decline — long-term downtrend intact`);

  if (priceVsAvg > 0.2) signals.push("Trading 20%+ above 90-day average — potentially extended");
  else if (priceVsAvg < -0.15) signals.push("Below 90-day average — potential value accumulation zone");

  if (game === "pokemon") {
    if (isVintageSet && isHoloRare) signals.push("Vintage Holo — PSA 9/10 grading premium: 3-8× raw price");
    if (name.toLowerCase().includes("charizard")) signals.push("Charizard premium: highest sustained demand in Pokemon TCG");
    else if (name.toLowerCase().includes("pikachu")) signals.push("Pikachu: evergreen collector demand, strong global market");
    else if (name.toLowerCase().includes("mewtwo")) signals.push("Mewtwo: iconic status drives consistent collector interest");
    if (set.includes("Scarlet & Violet") || set.includes("Paldea")) signals.push("Current set: strong retail availability may limit short-term upside");
    if (set.includes("Crown Zenith") || set.includes("Hidden Fates") || set.includes("Shining Fates")) signals.push("High-demand set: secondary market consistently above retail");
  } else if (game === "mtg") {
    if (cardType.toLowerCase().includes("planeswalker")) signals.push("Planeswalker: high Commander/Legacy crossover demand");
    if (cardType.toLowerCase().includes("land")) signals.push("Dual Land: blue-chip MTG asset, Commander staple");
    if (isVintageSet) signals.push("Power 9 era set — reserved list protection, supply permanently fixed");
    if (set.toLowerCase().includes("alpha") || set.toLowerCase().includes("beta")) signals.push("Alpha/Beta edition: rarest print run, institutional-grade collectible");
  } else if (game === "ygo") {
    if (rarityLower.includes("ghost") || rarityLower.includes("starlight")) signals.push("Ghost/Starlight Rare: ultra-low print run, elite collector tier");
    if (rarityLower.includes("secret")) signals.push("Secret Rare: tournament playability drives price spikes");
  } else if (game === "sports") {
    if (isRookie) signals.push("Rookie Card: foundational year with highest long-term upside potential");
    if (rarityLower.includes("auto") || rarityLower.includes("autograph")) signals.push("Autographed card: hand-signed, significantly higher value ceiling");
    if (rarityLower.includes("patch") || rarityLower.includes("relic")) signals.push("Patch/Relic: game-used memorabilia — unique provenance premium");
    if (name.includes("(Gold Refractor)") || name.includes("Gold")) signals.push("Gold parallel: numbered, scarce population, strong auction demand");
    if (currentPrice > 200) signals.push("Investment-grade card — institutional collector interest level");
  }

  let score = 0;
  score += change7d > 0 ? Math.min(change7d * 2, 25) : Math.max(change7d * 2, -25);
  score += change30d > 0 ? Math.min(change30d, 15) : Math.max(change30d, -15);
  if (rsi < 30) score += 18;
  else if (rsi < 40) score += 10;
  else if (rsi > 75) score -= 18;
  else if (rsi > 65) score -= 10;
  if (volumeSignal === "accumulation") score += 10;
  else if (volumeSignal === "distribution") score -= 10;
  if (macd.histogram > 0) score += 8;
  else if (macd.histogram < 0) score -= 8;
  if (r2_30 > 0.6 && slope30 > 0) score += 10;
  else if (r2_30 > 0.6 && slope30 < 0) score -= 10;
  if (bollingerPos === "below_lower") score += 12;
  else if (bollingerPos === "near_lower") score += 6;
  else if (bollingerPos === "above_upper") score -= 12;
  if (priceVsAvg < -0.12) score += 8;
  else if (priceVsAvg > 0.25) score -= 8;
  if (acceleration > 3) score += 5;
  else if (acceleration < -3) score -= 5;

  let recommendation: "buy" | "sell" | "hold" | "grade";
  if (isVintageSet && isHoloRare && riskLevel !== "high" && currentPrice > 20) {
    recommendation = "grade";
  } else if (score >= 25) {
    recommendation = "buy";
  } else if (score <= -20) {
    recommendation = "sell";
  } else {
    recommendation = "hold";
  }

  const confidenceScore = Math.min(100, Math.max(20,
    40
    + Math.min(Math.abs(score) * 0.7, 30)
    + r2_30 * 15
    + (history.length > 60 ? 8 : history.length > 30 ? 4 : 0)
    + (Math.abs(rsi - 50) > 15 ? 5 : 0)
    + (volumeSignal !== "neutral" ? 5 : 0)
    + (Math.abs(macd.histogram) > 0 ? 3 : 0)
  ));

  const trendDesc =
    change7d > 12 ? "Strongly Rising"
    : change7d > 4 ? "Rising"
    : change7d < -12 ? "Strongly Falling"
    : change7d < -4 ? "Falling"
    : Math.abs(change7d) < 1.5 ? "Consolidating"
    : "Sideways";

  const priceInRange = priceMax > priceMin
    ? Math.round(((currentPrice - priceMin) / (priceMax - priceMin)) * 100)
    : 50;

  const targetPrice = recommendation === "buy"
    ? Math.round(currentPrice * (1 + Math.min(Math.max(change30d / 100, 0.05), 0.35)) * 100) / 100
    : recommendation === "sell"
    ? Math.round(currentPrice * 0.94 * 100) / 100
    : Math.round(currentPrice * 1.06 * 100) / 100;

  const stopLoss = Math.round(currentPrice * (riskLevel === "high" ? 0.80 : riskLevel === "medium" ? 0.87 : 0.92) * 100) / 100;

  const gameLabel = game === "pokemon" ? "Pokémon TCG" : game === "mtg" ? "Magic: The Gathering" : game === "ygo" ? "Yu-Gi-Oh!" : game === "sports" ? "Sports Card" : "Trading Card";

  const summary = buildSummary(name, set, gameLabel, currentPrice, trendDesc, change7d, change30d, change90d, rsi, priceInRange, priceMin, priceMax, riskLevel, recommendation);

  const reasoning = buildReasoning(
    name, recommendation, score, change7d, change30d, change90d,
    rsi, volumeSignal, riskLevel, isVintageSet, isHoloRare, acceleration, r2_30, macd, bollingerPos, game,
  );

  return {
    trend: trendDesc,
    summary,
    riskLevel,
    momentum: Math.round(change7d * 100) / 100,
    acceleration: Math.round(acceleration * 100) / 100,
    recommendation,
    reasoning,
    signals,
    targetPrice,
    stopLoss,
    confidenceScore: Math.round(confidenceScore),
  };
}

function buildSummary(
  name: string, set: string, game: string, price: number, trend: string,
  c7: number, c30: number, c90: number, rsi: number, priceInRange: number,
  priceMin: number, priceMax: number, risk: string, rec: string,
): string {
  const c7str = c7 >= 0 ? `+${c7.toFixed(1)}%` : `${c7.toFixed(1)}%`;
  const c30str = c30 >= 0 ? `+${c30.toFixed(1)}%` : `${c30.toFixed(1)}%`;
  const c90str = c90 >= 0 ? `+${c90.toFixed(0)}%` : `${c90.toFixed(0)}%`;
  const recLabel = rec === "buy" ? "BUY signal" : rec === "sell" ? "SELL signal" : rec === "grade" ? "grading candidate" : "HOLD";
  const rangeStr = priceMin < priceMax ? ` (90D range: $${priceMin.toFixed(2)}–$${priceMax.toFixed(2)}, currently at ${priceInRange}th percentile)` : "";

  return `${name} [${game}] is ${trend.toLowerCase()} at $${price.toFixed(2)}${rangeStr}. Performance: ${c7str} this week, ${c30str} over 30 days, ${c90str} over 90 days. RSI is ${rsi.toFixed(0)} with ${risk} risk profile. Composite AI score signals a ${recLabel}.`;
}

function buildReasoning(
  name: string, rec: string, score: number, c7: number, c30: number, c90: number,
  rsi: number, volumeSignal: string, riskLevel: string, isVintage: boolean, isHoloRare: boolean,
  acceleration: number, r2: number, macd: { histogram: number }, bollingerPos: string, game: string,
): string {
  const parts: string[] = [];

  if (rec === "buy") {
    parts.push(`${name} presents a compelling buy setup with a composite AI score of +${score.toFixed(0)}.`);
    if (c7 > 3) parts.push(`The ${c7.toFixed(1)}% weekly gain reflects active collector/investor accumulation.`);
    if (rsi < 45) parts.push(`RSI at ${rsi.toFixed(0)} indicates room for continued upside before overbought conditions.`);
    if (volumeSignal === "accumulation") parts.push(`Rising transaction volume confirms demand absorption — a classic accumulation signal.`);
    if (macd.histogram > 0) parts.push(`MACD histogram is positive, confirming bullish short-term price momentum.`);
    if (bollingerPos === "near_lower" || bollingerPos === "below_lower") parts.push(`Price near/at lower Bollinger Band — historically a strong mean-reversion entry point.`);
    if (c90 < 0) parts.push(`Despite recent strength, the 90-day pullback of ${Math.abs(c90).toFixed(0)}% provides an attractive cost basis.`);
    parts.push(`Risk profile is ${riskLevel}. Maintain position above the stop-loss level with a disciplined exit strategy.`);
  } else if (rec === "sell") {
    parts.push(`${name} shows a bearish technical profile with a composite AI score of ${score.toFixed(0)}.`);
    if (c7 < -3) parts.push(`A ${Math.abs(c7).toFixed(1)}% weekly decline signals active selling pressure in the market.`);
    if (rsi > 65) parts.push(`RSI at ${rsi.toFixed(0)} indicates prior overbought exhaustion — sellers gaining control.`);
    if (volumeSignal === "distribution") parts.push(`Volume analysis confirms distribution phase — institutions reducing exposure.`);
    if (macd.histogram < 0) parts.push(`Negative MACD histogram confirms downside momentum is accelerating.`);
    if (bollingerPos === "above_upper") parts.push(`Price above upper Bollinger Band — statistically at an extreme, likely to revert.`);
    if (c30 < -5) parts.push(`The 30-day trend of ${c30.toFixed(1)}% indicates sustained structural weakness.`);
    parts.push(`Reduce exposure. Risk profile is ${riskLevel} with further downside probability if support breaks.`);
  } else if (rec === "grade") {
    parts.push(`${name} is a prime PSA/BGS grading candidate based on fundamental collectible analysis.`);
    if (isVintage) parts.push(`As a vintage set card, graded examples (PSA 9-10) regularly command 3–8× raw card premiums.`);
    if (isHoloRare) parts.push(`The ${game === "pokemon" ? "holographic" : "rare"} surface is grading-grade material — condition sensitivity means a PSA 10 can multiply value dramatically.`);
    if (r2 > 0.5) parts.push(`Stable price trend (R²=${r2.toFixed(2)}) shows strong foundational demand regardless of short-term fluctuations.`);
    parts.push(`Submit via PSA Economy or BGS Standard. Current graded population data should be verified on PSAcard.com before submitting.`);
  } else {
    parts.push(`${name} sits in a neutral zone with a composite AI score of ${score.toFixed(0)}.`);
    if (Math.abs(c7) < 3) parts.push(`The ${c7 >= 0 ? "+" : ""}${c7.toFixed(1)}% weekly change indicates price consolidation — the market is digesting recent moves.`);
    if (acceleration > 0) parts.push(`Positive momentum acceleration (+${acceleration.toFixed(1)}%) suggests the next directional move may be upward.`);
    else if (acceleration < 0) parts.push(`Negative momentum acceleration (${acceleration.toFixed(1)}%) signals caution — monitor for a potential breakdown.`);
    if (r2 > 0.5) parts.push(`Trend regression confidence (R²=${r2.toFixed(2)}) provides some predictive value for the current direction.`);
    parts.push(`Hold current position. Wait for RSI to reach an extreme (below 35 or above 70) or volume confirmation before acting.`);
  }

  return parts.join(" ");
}
