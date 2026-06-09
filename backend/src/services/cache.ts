// DynamoDB-backed cache. Single table keyed by pk, numeric expiresAt wired to
// DynamoDB TTL for auto-eviction. staleAfter enables stale-while-revalidate.
// DynamoDB over S3: native TTL, O(1) key access, same table backs watchlist.

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";

const TABLE = process.env.TABLE_NAME ?? "StockIntel";
const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}));

export interface CacheEntry<T> {
  value: T;
  asOf: number;
  staleAfter: number;
}

export const keys = {
  // v2: /stocks now caches { quote, candles } together (was a bare quote).
  // Bumping the prefix retires every pre-v2 entry at once - the old keys are no
  // longer read, the warm-up writes the new shape, and stale rows expire via TTL.
  // This is why no manual cache wipe is needed when the cached shape changes.
  quote: (t: string) => `QUOTE#v2#${t.toUpperCase()}`,
  fundamentals: (t: string) => `FUND#${t.toUpperCase()}`,
  macro: (s: string) => `MACRO#${s.toUpperCase()}`,
  ai: (hash: string) => `AI#${hash}`,
};

export async function getCache<T>(pk: string): Promise<CacheEntry<T> | null> {
  try {
    const res = await doc.send(new GetCommand({ TableName: TABLE, Key: { pk } }));
    if (!res.Item) return null;
    return {
      value: res.Item.value as T,
      asOf: res.Item.asOf as number,
      staleAfter: res.Item.staleAfter as number,
    };
  } catch (err) {
    console.warn(`[cache] get failed for ${pk}:`, err);
    return null; // cache failure must never break the request path
  }
}

export async function setCache<T>(pk: string, value: T, ttlSeconds: number): Promise<void> {
  const now = Date.now();
  const expiresAt = Math.floor(now / 1000) + ttlSeconds; // epoch seconds for DDB TTL
  try {
    await doc.send(new PutCommand({
      TableName: TABLE,
      Item: { pk, value, asOf: now, staleAfter: now + ttlSeconds * 1000, expiresAt },
    }));
  } catch (err) {
    console.warn(`[cache] set failed for ${pk}:`, err);
  }
}

export function isStale<T>(entry: CacheEntry<T>): boolean {
  return Date.now() > entry.staleAfter;
}

export { doc as docClient, TABLE };
