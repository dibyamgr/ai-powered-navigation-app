# ADR-0003: Anonymous server-side sessions

- **Status:** Accepted
- **Date:** 2026-12-21

## Context

Trips and history must be private to their owner, and authorization must be enforced on the server. User accounts would add personal data (email, password or identity-provider profile), account recovery flows and more attack surface. The product goal is to collect only what routing needs.

## Decision

- When the web app first loads, it calls `POST /api/session`, and the API creates an anonymous **user** and a **session**. Trips belong to the user; the session authenticates requests for that user. Keeping user and session separate allows accounts to be added later without changing trip ownership.
- The session token is 32 random bytes, sent in a cookie with `HttpOnly`, `Secure` (outside local development), `SameSite=Lax` and `Path=/`.
- The database stores only `HMAC-SHA256(token, SESSION_SECRET)`. A database leak alone does not yield usable tokens.
- Sessions expire after 30 days of inactivity. Users can delete all their data, which also ends the session.
- Every trip query filters by the authenticated user ID in the repository. A trip owned by another user returns `404`, not `403`, to avoid confirming that it exists.
- State-changing requests from an origin outside the allow-list are rejected, which together with `SameSite=Lax` mitigates CSRF.
- In deployed environments, the web app proxies `/api/*` to the API through a same-origin rewrite, so the session cookie is first-party and unaffected by third-party cookie blocking.

## Alternatives considered

| Option                              | Reason not chosen                                                                                   |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- |
| Email/password or OAuth accounts    | Collects personal data and adds recovery and verification flows without improving the core product. |
| JWT in `localStorage`               | Readable by any injected script; cannot be revoked server-side without a denylist.                  |
| Stateless signed cookie (no DB row) | Cannot be revoked or expired server-side; deletion controls would be weaker.                        |
| Cross-site cookie (`SameSite=None`) | Blocked or restricted by browsers that limit third-party cookies.                                   |

## Consequences

- Clearing cookies or switching devices loses access to history. This is stated in the UI and the privacy note.
- No passwords or identity data are stored.
- Rate limits key on session and IP; a client can obtain new sessions, so IP-based limits remain necessary on AI endpoints.
- The same-origin proxy is a deployment requirement, recorded in the deployment configuration.
