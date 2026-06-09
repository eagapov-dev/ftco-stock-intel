// Thin wrapper over amazon-cognito-identity-js. All Cognito specifics live here;
// the rest of the app deals only with the small async API below. The SDK
// persists tokens in localStorage, so a page reload keeps the user signed in.
import {
  CognitoUserPool, CognitoUser, AuthenticationDetails, CognitoUserAttribute,
  type CognitoUserSession,
} from "amazon-cognito-identity-js";
import { COGNITO } from "./config.js";

const pool = new CognitoUserPool({ UserPoolId: COGNITO.userPoolId, ClientId: COGNITO.clientId });

export interface AuthUser { email: string; idToken: string; }

function userFor(email: string): CognitoUser {
  return new CognitoUser({ Username: email, Pool: pool });
}

/** Register. Cognito emails a confirmation code (AutoVerifiedAttributes: email). */
export function signUp(email: string, password: string): Promise<void> {
  return new Promise((resolve, reject) => {
    pool.signUp(email, password, [new CognitoUserAttribute({ Name: "email", Value: email })], [], (err) => {
      if (err) reject(err); else resolve();
    });
  });
}

export function confirmSignUp(email: string, code: string): Promise<void> {
  return new Promise((resolve, reject) => {
    userFor(email).confirmRegistration(code, true, (err) => {
      if (err) reject(err); else resolve();
    });
  });
}

export function signIn(email: string, password: string): Promise<AuthUser> {
  return new Promise((resolve, reject) => {
    userFor(email).authenticateUser(
      new AuthenticationDetails({ Username: email, Password: password }),
      {
        onSuccess: (session: CognitoUserSession) =>
          resolve({ email, idToken: session.getIdToken().getJwtToken() }),
        onFailure: (err) => reject(err),
      }
    );
  });
}

export function signOut(): void {
  pool.getCurrentUser()?.signOut();
}

/** Restore a session on page load (tokens persisted by the SDK), refreshing the
 *  idToken if needed. Resolves null if there is no valid session. */
export function getCurrentUser(): Promise<AuthUser | null> {
  return new Promise((resolve) => {
    const cu = pool.getCurrentUser();
    if (!cu) return resolve(null);
    cu.getSession((err: Error | null, session: CognitoUserSession | null) => {
      if (err || !session || !session.isValid()) return resolve(null);
      resolve({ email: cu.getUsername(), idToken: session.getIdToken().getJwtToken() });
    });
  });
}
