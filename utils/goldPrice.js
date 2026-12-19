let _cachedEgpPerOz = null;
let _cacheTime = 0;
const CACHE_TTL = 60 * 60 * 1000; // 1 hour

export const TROY_OZ_GRAMS = 31.1035;
export const KARAT_OPTIONS = [18, 21, 22, 24];

export function karatPurity(karat) {
  return karat / 24;
}

// Value in EGP given the gold price per troy oz already in EGP
export function calcGoldValueEgp(grams, karat, goldEgpPerOz) {
  if (!goldEgpPerOz || !grams) return null;
  return (goldEgpPerOz / TROY_OZ_GRAMS) * karatPurity(karat) * grams;
}

// Price per single gram in EGP for a given karat
export function goldGramPriceEgp(karat, goldEgpPerOz) {
  if (!goldEgpPerOz) return null;
  return (goldEgpPerOz / TROY_OZ_GRAMS) * karatPurity(karat);
}

// Primary source: @fawazahmed0/currency-api — free, no key, CDN-backed, returns XAU in EGP
async function _fetchFromFawaz() {
  const urls = [
    'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/xau.json',
    'https://latest.currency-api.pages.dev/v1/currencies/xau.json',
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) continue;
      const data = await res.json();
      const egpPerOz = data?.xau?.egp;
      if (egpPerOz && !isNaN(egpPerOz) && egpPerOz > 0) return egpPerOz;
    } catch {
      // try next URL
    }
  }
  return null;
}

// Fallback: exchangerate.host (XAU as base, returns how many EGP per 1 XAU)
async function _fetchFromExchangeRateHost() {
  const res = await fetch(
    'https://api.exchangerate.host/convert?from=XAU&to=EGP&amount=1',
    { headers: { Accept: 'application/json' } }
  );
  const data = await res.json();
  const price = data?.result;
  if (price && !isNaN(price) && price > 0) return price;
  return null;
}

export async function fetchGoldPriceEgpPerOz() {
  if (_cachedEgpPerOz && Date.now() - _cacheTime < CACHE_TTL) {
    return _cachedEgpPerOz;
  }

  let price = await _fetchFromFawaz();

  if (!price) {
    try {
      price = await _fetchFromExchangeRateHost();
    } catch {
      // ignore
    }
  }

  if (price) {
    _cachedEgpPerOz = price;
    _cacheTime = Date.now();
    return price;
  }

  if (_cachedEgpPerOz) return _cachedEgpPerOz; // stale cache beats nothing
  throw new Error('Could not fetch gold price');
}

export function isGoldPriceCached() {
  return !!_cachedEgpPerOz;
}
