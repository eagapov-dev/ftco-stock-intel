// Helpers for building API Gateway HTTP responses with CORS.

import type { ResponseMeta } from "./types.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Content-Type": "application/json",
};

export function ok(data: unknown, meta?: Partial<ResponseMeta>) {
  return {
    statusCode: 200,
    headers: CORS,
    body: JSON.stringify({ data, meta: meta ?? null }),
  };
}

export function bad(message: string, statusCode = 400) {
  return { statusCode, headers: CORS, body: JSON.stringify({ error: message }) };
}

export function corsPreflight() {
  return { statusCode: 204, headers: CORS, body: "" };
}
