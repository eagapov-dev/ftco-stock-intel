// GET/POST /watchlist - per-user watchlist, keyed by Cognito subject claim.
// Reuses the main DynamoDB table. Bonus feature (Cognito-protected).

import { docClient, TABLE } from "../services/cache.js";
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { ok, bad } from "../lib/http-response.js";

function userPk(sub: string): string {
  return `WATCHLIST#${sub}`;
}

export async function getWatchlist(sub: string | undefined) {
  if (!sub) return bad("Unauthorized", 401);
  try {
    const res = await docClient.send(new GetCommand({ TableName: TABLE, Key: { pk: userPk(sub) } }));
    return ok({ tickers: (res.Item?.tickers as string[]) ?? [] });
  } catch (err) {
    console.warn("[watchlist] get failed:", err);
    return bad("Failed to read watchlist", 502);
  }
}

export async function putWatchlist(sub: string | undefined, rawBody: string | null) {
  if (!sub) return bad("Unauthorized", 401);
  let tickers: string[];
  try {
    const parsed = rawBody ? JSON.parse(rawBody) : {};
    tickers = (parsed.tickers ?? []).filter((t: string) => /^[A-Za-z.\-]{1,10}$/.test(t)).slice(0, 50);
  } catch {
    return bad("Invalid JSON body");
  }
  try {
    await docClient.send(new PutCommand({ TableName: TABLE, Item: { pk: userPk(sub), tickers } }));
    return ok({ tickers });
  } catch (err) {
    console.warn("[watchlist] put failed:", err);
    return bad("Failed to save watchlist", 502);
  }
}
