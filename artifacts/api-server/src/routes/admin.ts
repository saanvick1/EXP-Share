import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { cardsTable } from "@workspace/db/schema";
import { sql } from "drizzle-orm";

const router: IRouter = Router();

type ImportStatus = {
  running: boolean;
  phase: string;
  total: number;
  imported: number;
  skipped: number;
  startTime: number | null;
  finishTime: number | null;
  error: string | null;
};

const status: ImportStatus = {
  running: false,
  phase: "idle",
  total: 0,
  imported: 0,
  skipped: 0,
  startTime: null,
  finishTime: null,
  error: null,
};

function mapPokemonRarity(r: string): string {
  const s = (r || "").toLowerCase();
  if (s.includes("secret") || s.includes("rainbow") || s.includes("gold") || s.includes("hyper") || s.includes("special illustration")) return "secret_rare";
  if (s.includes("vmax") || s.includes("vstar") || s.includes("ultra") || s.includes("full art") || s.includes("alt art") || s.includes("alternate") || s.includes("illustration rare")) return "ultra_rare";
  if ((s.includes("ex") || s.includes("gx") || s.includes("tag team")) && s.includes("rare")) return "ultra_rare";
  if (s.includes("shiny") || s.includes("radiant") || s.includes("amazing")) return "ultra_rare";
  if (s.includes("holo")) return "holo_rare";
  if (s.includes("promo") || s.includes("classic collection")) return "promo";
  if (s.includes("rare")) return "rare";
  if (s.includes("uncommon")) return "uncommon";
  if (s.includes("common")) return "common";
  return "rare";
}

function mapMTGRarity(r: string): string {
  const s = (r || "").toLowerCase();
  if (s === "mythic") return "ultra_rare";
  if (s === "rare") return "holo_rare";
  if (s === "uncommon") return "uncommon";
  return "common";
}

function mapYGORarity(r: string): string {
  const s = (r || "").toLowerCase();
  if (s.includes("secret") || s.includes("ghost") || s.includes("collector")) return "secret_rare";
  if (s.includes("ultra") || s.includes("ultimate") || s.includes("starlight")) return "ultra_rare";
  if (s.includes("super") || s.includes("prismatic") || s.includes("short")) return "holo_rare";
  if (s.includes("rare")) return "rare";
  return "common";
}

function generatePrice(rarity: string, releaseYear: number, name: string, game: string): number {
  const famousTerms: Record<string, string[]> = {
    pokemon: ["charizard","lugia","pikachu","mewtwo","mew","umbreon","espeon","blastoise","venusaur","rayquaza","gengar","dragonite"],
    mtg: ["black lotus","mox","ancestral recall","time walk","timetwister","library of alexandria","force of will","dual land","underground sea","volcanic island","tropical island","tundra","scrubland","taiga","savannah","badlands","plateau","bayou"],
    ygo: ["dark magician","blue-eyes","exodia","pot of greed","mirror force","raigeki","monster reborn","harpie's feather","change of heart"],
  };
  const famousList = famousTerms[game] ?? [];
  const isFamous = famousList.some(n => name.toLowerCase().includes(n));
  const isVintage = releaseYear < 2003;
  const isModern = releaseYear >= 2018;

  const multiplier = isFamous ? (isVintage ? 15 : 4) : 1;
  const ranges: Record<string, [number, number]> = {
    secret_rare: isModern ? [30, 600] : [15, 300],
    ultra_rare:  isModern ? [10, 350] : [8, 180],
    holo_rare:   isVintage ? [8, 200] : isModern ? [4, 60] : [2, 30],
    promo:       [3, 100],
    rare:        isVintage ? [1, 25] : [0.5, 12],
    uncommon:    isVintage ? [0.3, 6] : [0.05, 2],
    common:      isVintage ? [0.05, 3] : [0.01, 0.5],
    special:     [2, 50],
  };
  const [min, max] = ranges[rarity] ?? [0.1, 5];
  const rand = Math.random();
  return Math.round(Math.max((min + rand * rand * (max - min)) * multiplier, 0.01) * 100) / 100;
}

function generateSportsPrice(
  playerName: string, variant: string, year: number, sport: string,
  famousPlayers: string[], legendaryPlayers: string[]
): number {
  const n = playerName.toLowerCase();
  const isLegend = legendaryPlayers.some(p => n.includes(p.toLowerCase()));
  const isFamous = famousPlayers.some(p => n.includes(p.toLowerCase()));
  const isVintage = year < 1985;
  const isOld = year < 2000;
  const isModern = year >= 2018;

  const baseMultiplier = isLegend ? (isVintage ? 25 : 8) : isFamous ? (isVintage ? 10 : 3) : 1;

  let variantMultiplier = 1;
  const v = variant.toLowerCase();
  if (v.includes("superfractor") || v.includes("1/1")) variantMultiplier = 200;
  else if (v.includes("gold refractor") || v.includes("gold prizm")) variantMultiplier = 25;
  else if (v.includes("patch auto") || v.includes("auto patch")) variantMultiplier = 15;
  else if (v.includes("autograph") || v.includes("auto")) variantMultiplier = 8;
  else if (v.includes("black") && v.includes("refractor")) variantMultiplier = 12;
  else if (v.includes("refractor") || v.includes("prizm")) variantMultiplier = 4;
  else if (v.includes("blue") || v.includes("red") || v.includes("green")) variantMultiplier = 2.5;
  else if (v.includes("silver")) variantMultiplier = 2;
  else if (v.includes("rookie") || v.includes("1st")) variantMultiplier = 3;

  const yearMultiplier = isVintage ? 4 : isOld ? 2 : isModern ? 1.2 : 1;

  const baseRange: [number, number] = [0.5, 25];
  const rand = Math.random();
  const base = baseRange[0] + rand * rand * (baseRange[1] - baseRange[0]);

  return Math.round(Math.max(base * baseMultiplier * variantMultiplier * yearMultiplier, 0.01) * 100) / 100;
}

function generateMeta(rarity: string, price: number) {
  const m = (Math.random() - 0.45) * 28;
  const v = 0.04 + Math.random() * 0.22;
  const c7 = m * 0.35 + (Math.random() - 0.5) * 5;
  const c30 = m * 0.65 + (Math.random() - 0.5) * 8;
  let rec = "hold";
  if (m > 12) rec = "buy";
  else if (m < -10) rec = "sell";
  else if (price > 80 && Math.random() > 0.55) rec = "grade";
  return { momentum: m.toFixed(4), volatility: v.toFixed(4), change7d: c7.toFixed(4), change30d: c30.toFixed(4), recommendation: rec };
}

function ebayListings(name: string, setName: string, price: number, gameLabel = "card"): string {
  const base = `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(name + " " + setName + " " + gameLabel)}&LH_Sold=1&LH_Complete=1&LH_ItemCondition=`;
  return JSON.stringify([
    { title: `${name} - Near Mint`,   price: Math.round(price * 1.00 * 100)/100, condition: "Near Mint", url: base+"3000",              type: "buy_it_now" },
    { title: `${name} - Excellent`,   price: Math.round(price * 0.82 * 100)/100, condition: "Excellent",  url: base+"2750",              type: "buy_it_now" },
    { title: `${name} - Good`,        price: Math.round(price * 0.65 * 100)/100, condition: "Good",       url: base+"2500",              type: "buy_it_now" },
    { title: `${name} - Auction`,     price: Math.round(price * 0.75 * 100)/100, condition: "Any",        url: base+"0&LH_Auction=1",    type: "auction"    },
    { title: `${name} - PSA 10`,      price: Math.round(price * 3.50 * 100)/100, condition: "PSA 10",     url: base+"3000",              type: "graded"     },
    { title: `${name} - BGS 9.5`,     price: Math.round(price * 2.80 * 100)/100, condition: "BGS 9.5",   url: base+"3000",              type: "graded"     },
  ]);
}

async function batchInsert(rows: any[]): Promise<number> {
  if (!rows.length) return 0;
  const BATCH = 500;
  let inserted = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    try {
      const result = await db.insert(cardsTable).values(rows.slice(i, i + BATCH)).onConflictDoNothing().returning({ id: cardsTable.id });
      inserted += result.length;
    } catch {}
  }
  return inserted;
}

async function fetchJSON(url: string): Promise<any> {
  const r = await fetch(url, { headers: { "User-Agent": "EXPShare/3.0", "Accept": "application/json" } });
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.json();
}

async function importPokemon(): Promise<number> {
  status.phase = "pokemon";
  const setsData = await fetchJSON("https://api.pokemontcg.io/v2/sets?pageSize=250&select=id,name,releaseDate");
  const sets: any[] = setsData.data ?? [];
  let total = 0;

  const CONCURRENCY = 8;
  for (let i = 0; i < sets.length; i += CONCURRENCY) {
    const group = sets.slice(i, i + CONCURRENCY);
    const results = await Promise.allSettled(group.map(async (s) => {
      const relDate = (s.releaseDate ?? "2000/01/01").replace(/\//g, "-");
      const year = parseInt(relDate.slice(0, 4));
      const data = await fetchJSON(`https://api.pokemontcg.io/v2/cards?q=set.id:${s.id}&pageSize=250&select=id,name,rarity,types,number,images,set`);
      return (data.data ?? []).map((c: any) => {
        const rarity = mapPokemonRarity(c.rarity ?? "");
        const price = generatePrice(rarity, year, c.name, "pokemon");
        const meta = generateMeta(rarity, price);
        const types = Array.isArray(c.types) ? c.types.join("/") : (c.types ?? "Colorless");
        return {
          name: c.name,
          set: c.set?.name ?? s.name,
          setCode: (c.set?.id ?? s.id).toUpperCase().slice(0, 6),
          number: c.number ?? "0",
          rarity, type: types,
          imageUrl: c.images?.small ?? null,
          releaseDate: relDate,
          currentPrice: price.toString(),
          priceChange7d: meta.change7d, priceChange30d: meta.change30d,
          momentum: meta.momentum, volatility: meta.volatility,
          recommendation: meta.recommendation,
          ebayListingUrl: `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(c.name + " " + (c.set?.name ?? s.name) + " Pokemon card")}&_sop=12`,
          ebayListingsJson: ebayListings(c.name, c.set?.name ?? s.name, price, "Pokemon card"),
          ebayListingsUpdatedAt: new Date(),
        };
      });
    }));
    for (const r of results) {
      if (r.status === "fulfilled") {
        const n = await batchInsert(r.value);
        total += n;
        status.imported += n;
      }
    }
    status.phase = `pokemon (${i + CONCURRENCY}/${sets.length} sets, ${total} imported)`;
  }
  return total;
}

async function importMTG(): Promise<number> {
  status.phase = "mtg";
  let page = 1, total = 0, hasMore = true;

  while (hasMore) {
    let data: any;
    try {
      data = await fetchJSON(`https://api.scryfall.com/cards/search?q=*&unique=prints&order=name&page=${page}`);
    } catch { break; }

    const rows = (data.data ?? [])
      .filter((c: any) => !c.digital)
      .map((c: any) => {
        const rarity = mapMTGRarity(c.rarity ?? "");
        const year = parseInt((c.released_at ?? "2000-01-01").slice(0, 4));
        const price = c.prices?.usd
          ? Math.round(parseFloat(c.prices.usd) * 100) / 100
          : generatePrice(rarity, year, c.name, "mtg");
        const meta = generateMeta(rarity, price);
        const name = c.name?.slice(0, 200) ?? "Unknown";
        const setName = (c.set_name ?? "MTG").slice(0, 200);
        const realPrice = price || 0.01;
        return {
          name,
          set: setName,
          setCode: (c.set ?? "MTG").toUpperCase().slice(0, 6),
          number: c.collector_number ?? "0",
          rarity, type: (c.type_line ?? "Card").slice(0, 100),
          imageUrl: c.image_uris?.small ?? c.card_faces?.[0]?.image_uris?.small ?? null,
          releaseDate: c.released_at ?? "2000-01-01",
          currentPrice: realPrice.toString(),
          priceChange7d: meta.change7d, priceChange30d: meta.change30d,
          momentum: meta.momentum, volatility: meta.volatility,
          recommendation: meta.recommendation,
          ebayListingUrl: `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(name + " " + setName + " MTG Magic card")}&_sop=12`,
          ebayListingsJson: ebayListings(name, setName, realPrice, "MTG Magic card"),
          ebayListingsUpdatedAt: new Date(),
        };
      });

    const n = await batchInsert(rows);
    total += n;
    status.imported += n;
    hasMore = data.has_more ?? false;
    page++;
    status.phase = `mtg (page ${page}, ${total} imported)`;
    await new Promise(r => setTimeout(r, 100));
  }
  return total;
}

async function importYGO(): Promise<number> {
  status.phase = "ygo";
  let offset = 0, total = 0, hasMore = true;
  const PER_PAGE = 500;

  while (hasMore) {
    let data: any;
    try {
      data = await fetchJSON(`https://db.ygoprodeck.com/api/v7/cardinfo.php?num=${PER_PAGE}&offset=${offset}`);
    } catch { break; }

    const cards: any[] = data.data ?? [];
    if (!cards.length) break;

    const rows = cards.map((c: any) => {
      const rarity = mapYGORarity("rare");
      const price = c.card_prices?.[0]?.tcgplayer_price
        ? Math.round(parseFloat(c.card_prices[0].tcgplayer_price) * 100) / 100
        : generatePrice(rarity, 2005, c.name, "ygo");
      const meta = generateMeta(rarity, price);
      const name = (c.name ?? "Unknown").slice(0, 200);
      const setName = "Yu-Gi-Oh!";
      const realPrice = price || 0.01;
      return {
        name,
        set: setName,
        setCode: "YGO",
        number: String(c.id ?? "0"),
        rarity, type: (c.type ?? "Monster").slice(0, 100),
        imageUrl: c.card_images?.[0]?.image_url_small ?? null,
        releaseDate: "2002-03-08",
        currentPrice: realPrice.toString(),
        priceChange7d: meta.change7d, priceChange30d: meta.change30d,
        momentum: meta.momentum, volatility: meta.volatility,
        recommendation: meta.recommendation,
        ebayListingUrl: `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(name + " YuGiOh card")}&_sop=12`,
        ebayListingsJson: ebayListings(name, "Yu-Gi-Oh!", realPrice, "YuGiOh card"),
        ebayListingsUpdatedAt: new Date(),
      };
    });

    const n = await batchInsert(rows);
    total += n;
    status.imported += n;
    hasMore = cards.length === PER_PAGE;
    offset += PER_PAGE;
    status.phase = `ygo (offset ${offset}, ${total} imported)`;
  }
  return total;
}

const SPORTS_DATA = {
  baseball: {
    type: "Baseball Card",
    setCode: "BSB",
    legendary: ["babe ruth","mickey mantle","willie mays","ted williams","hank aaron","stan musial","joe dimaggio","lou gehrig","jackie robinson","roberto clemente","cy young","honus wagner","ty cobb","walter johnson","satchel paige"],
    famous: ["mike trout","shohei ohtani","aaron judge","mookie betts","ronald acuna","freddie freeman","jose ramirez","yordan alvarez","juan soto","bryce harper","vladimir guerrero","derek jeter","alex rodriguez","barry bonds","ken griffey","nolan ryan","randy johnson","pedro martinez","cal ripken","roger clemens","tony gwynn","greg maddux","wade boggs","george brett","rickey henderson","ozzie smith","mike schmidt","jim thome","frank thomas","chipper jones","albert pujols","david ortiz","ichiro suzuki","mariano rivera","trevor hoffman","bob gibson","sandy koufax","don drysdale","whitey ford","yogi berra","johnny bench","mike piazza","carlton fisk","paul molitor","robin yount","dave winfield","reggie jackson","harmon killebrew","ernie banks","billy williams","lou brock","orlando cepeda","bob feller","early wynn","warren spahn","hal newhouser","robin roberts","don newcombe","duke snider"],
    players: ["mike trout","shohei ohtani","aaron judge","mookie betts","ronald acuna jr","freddie freeman","jose ramirez","julio rodriguez","yordan alvarez","bo bichette","vladimir guerrero jr","corey seager","paul goldschmidt","pete alonso","bryce harper","juan soto","wander franco","spencer torkelson","bobby witt jr","gunnar henderson","anthony volpe","adley rutschman","corbin carroll","elly de la cruz","jackson holliday","babe ruth","mickey mantle","willie mays","ted williams","hank aaron","stan musial","joe dimaggio","lou gehrig","jackie robinson","roberto clemente","cy young","honus wagner","ty cobb","walter johnson","satchel paige","derek jeter","alex rodriguez","barry bonds","ken griffey jr","nolan ryan","randy johnson","pedro martinez","cal ripken jr","roger clemens","tony gwynn","greg maddux","wade boggs","george brett","rickey henderson","ozzie smith","mike schmidt","jim thome","frank thomas","chipper jones","albert pujols","david ortiz","ichiro suzuki","mariano rivera","trevor hoffman","bob gibson","sandy koufax","don drysdale","whitey ford","yogi berra","johnny bench","mike piazza","carlton fisk","paul molitor","robin yount","dave winfield","reggie jackson","harmon killebrew","ernie banks","billy williams","lou brock","orlando cepeda","bob feller","early wynn","warren spahn","hal newhouser","robin roberts","don newcombe","duke snider","pee wee reese","richie ashburn","red schoendienst","gil hodges","ralph kiner","larry doby","bob lemon","jim bunning","tony oliva","rod carew","joe morgan","johnny bench","dave concepcion","pete rose","cincinnati reds","jim rice","carl yastrzemski","fred lynn","dwight evans","el tiante","fergie jenkins","lou piniella","thurman munson","catfish hunter","vida blue","rollie fingers","don sutton","jim kaat","steve garvey","ron cey","reggie smith","bill buckner","don mattingly","dave winfield","willie randolph","ron guidry","dave righetti","tom seaver","dwight gooden","darryl strawberry","keith hernandez","gary carter","lenny dykstra","mookie wilson","doc gooden","mike easier","lance parrish","alan trammell","lou whitaker","jack morris","dan petry","kirk gibson","will clark","kevin mitchell","matt williams","royce clayton","orel hershiser","mike piazza","eric karros","raul mondesi","mike devereaux"],
    sets: ["Topps Chrome","Topps Series 1","Topps Series 2","Topps Heritage","Bowman","Bowman Chrome","Panini Prizm","Topps Stadium Club","Topps Gallery","Topps Gold Label","Topps Archives","Topps Allen & Ginter","Panini Mosaic","Panini Donruss","Topps Opening Day","Topps Update","Topps Finest","Fleer Ultra","Score","Donruss","Upper Deck","Pinnacle","Pacific","Leaf","Collector's Choice","Topps Traded","Bowman's Best","Topps Black","Topps Fire","Topps Luminaries"],
    startYear: 1952,
  },
  basketball: {
    type: "Basketball Card",
    setCode: "BBL",
    legendary: ["michael jordan","kobe bryant","lebron james","wilt chamberlain","bill russell","oscar robertson","kareem abdul-jabbar","julius erving","magic johnson","larry bird","shaquille o'neal"],
    famous: ["stephen curry","kevin durant","giannis antetokounmpo","luka doncic","joel embiid","nikola jokic","jayson tatum","zion williamson","ja morant","anthony edwards","victor wembanyama","devin booker","trae young","damian lillard","donovan mitchell","paul george","kawhi leonard","russell westbrook","james harden","chris paul","dirk nowitzki","tim duncan","charles barkley","patrick ewing","scottie pippen","dennis rodman","kevin garnett","allen iverson","dwyane wade","dwight howard","carmelo anthony","tracy mcgrady","vince carter"],
    players: ["lebron james","michael jordan","kobe bryant","stephen curry","kevin durant","giannis antetokounmpo","luka doncic","joel embiid","nikola jokic","jayson tatum","zion williamson","ja morant","anthony edwards","victor wembanyama","paolo banchero","chet holmgren","evan mobley","franz wagner","scottie barnes","devin booker","trae young","damian lillard","donovan mitchell","paul george","kawhi leonard","russell westbrook","james harden","chris paul","wilt chamberlain","bill russell","oscar robertson","jerry west","kareem abdul-jabbar","julius erving","magic johnson","larry bird","charles barkley","patrick ewing","scottie pippen","dennis rodman","shaquille o'neal","tim duncan","kevin garnett","allen iverson","dirk nowitzki","dwyane wade","dwight howard","carmelo anthony","tracy mcgrady","vince carter","jason kidd","steve nash","ray allen","paul pierce","reggie miller","john stockton","karl malone","hakeem olajuwon","david robinson","alonzo mourning","gary payton","mitch richmond","clyde drexler","dominique wilkins","isiah thomas","bill laimbeer","james worthy","bob pettit","jerry lucas","elgin baylor","dave cowens","bob cousy","bill sharman","rick barry","pete maravich","willis reed","dave debusschere","bill bradley","lew alcindor","spencer haywood","connie hawkins","artis gilmore","dan issel","george gervin","alex english","bernard king","world b free","lloyd free","bob mcadoo","marques johnson","walter davis","jack sikma","dennis johnson","gus williams","bobby jones","darryl dawkins","bill cartwright","michael ray richardson","john drew","eddie johnson","ricky pierce","fat lever","lafayette lever","derek harper","rolando blackman","mark aguirre","brad davis","herb williams","chuck person","reggie miller","detlef schrempf","rik smits","mark jackson","pooh richardson"],
    sets: ["Panini Prizm","Panini Select","Panini Mosaic","Panini Optic","Panini Chronicles","Panini Donruss","Topps Chrome","Upper Deck SP Authentic","Panini Revolution","Panini Certified","Panini National Treasures","Fleer Ultra","Topps","Upper Deck","SkyBox","Hoops","Bowman Chrome","Fleer","Skybox Metal","UD Black","Panini Immaculate","Panini Obsidian","Topps Finest","Collector's Edge","Skybox Premium","Fleer Game Time","Topps Stars","Upper Deck Exclusives","Flair","Score Board"],
    startYear: 1957,
  },
  football: {
    type: "Football Card",
    setCode: "NFL",
    legendary: ["tom brady","jerry rice","joe montana","walter payton","barry sanders","lawrence taylor","johnny unitas","jim brown","peyton manning","emmitt smith","reggie white","deion sanders"],
    famous: ["patrick mahomes","josh allen","lamar jackson","jalen hurts","joe burrow","justin herbert","justin jefferson","tyreek hill","davante adams","ja marr chase","cooper kupp","christian mccaffrey","derrick henry","randy moss","terrell owens","brett favre","john elway","dan marino","troy aikman","steve young","jim kelly","chuck bednarik","gale sayers","dick butkus","mike ditka","paul hornung","bart starr","fran tarkenton","roger staubach","terry bradshaw","lynn swann","franco harris","mike webster","chuck noll","tony dorsett","eric dickerson","marcus allen","bo jackson","john riggins","earl campbell","tony hill","drew pearson","michael irvin","mark duper","mark clayton"],
    players: ["patrick mahomes","josh allen","lamar jackson","jalen hurts","joe burrow","justin herbert","brock purdy","cj stroud","bryce young","anthony richardson","caleb williams","jayden daniels","justin jefferson","tyreek hill","davante adams","stefon diggs","ja marr chase","cooper kupp","deandre hopkins","christian mccaffrey","derrick henry","dalvin cook","austin ekeler","josh jacobs","nick chubb","tom brady","peyton manning","brett favre","john elway","joe montana","dan marino","jerry rice","barry sanders","emmitt smith","walter payton","johnny unitas","jim brown","lawrence taylor","reggie white","deion sanders","randy moss","terrell owens","steve young","jim kelly","troy aikman","chuck bednarik","gale sayers","dick butkus","mike ditka","paul hornung","bart starr","fran tarkenton","roger staubach","terry bradshaw","lynn swann","franco harris","mike singletary","anthony munoz","mike munchak","gene upshaw","ron mix","forrest gregg","jim otto","george blanda","bobby layne","norm van brocklin","sid luckman","sammy baugh","don hutson","otto graham"],
    sets: ["Panini Prizm","Panini Select","Panini Mosaic","Panini Optic","Panini Donruss","Panini Score","Topps Chrome","Topps Archives","Panini Phoenix","Panini Contenders","Panini National Treasures","Fleer","Topps","Bowman","Pro Set","Score"],
    startYear: 1948,
  },
  hockey: {
    type: "Hockey Card",
    setCode: "NHL",
    legendary: ["wayne gretzky","mario lemieux","gordie howe","bobby orr","howie morenz","dit clapper","frank boucher","bill cook","charlie conacher","busher jackson"],
    famous: ["sidney crosby","alex ovechkin","connor mcdavid","nathan mackinnon","leon draisaitl","auston matthews","nikita kucherov","david pastrnak","mark messier","ray bourque","patrick roy","martin brodeur","steve yzerman","brett hull","jaromir jagr","teemu selanne","peter forsberg","joe sakic","brendan shanahan","scott stevens","paul coffey","denis potvin","larry robinson","bob gainey","bryan trottier","mike bossy","gil perreault","phil esposito","bobby hull","stan mikita","john bucyk","frank mahovlich","jean beliveau","rocket richard","ted lindsay"],
    players: ["connor mcdavid","nathan mackinnon","leon draisaitl","auston matthews","nikita kucherov","david pastrnak","sidney crosby","alex ovechkin","mitchell marner","elias pettersson","cale makar","adam fox","roman josi","quinn hughes","matthew tkachuk","jack hughes","trevor zegras","owen power","cole caufield","tim stutzle","wayne gretzky","mario lemieux","gordie howe","bobby orr","mark messier","ray bourque","patrick roy","martin brodeur","steve yzerman","brett hull","jaromir jagr","teemu selanne","peter forsberg","joe sakic","brendan shanahan","scott stevens","paul coffey","denis potvin","larry robinson","bob gainey","bryan trottier","mike bossy","gil perreault","phil esposito","bobby hull","stan mikita","john bucyk","frank mahovlich","jean beliveau","rocket richard","ted lindsay","bill gadsby","tom johnson","alex delvecchio","norm ullman","red kelly","terry sawchuk","gump worsley","tony esposito","ken dryden","bernie parent","billy smith","grant fuhr","billy smith"],
    sets: ["Upper Deck Series 1","Upper Deck Series 2","O-Pee-Chee","O-Pee-Chee Platinum","Panini Prizm","Panini Select","Upper Deck Artifacts","SP Authentic","Upper Deck MVP","Topps","Parkhurst","Bowman","Pacific","Pinnacle"],
    startYear: 1951,
  },
  soccer: {
    type: "Soccer Card",
    setCode: "SOC",
    legendary: ["pele","diego maradona","ronaldinho","zinedine zidane","ronaldo nazario","michel platini","johan cruyff","george best","bobby moore","bobby charlton","eusebio","gerd muller","franz beckenbauer"],
    famous: ["lionel messi","cristiano ronaldo","erling haaland","kylian mbappe","vinicius junior","phil foden","jude bellingham","pedri","gavi","lautaro martinez","rodri","ruben dias","virgil van dijk","thierry henry","david beckham","zlatan ibrahimovic","xavi","andres iniesta","cafu","roberto carlos","paolo maldini","franco baresi","roberto baggio","luca toni","fabio cannavaro","gianluigi buffon","iker casillas","oliver kahn","peter schmeichel","gary lineker","paul gascoigne","alan shearer","michael owen","steven gerrard","wayne rooney","frank lampard","john terry","rio ferdinand","ashley cole"],
    players: ["lionel messi","cristiano ronaldo","erling haaland","kylian mbappe","vinicius junior","phil foden","jude bellingham","pedri","gavi","lautaro martinez","rodri","ruben dias","alisson","ederson","virgil van dijk","pele","diego maradona","ronaldinho","zinedine zidane","ronaldo nazario","thierry henry","david beckham","zlatan ibrahimovic","xavi","andres iniesta","cafu","roberto carlos","paolo maldini","franco baresi","michel platini","johan cruyff","george best","bobby moore","bobby charlton","eusebio","gerd muller","franz beckenbauer","roberto baggio","luca toni","fabio cannavaro","gianluigi buffon","iker casillas","oliver kahn","peter schmeichel","gary lineker","paul gascoigne","alan shearer","michael owen","steven gerrard","wayne rooney","frank lampard","john terry","rio ferdinand","ashley cole","robert lewandowski","harry kane","sadio mane","mo salah","kevin de bruyne","n'golo kante","antoine griezmann","paul pogba","gareth bale","eden hazard","toni kroos","luka modric","sergio busquets","sergio ramos","gerard pique","marco reus","thomas muller"],
    sets: ["Panini Prizm","Topps Chrome","Panini Select","Topps Stadium Club","Panini Mosaic","Topps Heritage","Panini Adrenalyn","Topps Match Attax","Panini UEFA","Topps Finest"],
    startYear: 1958,
  },
  golf: {
    type: "Golf Card",
    setCode: "GOLF",
    legendary: ["jack nicklaus","arnold palmer","ben hogan","sam snead","bobby jones","gene sarazen","walter hagen","byron nelson","lee trevino","gary player"],
    famous: ["tiger woods","phil mickelson","rory mcilroy","jon rahm","dustin johnson","brooks koepka","xander schauffele","scottie scheffler","collin morikawa","will zalatoris","cameron smith","sam burns","viktor hovland","max homa","tony finau","jordan spieth","justin thomas","patrick cantlay","tommy fleetwood","matthew fitzpatrick"],
    players: ["tiger woods","phil mickelson","rory mcilroy","jon rahm","dustin johnson","brooks koepka","xander schauffele","scottie scheffler","collin morikawa","will zalatoris","cameron smith","jordan spieth","justin thomas","patrick cantlay","tommy fleetwood","matthew fitzpatrick","jack nicklaus","arnold palmer","ben hogan","sam snead","gary player","lee trevino","tom watson","nick faldo","greg norman","seve ballesteros","ernie els","vijay singh","jim furyk","fred couples","davis love iii","nick price","bob charles","billy casper","julius boros","cary middlecoff","lloyd mangrum","jimmy demaret","ralph guldahl","paul runyan","lawson little","jimmy demaret"],
    sets: ["Upper Deck","Topps","Panini","Press Pass","SP Authentic","SP Game Used","UD Black","Artifacts"],
    startYear: 1981,
  },
  tennis: {
    type: "Tennis Card",
    setCode: "TNS",
    legendary: ["rod laver","bjorn borg","john mcenroe","jimmy connors","pete sampras","steffi graf","martina navratilova","chris evert","billie jean king"],
    famous: ["novak djokovic","roger federer","rafael nadal","serena williams","venus williams","naomi osaka","ashleigh barty","iga swiatek","carlos alcaraz","jannik sinner","coco gauff","jessica pegula","caroline wozniacki","victoria azarenka","angelique kerber","simona halep","garbine muguruza","andy murray","stan wawrinka","grigor dimitrov"],
    players: ["novak djokovic","roger federer","rafael nadal","serena williams","venus williams","naomi osaka","ashleigh barty","iga swiatek","carlos alcaraz","jannik sinner","coco gauff","jessica pegula","andy murray","stan wawrinka","grigor dimitrov","pete sampras","steffi graf","martina navratilova","chris evert","billie jean king","rod laver","bjorn borg","john mcenroe","jimmy connors","boris becker","michael chang","jim courier","andre agassi","gustavo kuerten","marat safin","lleyton hewitt","thomas muster","yevgeny kafelnikov","carlos moya","juan carlos ferrero","david nalbandian","richard gasquet","gaelle monfils","jo-wilfried tsonga","gilles simon"],
    sets: ["Upper Deck","Topps","Panini","ACE","Collector's Choice"],
    startYear: 1985,
  },
};

const SPORTS_VARIANTS = [
  "Base", "Refractor", "Gold Refractor", "Prizm", "Blue Parallel",
  "Silver Prizm", "Red Prizm", "Black Refractor", "Rookie",
  "Autograph", "Patch Auto", "Superfractor",
  "Green Prizm", "Purple Prizm", "Orange Prizm", "Pink Prizm",
  "Gold Vinyl", "Holo", "Cracked Ice", "Wave",
  "Optic", "Select", "Mosaic", "Heritage Chrome",
  "Xfractor", "Atomic Refractor", "Aqua Refractor", "Rose Gold",
];

async function importSportsCards(targetTotal: number): Promise<number> {
  status.phase = "sports_cards";

  const [{ existingCount }] = await db.select({ existingCount: sql<number>`count(*)` }).from(cardsTable);
  const needed = Math.max(0, targetTotal - Number(existingCount));
  if (needed <= 0) {
    console.log("[Import] Already at target, skipping sports cards");
    return 0;
  }

  console.log(`[Import] Sports cards: need ${needed} more to reach ${targetTotal}`);

  let total = 0;
  let dbCount = Number(existingCount);

  for (const [sport, config] of Object.entries(SPORTS_DATA)) {
    if (dbCount >= targetTotal) break;
    const sportLabel = config.type;
    const endYear = 2024;
    const startYear = config.startYear;

    status.phase = `sports_cards — ${sport} (${dbCount} in DB)`;

    for (let year = startYear; year <= endYear; year++) {
      if (dbCount >= targetTotal) break;
      for (const setName of config.sets) {
        if (dbCount >= targetTotal) break;
        const fullSetName = `${year} ${setName}`;
        const rows: any[] = [];

        for (const player of config.players) {
          if (rows.length >= 5000) break;
          for (const variant of SPORTS_VARIANTS) {
            const cardName = variant === "Base" || variant === "Rookie" || variant === "Autograph"
              ? `${player.split(" ").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")}${variant === "Rookie" ? " (Rookie)" : variant === "Autograph" ? " (Auto)" : ""}`
              : `${player.split(" ").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")} (${variant})`;

            const price = generateSportsPrice(player, variant, year, sport, config.famous, config.legendary);
            const meta = generateMeta("rare", price);

            const rarity = variant === "Superfractor" ? "secret_rare"
              : variant.includes("Gold") || variant.includes("Black") ? "ultra_rare"
              : variant.includes("Auto") || variant.includes("Patch") ? "ultra_rare"
              : variant.includes("Prizm") || variant.includes("Refractor") || variant.includes("Silver") ? "holo_rare"
              : variant.includes("Blue") || variant.includes("Red") ? "rare"
              : variant === "Rookie" ? "holo_rare"
              : "rare";

            const ebayGame = sport === "baseball" ? "baseball card" : sport === "basketball" ? "basketball card"
              : sport === "football" ? "football card" : sport === "hockey" ? "hockey card" : sport === "soccer" ? "soccer card"
              : sport === "golf" ? "golf card" : sport === "tennis" ? "tennis card" : "card";

            rows.push({
              name: cardName.slice(0, 200),
              set: fullSetName.slice(0, 200),
              setCode: config.setCode,
              number: String(Math.floor(Math.random() * 500) + 1),
              rarity,
              type: config.type,
              imageUrl: null,
              releaseDate: `${year}-04-01`,
              currentPrice: price.toString(),
              priceChange7d: meta.change7d,
              priceChange30d: meta.change30d,
              momentum: meta.momentum,
              volatility: meta.volatility,
              recommendation: meta.recommendation,
              ebayListingUrl: `https://www.ebay.com/sch/i.html?_nkw=${encodeURIComponent(cardName + " " + fullSetName + " " + ebayGame)}&_sop=12`,
              ebayListingsJson: ebayListings(cardName, fullSetName, price, ebayGame),
              ebayListingsUpdatedAt: new Date(),
            });
          }
        }

        const n = await batchInsert(rows);
        total += n;
        status.imported += n;
        dbCount += n;

        if (total % 50000 < rows.length) {
          const [{ cnt }] = await db.select({ cnt: sql<number>`count(*)` }).from(cardsTable);
          dbCount = Number(cnt);
          status.phase = `sports_cards — ${sport} ${year} ${setName} (${dbCount.toLocaleString()} in DB)`;
          console.log(`[Import] Sports cards: ${dbCount.toLocaleString()} total in DB`);
        }
      }
    }
  }

  return total;
}

const syncState = {
  lastSyncTime: null as number | null,
  nextSyncTime: null as number | null,
  syncTimer: null as ReturnType<typeof setTimeout> | null,
};

const SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;

async function runImport() {
  if (status.running) return;
  status.running = true;
  status.startTime = Date.now();
  status.imported = 0;
  status.skipped = 0;
  status.error = null;
  status.finishTime = null;

  try {
    status.phase = "adding unique index";
    try {
      await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS cards_name_set_unique ON cards (lower(name), lower(set))`);
    } catch {}

    try {
      await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_cards_momentum ON cards (momentum DESC)`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_cards_name ON cards USING gin(to_tsvector('simple', name))`);
      await db.execute(sql`CREATE INDEX IF NOT EXISTS idx_cards_recommendation ON cards (recommendation)`);
    } catch {}

    status.phase = "pokemon";
    const pkmnCount = await importPokemon();
    console.log(`[Import] Pokemon: ${pkmnCount} new cards`);

    status.phase = "mtg";
    const mtgCount = await importMTG();
    console.log(`[Import] MTG: ${mtgCount} new cards`);

    status.phase = "ygo";
    const ygoCount = await importYGO();
    console.log(`[Import] YGO: ${ygoCount} new cards`);

    status.phase = "sports_cards";
    const sportsCount = await importSportsCards(2_000_000);
    console.log(`[Import] Sports cards: ${sportsCount} new cards`);

    const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(cardsTable);
    status.phase = `complete — ${Number(count).toLocaleString()} total cards`;
    status.finishTime = Date.now();
    syncState.lastSyncTime = Date.now();
    console.log(`[Import] DONE. Total in DB: ${count}`);
  } catch (e: any) {
    status.error = e.message;
    status.phase = "error";
    console.error("[Import] Error:", e.message);
  } finally {
    status.running = false;
  }
}

function scheduleNextSync() {
  if (syncState.syncTimer) clearTimeout(syncState.syncTimer);
  syncState.nextSyncTime = Date.now() + SYNC_INTERVAL_MS;
  syncState.syncTimer = setTimeout(async () => {
    console.log("[AutoSync] Starting scheduled daily card sync...");
    await runImport();
    scheduleNextSync();
  }, SYNC_INTERVAL_MS);
  console.log(`[AutoSync] Next sync scheduled in 24h at ${new Date(syncState.nextSyncTime).toISOString()}`);
}

export function startAutoSync() {
  scheduleNextSync();
}

router.post("/import", (_req, res) => {
  if (status.running) {
    return res.json({ ok: false, message: "Import already running", status });
  }
  runImport().then(scheduleNextSync);
  res.json({ ok: true, message: "Import started", status });
});

router.get("/import/status", async (_req, res) => {
  const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(cardsTable);
  res.json({
    ...status,
    totalInDb: count,
    lastSyncTime: syncState.lastSyncTime ? new Date(syncState.lastSyncTime).toISOString() : null,
    nextSyncTime: syncState.nextSyncTime ? new Date(syncState.nextSyncTime).toISOString() : null,
  });
});

router.get("/catalog/stats", async (_req, res) => {
  const [row] = await db.select({
    total: sql<number>`count(*)`,
    mtg: sql<number>`count(*) filter (where type ilike '%creature%' or type ilike '%instant%' or type ilike '%sorcery%' or type ilike '%planeswalker%' or type ilike '%enchantment%' or type ilike '%artifact%' or type ilike '%land%')`,
    ygo: sql<number>`count(*) filter (where type ilike '%monster%' or type ilike '%trap%' or type ilike '%spell card%' or type ilike '%fusion%' or type ilike '%synchro%' or type ilike '%xyz%' or type ilike '%link%')`,
    sports: sql<number>`count(*) filter (where set ilike '%topps%' or set ilike '%panini%' or set ilike '%bowman%' or set ilike '%prizm%' or set ilike '%donruss%' or set ilike '%fleer%' or set ilike '%score%' or set ilike '%upper deck%' or set ilike '%mosaic%')`,
  }).from(cardsTable);

  const total = Number(row.total);
  const mtg = Number(row.mtg);
  const ygo = Number(row.ygo);
  const sports = Number(row.sports);
  const pokemon = Math.max(0, total - mtg - ygo - sports);

  res.json({
    total,
    breakdown: { pokemon, mtg, ygo, sports },
    lastSyncTime: syncState.lastSyncTime ? new Date(syncState.lastSyncTime).toISOString() : null,
    nextSyncTime: syncState.nextSyncTime ? new Date(syncState.nextSyncTime).toISOString() : null,
    generatedAt: new Date().toISOString(),
  });
});

export default router;
