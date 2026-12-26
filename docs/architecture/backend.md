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

## Refresh tokens

An anonymous reader has no other way back to their records, so losing a token loses the records.

- **A used token stays valid until its replacement is first used.** The response may never reach the
  app. Only the app coming back with the new refresh token proves it arrived; using the new access
  token does not, because the app saves the two separately.
- One token may hand out several replacements when responses keep getting lost. The first one used
  wins, decided by one atomic update on the parent (`confirmedBy`), so it holds across servers.
  A second one being used, or the parent coming back after that, means theft: every session of that
  reader is cut.
- Issuing a replacement moves the parent's expiry to match it. Deciding whether to accept a
  replacement needs its parent, so the parent must not expire first. A missing parent means the
  account was deleted or merged.
- Logging out revokes the token and its parent. Replacements still on their way are refused because
  their parent is revoked.
- Anonymous readers get `ANON_REFRESH_TOKEN_TTL_DAYS` (365), everyone else `REFRESH_TOKEN_TTL_DAYS`
  (30). Each refresh starts the period again.

**What this costs:** a stolen token that was just used used to be refused at once. Now it works until
the owner's app next refreshes, which is usually the next time they open it, but can take as long as
the token lives: up to a year for an anonymous reader. If both sides then continue, the second one to
come back is refused and every session is cut.

### Deploying and rolling back

No migration is needed. Old rows work as they are, and the old server ignores the new fields.

While old and new servers run together, a refresh answered by the old server revokes its token at
once. If that response is lost, or the server stops before issuing the replacement, the reader is
cut off exactly as before this change. This risk ends when the last old server stops.

Anonymous tokens issued earlier keep their 30 days until the app next refreshes. To save readers who
would expire first, once the last old server has stopped, back up and run
`apps/backend/scripts/anonymous-tokens.mongosh.js` with `MODE=check`, then `MODE=apply`.

After rolling back:

- Lost responses cut readers off again, and anonymous tokens go back to 30 days at their next refresh.
- The old server does not revoke the parent when a replacement is used, so a parent issued shortly
  before the rollback stays valid until it expires, and logging out does not stop it.

When the new server is back, revoke those parents. Back up first and run this in `mongosh`:

```js
const used = db.refresh_tokens.distinct('issuedFrom', {
  issuedFrom: { $exists: true },
  revokedAt: { $exists: true },
});
db.refresh_tokens.updateMany(
  { _id: { $in: used }, revokedAt: { $exists: false } },
  { $set: { revokedAt: new Date() } },
);
```

An app may give up waiting for a refresh only once this server is live. With the old server, giving
up early is itself a lost response.

## Changing a released response

Add fields; do not change what an existing field means while a released app reads it
(`daysRead` and `streak` still count only days with pages; `readDays` is the new count).

## Turning features off

`GET /api/features` returns one boolean per feature, read from an environment variable. There is one
today: `garden` from `FEATURE_GARDEN` (the garden on Home and in the reading record).

Only the exact value `true` turns a feature on, so a missing or mistyped value leaves it off without
stopping the server. The server logs `마당: 켜짐` or `마당: 꺼짐` when it starts; check it after deploying. The
values are the same for every reader, need no token and store nothing. Changing one takes effect when
the server restarts with the new value, then when the app next asks. An app treats a missing
endpoint, a missing key or any other value as off. The flag hides a screen; the server keeps
answering and storing the same records while it is off.

## Cover art

A book without a real cover is drawn by the app from one number, `coverArt` (0–1727), kept on the
book. The number packs the scene, colour and small variations (`apps/backend/src/books/cover-art.ts`).

- **The server picks it, once.** Released apps do not send it, and a server that does not know the
  field rejects it. Editing the book or moving it to another account never changes it.
- **The meaning of a number is fixed.** Reordering, adding or removing a scene or colour would redraw
  every existing book.
- `0` is a valid number. Only a missing field or `null` means "none".
- Books are saved first and numbered after, by looking at the reader's whole shelf in the order the
  books were added and writing only where there is no number. The same shelf always gives the same
  answer and the first write wins, so requests that overlap need no lock. Two books added at the same
  moment may, very rarely, get the same picture; that is accepted.
- Books from before this rule are numbered when their reader next lists books. There is no migration.
- Numbering never fails a request: the book is saved and listed without a number, and the next list
  fills it in. Other responses may carry a book that has no number yet.

## Reading days by period

`week`, `days` (a month) and `year` all build a day with the same code (`ReadingService.views`), so
they cannot disagree about whether a day was read. `year` leaves out unread days. The home gets the
last day read from `GET /api/garden` (`lastReadOn`), however long ago it was. It is worked out from
the reading days on every request and never stored.

## Garden shop

A reader earns one seed per day read and spends seeds on things placed in the garden. Every rule
(seeds per item, items per day, which days count, houses, unlocks, land size) lives in
`apps/backend/src/garden/garden.rules.ts` and reaches the app through `GET /api/garden`, so changing
one needs a server deploy but no app release.

- **Seeds are never stored.** Each item records the reading days that paid for it (`paidWith`); the
  seeds left are the reading days no item has used. Cancelling a day never takes an item away or
  creates debt, and marking it again does not earn a second seed. Do not add a counter.
- **One document per reader** (`gardens`), because the daily limit, the seeds and the free cells must
  hold together and a standalone MongoDB has no transactions. Writes go through `addItems`, which
  matches the `rev` that was read; if it changed, read again and decide again.
- The app makes each item's `id`, so a request that is sent twice places one item.
- `(0, 0)` is the back corner and the land only grows towards larger `x` and `z`, so items and the
  bookshelf keep their cells. The server works out the land's `size`; the app draws that value.
  Past `land.max` the land still grows when every cell is full, so a seed always has a cell.
- The bookshelf can move too. It covers two cells: `(x, z)` and the next one along `x`, or along `z`
  when `turn` is odd. Its place is stored only once moved, in the same document and under the same
  `rev` as the items. Do not change the default place after release: gardens without a stored place
  would find it on top of their items.
- Moving and turning (`PATCH`) cost nothing and ignore the daily limit. The app alone checks that the
  sprout can still walk.
- While `FEATURE_GARDEN` is off, placing and moving are refused and nothing is stored.
- Deleting a book keeps its house and removes the book's id from it. It is removed before and after
  the book is deleted, and again after placing a house, because the two can happen at once.
- A house belongs to one finished read of a book and is offered only if pages were logged for that
  read, on a later day than the previous finish. Otherwise pressing "finished" and "read again" would
  produce houses forever. A book never gives more houses than the days pages were logged for it.
  The log keeps the day name of the zone it was written in, so `readsWithPages` compares instants when
  that name does not match the reader's current zone.
- Refusals are `409` with a `reason` the app can switch on and the current `garden`, so an app that
  moved the item first can put it back without another request. The message is for people.
- Never reuse a `kind` for a different thing: gardens keep the name. An app that does not know a
  `kind` must hide it in the shop and leave its cell empty in the garden.
- Signing in merges the anonymous garden: the account's items and bookshelf stay put, the others keep their cell or
  take the nearest free one, and none is dropped. An item placed today still counts for today.

## Deleting an account

`AccountDeletionService` deletes everything the reader owns, then the reader, then everything once
more: a request that arrives during the first pass can still write. Merging does the same when the
account disappears underneath it. The second pass (`readers/sweep.ts`) cannot be retried by the reader,
so it never throws; it logs the collection names only. To find what was left, look for documents whose
`readerId` is not in `readers`.

A request that passed the token check before the deletion can still write after the second pass.
`LateWritesInterceptor` covers every write route in one place: when the request ends, even with an
error, it looks for the reader again.

- Deleted: it deletes what is left under that reader.
- Merged into an account: it moves what is left there (`ReaderMergeService.moveLeftovers`). The text
  belongs to a reader who still exists, so it is never deleted.
- The database does not answer, or nobody knows why the reader is gone: it leaves everything alone.

"Deleted" and "merged" look the same in the database, so `Departures` remembers which one it was, in
memory, for 15 minutes. A reader with a social account is never merged away, so a missing one was
deleted. A missing anonymous reader that this process did not remove itself (two servers overlap
during a deploy) is unknown. With more than one instance, move `Departures` to a shared store.

Do not add a check like this to a single service, and do not store who merged into whom without
updating the privacy policy.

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

**A resent capture is the same capture.** When the answer is lost on its way back, the reader sends
the same request again. Within 24 hours, the same reader, book, page and text means the sentence
already saved (`sameSentence`), so nothing is saved twice. If the picked expressions are also the
same, `POST /asks` returns the earlier ask: answered ones cost nothing, ones the model may still be
answering stay `pending`, and only the ones that got no answer are asked again. Sentences are matched
by content because released apps send no request id. Two identical requests at the very same moment
can still both save; that is accepted. Asking by `sentenceId` is a deliberate new question and is
never matched.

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
