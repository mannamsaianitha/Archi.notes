---
title: "API Design: Pagination, Versioning and Idempotency Keys"
summary: "Three decisions that separate an API that survives production from one that does not: how to page through big lists, how to change a contract without breaking clients, and how to make retries safe."
readTime: 28
level: Intermediate
tags: [api, pagination, versioning, idempotency, cursors, design]
---

> [!tldr]
> - **Pagination**: prefer **keyset (cursor) pagination** over offset for large or changing data. It is faster at depth and does not skip or repeat rows when data changes underneath the client.
> - **Versioning**: the best strategy is not to need new versions. Make **additive changes**, keep clients tolerant, and when a break is unavoidable, version explicitly and give a long, announced deprecation path.
> - **Idempotency keys** let clients safely retry non-idempotent requests such as payments: the server remembers the result under a client-chosen key and replays it instead of doing the work twice.

## What you'll learn

- Why every list endpoint must return pages, and why "page 3 of 120" breaks on big, changing data.
- How offset pagination and cursor (keyset) pagination work, with a worked example of duplicates.
- What counts as a breaking change, and how to version and retire an API without harming users.
- How an idempotency key stops a double charge, and how to implement one correctly.
- What to watch for: races, stuck keys, expiring keys and reused keys.

## Before you start

You should know what a REST endpoint is and what an HTTP request and response look like. Read [REST APIs](../rest-apis/) first if not. It also helps to have seen [RPC and gRPC](../rpc-and-grpc/), because the idea of "a timeout does not tell you what happened" appears there too.

Once an API has users you do not control, three problems appear that were invisible in the prototype.

- A list endpoint that returned 50 rows now has 50 million, and clients must fetch it in parts.
- A field name that seemed fine needs to change, yet a mobile app released two years ago will never update.
- A network timeout during `POST /payments` leaves a client unsure whether to try again and possibly charge a customer twice.

Each has a standard, well understood solution. This lesson builds all three from the problem upwards.

## Part 1: Pagination

### Why do we need this?

Imagine a library with five million books and a visitor who says "show me all the books". The librarian cannot carry five million books to the desk. She hands over a trolley of 50 at a time, and says "ask me when you want the next trolley".

An API faces the same problem. For a list of 5 million orders at about 1 KB each, a single response is 5,000,000 x 1 KB = 5,000,000 KB, about **5 GB**. That exhausts server memory, takes minutes, and no client wants it.

Pages bound the cost of each request, give predictable latency, and let clients stop early. Adding pagination later is a breaking change, because old clients expect the full list. So every list endpoint should be paginated from day one.

### What is it?

**In plain words:** pagination means returning a long list in small chunks, plus a way to ask for the next chunk.

**Precisely:** a paginated endpoint returns at most a **page size** of items per request. It has a **default page size** and a **hard maximum** (for example default 50, maximum 200). It also returns, or accepts, a marker that identifies which chunk comes next.

**Analogy:** the trolley of books. You ask for the next trolley, not for the whole library.

### How does it work?

There are three main approaches. We start with the one everyone knows.

#### Approach 1: offset and limit

**In plain words:** "skip the first 100 rows, then give me 50".

**Precisely:** `GET /orders?limit=50&offset=100` or `?page=3&per_page=50`.

```sql
SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 50 OFFSET 100;
```

Pros: trivial, lets a client jump to page N, easy to show "page 3 of 120".

It has two serious flaws.

**Flaw 1: cost grows with depth.** The database cannot jump straight to row 1,000,000. It must produce and discard the first 1,000,000 rows, even with an index. Think of finding page 20,000 of a book by counting every entry from the start. So `OFFSET 1000000 LIMIT 50` costs about the same as reading a million rows. Page 1 takes milliseconds. Page 20,000 takes seconds and loads the database for everyone. A scraper paging through your data can slow your whole service.

**Flaw 2: drift.** Data changes while the client pages. Suppose the client reads page 1 (rows 1 to 50, newest first), and then 3 new orders are inserted at the top. Page 2 (`offset=50`) now begins at what used to be row 48, so the client **sees rows 48 to 50 twice**. If rows are deleted, the client **skips** rows. For lists that change constantly (feeds, orders, logs), offset pagination is unreliable.

**Worked example of drift.** The list is `[10,9,8,7,6,5,4,3,2,1]` (newest first) and the page size is 3.

| Step | Request | Rows returned | Note |
|---|---|---|---|
| 1 | offset 0 | 10, 9, 8 | |
| (insert 11 and 12 at the top) | | list is `[12,11,10,9,8,7,...]` | |
| 2 | offset 3 | 9, 8, 7 | **9 and 8 repeated** |
| 3 | offset 6 | 6, 5, 4 | no new repeats, but page 2 already showed duplicates |

Why did it happen? "Skip 3" meant "skip the first three rows". After two inserts at the top, the first three rows are 12, 11 and 10, not 10, 9 and 8. So the client counted from the wrong place.

> [!warn]
> Offset pagination on a public API is a denial-of-service lever: `?offset=900000000` is an easy way to make your database scan forever. If you must offer offset, cap it (for example reject offsets above 10,000) and point clients to cursors for deep access.

#### Approach 2: keyset (cursor, seek) pagination

**In plain words:** instead of "skip N rows", say "give me the rows **after this one**". The client sends a bookmark for the last row it saw.

**Precisely:** you send the sort key of the last row, and the query asks for rows that come after that key in the sort order. This is called **keyset** or **seek** pagination.

**Analogy:** continue from the entry after Mr Kapoor in the phone book. It works no matter how many names were added at the front.

How it works step by step:

1. The first request asks for the first page, newest first.
2. The server returns 50 rows and a bookmark describing the last row (its time and id).
3. The client sends the bookmark with the next request.
4. The server returns the 50 rows that sort after the bookmark.

```sql
-- first page
SELECT * FROM orders ORDER BY created_at DESC, id DESC LIMIT 51;

-- next page: continue after the last row (created_at = T, id = 8123)
SELECT * FROM orders
WHERE (created_at, id) < (T, 8123)
ORDER BY created_at DESC, id DESC
LIMIT 51;
```

Two details matter:

1. **The sort must be deterministic.** Timestamps tie, so add a unique **tiebreaker** (the primary key) to the order and to the comparison. Without it, rows with equal timestamps can be skipped or repeated at page boundaries.
2. **Fetch limit + 1 rows.** If you get 51 back when the page size is 50, there is a next page. Return 50 and a cursor. This avoids an extra count query.

With an index on `(created_at, id)`, the database **seeks** directly to the position and reads 51 index entries. The cost is **constant regardless of depth**. Page 20,000 is as fast as page 1. And because the cursor identifies a position in the ordering rather than a count, inserts or deletes elsewhere do not shift what the next page contains.

**Worked example.** Using the same list as before, `[10,9,8,7,6,5,4,3,2,1]`, page size 3. The first page returns 10, 9, 8, with a cursor "after 8". Now 11 and 12 are inserted at the top. Page 2 asks for rows with id less than 8: it returns 7, 6, 5. No repeats, no skips. The new rows 11 and 12 simply appear at the top if the client refreshes from the start.

How to read this diagram: both queries start at the client on the left and end at the same database, but the work in the middle is very different.

```diagram
caption: Fig 1 — offset must count past skipped rows; keyset seeks straight to the position
tier: Client|asks for page 20,000|client
step: 1 offset 1000000
tier: Offset query|reads and discards 1,000,000 rows|down ; Keyset query|index seek to the cursor, reads 51 rows|traffic
step: 2 results
tier: Database|same index, very different work|storage
```

1. The client asks for page 20,000 (with page size 50, that is about row 1,000,000).
2. The offset query reads and throws away a million rows to reach the spot.
3. The keyset query uses the index to jump right to the cursor and reads only 51 rows.
4. Both return the same page, but one did about 20,000 times less work.

### The cursor in the API

Return the position as an **opaque cursor** (also called a **page token**): a string the client treats as a black box and passes back unchanged.

```http
GET /orders?limit=50 HTTP/1.1
```

```json
{
  "data": [ {"id": 8200, "...": "..."}, "..." ],
  "next_cursor": "eyJ0IjoiMjAyNi0xMi0wN1QxMDoxNTowMFoiLCJpIjo4MTIzfQ",
  "has_more": true
}
```

The cursor here is the base64 encoding (a way to write bytes as plain letters and digits) of `{"t":"2026-12-07T10:15:00Z","i":8123}`. You could also encrypt or sign it. Opaque cursors give you freedom to change how pagination works later (switch the sort key, add shard hints) without breaking clients. They also stop clients from making up positions. Sign or encrypt cursors if they could expose internals or if tampering could cause harm.

The next request is `GET /orders?limit=50&cursor=eyJ0...`. Many APIs also provide a `Link: <...>; rel="next"` header, or a `next` URL in the body.

Trade-offs:

- **No random access.** You cannot jump to page 400, only move forward (and backward if you also return a `prev_cursor`). For human-facing page numbers it is a poor fit. For infinite scroll, feeds and exports it is ideal.
- **Sort changes need matching indexes.** Each supported sort order needs an index that covers it. Limit the sorts you offer.
- **Totals are expensive.** `SELECT COUNT(*)` over millions of rows is slow. Offer total counts only when needed, return an approximate count, or cap it ("1000+").
- **Deleted rows are fine.** With `WHERE key < x` it does not matter if the bookmarked row was deleted. That is an advantage over cursors that look up a specific row id.

#### Approach 3: snapshot or time-bounded pagination

**In plain words:** freeze the view of the data at one moment, and read all pages from that frozen view.

**Precisely:** for consistent reads across a long export, the first request can create a **snapshot** (a point in time, or a database transaction snapshot kept briefly). Later pages read as of that moment: `?as_of=1733566500`. This gives a consistent view at the cost of server state or an MVCC-capable store (a database that keeps old versions of rows). Heavy exports are often better as asynchronous jobs that write a file to storage and return a download URL.

### Comparison

| Aspect | Offset/limit | Keyset/cursor |
|---|---|---|
| Cost at depth | Grows linearly with offset | Constant |
| Stability under inserts/deletes | Skips and repeats | Stable |
| Jump to arbitrary page | Yes | No |
| Implementation | Trivial | Needs deterministic sort and compound index |
| Sorting by many columns | Easy | Needs index per sort, careful comparison with nulls |
| Total count | Easy but slow | Separate, optional |
| Good for | Small, stable lists; admin UIs | Feeds, large tables, exports, public APIs |

### Going deeper: search engines

Search engines such as Elasticsearch have their own version of this. Deep `from/size` paging is capped for the same reason, and `search_after` and scroll or point-in-time APIs provide keyset behaviour.

## Part 2: Versioning

### Why do we need this?

Your server is deployed by you, on your schedule. Your clients are not. Mobile apps stay on old versions for years. Partner integrations are rarely touched. Third-party scripts are forgotten.

Think of a plug socket standard. Once you sell a million devices with a certain plug, you cannot change the socket shape without leaving those devices unable to connect. An API is the socket, and everything you published is a contract. Breaking it breaks someone's product. So the central skill is changing APIs **without breaking clients**.

### What is it?

**In plain words:** versioning is how you label and manage different shapes of your API so old users keep working while you improve it.

**Precisely:** a **breaking change** is any change that can make a correct, existing client fail. **Versioning** is the set of rules for introducing breaking changes while old clients keep using the old contract.

**Analogy:** a bus route. You can add a new stop without bothering passengers. Moving the route off the old street needs notice, a transition period, and a final retirement date.

### How does it work?

#### Step 1: know what counts as breaking

| Usually safe (additive) | Breaking |
|---|---|
| Adding a new endpoint | Removing or renaming an endpoint |
| Adding an optional request field | Making an optional field required |
| Adding a new field to a response | Removing or renaming a response field |
| Adding a new enum value *if clients tolerate unknowns* | Changing a field's type or meaning |
| Loosening validation | Tightening validation |
| Making a required field optional | Changing default behaviour, sort order, or error codes |
| Adding a new optional query parameter | Changing pagination style or ordering guarantees |

An **enum** is a field with a fixed list of allowed values, such as `status: PENDING | SHIPPED`. Adding an enum value is a trap: a client with a `switch` that crashes on unknown values breaks. Document from the start that clients **must ignore unknown fields and handle unknown enum values**. This is the **tolerant reader** principle, a form of Postel's law ("be liberal in what you accept"). Protobuf and GraphQL bake this in. For JSON REST you must say it.

#### Step 2: rule one, avoid breaking changes

Most evolution should be additive. Want to rename `name` to `full_name`?

1. Add `full_name` and keep `name` populated.
2. Mark `name` deprecated.
3. Measure who still uses it.
4. Remove it only when usage is gone, or in a new version.

Want to restructure a response? Add a new endpoint or representation beside the old one. The cheapest version is the one you never create.

#### Step 3: rule two, when you must break, version explicitly

| Strategy | Example | Pros | Cons |
|---|---|---|---|
| **URL path** | `/v1/orders`, `/v2/orders` | Obvious, easy to route and test, visible in logs, works with caches | A resource URL is "not supposed to change"; whole-API versions are coarse |
| **Header** | `API-Version: 2026-12-01` | Clean URLs; fine-grained | Hidden; harder to test from a browser; caches must `Vary` on it |
| **Media type** | `Accept: application/vnd.example.v2+json` | Theoretically purest (negotiated representation) | Complex for clients; poor tooling |
| **Query parameter** | `/orders?version=2` | Easy | Pollutes URLs; cache key issues |
| **Date-based pinning** | Account pinned to the version current at signup; opt in to newer | Evolves in small steps; clients upgrade on their schedule | Server must support many versions via transforms |
| **No version, additive-only + deprecation** | GraphQL style | No version proliferation | Needs usage tracking; cannot make true breaking changes |

URL versioning is by far the most common because it is simple and visible. Date-based versions pinned per customer are used by some payment platforms to let each account upgrade when ready.

#### Step 4: run multiple versions cheaply

Supporting v1 and v2 forever doubles work, so structure the code to keep it cheap.

How to read this diagram: old and new clients enter at the left, are translated by thin adapters, and share everything to the right.

```diagram
caption: Fig 2 — version adapters at the edge keep one core implementation
tier: v1 clients|old app releases|client ; v2 clients|new releases|client
step: 1 versioned routes
tier: Version adapters|translate request and response shapes|traffic
step: 2 one internal model
tier: Core service|current domain logic|compute
step: 3 one data model
tier: Database|single schema|storage
```

1. v1 and v2 clients call their own versioned routes.
2. Thin **adapters** translate old and new request and response shapes to and from one internal model.
3. One core service holds the current business logic.
4. One database schema serves them all.

- Keep **one core domain model** and write thin adapters. Do not fork the codebase.
- Run **contract tests** (automated checks that the API still matches each version's promise) per supported version in CI.
- Share the database schema and evolve it with the **expand and contract** migration pattern: add new columns, write both, migrate, remove old ones later. This stops a database change from forcing an API break.

### Deprecation and sunsetting

A deprecation policy is part of the API. **Deprecating** means "still works, but will be removed". **Sunsetting** means actually switching it off.

1. **Announce** with a date, in docs, changelog and emails to registered developers.
2. **Signal in responses** with a `Deprecation` header and a `Sunset` header (RFC 8594) giving the retirement date, plus a `Link` header to the migration guide.
3. **Measure**: log which API keys call deprecated endpoints, and contact the heavy users personally.
4. **Brown-out**: shortly before shutdown, fail the old version for brief periods so hidden users notice.
5. **Retire** with a clear error (`410 Gone`) pointing to the new version.

For mobile clients you may need to support old versions for years, or ship a **forced upgrade** mechanism (a minimum supported version check).

```http
HTTP/1.1 200 OK
Deprecation: true
Sunset: Wed, 01 Jul 2027 00:00:00 GMT
Link: </docs/migrate-v2>; rel="deprecation"
```

### Going deeper: versioning internal APIs

Between your own services, backward and forward compatibility matters just as much, because deployments are rolling: during a deploy, version N and N+1 of a service run side by side. Use schema evolution rules (see [RPC and gRPC](../rpc-and-grpc/)), deploy readers before writers, and avoid coordinated "big bang" releases.

## Part 3: Idempotency keys

### Why do we need this?

A client calls `POST /payments` to charge 50 dollars. The request reaches the server. The charge succeeds. But the response is lost: a timeout, a dropped connection, a crashed load balancer. The client now knows only that it got **no answer**. It faces a dilemma:

- **Do not retry**: if the charge never happened, the customer is not charged and the order is stuck.
- **Retry**: if the charge did happen, the customer is charged **twice**.

Picture a card machine that freezes after you tap. Did it take your money? You do not know. You do not want to tap again and pay twice, and you do not want to walk out without paying.

As covered in [TCP vs UDP](../tcp-vs-udp/) and [RPC and gRPC](../rpc-and-grpc/), a timeout does not reveal whether the server processed the request. Methods such as `GET`, `PUT` and `DELETE` are naturally **idempotent**, meaning repeating them has the same end effect, so retries are safe. `POST` is not. Yet payments, orders and message sends are exactly the operations you cannot afford to duplicate, and exactly the ones clients most need to retry.

### What is it?

**In plain words:** the client attaches a unique receipt number to the request. If it has to retry, it sends the same number. The server sees the number is already used and returns the earlier result instead of doing the work again.

**Precisely:** an **idempotency key** is a unique value (a random UUID, for example) that the client generates for each *logical* operation and sends in a header. The server's contract is: **the first request with a key is executed and its result stored. Any later request with the same key returns the stored result without executing again.** An IETF draft standardises the `Idempotency-Key` header, and many payment APIs already use it.

**Analogy:** the receipt number you hand the cashier. If the card machine freezes and you try again, the cashier looks up the receipt number and says "that one already went through".

### How does it work?

1. The client creates a key, say `K`, for this one payment.
2. It sends `POST /payments` with `Idempotency-Key: K`.
3. The server looks up `K`. It has never seen it, so it records `K` as "in progress", does the charge, and stores the result under `K`.
4. The response is lost on the way back.
5. The client retries with the **same** `K`.
6. The server finds `K` already completed and returns the stored response. No second charge.

```http
POST /payments HTTP/1.1
Idempotency-Key: 8f14e45f-ceea-4f8a-9d2b-c1a1d5e8b001
Content-Type: application/json

{"amount_cents": 5000, "currency": "USD", "source": "card_123"}
```

How to read this diagram: the first request does the work and saves the answer, and a repeat just reads the saved answer.

```diagram
caption: Fig 3 — the server executes once and replays the stored response on retries
tier: Client|sends key K, response lost, retries with K|client
step: 1 request with key K
tier: API|looks up K|compute
step: 2 first time: execute and save, repeat: replay saved
tier: Idempotency store|key to status and response|storage
step: 3 charge once
tier: Payment processor|one charge only|compute
```

### Doing it correctly: the details that matter

A naive "check if the key exists, then do the work" has a **race condition**. Two retries arrive at the same moment, both find nothing, and both charge. The correct approach claims the key **atomically** first. "Atomically" means in one indivisible step, so only one request can win.

```sql
CREATE TABLE idempotency_keys (
  user_id        BIGINT       NOT NULL,
  key            TEXT         NOT NULL,
  request_hash   TEXT         NOT NULL,       -- fingerprint of method, path, body
  status         TEXT         NOT NULL,       -- 'in_progress' | 'completed'
  response_code  INT,
  response_body  JSONB,
  created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)                  -- uniqueness makes the claim atomic
);
```

The `PRIMARY KEY` is the trick. A database refuses to insert two rows with the same key, so exactly one insert succeeds. The loser knows someone else owns the key.

```python
def handle_payment(user, key, body):
    h = fingerprint(request.method, request.path, body)

    # 1. Atomically try to claim the key
    inserted = db.execute(
        "INSERT INTO idempotency_keys (user_id, key, request_hash, status) "
        "VALUES (%s, %s, %s, 'in_progress') ON CONFLICT DO NOTHING",
        user.id, key, h)

    if not inserted:
        row = db.fetch_one("SELECT * FROM idempotency_keys WHERE user_id=%s AND key=%s", user.id, key)
        if row.request_hash != h:
            return 422, {"error": "idempotency key reused with different request"}
        if row.status == "in_progress":
            return 409, {"error": "request in progress, retry shortly"}
        return row.response_code, row.response_body       # replay

    # 2. We own the key: do the work
    result = charge_card(body, idempotency_key=key)        # pass key downstream too
    # 3. Store the outcome
    db.execute("UPDATE idempotency_keys SET status='completed', response_code=%s, "
               "response_body=%s WHERE user_id=%s AND key=%s", 200, result, user.id, key)
    return 200, result
```

Reading the code in plain words: first try to insert the key. If the insert did nothing, someone already has this key, so check what they did. If the body differs, that is a bug, so refuse. If the first request is still running, say "try again shortly". If it finished, return its saved answer. If the insert succeeded, you own the key, so do the charge and save the result.

Key design points:

1. **Scope keys per user or account**, so one tenant cannot collide with or read another's.
2. **Store a fingerprint of the request** and reject a reused key with a different payload (a client bug). Replaying a different request's response would be dangerous. A **fingerprint** is a short hash that changes if the request changes.
3. **Handle in-progress duplicates**: return `409 Conflict` (or wait briefly) while the first request still runs.
4. **Crash recovery.** If the server dies after charging but before saving the result, the key stays `in_progress` forever and the retry is stuck, or worse, executes again. The safest pattern puts the **side effect and the key record in one atomic unit**: when the work is in your own database, do both in the same transaction. When the side effect is external (a payment processor), **pass the idempotency key downstream** so the processor deduplicates, and record progress (create the local payment record first, then call out, then update) so a retry can resume. This is the same family of problems solved by the [transactional outbox](../the-transactional-outbox-and-change-data-capture/).
5. **Expire keys** after a retention period (commonly 24 hours up to a few days). Keys must live at least as long as clients might retry.
6. **Store the response**, including error responses for deterministic failures, so retries get identical results. Do not store transient failures such as `503` as final. The client should be able to retry them with the same key.
7. **Clients generate the key once per logical operation and reuse it for every retry**, not one new key per attempt. A fresh key per attempt defeats the whole mechanism.

### Choosing the key: client token versus natural key

Alternatives: derive deduplication from a **natural business key** (an order id the client supplies, or a unique constraint on `(user_id, client_order_ref)`), or use a **unique database constraint** so a duplicate insert fails and you return the existing row. Natural keys are even better where available because they work across systems. Idempotency keys are general and work for any operation.

### Going deeper: beyond HTTP

The same idea appears everywhere. Message queues deliver **at least once**, so consumers deduplicate by message id. See [Idempotent Consumers](../idempotent-consumers/) and [Idempotency and the Exactly-Once Myth](../idempotency-and-the-exactly-once-myth/). GraphQL mutations accept an idempotency key in their input too, as shown in [GraphQL](../graphql/).

## Part 4: Supporting pieces for a robust list endpoint

### Why do we need this?

Pagination alone does not make a list endpoint good. Clients also want to narrow, order and trim results, and the server wants to protect itself.

### What is it?

A well-designed collection endpoint handles these as well:

- **Filtering**: `?status=shipped&created_after=2026-12-01`. Allow whitelisted fields only. Never build SQL from client strings; use parameterised queries (placeholders that keep user input separate from the SQL).
- **Sorting**: `?sort=-created_at`, from a documented set, each backed by an index.
- **Field selection and expansion**: `?fields=id,status` trims the response, `?expand=customer` embeds a related object.
- **Rate-limit headers and `429`** with `Retry-After`, so well-behaved clients slow down and retries of failed requests do not worsen an overload (see [Timeouts and Retries with Backoff](../timeouts-and-retries-with-backoff/)).
- **Stable, documented ordering**, since clients rely on it.

## Failure modes in practice

| Problem | Cause | Mitigation |
|---|---|---|
| Duplicate rows in client list | Offset paging with concurrent inserts | Keyset pagination |
| Database slow on deep pages | `OFFSET` scanning | Cursor pagination, cap offset |
| Rows skipped at page boundary | Non-unique sort key | Add unique tiebreaker to sort and cursor |
| Mobile app crashes after release | New enum value or removed field | Tolerant readers; additive changes; version gates |
| Cannot retire v1 | Unknown consumers, no usage data | Per-key usage logging, Deprecation/Sunset headers, brown-outs |
| Double charge | Retry of non-idempotent POST | Idempotency keys end to end |
| Idempotency key race | Check-then-insert | Atomic claim via unique constraint |
| Key reused with new body | Client bug or malicious replay | Compare request fingerprint; reject |
| Key stuck in progress | Crash mid-operation | Transactional design, downstream keys, recovery job |
| Key store grows unbounded | No expiry | TTL cleanup; partition by day |

## Common misconceptions

- **"Page numbers are the natural way to page."** They are natural for humans looking at small stable lists, but problematic for systems.
- **"A cursor is just an id."** It must encode the full sort position (all sort columns plus tiebreaker), not only the id, unless the order is by id.
- **"Version in the URL solves compatibility."** It lets you ship a break, but you must still support, test and eventually retire each version.
- **"Idempotent means the response is identical each time."** It means the *effect* is the same. The second `DELETE` returns `404` and that is fine. For idempotency keys we go further and replay the first response for convenience.
- **"Retries are the client's problem."** Retries are part of API design. If your API cannot be retried safely, your clients cannot be reliable.
- **"A unique constraint on the business data replaces idempotency keys."** It works for creations with natural uniqueness, but not for operations like "transfer 50", which have no natural unique property.

> [!analogy]
> Offset pagination is "go to page 400 of the phone book by counting 20,000 names from the start"; if names are added meanwhile, your count is wrong. Keyset is "continue from the entry after Mr Kapoor" and works however many names appear. An idempotency key is the receipt number you hand the cashier: if the card machine freezes and you try again, the cashier looks up the receipt number and says "that one already went through".

> [!example]
> A food-delivery app pages through a restaurant's orders with `GET /orders?limit=50&cursor=...`. During the lunch rush hundreds of orders are inserted each minute. With offset paging the restaurant's dashboard showed duplicates and missed orders when staff scrolled. With cursors it shows each order exactly once. When a customer taps "Pay" on a poor connection, the app generates one key for that tap, and the payment service charges once no matter how many times the app retries.

> [!note]
> All three topics are one idea in three clothes: **the contract must remain true when the world is messy**. Data changes while you read it (pagination), clients change slower than servers (versioning), and networks lose answers (idempotency).

> [!tip]
> **Interview angle.** When you design any list endpoint, say "cursor-based pagination with a deterministic sort and a compound index; offset degrades with depth and drifts under inserts." When you design a write endpoint that moves money or creates something expensive, say "client-supplied idempotency key, stored atomically with the result, scoped per user, with request fingerprint check and TTL, and the key forwarded to downstream services." For evolution, say "additive changes, tolerant readers, explicit version only for real breaks, and a Sunset policy with usage tracking." These three sentences answer many API-design follow-ups.

## Recap in plain words

- Always return lists in pages, with a default and a maximum page size, from day one.
- Offset pagination ("skip N") gets slower the deeper you go and repeats or skips rows when data changes.
- Cursor (keyset) pagination says "after this row", stays fast at any depth and stays correct under inserts.
- A cursor needs a unique tiebreaker in the sort and should be an opaque token.
- Clients update slowly, so prefer additive changes and make clients ignore unknown fields.
- When you must break something, version it, announce a date, send Deprecation and Sunset headers, and retire in stages.
- A timeout does not tell the client whether the server acted, so retrying a payment can double charge.
- An idempotency key lets the server run the work once and replay the saved answer on every retry.
- Claim the key atomically, scope it per user, check the request fingerprint, expire it, and pass it downstream.

## Key takeaways

- Paginate every list from day one with default and maximum sizes; prefer keyset cursors with a unique tiebreaker for large or changing data, and use opaque cursors.
- Offset pagination costs O(offset) (work that grows with the offset) and drifts when data changes; cap it if offered.
- Keep changes additive, require clients to ignore unknown fields and enum values, and use explicit versions only for genuinely breaking changes.
- Announce deprecations with `Deprecation` and `Sunset` headers, measure usage, and retire in stages with brown-outs.
- Make non-idempotent writes retry-safe with idempotency keys: atomic claim, request fingerprint, stored response, per-user scope, expiry, and downstream propagation.
- Retries, timeouts and versions are part of the API contract, not implementation details.

## Check yourself

- A feed endpoint uses `?page=N`. Users report seeing the same post twice while scrolling. Explain exactly why this happens, and what you would change in the query and the response.
- You want to rename `name` to `full_name` in a response used by mobile apps you cannot force to update. List the steps you would take, in order, and what you would measure before removing `name`.
- A client sends the same idempotency key twice, but the second request has a different amount. What should the server do, and what could go wrong if it simply replayed the first response?

## Further reading

- *Designing Data-Intensive Applications*, Martin Kleppmann (encoding and evolution; fault-tolerant messaging; idempotence)
- *API Design Patterns*, JJ Geewax (pagination, versioning and idempotency chapters)
- *Use the Index, Luke*, Markus Winand (the "paging through results" and seek method material)
- RFC 8594 (The Sunset HTTP Header Field) and the IETF Idempotency-Key HTTP header field draft
- RFC 9110 (HTTP Semantics) for safe and idempotent methods
