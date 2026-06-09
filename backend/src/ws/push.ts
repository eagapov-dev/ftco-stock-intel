// WebSocket message handler - client sends {action:"subscribe",ticker}, we
// reply with the latest quote. Polling-based live updates (bonus feature).

import { ApiGatewayManagementApiClient, PostToConnectionCommand } from "@aws-sdk/client-apigatewaymanagementapi";
import { fetchYahooQuote } from "../services/yahoo.js";
import { getCache, setCache, keys, isStale } from "../services/cache.js";
import { quoteTtlSeconds } from "../lib/marketHours.js";
import type { Quote } from "../lib/types.js";

export const handler = async (event: any) => {
  const connectionId = event.requestContext?.connectionId;
  const domain = event.requestContext?.domainName;
  const stage = event.requestContext?.stage;
  if (!connectionId || !domain) return { statusCode: 400, body: "bad request" };

  let ticker = "AAPL";
  try {
    const body = event.body ? JSON.parse(event.body) : {};
    if (typeof body.ticker === "string") ticker = body.ticker.toUpperCase();
  } catch { /* keep default */ }

  let quote: Quote | null = null;
  const cached = await getCache<Quote>(keys.quote(ticker));
  if (cached && !isStale(cached)) {
    quote = cached.value;
  } else {
    quote = await fetchYahooQuote(ticker).catch(() => cached?.value ?? null);
    if (quote) await setCache(keys.quote(ticker), quote, quoteTtlSeconds());
  }

  const client = new ApiGatewayManagementApiClient({ endpoint: `https://${domain}/${stage}` });
  try {
    await client.send(new PostToConnectionCommand({
      ConnectionId: connectionId,
      Data: Buffer.from(JSON.stringify({ type: "quote", quote })),
    }));
  } catch (err) {
    console.warn("[ws] push failed:", err);
  }
  return { statusCode: 200, body: "sent" };
};
