# Backend Conventions

NestJS · MongoDB / Mongoose

## Module layout

```
src/
  common/     Guards · current-user decorator · validation pipe · rate-limit
  auth/       Token issuance · OAuth strategies
  {domain}/   One module per domain entity
    {domain}.controller.ts
    {domain}.service.ts
    {domain}.schema.ts
    dto/
```

Each module owns its own schema, service, and controller.
Cross-module dependencies go through the module's public service — never direct schema access.

## Ownership rule

Every query filters by **both** document ID and owner ID:

```ts
this.model.findOne({ _id: id, readerId: currentReader._id })
```

A request for another user's document returns **404**, not 403 —
existence is not revealed. Guards verify identity only; services verify ownership.

## Unique-index upsert pattern

When saving a record that should be de-duplicated:

1. Define a unique compound index on the collection (e.g. `(ownerId, normalizedTerm)`).
2. Use `findOneAndUpdate` with `upsert: true` — never a separate "check then insert".
3. Return `{ created: boolean }` so the caller can distinguish first-save from update.

This eliminates race conditions and keeps re-encounter logic in the database layer.

## Cascade delete order

When deleting a user account (or any parent document with children):

1. Delete all child documents first.
2. Delete the parent last.

If the process is interrupted, the parent still exists and the operation can be retried
safely. A parent deleted first leaves orphaned children with no recovery path.
Every new collection that stores user-owned data must be registered in the
account-deletion service.

## Local days, not server days

A "day" is a label (`YYYY-MM-DD`) in the **reader's** time zone, decided once at write time from the
`X-Time-Zone` header (default `Asia/Seoul`) and never recomputed. Never derive a day from the
server's clock zone. Clients use the label; the ISO `date` next to it only serves apps up to 1.0.2.
An unknown zone falls back to the default instead of being rejected. The zone itself is used for that
request only and is never stored.

Rows written before this rule hold the old server's local midnight in `reading_logs.day`: 00:00 UTC
if it ran in UTC, 15:00 UTC if it ran in Seoul. Both read back as the date the app showed then, so
they need no migration. **What cannot be recovered:** if the old server ran in UTC, reading done
between 00:00 and 09:00 in Seoul was filed under the previous date. One row gathers a whole day's
updates, so its timestamps cannot split it again; those rows stay as they are. Which case applies in
production is unknown until `MODE=check` of `apps/backend/scripts/reading-days.mongosh.js` is run
there — run it before deploying, because new rows also use 00:00 UTC.

## Facts, not scores

Record what happened and compute from it. `reading_days` holds one row per reader and day, with
marks saying how it was recorded (`pages`, `button`, `sentence`, `backfill`) and when. Marking is
idempotent: ensure the row, then push the mark only if an equal one is absent.

- A Reading Day outlives the book, sentence or page count that produced it. Only correcting today's
  own pages back to zero, or the reader cancelling a day they marked by hand, removes a mark.
- Before/after comparisons of reading habits count `pages` marks only — the other sources did not
  exist earlier.
- Pages read follow `currentPage - startPage`. The book and its page log are two collections, so
  anything that changes both runs one at a time per book under a short lease on the book document
  (`BooksService.inTurn`). Do not rely on transactions: a standalone MongoDB has none.
  The lease expires after 5 s, and a request that has waited 6 s takes it over: a lock may never stop
  a reader from saving. Servers from before this rule ignore the lease, so the first deploy is
  unprotected while the old server is still running.
- Moving `currentPage` backwards corrects a typo. Only `POST /books/:id/reread` starts a new read.
- The last backwards move is kept on the book (`correction`: its date, the page and `startPage` before
  it, and the pages taken from each date). Moving forward to that page or past it **on the same date**
  undoes the correction: the pages return to their own dates and only the excess counts for today. On
  a later date it is ordinary reading. Any forward move clears it; until then it stays on the book.

Known limits:

- A wrong decrease that is fixed on a later date counts the difference as read that day.
- Within one date, undoing a wrong decrease and reading past a corrected page look the same. If 53 was
  a typo for 35, correcting it and then reaching 60 the same day counts 7 pages for that move, not 25.
- If the server dies between saving a book's page and its page log, those pages are missing from the
  log. The book's page is right, and saving the same page again does not add them.

### Before deploying this

The privacy policy that covers this data
(`docs/privacy-policy.md`) took effect on 2026-12-22, so deploying is allowed. It covers:

- Reading Days stay after their book is deleted, until the account is deleted.
- What is stored: the date, how it was recorded, when it was recorded and, for page marks, the book's
  id (`reading_days`); the starting page, the date set aside, earlier finishes and the last page
  correction (`books`).
- The time zone is received with each request to decide the date, and is not stored.

Storing anything else means revising the policy first.

### Rolling back

Redeploying the previous server needs no database change; it ignores the new fields and
`reading_days`. While it runs:

- Reading Days without pages are not shown or recorded.
- If that server cuts days in Seoul time, the switch-over date can show only part of a book's pages:
  the two servers wrote that date as two rows (15:00 and 00:00 UTC) and the old one reads one of
  them. Nothing is lost; the new server adds both.
- Deleting an account, or signing in from an anonymous reader, leaves `reading_days` rows behind.

After returning to the new server, once the old one has stopped, back up and run
`apps/backend/scripts/reading-days-orphans.mongosh.js` with `MODE=check`, then `MODE=apply`. It moves
rows to the account that now owns the same books and **permanently deletes** the rest. Do this
promptly: until then the data of deleted accounts is still stored.

## Changing a released response

Add fields; do not change what an existing field means while a released app reads it
(`daysRead` and `streak` still count only days with pages; `readDays` is the new count).

## Validation messages

All DTO validation messages must be in the **user-facing language** of the app.
Platform-default English messages must not reach the client.
Original messages go to the server log; translated messages go in the response.

## Rate limiting

Key by **authenticated user ID** (from a verified token) when available, by IP otherwise.
IP-only keying fails for shared mobile networks and misconfigured proxies.
Never read the user ID from an unverified header or body field.

Store is in-process memory by default; switch to Redis for multi-instance deployments.

## AI model interface

AI calls go through an interface, not a concrete SDK call:

```ts
interface AskModel {
  ask(input: Input[]): Promise<Output[]>;
  cost(usage: TokenUsage): number;
}
```

The active provider is chosen by an environment variable.
Adding a new provider = implement the interface + register in the factory.
Prompt structure and response schema are shared across providers — providers
must not diverge on what they accept or return.

**Timeouts**: set an explicit timeout shorter than the client's timeout so the server
responds before the client gives up. On timeout, the request becomes a pending/deferred
state — not an error.

**Structured output**: validate responses with a schema (e.g. zod) regardless of
whether the model enforces it natively. On parse failure, retry once; on second failure,
mark the request as deferred.

**Optional fields never fail an answer**: only what the reader needs to keep going
(translation, term, meaning) can fail a sentence. Extras — `translationSpan`, `usages`
(ADR-0005) — default to empty when missing or malformed.

## Capture-never-fails pattern

For any operation where the user's input is valuable even without a full backend response:

1. Persist the user's data immediately (status: `pending`).
2. Attempt the expensive operation (AI call, external API) asynchronously.
3. On success, update the record.
4. On timeout or quota exhaustion, leave it `pending` — the user can resolve it later.

`pending` is a state, not an error. Expose it as a surface in the UI.

## Quota pattern (cost-based, not count-based)

Avoid resetting a counter to zero on a schedule — a failed reset leaves the quota
permanently wrong. Instead:

- Track cumulative cost (in dollars or tokens) from the start of the billing period.
- Compute "remaining" as `budget - sum(costs this period)` at query time.
- The app displays a ratio and a boolean (`canAsk: remaining > 0`), not the raw cost.

## API route conventions

- `GET /resource` — list, supports filter params
- `GET /resource/:id` — single item
- `POST /resource` — create
- `PATCH /resource/:id` — partial update
- `DELETE /resource/:id` — delete (cascades documented in comments)
- Nested actions: `POST /resource/:id/action-name`

Cascade behavior (what else gets deleted) must be documented on the endpoint.
DELETE is idempotent — a 404 on a non-existent resource is acceptable.
