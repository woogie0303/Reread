# The centre of the app is opening the book again

Reread is a reading app, for Korean books and English originals alike. Until now it was built
around the sentence where a reader gets stuck. The centre moves to the next time they open the
book: a character keeps the place where they stopped, and brings them back to it.

Asking about a sentence and the _Re-encounter_ stay. They are a reason to come back, and they
are what the app remembers that a page counter does not.

**Status:** decided 2026-12-22. None of it is built yet, except the parts that already existed
(asking, saving, re-encounter, page progress).

## Why

- Getting stuck is one reason people stop reading, and it is mostly a reason for books in a
  foreign language. Someone reading a Korean novel may never ask about a sentence, and the old
  centre gave them little to come back for.
- Help with a sentence only reaches someone who has the book open. The step before that is
  opening it.

## Decisions

- **Growth counts _Reading Days_, never pages.** At most one step a day, whether the reader
  read two pages or two hundred. Pages only move the _Bookmark_.
- **Nothing is taken away.** After days off the character sleeps holding the bookmark. It does
  not fall ill, shrink or lose what the reader chose, and the app does not claim they did not
  read: it only knows what was recorded.
- **The phone stays down while reading.** No timer. Recording takes a page number or
  "오늘 조금 읽었어요", and a missed day can be filled in the next time the app is opened, up to
  seven days back.
- **At most one reminder a day**, naming the book and page, and none on a day already recorded.
- **2D first, then pre-rendered 3D.** The records are fixed first, then the bookmark and growth
  ship with the current 2D character. 3D follows only if readers come back more often; if they
  do not, the flow is fixed before the art.

## Considered Options

- **Growing by pages read.** Rejected: it favours thick, easy books over a slow reader with a
  hard one, and a corrected typo would shrink the character.
- **Punishing absence** (a sick or sad character, a broken streak). Rejected: the moment of
  return is the one the app exists for, and guilt makes it harder.
- **Coins, a shop, random draws, rankings, photo proof.** Rejected: they reward using the app
  rather than reading, and give people a reason to record falsely.
- **Real-time 3D from the start.** Rejected: it costs the most to build, risks slow starts and
  heat on the phone, and would come before we know whether the flow works. It can be
  reconsidered after pre-rendered 3D.

## What we do not know

- We found no reading study that tests these rules directly, and no evidence that a 3D character
  makes people read more steadily.
- "Nothing is taken away" is a product principle, not a proven method. In one small, short
  virtual-pet experiment, a pet that was only ever happy had no effect.
- The spacing of the larger changes in growth is a starting guess, to be adjusted by testing.

## Consequences

- **A Reading Day becomes a stored record**, one per reader and local date, with how it was
  recorded and when. Deriving it from page changes cannot express a day without a page number.
- **The day follows the reader's time zone**, not the server's.
- **The page a book starts at is stored apart from pages read**, so registering a half-read book
  does not count as reading.
- **Deleting a book keeps its Reading Days**, and a growth stage once reached is stored so that
  it never goes down. Deleting the account deletes both.
- **Before and after are compared on page-based days only.** The new ways to record would raise
  the count even if nobody read more. App opens and time in the app are not success measures.
- The privacy policy must cover the new data before the feature ships.
- ADR-0001 to 0005 stand. They describe asking and the drawer, which are no longer the centre
  but do not change.
