export type TrackedCoin = {
  id: string;
  name: string;
  symbol: string;
  coingeckoId: string;
  wsSymbol: string;
};

export const trackedCoins: TrackedCoin[] = [
  {
    id: "btc",
    name: "Bitcoin",
    symbol: "BTC",
    coingeckoId: "bitcoin",
    wsSymbol: "btcusdt"
  },
  {
    id: "eth",
    name: "Ethereum",
    symbol: "ETH",
    coingeckoId: "ethereum",
    wsSymbol: "ethusdt"
  },
  {
    id: "sol",
    name: "Solana",
    symbol: "SOL",
    coingeckoId: "solana",
    wsSymbol: "solusdt"
  },
  {
    id: "bnb",
    name: "BNB",
    symbol: "BNB",
    coingeckoId: "binancecoin",
    wsSymbol: "bnbusdt"
  },
  {
    id: "xrp",
    name: "XRP",
    symbol: "XRP",
    coingeckoId: "ripple",
    wsSymbol: "xrpusdt"
  },
  {
    id: "ada",
    name: "Cardano",
    symbol: "ADA",
    coingeckoId: "cardano",
    wsSymbol: "adausdt"
  }
];