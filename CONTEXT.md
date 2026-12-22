# Reread

A reading app that helps people open their book again. It is for Korean speakers, and covers
Korean books and English originals alike. A character will keep the place where the reader
stopped and bring them back to it (ADR-0006). A sentence that stopped them can be asked about on the
spot, and met again later in another book.

**Built today:** books and page progress, asking, the drawer, re-encounters. **Decided but not
built:** every term under _Coming back to the book_ below. Do not describe those as existing
features.

## Language

Each term is named in English first; the parenthesized Korean is the name that appears in
the UI. `_Avoid_` lists names that must not be used for the concept — in code, in
conversation, or in UI copy.

**Lexical Item (어휘 항목)**:
A unit of language the reader saved because they did not know it. It may be a single word
(`resign`), or a phrasal verb or collocation (`make out`, `for the time being`). Saving the
same item a second time makes that second save a _Re-encounter_.
_Avoid_: Word / 단어 (excludes phrasal verbs, so it is inaccurate), Vocabulary, Term

**Ask (질문)**:
The unit of a request to the AI is always a **whole sentence**, never a bare lexical item.
The reader picks the expressions they do not know, and one ask returns the sentence in Korean
(a translation, or a plainer rewording when the sentence is already Korean) plus the canonical
form and meaning of each pick. Because the model always sees the surrounding line, the sense it
reports is the sense on the page.
_Avoid_: Lookup / 검색, Query, Translation request

**Candidate (추천 항목)** — _retired_:
Once a lexical item the model proposed as worth memorizing, which the reader then accepted or
skipped. Dropped because the reader knows where they stalled and the model was guessing: they
now pick the expressions themselves, and the picks are saved as lexical items when the answer
arrives (ADR-0001, amendment).
_Avoid_: Suggestion / 제안, Extraction, Highlight

**Sentence (문장)**:
One line copied verbatim from the book, and the unit the reader saves and returns to. It is
a **record separate from** a lexical item: a sentence may carry items the reader did not know,
or none at all because they simply liked it. Both live in the _Drawer_ all the same — the
difference is only whether anything is underlined inside it.
_Avoid_: Quote / 인용, 구절, 예문

**Usage (쓰임)**:
A short sentence the model writes for a saved _Lexical Item_, in the **same sense** it had on
the page but in another situation or tone. Each item carries two, shown as "이렇게도 써요".
A usage is not a _Sentence_: it did not come from a book, never enters the _Drawer_, and never
makes a _Re-encounter_. See ADR-0005.
_Avoid_: 예문 (that word is reserved against _Sentence_), Example

**Pending Ask (대기 중인 질문)**:
A sentence captured while the answer could not be fetched — no network, or the reader's
monthly asks are spent. Capture never fails: the sentence is stored and resolves later.
A pile of pending asks is the reader's own reason to upgrade, so it is a surface, not an error.
_Avoid_: Failed ask, Error, 오류

**Level (레벨)** — _retired_:
Once the reader's self-declared English level (beginner, intermediate, advanced), asked again
each time a book was finished. Dropped when books widened beyond English originals to Korean
books and other languages: one level per reader cannot describe someone advanced in English,
new to Japanese, and native in Korean. What an ask picks out now rests on the fact that the
reader stopped at this sentence, and on what they save or skip. Do not reintroduce it as a
single per-reader value.
_Avoid_: Proficiency, Grade, 등급

**Re-encounter (재회)**:
The event the app notices when the reader tries to save a lexical item they already have,
from a different book or a different sentence. The app does not create a new record — it
attaches one more sentence to the existing item and says "You saved this same one from this
sentence on March 20." It is a reason to come back to a book, and what sets the app apart from
one that only counts pages.
_Avoid_: Duplicate / 중복, 재저장

**Book (책)**:
The source of a sentence, and the reading record itself — progress, and the sentences that
came out of this book gathered in one place. A lexical item does not belong to a book —
traveling across several books is what a lexical item does, and that movement is exactly
what a re-encounter is.
_Avoid_: Work / 작품, 도서

**Drawer (서랍)**:
Where saved sentences pile up, one card per sentence, newest first, across every book. A
sentence shows as the book wrote it — its translation or rewording opens below the line only
when the reader asks for it, never beside it. A lexical item saved out of a sentence is an
underline within it, and opening that underline shows every sentence the item was met in,
which is what makes a re-encounter visible after the moment it happened. Sentences saved only
because the reader liked them belong here too, and can be asked about later (ADR-0004).
_Avoid_: Wordbook / 단어장, Notes / 노트, Collection / 컬렉션

## Coming back to the book

Decided in ADR-0006, **not built yet**.

**Reading Day (읽은 날)**:
A date, in the reader's own time zone, on which they recorded reading. A page number,
"오늘 조금 읽었어요", a sentence captured from the book, or an answer given later for one of the
past seven days all make one. A date counts once however often it is recorded, and each keeps
how it was recorded and when. Registering a book does not make one, and deleting a book does not
remove one. A date without one means nothing was recorded, not that the reader did not read.
_Avoid_: Streak / 연속 기록, 출석, Check-in / 인증

**Left-off Place (덮은 자리)**:
Where the reader last closed a book: the book and, when known, the page. It is what the
character keeps and what the reader comes back to. A book recorded without a page still has one.
_Avoid_: Progress / 진도율 (a percentage says how much is left, not where to resume)

**Bookmark (책갈피)**:
The object on screen that marks the _Left-off Place_. It moves with the page and gains one knot
for each _Reading Day_. It is not a saved sentence and not a list of favourites.
_Avoid_: Favourite / 즐겨찾기, Saved / 찜

**Reading Plan (약속)**:
The reader's own answer to "언제, 어디서 펼까요?", asked once when a book is registered and free
to skip. The reminder and first screen repeat it back. Missing it has no consequence.
_Avoid_: Goal / 목표, Mission / 미션, Challenge / 챌린지

**Character (캐릭터)**:
The one who holds the bookmark and waits at the left-off place. It belongs to the reader, not to
a book. After days off it sleeps; it never falls ill, shrinks or scolds, and it is happiest on
the day the reader returns.
_Avoid_: Pet / 펫 (implies something that suffers without care)

**Growth (자라기)**:
How the character changes, one step per _Reading Day_ and never by pages. Some steps are larger,
and there the reader chooses an object to keep, such as a ribbon, blanket or lamp. A stage once
reached and an object once chosen are never lost. Nothing can be bought, drawn or ranked.
_Avoid_: Level / 레벨 (retired above, with another meaning), XP / 경험치, Point / 포인트, Reward / 보상

**Finished (다 읽음)** and **Set Aside (그만 읽기)**:
The two ways a book leaves the ones being read. A finished book goes on the character's shelf.
Setting one aside is an ordinary choice, not a failure: its sentences and reading days stay,
which is why it is not the same as deleting the book.
_Avoid_: Abandoned / 포기, Failed / 실패
