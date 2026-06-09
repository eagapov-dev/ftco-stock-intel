// Reads secrets (API keys) from SSM Parameter Store at runtime, cached in
// memory for the lifetime of the warm Lambda container so we hit SSM at most
// once per cold start. Parameter NAMES come from env; their VALUES never appear
// in the template, CI, or the repo.
//
// Resolution order per key:
//   1. direct env var (handy for `sam local` / tests)        e.g. GEMINI_KEY
//   2. SSM parameter named by the *_PARAM env var (SecureString)
//   3. empty string -> callers treat as "no key" and degrade gracefully

import { SSMClient, GetParameterCommand } from "@aws-sdk/client-ssm";

const ssm = new SSMClient({});
const cache = new Map<string, string>();

async function fromSsm(name: string): Promise<string> {
  try {
    const res = await ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true }));
    return res.Parameter?.Value ?? "";
  } catch (err) {
    console.warn(`[secrets] SSM read failed for ${name}:`, err);
    return "";
  }
}

/**
 * Resolve a secret by logical name. `directEnv` is an optional plain env var
 * checked first; `paramEnv` names the env var that holds the SSM parameter name.
 */
export async function getSecret(directEnv: string, paramEnv: string): Promise<string> {
  const cacheKey = `${directEnv}|${paramEnv}`;
  const cached = cache.get(cacheKey);
  if (cached !== undefined) return cached;

  let value = process.env[directEnv] ?? "";
  if (!value) {
    const paramName = process.env[paramEnv];
    if (paramName) value = await fromSsm(paramName);
  }
  cache.set(cacheKey, value);
  return value;
}
