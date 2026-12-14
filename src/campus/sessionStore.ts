/**
 * In-memory session token holder for passwordless 6-digit code sessions.
 * Tokens are kept strictly in JavaScript memory (never in localStorage or sessionStorage).
 */

let activeSessionToken: string | null = null;

export function getCampusSessionToken(): string | null {
  return activeSessionToken;
}

export function setCampusSessionToken(token: string | null): void {
  activeSessionToken = token && token.trim() ? token.trim() : null;
}

export function clearCampusSessionToken(): void {
  activeSessionToken = null;
}
