# A saved item shows two more sentences in the same sense

The sentence screen lists each saved item as a term and a one-line meaning (`ladder / 사다리`).
That tells the reader what the word meant on the page, but not how it moves in other lines.
So each saved item now carries two _Usages_ (쓰임): short sentences the model writes with the
**same sense** as on the page, in a different situation or tone from the book's line. The
screen shows them under the item as "이렇게도 써요".

## Decisions

- **Same sense only.** A usage never stretches to another sense (`climb the corporate
  ladder` for a ladder the dog climbed). ADR-0001 rests on "the sense on this page"; a second
  sense under the same heading would be the context-free gloss the app refuses.
- **Asked in the same call as the meaning.** The model is looking at the sentence when it
  writes the usages, so they cannot drift from the meaning. No second route, no second rate
  limit, and the sentence never has to be sent again.
- **Stored on the Lexical Item, not on the Ask.** The meaning shown is item-level (the first
  encounter's), so its usages live beside it. `ItemsService.save` takes usages **only from the
  first encounter** — on creation, or when that same first sentence is asked again and usages
  are still empty. A re-encounter in another sentence never fills them: `make out` may carry a
  different sense there, and its usages would sit under the first meaning. Items saved before
  this change keep no usages and the screen draws nothing for them.
- **Usages never fail an ask.** A missing or malformed `usages` reads as `[]` (same policy as
  `translationSpan`). A usage whose `surface` is not inside its `text` keeps the sentence and
  drops the underline.
- **Written in the book's language**, translated into Korean.
- **Not a Sentence.** Usages are not the reader's, never enter the Drawer, never create a
  Re-encounter, and are never called 예문 (`CONTEXT.md`).

## Response shape

Each `picks[]` entry in `AnswerFormat` gains:

```ts
usages: z.array(z.object({
  text: z.string(),        // book's language, same sense as `meaning`
  surface: z.string(),     // the form the item takes inside `text` — underlined
  translation: z.string(), // Korean
})).default([])
```

The prompt asks for exactly two, each in a different situation or tone from the original line
and from each other, never a paraphrase of the book's sentence.

## Screen (mobile, `widgets/sentence-detail`, then `widgets/item-detail`)

```
담은 표현
ladder                        ← tap → item screen (unchanged)
사다리

  이렇게도 써요
  Hold the ladder for me, will you?
  A ladder leaned against the barn wall.
        ↳ tap a usage to reveal its Korean
```

- **Pretendard, not serif.** Serif is reserved for English that came from the book; the
  difference between the book's line and a usage should be visible at a glance.
- The item is underlined with `primaryLine` only, in `text.body` — not the page's red/blue,
  which marks the line being read.
- Korean stays closed until tapped, like "뜻 보기".
- The usage block sits **outside** the row's `Tap`, so revealing a translation does not
  navigate.
- Items without usages render no block at all.
- Web is still a mock; when it is built, the book's line and its usages sit side by side across
  the hairline.

## Consequences

- **Output tokens grow by roughly 100–150 per item** (estimate, not measured). Output is the
  expensive side, so each ask costs more and the anonymous allowance (~5 asks) shrinks in
  practice. Measure with `logUsage` once a real model answers.
- **`max_tokens` had to rise.** The old limits (6000 Anthropic, 4000 Workers AI) assumed under
  3k for the worst batch (5 sentences × 8 picks). Forty items with two usages each pass that,
  and a truncated answer fails as `bad_format`.
- **The Cloudflare model must be checked** for keeping the sense and not echoing the book's line
  before this ships on that path.
- `ReaderMergeService` leaves usages alone: it keeps the signed-in account's meaning, so the
  anonymous side's usages (written for the anonymous meaning) are dropped with that item.
- Both providers' `max_tokens` rose to 12000. More output also means a long batch can approach
  the 45s model timeout; a timeout leaves the ask pending, as before.
- `ASK_TYPICAL_COST_USD` and the budgets were measured without usages and must be re-measured.
- `ItemSummary` and the item detail response carry `usages`.
