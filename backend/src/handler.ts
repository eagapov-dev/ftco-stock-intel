// Single Lambda, internal router. One function handles all REST routes
// (per the assignment's "don't over-engineer" guidance). API Gateway HTTP API
// (payload v2) event shape.

import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from "aws-lambda";
import { getStock } from "./routes/stocks.js";
import { postAnalyse } from "./routes/analyse.js";
import { getMarketOverview } from "./routes/overview.js";
import { getWatchlist, putWatchlist } from "./routes/watchlist.js";
import { bad, corsPreflight } from "./lib/http-response.js";

export const handler = async (
  event: APIGatewayProxyEventV2
): Promise<APIGatewayProxyResultV2> => {
  const method = event.requestContext?.http?.method ?? "GET";
  const path = event.rawPath ?? "/";
  if (method === "OPTIONS") return corsPreflight();

  // Cognito JWT subject (present when authorizer attached).
  const sub = (event.requestContext as any)?.authorizer?.jwt?.claims?.sub as string | undefined;

  try {
    // GET /stocks/{ticker}
    const stockMatch = path.match(/^\/stocks\/([^/]+)$/);
    if (method === "GET" && stockMatch) return await getStock(decodeURIComponent(stockMatch[1]));

    // POST /analyse
    if (method === "POST" && path === "/analyse") return await postAnalyse(event.body ?? null);

    // GET /market-overview?sector=
    if (method === "GET" && path === "/market-overview") {
      return await getMarketOverview(event.queryStringParameters?.sector);
    }

    // GET/POST /watchlist
    if (path === "/watchlist") {
      if (method === "GET") return await getWatchlist(sub);
      if (method === "POST") return await putWatchlist(sub, event.body ?? null);
    }

    return bad(`Not found: ${method} ${path}`, 404);
  } catch (err) {
    console.error("[handler] unhandled error:", err);
    return bad("Internal error", 500);
  }
};
