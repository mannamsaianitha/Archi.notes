---
title: GraphQL
summary: "How GraphQL lets clients ask for exactly the data they need in one request, how the server executes it with resolvers, and the costs: N+1 queries, caching, query cost and authorization."
readTime: 21
level: Intermediate
tags: [api, graphql, schema, resolvers, dataloader, performance]
---

> [!tldr]
> - **GraphQL** is a query language and runtime where a server publishes a typed **schema** and clients send a query naming exactly the fields they want, getting back JSON shaped the same way, usually in one round trip.
> - It fixes **over-fetching**, **under-fetching** and endpoint sprawl for varied clients, but moves complexity to the server: **N+1 database queries**, unbounded query cost, awkward HTTP caching, and per-field authorization.
> - Use it when many different clients need different slices of a rich, connected data model. Use REST or gRPC when resources are simple, cacheable or internal.

## What you'll learn

- The three problems with fixed REST responses that GraphQL was built to solve.
- How to read and write a GraphQL query, and how a schema describes what can be asked.
- How the server runs a query with resolvers, and why that can cause the N+1 problem and how to fix it.
- How errors, changes over time, and real-time updates work.
- The costs and defences: query cost limits, caching, authorization, and federation for big teams.

## Before you start

You should be comfortable with what a REST API looks like. Read [REST APIs](../rest-apis/) first if "endpoint" and "GET /orders/42" are new. It also helps to have seen [RPC and gRPC](../rpc-and-grpc/), because we compare the two at the end.

## Part 1: The problem GraphQL solves

### Why do we need this?

Picture a mobile team and a web team sharing one backend. The web page shows a full order with a dozen fields. The phone's small screen needs only three. With a fixed REST endpoint, one team gets too much data or must make extra calls.

Think of a set-menu restaurant. You order "dish 7" and get what the chef decided, whether or not you wanted the side salad. If you want just the main and a drink, you must order several dishes and wait for each.

GraphQL was created at Facebook around 2012 to solve this for its mobile apps. It was open-sourced in 2015 and is now governed by a specification under the GraphQL Foundation.

### What is it?

**In plain words:** GraphQL lets the app say exactly which pieces of data it wants, and the server sends back exactly those pieces, in one trip.

**Precisely:** with REST, the **server** decides the shape of each response. GraphQL flips control so the **client** states the shape. There is usually one endpoint, and the request body describes the fields wanted.

**Analogy:** a buffet where you fill your own plate in one trip, instead of a set menu.

### How does it work?

Here are the three pains, shown with one concrete screen. The client wants an order screen showing the order number, the first item's name, and the customer's name.

**Under-fetching** means one request does not return enough, so you need several:

```http
GET /orders/42             -> {"id":42,"customer_id":7,"item_ids":[3,9],...}
GET /customers/7           -> {"id":7,"name":"Asha", ...30 more fields}
GET /items/3               -> {"id":3,"name":"Mug", ...}
```

Step by step, the app must wait for the order first, because only that response tells it the customer id (7) and the item ids. Then it asks for the customer and the item. That is three round trips one after another. At 80 ms each (see [How Data Travels](../how-data-travels-ip-and-the-network-stack/)) that is 3 x 80 = 240 ms of pure network time on a mobile link.

**Over-fetching** means a response carries more than you need. `GET /customers/7` returns thirty fields when the screen needs one. That wastes bandwidth and parse time, and sometimes exposes sensitive data for no reason.

**Endpoint sprawl** means the team keeps adding special endpoints (`/orders/42/summary`, `/orders/42/mobile`, `/orders/42/with-items`), each a new contract to maintain.

## Part 2: A first query

### Why do we need this?

Before learning schemas and resolvers, see what the client actually sends. It makes the rest of the lesson easier to follow.

### What is it?

**In plain words:** a query is a short text that looks like the shape of the JSON you want, with the values left out.

**Precisely:** a GraphQL query lists fields in braces, nested to match relationships. The response mirrors the query shape exactly.

### How does it work?

```graphql
query OrderScreen {
  order(id: 42) {
    id
    customer { name }
    items(first: 1) { name }
  }
}
```

Reading it: ask for the order with id 42. For that order, give me its `id`, the customer's `name`, and the `name` of the first item. `OrderScreen` is the **operation name**, a label for this query that helps with logging.

Response:

```json
{
  "data": {
    "order": {
      "id": "42",
      "customer": { "name": "Asha" },
      "items": [ { "name": "Mug" } ]
    }
  }
}
```

One request, one round trip, exactly the fields asked for. The response has the same shape as the query, so it is predictable and easy to consume. Compare with the 240 ms above: the server fetches the related data inside its own fast network, and the phone makes one trip of about 80 ms.

Over the wire it is usually an ordinary HTTP `POST /graphql` with a JSON body `{"query": "...", "variables": {...}, "operationName": "OrderScreen"}`. **Variables** are values passed separately from the query text (like parameters), so you do not paste user input into the query string. There is one endpoint, and the operation lives in the body.

## Part 3: The schema, a typed contract

### Why do we need this?

If clients can ask for anything, the server must say what is askable. Without a published list, clients would guess field names and crash when they guess wrong. A schema is the menu for the buffet.

### What is it?

**In plain words:** the schema is a written list of every kind of thing the API has and every field you can ask for, with its type.

**Precisely:** a **schema** is a typed description in the Schema Definition Language (SDL). It declares all types and fields. It is **strongly typed** (every field has a known type) and **introspectable** (clients can ask the server what types exist).

**Analogy:** a restaurant menu that also lists every ingredient and says which ones are optional.

### How does it work?

```graphql
type Query {
  order(id: ID!): Order
  orders(first: Int = 20, after: String): OrderConnection!
  me: Customer
}

type Mutation {
  placeOrder(input: PlaceOrderInput!): PlaceOrderPayload!
  cancelOrder(id: ID!): Order
}

type Subscription {
  orderStatusChanged(id: ID!): Order!
}

type Order {
  id: ID!
  status: OrderStatus!
  totalCents: Int!
  customer: Customer!
  items(first: Int): [Item!]!
}

type Customer { id: ID!  name: String!  email: String  orders: [Order!]! }
type Item     { id: ID!  name: String!  priceCents: Int! }

enum OrderStatus { PENDING SHIPPED DELIVERED CANCELLED }

input PlaceOrderInput { customerId: ID!  itemIds: [ID!]!  idempotencyKey: String }
```

The vocabulary, in plain words:

- **Scalar types** are simple values: `Int`, `Float`, `String`, `Boolean`, `ID`, plus custom ones like dates.
- **Object types** group fields (like `Order`). Fields can take **arguments**, such as `items(first: 1)`.
- A `!` means **non-null**: `name: String!` is always present. No `!` means it may be `null`.
- **Lists** use brackets: `[Item!]!` means a non-null list of non-null items.
- **Enums** are a fixed set of allowed values. **Input types** are structured arguments. **Interfaces** and **unions** model "one of several kinds".
- There are three **root operation types**:
  - `Query` for reads.
  - `Mutation` for writes (run one after another).
  - `Subscription` for push updates over a long-lived connection, often WebSockets.

Because the schema is introspectable, tools power autocompletion, live documentation (GraphiQL) and code generation. The graph shape is the point: `Order -> Customer -> Orders` links entities the way your domain does.

## Part 4: How the server executes a query

### Why do we need this?

GraphQL is only a language. Nothing in it knows about your database. Someone must connect each field to real data. Understanding that connection explains the biggest GraphQL performance trap, covered next.

### What is it?

**In plain words:** for every field in the schema, a small function says "here is how to get this value". The server calls those functions to build the answer.

**Precisely:** a **resolver** is a function that returns the value for one field. The engine parses the query, validates it against the schema, then walks the query tree calling resolvers.

**Analogy:** a head waiter splits your order into parts and sends each to the right station: drinks to the bar, salad to cold prep, main to the grill.

### How does it work?

```python
# Pseudocode resolvers
def resolve_query_order(parent, info, id):
    return db.fetch_one("SELECT * FROM orders WHERE id = %s", id)

def resolve_order_customer(order, info):
    return db.fetch_one("SELECT * FROM customers WHERE id = %s", order["customer_id"])

def resolve_order_items(order, info, first=None):
    return db.fetch_all("SELECT * FROM items WHERE order_id = %s LIMIT %s", order["id"], first)
```

How to read this diagram: follow the numbered steps from the client at the left, through the server, to the data sources, and back.

```diagram
caption: Fig 1 — a query is parsed, validated, then resolved field by field
tier: Client|sends one query|client
step: 1 POST /graphql
tier: Parse and validate|check against schema|traffic
step: 2 execute
tier: Resolvers|one function per field|compute
step: 3 fetch data
tier: Orders DB|storage|storage ; Customers service|REST or gRPC|compute ; Cache|hot data|cache
step: 4 assemble JSON in query shape
tier: Client|receives exactly what it asked|client
```

1. The client sends one query to `/graphql`.
2. The server **parses** it (reads the text) and **validates** it (checks every field exists in the schema).
3. Resolvers run. The `order` resolver loads the order. Then `customer` and `items` run for it.
4. The engine assembles the JSON in the shape of the query and returns it.

Execution rules: fields at the same level can be resolved in parallel. A field's children run after the parent resolves. Top-level mutations run one after another so their order is predictable. Resolvers may read a database, call a REST or gRPC service, or hit a cache, so GraphQL is often used as an **aggregation layer** over several backends.

## Part 5: The N+1 problem

### Why do we need this?

Resolvers are simple and independent, which is also their trap. Each resolver does its own lookup without knowing what other resolvers are doing. When a list is involved, the same lookup repeats many times.

Think of a shopper who needs 20 items and makes 20 separate trips to the same store, instead of one trip with a list.

### What is it?

**In plain words:** the N+1 problem is doing one query to get a list, then one extra query for each item in the list.

**Precisely:** the **N+1 query problem** is 1 query for N parent rows plus N queries for a child of each. It is the most common GraphQL performance bug. Because the client picks the query, an innocent frontend change can produce hundreds of database calls.

### How does it work?

Take this query:

```graphql
{ orders(first: 20) { id customer { name } } }
```

The naive `customer` resolver runs once per order.

1. One query loads 20 orders.
2. For each order, the `customer` resolver runs its own query: 20 more.
3. Total: 1 + 20 = **21** database round trips.

If each order also has 10 items and a nested field, the count multiplies again.

The standard cure is **batching with a data loader**. A **data loader** is a helper that collects many "I need customer X" requests and runs them as one query.

1. Each `customer` resolver **registers** the id it needs, instead of fetching immediately.
2. At the end of the current tick (a very short moment in the event loop), the loader collects all registered ids.
3. It runs one batched query, `WHERE id IN (...)`.
4. It hands each resolver its own result. It also **caches per request**, so a repeated id is fetched once.

```python
class CustomerLoader:
    def __init__(self): self.pending, self.cache = [], {}
    def load(self, cid):
        if cid not in self.cache:
            self.cache[cid] = Future(); self.pending.append(cid)
        return self.cache[cid]
    def dispatch(self):                    # called once per tick
        rows = db.fetch_all("SELECT * FROM customers WHERE id = ANY(%s)", self.pending)
        for r in rows: self.cache[r["id"]].set(r)

# resolver
def resolve_order_customer(order, info):
    return info.context.customer_loader.load(order["customer_id"])
```

Result for the example: 2 queries (one for orders, one batched for the 20 customers) instead of 21. The same technique applies when resolvers call other services: batch the calls.

How to read this diagram: the left box shows many small queries, the right shows them gathered into two.

```diagram
caption: Fig 2 — without batching, 21 queries; with a data loader, 2
tier: Resolvers|20 orders need 20 customers|compute
step: 1 naive: one query per order
tier: Database|21 round trips|down
step: 2 batched: collect ids, one IN query
tier: Data loader|1 + 1 queries|traffic
```

1. The resolvers need 20 customers.
2. Naive path: each triggers its own query, 21 trips in total.
3. Loader path: ids are collected and sent as one query, 2 trips in total.

## Part 6: Mutations and errors

### Why do we need this?

Reading data is half of an API. You also need to change data, and you need to know what went wrong when something fails. GraphQL handles both in ways that surprise people used to REST.

### What is it?

**In plain words:** a mutation is a request that changes data. And in GraphQL a response can be "mostly fine, but one part failed".

**Precisely:** by convention a mutation takes a single `input` object and returns a **payload** type with the changed object and any user-level errors. Responses usually return HTTP `200` even when parts failed.

### How does it work?

```graphql
mutation {
  placeOrder(input: {customerId: "7", itemIds: ["3","9"], idempotencyKey: "6f1c"}) {
    order { id status }
    userErrors { field message }
  }
}
```

Note the `idempotencyKey`. Impatient clients retry mutations just like REST POSTs, so the same protection applies (see [API Design: Pagination, Versioning and Idempotency Keys](../api-design-pagination-versioning-and-idempotency-keys/)).

**Errors work differently from REST.** The body can contain both `data` and an `errors` array. That allows **partial success**:

```json
{
  "data": { "order": { "id": "42", "customer": null } },
  "errors": [{ "message": "customer service timed out", "path": ["order","customer"] }]
}
```

Here the order loaded but the customer call failed. The client gets the order and a note about what failed, with a `path` pointing at the field.

Because the HTTP status says nothing about success, monitoring must look inside the body, and client libraries must handle `errors`.

### Going deeper: null propagation

Fields declared non-null propagate a null upwards. If `customer: Customer!` fails, the engine cannot return null for it, so the nearest nullable ancestor becomes `null`. Marking everything non-null therefore means one failed field can blank a whole subtree. Choose nullability deliberately.

## Part 7: Pagination, evolution and subscriptions

### Why do we need this?

Lists get long, APIs change, and some screens must update live. GraphQL has a convention for each.

### What is it?

**In plain words:** use cursors to page through lists, deprecate old fields instead of numbering versions, and use subscriptions for live updates.

### How does it work?

**Pagination.** GraphQL APIs commonly use **cursor-based connections** (the Relay convention). A **cursor** is a bookmark that marks where the last page ended. You send `first` (how many) and `after` (the bookmark). The result contains `edges { node cursor }` and `pageInfo { hasNextPage endCursor }`. Cursors stay correct when new rows are inserted, unlike page numbers. The full argument is in the API design lesson.

**Evolution without versions.** Clients name fields explicitly, so adding new fields and types never breaks existing queries.

1. Add the new field.
2. Mark the old one deprecated: `oldField: String @deprecated(reason: "use newField")`.
3. Watch field-usage metrics until nobody queries the old field.
4. Remove it.

This is easier than REST version sunsetting, provided you collect field-level usage data. Removing a field or changing its type is still a breaking change.

**Real-time subscriptions.** A **subscription** is a query the server keeps answering as events occur. It typically uses a WebSocket (or SSE) connection and a pub/sub system behind it. Subscriptions are stateful and hold connections open, so they need sticky routing or a shared broker at scale. Ask first whether simple polling or the techniques in [Real-Time Communication](../real-time-communication-polling-sse-and-websockets/) are enough.

## Part 8: Costs and risks

### Why do we need this?

Giving clients freedom has a price. A buffet needs rules about how much each guest may take, or one guest empties it. Every cost below comes from letting the client decide.

### What is it?

**In plain words:** with GraphQL the client can ask for something very expensive, caching gets harder, and permission checks need more care.

### How does it work?

#### 1. Unbounded query cost

Clients can ask for deeply nested or huge data:

```graphql
{ customers { orders { items { orders { customer { orders { id } } } } } } }
```

Each level multiplies the work. A malicious or careless query can cripple the server. Every public GraphQL API needs protections:

- **Depth limits** reject queries nested too deeply.
- **Complexity or cost analysis** gives each field a cost (list fields multiply by their `first` argument), rejects queries over budget, and rate limits by cost rather than request count.
- **Pagination limits**: require `first` and cap it (say 100).
- **Timeouts** and **request size limits**.
- **Persisted queries** (an allow-list): clients send a hash (a short fingerprint) of a pre-registered query instead of free text. The server runs only known queries, which blocks arbitrary expensive ones, shrinks requests, and makes caching possible.

**Worked example of cost.** Suppose each list field costs its `first` value, and a query asks for `orders(first: 100)` and inside each order `items(first: 100)`. That could touch 100 x 100 = 10,000 items from one request. A flat query asking for `items(first: 10000)` is just as heavy, which is why depth limits alone are not enough.

#### 2. Caching is harder

REST gets HTTP caching nearly free: `GET /orders/42` has a URL, cache headers and CDN support. GraphQL typically sends `POST /graphql` with differing bodies, which CDNs do not cache by default. Options:

- **Persisted queries over GET** so a CDN can cache by URL and variables.
- **Client-side normalised caches** (libraries such as Apollo Client or Relay store entities by type and id and merge results), so the same entity is not refetched.
- **Server-side caching** at the resolver or data layer (for example user lookups in Redis) and per-field cache hints.
- **Response caching** per query hash for public data.

#### 3. Authorization lives at the field level

Any field of any type can be reached through many paths, so permission checks must happen **where the data is resolved**, or in a shared business layer, not only on top-level queries.

**Worked example of the classic bug.** `order(id)` is protected, so you cannot read someone else's order directly. But `customer { orders { ... } }` provides a side door to a customer's other orders. Fix: put authorization in a domain layer that all resolvers call, and test with queries that traverse the graph in unexpected ways. Also disable or restrict **introspection** in production for non-public APIs, though hiding the schema is not a defence by itself.

#### 4. Operational visibility

Everything is `POST /graphql` and `200 OK`, so per-endpoint dashboards are useless. Instrument by **operation name** and by field, trace resolvers, and track slow fields. Require operation names on all client queries.

#### 5. File uploads and binary data

Not part of the core spec. They are usually handled by a separate REST endpoint or a signed upload URL.

## Part 9: Federation, GraphQL across many teams

### Why do we need this?

In a large company, one GraphQL server owned by one team becomes a bottleneck. Every team needs that team to approve and ship its changes.

### What is it?

**In plain words:** split the one big graph into pieces owned by different teams, and put a front door that joins the pieces back together.

**Precisely:** **Federation** (such as Apollo Federation) or **schema stitching** lets each domain team own a **subgraph** (Orders, Customers, Catalog). A **gateway** or router composes them into one **supergraph**. **Analogy:** a shopping mall with one directory at the entrance, while each shop runs itself.

### How does it work?

How to read this diagram: the client talks only to the gateway, and the gateway talks to the teams' subgraphs.

```diagram
caption: Fig 3 — a gateway composes subgraphs owned by different teams into one schema
tier: Clients|web, mobile|client
step: 1 one query
tier: GraphQL gateway|plans across subgraphs|traffic
step: 2 sub-queries
tier: Orders subgraph|orders team|compute ; Customers subgraph|accounts team|compute ; Catalog subgraph|catalog team|compute
step: 3 own data
tier: Orders DB|storage|storage ; Customers DB|storage|storage ; Catalog DB|storage|storage
```

1. The client sends one query to the gateway.
2. The gateway makes a **query plan**: which parts go to which subgraph.
3. It calls each subgraph, and joins results using entity keys (ids both sides agree on).
4. Each subgraph reads its own database.

Benefits: team autonomy and one client-facing graph. Costs: another critical hop, a query planner to operate, and cross-subgraph latency that clients cannot see.

## Part 10: GraphQL, REST and gRPC compared

| Dimension | GraphQL | [REST](../rest-apis/) | [gRPC](../rpc-and-grpc/) |
|---|---|---|---|
| Who decides response shape | Client | Server | Server (defined per method) |
| Round trips for related data | Usually one | Several or custom endpoints | One per call, but cheap |
| Contract | Typed schema, introspection | OpenAPI (optional) | `.proto` |
| HTTP caching | Hard | Natural | Not applicable |
| Versioning | Additive plus deprecation | URL or header versions | Field numbers |
| Error signalling | `200` plus `errors` array | HTTP status codes | gRPC status codes |
| Performance risks | N+1, expensive queries | Chatty clients, over-fetch | Pinned connections |
| Best for | Many varied clients over a connected model | Public, simple, cacheable resources | Internal service calls, streaming |

## Failure modes in practice

| Problem | Symptom | Prevention |
|---|---|---|
| N+1 queries | Database load rises with query width; slow fields | Data loaders, batch endpoints, query planner awareness |
| Expensive or abusive queries | Timeouts, CPU spikes | Depth and cost limits, persisted queries, per-cost rate limits |
| Hidden partial failures | Clients ignore `errors`, show blank UI | Handle `errors`; monitor error counts, not status codes |
| Authorization holes | Data reachable through alternate paths | Central authorization layer, graph-traversal tests |
| Cache misses at CDN | Every request hits origin | Persisted GET queries, entity caches |
| Breaking schema changes | Old app versions crash | Additive changes, deprecation, field usage tracking |
| Gateway as bottleneck | Latency, single point of failure | Replicas, caching, query plan caching, limits |
| Overly "generic" schema | Mirrors database tables, leaks internals | Design the schema around client needs and domain, not storage |

> [!warn]
> A public GraphQL endpoint with no cost controls is effectively a database query console for the whole internet. Depth limits alone are not enough; a flat query asking for 10,000 items of a list is also expensive. Use **cost analysis**, mandatory pagination caps and persisted queries from day one.

## Common misconceptions

- **"GraphQL is a database query language."** It is an API query language. It says nothing about storage; resolvers can read SQL, NoSQL, REST or caches.
- **"GraphQL is always faster than REST."** It reduces round trips and payload size for client-shaped data but can be slower on the server because of resolver overhead and N+1 patterns.
- **"GraphQL replaces REST."** Many companies use both: REST for simple, cacheable or third-party resources, GraphQL for rich client apps.
- **"You do not need versioning."** You need discipline: additive changes and deprecation, with usage data to retire fields.
- **"One endpoint means simpler operations."** It simplifies routing but complicates monitoring, caching and rate limiting.
- **"GraphQL gives clients freedom, so backends can ignore performance."** The more freedom, the more server defences you need.

> [!analogy]
> REST is a set menu: you order "dish 7" and receive what the chef decided, whether or not you wanted the side salad. GraphQL is a buffet with a plate you fill yourself in one trip. Great for guests with different tastes, but the restaurant needs rules about how much each person may take, or one guest empties the buffet.

> [!example]
> A social app's feed screen needs post text, author name and avatar, like count, and the top two comments with their authors. With REST this was one feed call plus one author lookup and one comments lookup per post: about 40 requests for 20 posts. The team's GraphQL gateway answers the screen with one query. Resolvers use data loaders so authors and comments are fetched in a few batched calls, and a persisted query lets the CDN cache anonymous feeds for a few seconds. Round trips drop from dozens to one, and the mobile app no longer ships a new build to change what the screen displays.

> [!note]
> GraphQL does not remove the work of fetching related data; it **moves** that work from the client (many calls over a slow network) to the server (fast calls inside your data center). That trade is usually good, provided you protect the server.

> [!tip]
> **Interview angle.** Do not default to GraphQL; justify it. Say: "Our clients (web, iOS, Android, partners) need different shapes of a connected model, so I'd put a GraphQL layer at the edge to avoid endpoint sprawl and extra round trips, backed by REST or gRPC services." Then volunteer the costs: N+1 solved by batching loaders, query cost limits and persisted queries, field-level authorization, and CDN caching via persisted GET queries. If the problem is a simple CRUD API or internal calls, say you would choose REST or gRPC.

## Recap in plain words

- With REST the server decides the response shape, which causes extra calls, extra data, and many special endpoints.
- With GraphQL the client writes a query naming the fields it wants, and the response has the same shape.
- The schema is a typed menu of everything that can be asked, and clients can inspect it.
- A resolver is a small function per field. The server calls resolvers to build the answer.
- Naive resolvers cause N+1 queries (21 instead of 2 in our example). Data loaders batch them.
- Responses are usually HTTP 200 with `data` and `errors`, so partial success is normal and you must read the body.
- Clients can ask for very expensive things, so you need depth and cost limits, pagination caps and persisted queries.
- Caching, monitoring and authorization all need deliberate design, and federation lets many teams share one graph.

## Key takeaways

- GraphQL lets the client specify exactly the fields it needs against a typed schema, usually in one request.
- Resolvers fetch each field; naive resolvers cause N+1 queries, solved by batching and per-request caching (data loaders).
- Responses return HTTP 200 with `data` and `errors`; partial success is normal, so monitor the body.
- Evolve by adding fields and deprecating old ones, using field-usage data.
- Protect the server: depth and cost limits, pagination caps, persisted queries, timeouts, and authorization at the field or domain layer.
- Caching and observability need deliberate design because everything looks like one `POST` endpoint; federation helps large organisations split ownership.

## Check yourself

- A screen needs an order's total and the customer's email. List the REST calls you would need and the single GraphQL query that replaces them. What did you move from the phone to the server?
- Your `orders(first: 50)` query suddenly takes seconds after the frontend adds `customer { name }`. What is the likely cause, and how would you confirm and fix it?
- Someone says "we protected the `order` query, so orders are safe". Describe one way another user's order could still leak, and where you would put the check.

## Further reading

- The GraphQL specification and the graphql.org learning guides
- *Production Ready GraphQL*, Marc-Andre Giroux
- *Learning GraphQL*, Eve Porcello and Alex Banks
- The Relay specification for cursor connections and global object identification
- *Designing Data-Intensive Applications*, Martin Kleppmann (encoding, evolvability, and dataflow)
