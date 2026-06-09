// Cognito configuration. These are public identifiers (they ship in the JS
// bundle by design - they are not secrets); override via Vite env vars if you
// redeploy the stack into a different account/region.
export const COGNITO = {
  userPoolId: (import.meta.env.VITE_COGNITO_USER_POOL_ID as string | undefined) ?? "eu-central-1_XIb2SAvVs",
  clientId: (import.meta.env.VITE_COGNITO_CLIENT_ID as string | undefined) ?? "2g36d81a54tce87288dibgjdb2",
};
