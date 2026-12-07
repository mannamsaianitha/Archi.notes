---
title: REST APIs
summary: "What REST actually means beyond JSON over HTTP: resources, uniform methods, statelessness and caching, plus the design rules that make an API pleasant, safe to retry and able to evolve."
readTime: 28
level: Beginner friendly
tags: [api, rest, http, design, caching, idempotency]
---

> [!tldr]
> - **REST** is an architectural style that models a system as **resources** (nouns with URLs) manipulated through a small **uniform set of HTTP methods**, with **stateless** requests and explicit **caching** rules.
> - Good REST design is mostly about getting the boring things right: consistent naming, correct status codes, safe and idempotent semantics, predictable errors, and representations that can evolve.
> - REST is a strong default for public and CRUD-like APIs, but it has known costs: over- and under-fetching, chatty clients, and weak support for streaming and strongly typed contracts.

## What you'll learn

- What an API is, and what "REST" really means beyond "JSON over HTTP".
- How to name resources and choose the right HTTP method and status code.
- What "safe" and "idempotent" mean, and why they decide whether a request can be retried.
- How caching and `ETag`s save work and prevent two users overwriting each other.
- How to handle slow jobs, security, and changes over time without breaking clients.

## Before you start

Read [HTTP from 1.1 to 3](../http-from-1-1-to-3/). You should know what a request, a response, a method and a status code are. Reading [How Data Travels](../how-data-travels-ip-and-the-network-stack/) first helps with the round-trip arguments, but is not required.

## Why this lesson matters

Almost every web product you use is backed by an API that people call "REST". Many of those APIs are really "JSON over HTTP" and follow few of REST's actual ideas.

Understanding the ideas lets you design interfaces that scale, cache and survive change. It also lets you answer the interview question "why REST?" with reasons rather than habit.

An **API** (application programming interface) is a set of requests one program can make to another, with agreed names and formats. A mobile app calling a server to load your orders is using an API.

## Concept 1: What REST is, and the problem it solved

### Why do we need this?

In the 1990s the web grew from a few documents into millions of servers, browsers, proxies and caches written by people who never coordinated. Roy Fielding, who helped write HTTP, asked: what properties of the web's design let it scale and evolve without central control?

Compare the alternative that many early enterprise systems used: a single endpoint such as `POST /service` with a method name in the body, like `{"action":"getUser","id":7}`. It works. But nothing outside the two parties can understand it.

- A cache cannot tell whether the call changes data.
- A proxy cannot tell which calls are safe to retry.
- Tools cannot discover what exists.

### What is it?

In plain words: REST is a set of design rules that make an API look like the web itself. Things have names (URLs). You act on them with a small, fixed set of verbs. Everyone in the middle, such as caches and proxies, can understand what is going on.

Precisely: **REST** (Representational State Transfer) is an architectural style named in Fielding's 2000 doctoral dissertation. It is a set of constraints that, applied together, give scalability, simplicity, and independent evolution of clients and servers. REST makes the structure visible in the protocol itself.

> [!analogy]
> A REST API is like a library with a universal catalogue system. Every book (resource) has a call number (URL). You use the same few actions everywhere: look up, borrow, return, request a new purchase. Because the rules are uniform, any librarian, scanner or courier (caches, proxies, tools) can help without knowing what books are about.

### How does it work?

REST works through a handful of **constraints** (rules the design must follow). Each buys you something.

| Constraint | Meaning | What it buys you |
|---|---|---|
| **Client-server** | Separate UI concerns from data storage concerns | Client and server evolve independently |
| **Stateless** | Each request carries everything needed to understand it; the server keeps no per-client session between requests | Any server instance can handle any request, so you scale horizontally and fail over easily |
| **Cacheable** | Responses declare whether and for how long they can be reused | Fewer requests, lower latency, CDNs |
| **Uniform interface** | Same few methods, resource identification by URL, self-descriptive messages, hypermedia | Generic tools, caches and proxies work with any API |
| **Layered system** | Clients cannot tell whether they talk to the origin or an intermediary | Load balancers, gateways, CDNs, security layers can be inserted |
| **Code on demand** (optional) | Server can send executable code | Rarely used for APIs |

> [!note]
> **Stateless does not mean the system has no state.** It means the *server does not remember a conversation between requests*. State lives in the database or in tokens the client sends each time. The payoff is that requests can land on any server, which is what makes a [load balancer](../introduction-to-load-balancers/) simple.

Here is why stateless matters in a concrete case. Suppose a server remembered "this user is logged in" in its own memory. The next request must land on the same server, or the user appears logged out. If that server crashes, every user on it loses their session. With stateless requests, the user sends a token each time, and any of ten identical servers can answer.

## Concept 2: Resources and URLs

### Why do we need this?

An API needs a consistent way to say what you are talking about. If every endpoint is named differently (`/getOrder`, `/fetch_order_by_id`, `/orderInfo`), nobody can guess the next one and every client needs custom code.

### What is it?

In plain words: a **resource** is a "thing" your API talks about: an order, a user, a list of orders. Each thing has its own web address.

Precisely: a resource is any concept your API exposes that you can name. It is identified by a **URI** (Uniform Resource Identifier, such as the path `/orders/42`). A client interacts with a **representation** of it (JSON, XML, an image), not the resource itself. The same order may have a JSON representation and a PDF one, chosen through **content negotiation**, where the client states its preference with a header such as `Accept: application/json`.

### How does it work?

Naming conventions that most teams adopt:

1. **Use nouns, not verbs.** `/orders/42`, not `/getOrder?id=42`. The HTTP method is the verb.
2. **Use plural collections.** `/orders` is the collection. `/orders/42` is one member.
3. **Nest to show ownership, but keep it shallow.** `/customers/7/orders` lists orders of customer 7. `/orders/42/items` is fine. `/customers/7/orders/42/items/3/reviews` is a smell. Beyond two levels, flatten.
4. **Use query parameters for filtering, sorting and pagination**, not for identity: `/orders?status=shipped&sort=-created_at&limit=50`.
5. **Use lowercase and hyphens** for readability, consistent across the API.
6. **For actions that do not map to simple create/read/update/delete**, model them as a resource or sub-resource: `POST /orders/42/cancellation`, or `POST /payments` to start a payment, rather than `POST /cancelOrder`. A pragmatic `POST /orders/42/cancel` is common and acceptable if used consistently.

## Concept 3: The uniform interface, methods and their guarantees

### Why do we need this?

Networks fail. A request times out and the client does not know whether the server received it. Should it try again? If the request was "read my balance", retrying is harmless. If it was "charge my card", retrying might charge twice. The only way a client, proxy or cache can decide safely is if the method itself carries a promise.

### What is it?

In plain words: each HTTP method comes with built-in promises. Some never change data. Some can be repeated without harm. Using them correctly lets caches and retry logic behave sensibly without knowing anything about your API.

Precisely, two key definitions:

- **Safe** means the request is not expected to change server state, so crawlers and prefetchers may call it freely.
- **Idempotent** means doing it N times has the same intended effect as doing it once.

> [!analogy]
> A lift button. Pressing "up" five times has the same effect as pressing it once (idempotent). A vending machine "buy" button pressed five times gives you five snacks (not idempotent).

### How does it work?

| Method | Typical use | Safe? | Idempotent? | Cacheable? | Body |
|---|---|---|---|---|---|
| `GET` | Read a resource or collection | Yes | Yes | Yes | No |
| `HEAD` | Same as GET without body (check existence, size) | Yes | Yes | Yes | No |
| `POST` | Create in a collection, or perform a non-idempotent action | No | **No** | Rarely | Yes |
| `PUT` | Replace a resource entirely (or create at a known URL) | No | Yes | No | Yes |
| `PATCH` | Partially update | No | Not guaranteed | No | Yes |
| `DELETE` | Remove | No | Yes | No | Rare |
| `OPTIONS` | Discover allowed methods (and CORS preflight) | Yes | Yes | No | No |

Worked example of idempotency:

1. `DELETE /orders/42` the first time removes the order. The response is `204`.
2. `DELETE /orders/42` again: the order is already gone. The response may be `404`. But the end state (the order does not exist) is the same as after the first call. So DELETE is idempotent.
3. `POST /orders` twice with the same body can create two orders. It is not idempotent, which is why payment-style APIs add **idempotency keys** (a unique value the client sends so the server can recognise a repeat). See [API Design: Pagination, Versioning and Idempotency Keys](../api-design-pagination-versioning-and-idempotency-keys/).

Idempotency is what allows a client or proxy to **retry automatically** after a timeout without fear.

### PUT versus PATCH versus POST

- **PUT** sends the full new representation. Omitted fields are cleared. It is naturally idempotent: sending the same full order twice leaves the same order.
- **PATCH** sends only changes. Two formats exist: **JSON Merge Patch** (send the fields to change, with `null` meaning delete) and **JSON Patch** (a list of operations such as `{"op":"replace","path":"/status","value":"shipped"}`). Merge patch is simpler. JSON Patch is more precise, for arrays. "Set status to shipped" is idempotent. "Add 5 to the counter" is not.
- **POST** to a collection creates a resource with a **server-assigned** id. The response is `201 Created` with a `Location: /orders/43` header and the new representation.

## Concept 4: Status codes and error bodies

### Why do we need this?

Clients branch on the status code before they parse the body. Proxies and monitors count status codes. If a failure looks like a success, nothing downstream can notice.

### What is it?

In plain words: the status code is a one-number summary of how the request went, so every tool on the path understands it. The first digit tells you who is at fault.

### How does it work?

| Code | Use for |
|---|---|
| `200 OK` | Successful read or update returning a body |
| `201 Created` | New resource created (include `Location`) |
| `202 Accepted` | Request accepted for asynchronous processing |
| `204 No Content` | Success, nothing to return (typical for DELETE, PUT) |
| `304 Not Modified` | Conditional GET: cached copy still valid |
| `400 Bad Request` | Malformed or invalid request |
| `401 Unauthorized` | Missing or invalid credentials (really "unauthenticated") |
| `403 Forbidden` | Authenticated but not allowed |
| `404 Not Found` | No such resource (also used to avoid revealing existence) |
| `409 Conflict` | State conflict, such as a duplicate or version clash |
| `412 Precondition Failed` | `If-Match` did not match (optimistic concurrency) |
| `422 Unprocessable Content` | Syntax fine, semantic validation failed |
| `429 Too Many Requests` | Rate limit hit (include `Retry-After`) |
| `500 Internal Server Error` | Unexpected bug |
| `502/503/504` | Upstream failure, overloaded or unavailable, upstream timeout |

Two key rules:

1. **Never return `200` with an error body** (`{"success": false}`). It hides failures from monitoring, caches and retry logic.
2. Keep 4xx (the caller should change something, retrying unchanged will not help) separate from 5xx (the server failed, retry may help).

### Error bodies

Give errors a consistent machine-readable shape. A widely used standard is **problem details** (RFC 9457, obsoleting RFC 7807):

```http
HTTP/1.1 422 Unprocessable Content
Content-Type: application/problem+json

{
  "type": "https://api.example.com/problems/out-of-stock",
  "title": "Item out of stock",
  "status": 422,
  "detail": "SKU X1 has 0 units available; you asked for 2.",
  "instance": "/orders/42",
  "errors": [{"field": "items[0].qty", "message": "exceeds stock"}]
}
```

Include a stable machine-readable code, a human message, and a request ID for support. Do not leak stack traces or internal hostnames.

## Walkthrough: a small orders API

Put the pieces together. A client creates an order.

```http
POST /orders HTTP/1.1
Content-Type: application/json
Idempotency-Key: 6f1c-...

{"customer_id": 7, "items": [{"sku": "X1", "qty": 2}]}
```

```http
HTTP/1.1 201 Created
Location: /orders/42
ETag: "v1"

{"id": 42, "status": "pending", "total_cents": 4998, "items": [...]}
```

Then the other typical calls:

```http
GET /orders/42             -> 200, ETag "v1"
PATCH /orders/42           -> change shipping address (If-Match: "v1")
POST /orders/42/cancellation -> 202 Accepted, cancellation is async
DELETE /orders/42/items/3  -> 204
GET /customers/7/orders?status=pending&limit=20 -> 200 list
```

A minimal server sketch in Python (framework-agnostic idea, shown with Flask-style routing):

```python
@app.post("/orders")
def create_order():
    key = request.headers.get("Idempotency-Key")
    if key and (saved := idempotency_store.get(key)):
        return saved.body, saved.status, saved.headers   # replay same answer
    data = validate(request.json)                         # 400/422 on failure
    order = db.insert_order(data)
    resp = (order.to_json(), 201, {"Location": f"/orders/{order.id}",
                                   "ETag": f'"{order.version}"'})
    if key:
        idempotency_store.put(key, resp)
    return resp
```

Read it in steps: (1) if the client sent an idempotency key we have seen, return the saved answer, so a retry cannot create a second order; (2) otherwise validate the input; (3) save the order; (4) build a `201` response with its address and version; (5) remember the response under the key for next time.

## Concept 5: Caching and conditional requests

### Why do we need this?

Most API calls are reads, and most reads ask for data that has not changed. Asking the server to do the same work again and again wastes time and money. The best request is the one that never reaches your server.

### What is it?

In plain words: the server labels each response with how long it can be reused and a version fingerprint. Clients and caches keep copies and ask cheaply "has it changed?".

Precisely: because GET is safe and cacheable, intermediaries can reuse responses. You control this with headers:

- `Cache-Control: public, max-age=60`: any cache may reuse the response for 60 seconds.
- `Cache-Control: private, max-age=30`: only the end user's own cache (data tied to one user).
- `Cache-Control: no-store`: never store (sensitive data).
- `ETag: "v1"`: a version fingerprint of the response.
- `Vary: Accept-Language`: the cached copy depends on that request header.

### How does it work?

**Revalidation with ETag.**

1. The client fetches `/orders/42` and receives `ETag: "v1"`.
2. Later, it asks again with `If-None-Match: "v1"`, meaning "send it only if it differs from v1".
3. If nothing changed, the server returns `304 Not Modified` with no body, saving bandwidth. It still costs a round trip.

**Protecting writes with optimistic concurrency.** Conditional requests also protect **writes**. **Optimistic concurrency** means assuming conflicts are rare, and checking at the moment of writing.

1. Two clients each read the order and see ETag `v1`.
2. Client A sends `PUT` with `If-Match: "v1"`. The current version is v1, so it succeeds and the order becomes v2.
3. Client B sends `PUT` with `If-Match: "v1"`. The current version is now v2, so the server returns `412 Precondition Failed`.
4. Client B must re-read the order (now v2), reapply its edit, and try again. This prevents a **lost update**, where B silently overwrites A's change.

How to read this diagram: two clients on the left both start from version v1; follow the steps to see who wins.

```diagram
caption: Fig 1 — If-Match stops two clients from silently overwriting each other
tier: Client A|reads order, ETag v1|client ; Client B|reads order, ETag v1|client
step: 1 PUT If-Match v1 / PUT If-Match v1
tier: API server|compares to current version|compute
step: 2 A wins first, then B is stale
tier: Database|order becomes v2|storage
step: 3 B gets 412, must re-read and retry
tier: Client B|reloads v2 and reapplies edit|client
```

## Concept 6: Hypermedia and the Richardson maturity model

### Why do we need this?

You will hear people argue whether an API is "really RESTful". There is a handy ladder that settles most of these arguments and shows what is optional.

### What is it?

In plain words: Leonard Richardson described four levels of "how REST" an API is, from one big endpoint up to responses that tell the client what it can do next.

### How does it work?

| Level | Description | Example |
|---|---|---|
| 0 | One endpoint, one method, RPC style | `POST /api` with an action name in the body |
| 1 | Separate resources with their own URLs | `/orders/42`, `/customers/7` |
| 2 | Correct HTTP methods and status codes | `GET`, `POST` returning `201`, `DELETE` returning `204` |
| 3 | **Hypermedia (HATEOAS)**: responses link to next possible actions | `"links": {"cancel": "/orders/42/cancellation"}` |

Level 2 is where nearly all production APIs live. Level 3 means the client follows links provided by the server instead of hard-coding URL formats. That lets the server restructure URLs and expose or hide actions based on state (an order that is already shipped does not offer `cancel`). It brings real benefit for long-lived, loosely coupled clients but adds design and client complexity, so most teams use only limited linking such as `next` page URLs.

## Concept 7: Representations and evolution

### Why do we need this?

Your API will outlive your first design. Old mobile apps stay installed for years, and you do not control the clients. A change that looks harmless on your side can break every one of them.

### What is it?

In plain words: be consistent in how you format data, and change the API only by adding things, never by removing or renaming.

### How does it work?

- **Content negotiation**: `Accept` and `Content-Type` choose the format. The default for APIs is `application/json`.
- **Field naming and types** must be consistent: ISO 8601 timestamps in UTC (`2026-12-07T10:15:00Z`), money as integer minor units (`4998` cents) plus a currency code (not floating point, which cannot store most decimals exactly), identifiers as strings to avoid large-number loss in JavaScript.
- **Backward compatibility**: adding optional fields and new endpoints is safe. Removing or renaming fields, changing types, and tightening validation break clients. Clients should ignore unknown fields (the **tolerant reader** principle). Versioning strategies are discussed in the API design lesson.
- **Partial responses and expansion**: `?fields=id,status` and `?expand=items` let clients tune payloads without a new endpoint.

## Concept 8: Long-running operations

### Why do we need this?

Some actions take longer than a request should wait: generating a report, transcoding a video. If you keep the connection open for minutes, you hold server resources, risk timeouts at every proxy, and lose the work if the connection drops.

### What is it?

In plain words: take the order, give the client a receipt, and let them check back later.

Precisely: the **asynchronous request-reply** pattern.

### How does it work?

1. The client sends `POST /reports`. The server returns `202 Accepted` with `Location: /reports/9` and optionally `Retry-After: 5`.
2. The client polls `GET /reports/9`. At first it returns `200` with `{"status":"running"}`. Finally it returns `{"status":"done","result":"/downloads/9.csv"}` or a redirect to the result.
3. Alternatively, the client supplies a **webhook** URL (an address on the client's side that the server calls on completion).

This keeps requests short, tolerates restarts, and fits queue-based backends. See [Real-Time Communication](../real-time-communication-polling-sse-and-websockets/) for push-based options.

## Concept 9: Security and protection

### Why do we need this?

An API is a door into your data. Common mistakes are boring and costly.

### What is it?

In plain words: encrypt the connection, check who is calling, check what they are allowed to touch, and limit how much they can ask.

### How does it work?

- **Always HTTPS** ([TLS](../tls-and-the-https-handshake/)).
- **Authenticate** (prove who the caller is) with tokens in the `Authorization` header (OAuth 2.0 access tokens, or API keys for server-to-server), as in [Authentication and Authorization](../authentication-and-authorization/). Never put secrets in URLs, since URLs are logged.
- **Authorize each resource access**, not just the endpoint. The classic bug is **broken object-level authorization**: `/orders/42` returns the order to anyone logged in, because the code never checks that the order belongs to the caller. Incrementing ids then leaks every record.
- **Rate limit** and return `429` with `Retry-After`. Many APIs expose remaining quota in headers.
- **Validate inputs** strictly: types, ranges, lengths, sizes. Cap page sizes and body sizes.
- **CORS** (cross-origin resource sharing) controls which browser origins may call the API. It is a browser protection, not an authentication mechanism.

## REST compared with alternatives

| Aspect | REST/JSON | [gRPC](../rpc-and-grpc/) | [GraphQL](../graphql/) |
|---|---|---|---|
| Model | Resources and HTTP methods | Remote procedures with typed messages | Query language over a typed graph |
| Payload | Text JSON typical | Binary Protocol Buffers | JSON |
| Contract | OpenAPI (optional, documentation-driven) | `.proto` schema (strict, code generated) | Schema with introspection |
| Caching | Excellent via HTTP and CDNs | Limited | Harder (single POST endpoint), needs special handling |
| Over/under-fetching | Common issue | Defined by method | Solved by client-chosen fields |
| Streaming | Limited | Native, bidirectional | Subscriptions |
| Browser friendliness | Native | Needs gateway or gRPC-Web | Native |
| Best for | Public APIs, CRUD, cache-friendly reads | Internal service-to-service, low latency | Many client types with varied data needs |

**Over-fetching** means getting more data than you need. **Under-fetching** means one call does not return enough, so you must make more calls.

How to read this diagram: traffic flows left to right from users through the edge to your services and data.

```diagram
caption: Fig 2 — where REST typically sits in a layered architecture
tier: Clients|web, mobile, partners|client
step: 1 HTTPS, JSON
tier: CDN and gateway|caching, auth, rate limits|traffic
step: 2 route by path and method
tier: REST services|stateless instances|compute
step: 3 read and write
tier: Cache|hot reads|cache ; Database|source of truth|storage
```

## Anatomy of one request through the layers

To see how the constraints cooperate, follow a cached read and an uncached write.

How to read this diagram: a cache hit stops at the second box; anything else travels all the way to the database.

```diagram
caption: Fig 3 — a GET may be answered by a cache; a POST always reaches the origin
tier: Client|GET /products/9|client
step: 1 cache hit within max-age
tier: CDN cache|returns stored copy|cache
step: 2 miss or POST goes through
tier: Gateway|auth, rate limit|traffic
step: 3 any instance, no session
tier: Stateless service|handles request|compute
step: 4 read or write
tier: Database|source of truth|storage
```

1. The client asks `GET /products/9`.
2. If the CDN has a fresh copy (within `max-age`), it answers immediately. Your servers never see the request.
3. If not, or if the request is a POST, it goes through the gateway for authentication and rate limiting.
4. Because the service holds no session, any instance can handle it, and a crashed instance costs the client at most one retry.
5. The service reads or writes the database and replies.

A cache hit never reaches your servers, which is why correct `GET` semantics and `Cache-Control` headers are among the cheapest performance wins available.

## Failure modes and pitfalls

| Pitfall | Why it hurts | Fix |
|---|---|---|
| Verbs in URLs, everything is POST | Caches and proxies cannot reason about calls | Use methods correctly |
| `200 OK` with error payload | Hides errors from clients, monitors and retries | Proper 4xx/5xx codes |
| Chatty clients (N+1 calls) | Each round trip costs latency (see [How Data Travels](../how-data-travels-ip-and-the-network-stack/)) | Embedding, `expand`, batch endpoints, or GraphQL for those clients |
| Unbounded list endpoints | Memory blowups, slow responses | Mandatory pagination with a max |
| Breaking changes in place | Old mobile apps stay installed for years | Additive changes, versioning, deprecation policy |
| Retrying non-idempotent POST | Duplicate charges or orders | Idempotency keys |
| Sequential integer ids exposed | Enumeration and scraping | Authorisation checks, opaque ids |
| Leaking internals (DB column names, stack traces) | Coupling and security risk | Explicit DTOs/representations |
| Ignoring timeouts | Slow dependency stalls all clients | Timeouts and backoff per [Timeouts and Retries](../timeouts-and-retries-with-backoff/) |

A **DTO** (data transfer object) is a class shaped for the API response, separate from your database model.

## Common misconceptions

- **"REST means JSON over HTTP."** It is an architectural style. JSON is a typical representation and HTTP is the typical protocol. Many "REST" APIs are really HTTP-based RPC, and that is fine if you are honest about it.
- **"REST requires CRUD mapped one-to-one to database tables."** Resources are your domain's concepts, not tables. Hiding the database behind well-chosen resources is a feature.
- **"PUT creates and POST updates."** Neither is a fixed rule. Use POST to create with a server-chosen id. PUT replaces at a known URL.
- **"Stateless means no sessions or logins."** Authentication state travels with each request (a token), keeping the server free of sticky sessions.
- **"Use PATCH for everything partial."** If your update is naturally an action ("cancel", "publish"), model it as a sub-resource or action, with clear semantics.
- **"REST is obsolete because of GraphQL and gRPC."** REST remains the default for external APIs because of HTTP's caching, tooling and universal client support.

> [!example]
> A food-delivery app's mobile client opens an order screen. Over a chatty REST design it calls `/orders/42`, then `/restaurants/9`, then `/couriers/3`, then `/orders/42/items`: four round trips at 80 ms each, about 320 ms. The team adds `GET /orders/42?expand=restaurant,courier,items`, which returns everything in one call and cuts the screen's network time from 320 ms to about 80 ms. The individual endpoints stay available for other clients.

> [!warn]
> Do not design an API from your database schema outward, or from today's UI outward. Both leak implementation into the contract, and the contract is the hardest thing to change later because clients you do not control depend on it.

> [!tip]
> **Interview angle.** When designing an API in an interview, list resources and endpoints first (`POST /urls`, `GET /urls/{code}`), then say the details that show seniority: status codes (`201` plus `Location`, `404`, `409` on duplicates, `429` on limits), idempotency keys for non-idempotent writes, pagination for lists, authentication, and caching (`GET` is cacheable at a CDN). Mention when you would prefer gRPC (internal, latency-critical) or GraphQL (varied client needs), with reasons.

## Recap in plain words

- REST is a style that makes an API look like the web: things have URLs and you act on them with a few standard verbs.
- Stateless means the server does not remember you between requests, so any server can answer any request.
- Name resources with plural nouns, and put filtering in query parameters.
- GET is safe and cacheable. PUT and DELETE are idempotent. POST is not, unless you add an idempotency key.
- Use honest status codes. Never hide an error inside a `200`.
- Use `ETag` to avoid sending unchanged data, and `If-Match` to stop two people overwriting each other.
- For slow jobs, return `202 Accepted` and let the client check a status resource.
- Add fields freely, but never remove or rename them. Always check that the caller is allowed to touch each object.

## Key takeaways

- REST models your system as resources with URLs, manipulated through a uniform set of HTTP methods, with stateless requests and explicit cache semantics.
- Method semantics (safe, idempotent) are what let clients and proxies retry and cache correctly. Use them precisely.
- Status codes are part of the contract: use 2xx, 4xx and 5xx honestly, and return structured errors.
- Use `ETag` with `If-Match` to prevent lost updates and `If-None-Match` for cheap revalidation.
- Model long operations as `202 Accepted` plus a status resource, and design additive, backward-compatible representations.
- Authorise every object access and rate limit. The most common REST security bug is missing object-level authorisation.

## Check yourself

- A client times out after sending `POST /payments`. It does not know whether the charge happened. What design makes a retry safe, and what would the server do on the second request?
- Your API returns `200 OK` with `{"error": "not found"}` for missing items. Name two things in the surrounding system that will behave worse because of this.
- You need to rename a field in a response that thousands of installed mobile apps depend on. How would you do it without breaking them?

## Further reading

- *Architectural Styles and the Design of Network-based Software Architectures*, Roy Fielding (doctoral dissertation, chapter 5)
- RFC 9110 (HTTP Semantics), RFC 9457 (Problem Details for HTTP APIs), RFC 7396 (JSON Merge Patch), RFC 6902 (JSON Patch)
- *RESTful Web APIs*, Leonard Richardson, Mike Amundsen and Sam Ruby
- *Designing Data-Intensive Applications*, Martin Kleppmann (encoding and evolvability)
- *API Design Patterns*, JJ Geewax
