---
title: RPC and gRPC
summary: Why remote procedure calls exist, why pretending the network is a function call is dangerous, and how gRPC uses Protocol Buffers and HTTP/2 to make typed, fast service-to-service calls.
readTime: 22
level: Intermediate
tags: [api, rpc, grpc, protobuf, http2, microservices]
---

> [!tldr]
> - **RPC** lets code call a function on another machine as if it were local. gRPC is the dominant modern implementation: a `.proto` schema, generated client and server code, **Protocol Buffers** on the wire, and **HTTP/2** underneath.
> - The wire format is compact and the contract is strict, giving small payloads, fast parsing, streaming, and safe schema evolution. The cost is less human-readability, weaker browser and cache support, and load balancing that must be aware of long-lived connections.
> - The deepest lesson of RPC is that **a remote call is not a local call**. It can be slow, fail halfway, or run twice, so you need **deadlines**, **retries with idempotency** and error handling designed in.

## What you'll learn

- What RPC is, and why teams use it between their own services.
- Why "a remote call looks like a local call" is a useful lie and a dangerous one.
- How gRPC works: the `.proto` contract, generated code, the four call types, and HTTP/2.
- How Protocol Buffers shrink data, with a byte-by-byte example, and how to change a schema safely.
- How deadlines, retries and load balancing keep gRPC calls safe in production.

## Before you start

You should know what an HTTP request is. It helps to have read [REST APIs](../rest-apis/) and [HTTP from 1.1 to 3](../http-from-1-1-to-3/). If those are new, start with those two and come back.

Inside a large system, services call each other thousands of times per user request. How those calls are defined, encoded and sent affects speed, cost, and how easily teams can change things without breaking each other. REST over JSON is a fine default for public APIs. For internal service-to-service traffic, many teams choose RPC instead. This lesson explains why, step by step.

## Part 1: The idea of RPC

### Why do we need this?

Imagine you run a shop and need a customer's address. In a small shop the address book sits on your desk. You open it and read. That is a **local call**: fast, and it either works or it does not.

Now the shop grows. The address book moves to another building run by another team. To get an address you must write a request, walk it over, wait, read the reply, and cope with "the other building is closed today".

In software this is the same. Service A needs a user's profile from service B. Without help, A must:

1. Open a network connection.
2. Build an HTTP request.
3. Turn the parameters into text or bytes.
4. Send it and wait.
5. Parse the response.
6. Handle every kind of error.

Do that for dozens of calls and the plumbing code becomes bigger than the business logic. People copy and paste it, make small mistakes, and each team does it a little differently. Names and types drift apart, and you find out at 2 a.m. in production.

### What is it?

**In plain words:** RPC lets you call a function that lives on another machine by writing what looks like a normal function call.

**Precisely:** a **Remote Procedure Call (RPC)** is a pattern where a client invokes a named procedure on a remote server. A generated layer hides the networking, the encoding and the decoding behind an ordinary function signature.

**Analogy:** ordering at a restaurant through a waiter. You say "one pasta" as if you were cooking it yourself. The waiter carries the order to the kitchen and brings the plate back. You never think about the walk.

```python
profile = user_service.get_user(user_id=42)   # looks local, runs on another machine
```

### How does it work?

The trick is the **stub**. A stub is a small piece of generated code that has the same shape as the remote function, but its body does the networking.

How to read this diagram: follow the arrows from left to right, then the result comes back along the same path.

```diagram
caption: Fig 1 — an RPC call passes through generated stubs on each side
tier: Caller code|calls get_user(42)|client
step: 1 serialise arguments
tier: Client stub|generated from the schema|compute
step: 2 bytes over the network
tier: Server stub|deserialise, dispatch|compute
step: 3 invoke real function
tier: Server code|implements get_user|compute
step: 4 result returns the same way
tier: Caller code|receives a typed object|client
```

1. The **client stub** looks like the remote function. It **marshals** (also called serialises) the arguments, which means it turns them into bytes.
2. The bytes travel to the server, usually over TCP.
3. The **server stub** **unmarshals** them (turns bytes back into values), calls the real implementation, then marshals the return value or error.
4. The client stub unmarshals the result and hands it to the caller.

**Worked example.** Your code calls `get_user(42)`. The client stub turns `42` into a few bytes and sends them with the name "get_user". The server stub reads the name, decodes `42`, runs your real `get_user`, encodes the profile, and sends it back. Your code just sees a profile object.

Both sides are generated from one shared **interface definition** (an **IDL**, a small file that lists the functions and their types). Because both stubs come from the same file, names and types match. A mismatch becomes a compile error instead of a runtime surprise.

## Part 2: The network is not a function call

### Why do we need this?

The stub trick is so convenient that people forget a hidden cost. Picking up a pan in your own kitchen almost never fails halfway. Sending an order to another building can fail in many ways. If you forget this, your system works in the demo and breaks in production.

### What is it?

**In plain words:** a remote call looks like a local call but behaves very differently. You must design for slowness, failure and uncertainty.

**Precisely:** RPC systems date from the early 1980s (Sun RPC, later DCE, CORBA, Java RMI, SOAP). Many pushed the illusion that remote and local calls are the same. A 1994 note by Waldo, Wyant, Wollrath and Kendall, "A Note on Distributed Computing", argued this is fundamentally wrong. The differences cannot be hidden by any library.

**Analogy:** asking a colleague at the next desk versus sending a letter overseas. The words may be the same. The delay, the risk and the "did they get it?" question are not.

### How does it work?

Compare the two kinds of call side by side.

| Aspect | Local call | Remote call |
|---|---|---|
| Speed | Nanoseconds | Hundreds of microseconds to many milliseconds; can be seconds |
| Failure | Fails with the process | Network may drop, server may crash, possibly **partway** |
| Do you know the outcome? | Yes, it ran or it did not | After a timeout you **do not know** if it ran |
| Memory | Shared; you can pass pointers | No sharing; data must be copied |
| Concurrency | Controlled in one process | Separate machines, retries, duplicates |
| Versions | One program, one version | Caller and callee deploy separately |

**Worked example of the scariest row.** You call `charge_card(50)`. The request reaches the server. The server charges the card. The reply is lost on the way back. Your code sees only "timeout". Did the charge happen? You cannot tell. A local call never puts you in this position.

The design consequence: **the interface of a remote call must expose failure**. Every call needs a timeout, an error type, and a plan for what happens if it is repeated. Treat an RPC as a network request wearing a convenient disguise.

Older frameworks also had practical problems: language lock-in, heavy XML (SOAP), tight coupling through shared class definitions, and poor rules for change. Modern systems (gRPC, Thrift, Connect) keep the stub idea but add language-neutral schemas, compact encodings and explicit rules for evolving them.

### Going deeper

The classic reference for why this matters is the unreliable-networks material in *Designing Data-Intensive Applications*. The key idea is that a network gives you three outcomes, not two: success, failure, and "no idea". Every later section of this lesson (deadlines, retries, idempotency) exists to handle that third outcome.

## Part 3: gRPC, the pieces

### Why do we need this?

The old RPC systems were tied to one language or were heavy and slow. A company with services in Go, Java and Python needed one contract that all of them could read, a small fast encoding, and a transport that handles many calls at once. gRPC bundles these.

### What is it?

**In plain words:** gRPC is a popular, modern way to do RPC. You describe your functions in one file, a tool writes the client and server code for you in many languages, and the calls travel in a compact binary form.

**Precisely:** gRPC (started at Google, now a Cloud Native Computing Foundation project) combines three things:

1. **Protocol Buffers (protobuf)** as the interface definition language and the binary encoding.
2. **HTTP/2** as the transport, giving multiplexing, flow control and streaming (see [HTTP from 1.1 to 3](../http-from-1-1-to-3/)).
3. **Code generation** for many languages (Go, Java, Python, C++, C#, Node, Kotlin, Swift and more).

**Analogy:** a shared form template. Everyone fills in the same boxes in the same order, so the receiving clerk never has to guess what a number means.

### How does it work?

#### Step 1: write the contract

You write a `.proto` file. This is the contract that every team shares.

```protobuf
syntax = "proto3";
package orders.v1;

service OrderService {
  rpc GetOrder (GetOrderRequest) returns (Order);                       // unary
  rpc ListOrders (ListOrdersRequest) returns (stream Order);            // server streaming
  rpc UploadEvents (stream Event) returns (UploadSummary);              // client streaming
  rpc Chat (stream ChatMessage) returns (stream ChatMessage);           // bidirectional
}

message GetOrderRequest { int64 id = 1; }

message Order {
  int64  id          = 1;
  string status      = 2;
  repeated Item items = 3;
  int64  total_cents = 4;
}

message Item { string sku = 1; int32 qty = 2; }
```

Reading it in plain words:

- `service` lists the functions (called **methods**) that can be called remotely.
- `message` defines a record: its fields, their types, and a **field number** after the `=`. The numbers matter a lot later.
- `repeated` means a list.
- `stream` means "many messages instead of one" (explained below).

#### Step 2: generate code

The compiler `protoc` reads the file and generates classes for each message, a stub for each service, and a base class for the server to fill in.

#### Step 3: implement the server and call it

```python
class OrderServicer(orders_pb2_grpc.OrderServiceServicer):
    def GetOrder(self, request, context):
        order = db.find(request.id)
        if order is None:
            context.abort(grpc.StatusCode.NOT_FOUND, "no such order")
        return orders_pb2.Order(id=order.id, status=order.status, total_cents=order.total)

# client
channel = grpc.insecure_channel("orders:50051")      # TLS in production
stub = orders_pb2_grpc.OrderServiceStub(channel)
order = stub.GetOrder(orders_pb2.GetOrderRequest(id=42), timeout=0.2)   # 200 ms deadline
```

A **channel** is the long-lived connection to the server. A **timeout** here is how long the client will wait before giving up.

#### The four kinds of call

| Kind | Shape | Everyday picture | Typical use |
|---|---|---|---|
| **Unary** | 1 request, 1 response | Asking one question, getting one answer | Most lookups and commands |
| **Server streaming** | 1 request, many responses | Ordering a report and getting pages as they are ready | Big result sets, change feeds, progress updates |
| **Client streaming** | Many requests, 1 response | Handing over boxes one by one, then getting one receipt | Uploading chunks, batching events |
| **Bidirectional streaming** | Both sides send independently | A phone call | Chat, collaborative sessions, telemetry with feedback |

A **stream** is a connection that carries many messages over time. Streams ride on HTTP/2 streams over one TCP connection, so many calls are in flight at once without opening new connections. Each message gets a small length prefix so the receiver knows where it ends.

## Part 4: Protocol Buffers, how the encoding works

### Why do we need this?

JSON is readable, but it repeats field names in every message and writes numbers as text. At thousands of calls per second between services, those extra bytes cost bandwidth, parsing time and money. A format both sides already understand through a shared schema can skip all the repeated names.

### What is it?

**In plain words:** protobuf is a way to write data as compact bytes. Instead of writing field names, it writes small field numbers, and both sides use the schema to know what each number means.

**Precisely:** each field on the wire is a **tag** (the field number plus a **wire type**, which says how to read the value) followed by the value. Integers use **varint** encoding: 7 bits of data per byte, with a "more bytes follow" flag in the top bit. Small numbers therefore take one byte.

**Analogy:** a spreadsheet where the header row is shared in advance. Each message only sends the cells, not the column names.

### How does it work?

**Varint intuition first.** Take the number 300. It does not fit in 7 bits (max 127). So it is split into groups of 7 bits, lowest group first. The first byte gets a "more follows" flag set, the last byte does not. 300 becomes two bytes, `AC 02`. The number 2 needs only one byte, `02`. Most numbers in real systems are small, so most take one byte.

**Worked example.** The message `Item { sku = "A", qty = 2 }` with the schema above:

| Bytes (hex) | Meaning |
|---|---|
| `0A` | field 1, wire type 2 (length-delimited): tag = (1 << 3) \| 2 |
| `01` | length is 1 |
| `41` | the character "A" |
| `10` | field 2, wire type 0 (varint): tag = (2 << 3) \| 0 |
| `02` | value 2 |

How to read the tag: shift the field number left by 3 bits, then add the wire type. For field 1 with type 2, that is 8 + 2 = 10, which is `0A` in hex. For field 2 with type 0, that is 16 + 0 = 16, which is `10` in hex.

Total: **5 bytes**. The equivalent JSON `{"sku":"A","qty":2}` is **19 bytes** (count the braces, quotes, names and commas). A smaller message with `id=42, qty=2` is 4 bytes (`08 2A 10 02`) against 17 bytes of JSON `{"id":42,"qty":2}`.

The savings come from three things: no field names (the schema holds them), compact numbers, and no quotes or punctuation. On large messages with repeated fields, protobuf is typically several times smaller and faster to parse than JSON. Exact ratios depend on the data, so measure rather than assume.

### Going deeper: defaults and presence

Two defaults are worth knowing:

- Fields at their zero value (0, empty string, false) are **not sent**.
- A missing field decodes to its zero value.

So with a plain scalar you cannot tell "set to 0" from "not set". Use `optional`, wrapper types, or a presence marker when the difference matters (for example "discount = 0" versus "no discount given").

## Part 5: Changing a schema safely

### Why do we need this?

Teams deploy on their own schedule. During a rolling update, some servers run the new code and some the old, and clients are the same. If a schema change breaks old readers, calls fail during every deploy. You need rules that let old and new code talk to each other.

### What is it?

**In plain words:** schema evolution means changing your message definitions without breaking anyone who still uses the old version.

**Precisely:** because protobuf identifies fields by number, you get **backward compatibility** (new code reads old data) and **forward compatibility** (old code reads new data) if you follow some rules.

**Analogy:** a form where each box has a fixed number. You can add box 9 to the end. Old clerks ignore box 9. You must never reuse box 3 for something different, because old forms in the filing cabinet still mean the old thing.

### How does it work?

The rules:

1. **Never change a field's number or reuse a retired number.** Mark removed ones `reserved 5;` and `reserved "old_name";` so nobody reuses them.
2. **Adding fields** is safe. Old readers ignore unknown fields. New readers see defaults for fields old writers did not send.
3. **Do not change a field's type** to an incompatible one. A few changes (int32 to int64) are compatible. Many are not.
4. **Making a field required** is a breaking change. Proto3 removed `required` for this reason.
5. **Renaming** a field is fine on the wire (only the number matters), but it breaks JSON mapping and generated code names.

**Worked example.** Version 1 of `Order` has fields 1 to 4. You add `string currency = 5;`. A version 1 server receiving a version 2 message sees field 5, does not know it, and skips it. A version 2 server receiving a version 1 message finds no field 5 and uses the default empty string. Both keep working. If you had instead changed field 4 from an integer to a string, an old reader would misread the bytes.

Linting tools (such as `buf`) can check for breaking changes in CI.

### Going deeper: formats compared

| Format | Schema | Self-describing | Size | Human-readable |
|---|---|---|---|---|
| JSON | Optional | Yes | Larger | Yes |
| Protobuf | Required `.proto` | No (need schema) | Small | No (tools needed) |
| Apache Thrift | Required IDL | No | Small | No |
| Avro | Required, stored or registered | Schema travels with data or via a registry | Small | No |
| MessagePack/CBOR | Optional | Yes | Smaller than JSON | No |

"Self-describing" means you can read the data without outside help. Protobuf is not: without the schema you see only numbers.

## Part 6: Why HTTP/2 matters to gRPC

### Why do we need this?

With HTTP/1.1 a connection handles one request at a time. To do many calls at once you open many connections, and each one costs a TCP handshake and a TLS handshake. That is slow and heavy for internal traffic with thousands of calls per second.

### What is it?

**In plain words:** HTTP/2 lets many calls share one connection at the same time, and it shrinks repeated headers.

**Precisely:** the HTTP/2 features gRPC relies on are:

- **Multiplexing**: many concurrent calls share one connection, so connection setup (TCP and TLS) is paid once and spread over thousands of calls.
- **Header compression (HPACK)**: repeated metadata such as auth tokens and method names shrink to a few bytes.
- **Flow control and streaming**: each stream can slow a fast sender (this is **backpressure**, a way for a slow receiver to say "wait").
- **Trailers**: headers sent after the body. gRPC sends its final status (code and message) there.

**Analogy:** one motorway with many lanes, instead of building a new road for every car.

### How does it work?

1. The client opens one connection (TCP, then TLS) to the server.
2. Each gRPC call becomes one HTTP/2 stream on that connection.
3. On the wire a call is an HTTP/2 `POST /orders.v1.OrderService/GetOrder` with `content-type: application/grpc` and a length-prefixed protobuf body.
4. The server replies with the protobuf body, then trailers carrying the status.

Because the status lives in trailers, gRPC cannot be called directly from browser `fetch`. Browsers need **gRPC-Web** or a translating proxy such as Envoy.

## Part 7: Making RPC safe: deadlines, errors, retries

### Why do we need this?

Remember the scary row: after a timeout you do not know what happened. Now add a slow service. Callers pile up waiting. Each waiting caller holds a thread and memory. Soon the callers are slow too, and then their callers. This chain reaction is a **cascading failure**: a slow service causes upstream queues to grow until they fail as well.

### What is it?

**In plain words:** a deadline is a "give up by this time" rule shared by the whole chain of calls. A retry is trying again. Both need care.

**Precisely:** gRPC encourages **deadlines**: an absolute point in time by which the whole operation must finish. The client sets it, it is sent to the server as a time budget, and the server can see how much remains. It **propagates**: when A calls B which calls C, each passes on what is left.

**Analogy:** a relay team with a total time limit. Each runner knows how much of the clock is left, and the last runner does not start a lap that cannot finish in time.

### How does it work?

How to read this diagram: the budget shrinks as it passes from left to right, because each service spends some time.

```diagram
caption: Fig 2 — a deadline propagates down the call chain so no service works for a caller who has already given up
tier: Client|deadline 300 ms total|client
step: 1 budget 300 ms
tier: Service A|uses 40 ms, passes 260 ms|compute
step: 2 budget 260 ms
tier: Service B|uses 100 ms, passes 160 ms|compute
step: 3 budget 160 ms
tier: Service C|cancelled at 160 ms if slower|down
```

1. The client sets a 300 ms deadline.
2. Service A uses 40 ms, so it passes 300 - 40 = 260 ms to B.
3. Service B uses 100 ms, so it passes 260 - 100 = 160 ms to C.
4. If C needs more than 160 ms, the client has already given up. C stops instead of burning CPU on an abandoned request.

A sensible rule: every call has a deadline, and servers check `context.cancelled()` (or the deadline) before expensive steps. See [Timeouts and Retries with Backoff](../timeouts-and-retries-with-backoff/).

#### Status codes

gRPC has its own small set of status codes, independent of HTTP: `OK`, `CANCELLED`, `INVALID_ARGUMENT`, `NOT_FOUND`, `ALREADY_EXISTS`, `PERMISSION_DENIED`, `UNAUTHENTICATED`, `RESOURCE_EXHAUSTED`, `FAILED_PRECONDITION`, `ABORTED`, `OUT_OF_RANGE`, `UNIMPLEMENTED`, `INTERNAL`, `UNAVAILABLE`, `DEADLINE_EXCEEDED`, `DATA_LOSS`. Two to remember: `UNAVAILABLE` signals a transient failure that is generally safe to retry, while `INVALID_ARGUMENT` means your request is wrong and retrying will not help. Rich error details can be attached as typed messages.

#### Retries and idempotency

An operation is **idempotent** if doing it twice has the same end effect as doing it once. "Set the address to X" is idempotent. "Add 50 to the balance" is not.

Because a timeout does not reveal whether the server acted, **only idempotent calls should be retried automatically**. gRPC supports configurable retry policies (maximum attempts, backoff, which status codes retry) and **hedging** (sending a second copy of a request if the first is slow). Design write calls with an **idempotency key**, a unique id that lets the server recognise a repeat (see [Idempotency and the Exactly-Once Myth](../idempotency-and-the-exactly-once-myth/)). Always add **exponential backoff with jitter** (wait longer after each failure, with a random wobble so clients do not retry in lockstep) and a retry budget so retries do not multiply load during an incident.

> [!warn]
> **Retry amplification** is one of the most common ways well-meaning code makes an outage worse. If A makes up to 3 attempts against B, and B makes up to 3 attempts against C, one failing request at C becomes 3 x 3 = 9 attempts. With three layers it is 27. A brief slowdown becomes a flood. Pick one layer to retry, use a retry budget (for example at most 10 percent extra traffic), and respect deadlines.

## Part 8: Load balancing long-lived connections

### Why do we need this?

You run three copies of a service and put a **load balancer** (a traffic distributor) in front. With REST over HTTP/1.1, clients open many short connections, so the balancer spreads them across the three copies. With gRPC, a client opens **one** long connection and sends thousands of calls over it. The balancer sees one connection and picks one backend. All that client's calls pile onto one server, and a new backend you just added sees no traffic until clients reconnect.

### What is it?

**In plain words:** the balancer must spread individual calls, not whole connections.

**Precisely:** a **layer-4 (L4) balancer** works on TCP connections and cannot see calls inside. A **layer-7 (L7) balancer** understands HTTP/2 and can balance each call.

**Analogy:** a restaurant host who seats whole groups at one waiter versus one who gives each dish order to whichever waiter is free.

### How does it work?

How to read this diagram: one client connection goes to a balancer, and the balancer sends everything to a single backend.

```diagram
caption: Fig 3 — an L4 balancer pins a multiplexed connection, an L7 balancer spreads calls
tier: Client|one HTTP/2 connection, many calls|client
step: 1 connection
tier: L4 balancer|sees one TCP stream|traffic
step: 2 all calls land on one backend
tier: Backend 1|overloaded|compute ; Backend 2|idle|down
```

1. The client opens one HTTP/2 connection and sends 1,000 calls.
2. The L4 balancer sees only one TCP connection and picks Backend 1.
3. All 1,000 calls go to Backend 1. Backend 2 sits idle.

Fixes:

| Approach | How | Trade-off |
|---|---|---|
| **Layer-7 proxy** (Envoy, a cloud L7 balancer) | Understands HTTP/2 streams and balances each call | Extra hop and latency; the proxy must be scaled |
| **Client-side load balancing** | Client learns all backend addresses (DNS or [service discovery](../service-discovery/)) and picks per call (round robin, weighted) | No extra hop; clients need the logic |
| **Lookaside balancer** | A control service tells clients where to send traffic | More moving parts, fine-grained control |
| **Service mesh** | Sidecar proxies (small helper proxies next to each service) do balancing, mTLS, retries | Operational complexity; see [The Service Mesh](../the-service-mesh/) |
| **Connection max age** | Servers close connections periodically (`MAX_CONNECTION_AGE`) so clients re-balance | Simple mitigation, causes reconnect churn |

## Part 9: Where gRPC fits

### Why do we need this?

"Should we use gRPC everywhere?" is the wrong question. Each style has strengths. Picking by criteria avoids both hype and habit.

### What is it?

**In plain words:** gRPC is usually best between your own services. REST or GraphQL is usually better at the edge, where browsers and outside developers connect.

### How does it work?

| Criterion | gRPC | REST/JSON | GraphQL |
|---|---|---|---|
| Contract | Strong, generated from `.proto` | Documentation (OpenAPI) | Schema, introspective |
| Payload size and speed | Small and fast | Larger, slower to parse | JSON, similar to REST |
| Streaming | First-class | Awkward (SSE, WebSockets, polling) | Subscriptions |
| Browser support | Needs gRPC-Web or a proxy | Native | Native |
| Caching by HTTP intermediaries | Poor (POST, binary) | Excellent for GET | Poor |
| Human debugging | Needs tools (grpcurl, reflection) | `curl` and a browser | Tools like GraphiQL |
| Cross-language | Excellent | Excellent | Good |
| Best fit | Internal microservices, latency-sensitive, streaming | Public and partner APIs | Client-driven data needs |

A typical architecture: **REST or GraphQL at the edge for external clients, gRPC inside** between services, with an [API gateway](../the-api-gateway/) translating.

How to read this diagram: requests enter from the left as friendly JSON, get translated at the gateway, and move through internal services as gRPC.

```diagram
caption: Fig 4 — gRPC inside, a friendlier protocol at the edge
tier: Mobile and web|REST or GraphQL|client
step: 1 HTTPS JSON
tier: API gateway|translates, authenticates|traffic
step: 2 gRPC over HTTP/2
tier: Order service|protobuf contracts|compute ; User service|protobuf contracts|compute ; Payment service|protobuf contracts|compute
step: 3 queries
tier: Databases|per service|storage
```

1. A phone sends a normal HTTPS JSON request.
2. The gateway checks who the caller is and turns the request into gRPC calls.
3. Internal services talk gRPC to each other, with typed contracts.
4. Each service reads its own database.

### Going deeper: operational features worth using

- **Interceptors** (middleware, code that wraps every call) for logging, metrics, authentication, tracing and retries, applied uniformly.
- **Metadata** (headers) for auth tokens and trace IDs. Propagate trace context so [distributed tracing](../distributed-tracing/) works across hops.
- **Health checking protocol** (`grpc.health.v1`) so balancers and orchestrators can ask "are you ready?".
- **Reflection** lets tools such as `grpcurl` list and call services without the `.proto` file, like `curl` for REST: `grpcurl -plaintext orders:50051 orders.v1.OrderService/GetOrder`.
- **Keepalive pings** to detect dead connections and keep NAT entries alive.
- **Message size limits**: the default maximum is small (4 MB on many implementations). Stream or chunk large payloads rather than raising the limit blindly.
- **Compression** per message (gzip) when payloads are large.

## Failure modes in practice

| Problem | Cause | Remedy |
|---|---|---|
| Latency spikes, thread pile-up | No deadlines; slow dependency | Mandatory deadlines, propagation |
| Duplicate side effects | Retried non-idempotent call | Idempotency keys, restrict retry policy to safe methods |
| Uneven load across backends | L4 balancing of long-lived connections | L7 or client-side balancing, connection max age |
| `UNAVAILABLE` storms during deploys | Backends terminating with in-flight calls | Graceful shutdown, `GOAWAY`, drain connections |
| Cannot call from browser | Trailers unsupported by fetch | gRPC-Web or gateway translation |
| Breaking change in production | Reused field number, changed type | Reserved fields, CI breaking-change checks |
| Retry amplification | Each layer retries 3 times, 3 layers = 27 attempts | Retry at one layer only; budgets; backoff with jitter |
| Truncated messages | Exceeded max message size | Streaming or pagination |

`GOAWAY` is an HTTP/2 message that tells a client "stop sending new calls on this connection", which lets a server shut down gracefully.

## Common misconceptions

- **"gRPC is always faster than REST."** It usually has smaller payloads, cheaper parsing, and no repeated connection setup. But if the bottleneck is the database or business logic, the protocol barely shows up. Measure.
- **"RPC means tight coupling."** A shared schema is a contract, which is the point. Coupling depends on how you evolve it, with additive changes and reserved fields.
- **"Protobuf has no schema evolution."** It has one of the best, built on field numbers.
- **"gRPC replaces REST."** They coexist. Browsers, partners and cacheable reads favour REST.
- **"The call is reliable because it is on TCP."** TCP delivers bytes, not business outcomes. Timeouts and crashes remain.
- **"A deadline is the same as a timeout."** A timeout is a local duration for one call. A deadline is a shared absolute limit for the whole chain.

> [!analogy]
> RPC is like ordering from a restaurant through a waiter: you say "one pasta" as if you were cooking it yourself, and the waiter (stub) carries the order to the kitchen and brings the plate back. But unlike picking up a pan, the kitchen can be slow, can lose your ticket, or can cook the dish and lose the waiter on the way back. A good diner sets a time limit and knows whether asking twice would get two pastas.

> [!example]
> An e-commerce backend has a product page that needs prices, stock, reviews and recommendations from four services. The page service issues the four calls concurrently with a 250 ms deadline. The recommendations service is slow, so its call hits `DEADLINE_EXCEEDED`, and the page renders without that panel (graceful degradation) instead of failing. Because the deadline propagated, the recommendations service stops its work at 250 ms rather than burning CPU on an abandoned request.

> [!note]
> The schema is the product. With RPC the `.proto` file is the interface for every team, so treat it with the discipline of a public API: review changes, forbid number reuse, and run breaking-change checks in CI.

> [!tip]
> **Interview angle.** If asked "REST or gRPC between your microservices?", answer with criteria: gRPC for internal, high-volume, latency-sensitive calls, streaming, and strongly typed contracts across languages; REST or GraphQL at the edge for browsers, partners and caching. Then show you know the pitfalls: deadlines with propagation, retries only for idempotent calls with backoff and jitter, and L7 or client-side load balancing because long-lived HTTP/2 connections defeat connection-level balancing.

## Recap in plain words

- RPC lets you call a function on another machine as if it were local, using generated stubs that hide the networking.
- A remote call is not a local call. It can be slow, can fail halfway, and after a timeout you do not know if it ran.
- gRPC is a `.proto` contract, generated code, protobuf bytes, and HTTP/2 transport.
- There are four call shapes: one-to-one, one-to-many, many-to-one, and both ways at once.
- Protobuf sends field numbers instead of names, so messages are much smaller than JSON.
- You can change a schema safely by adding fields and never reusing or renumbering old ones.
- Deadlines flow down the call chain so nobody works for a caller who has gone.
- Retry only idempotent calls, with backoff, jitter and a budget, and balance per call, not per connection.

## Key takeaways

- RPC hides networking behind a function signature using generated stubs, but a remote call can be slow, fail partially and run twice, so interfaces must expose failure.
- gRPC = protobuf schema + generated code + HTTP/2 transport, supporting unary and three streaming modes.
- Protobuf encodes fields by number with varints, giving compact, fast messages; evolve schemas by adding fields and never reusing numbers.
- Use deadlines that propagate, restrict retries to idempotent calls, and add backoff, jitter and budgets.
- Long-lived multiplexed connections break connection-level load balancing; use L7 proxies, client-side balancing or a mesh.
- A common architecture is REST or GraphQL at the edge and gRPC between internal services.

## Check yourself

- Your service calls a payment service and gets a timeout. What are the two things that might have happened, and what would you need in place before you could safely retry?
- You have three backends behind an L4 balancer and one very busy gRPC client. Draw what happens to the load and explain why. Name two ways to fix it.
- You want to remove an unused field from a `.proto` file that old mobile apps may still send. What do you do with its number, and why?

## Further reading

- *Designing Data-Intensive Applications*, Martin Kleppmann (chapters on encoding and on dataflow through services, RPC)
- "A Note on Distributed Computing", Waldo, Wyant, Wollrath and Kendall
- "Implementing Remote Procedure Calls", Birrell and Nelson
- The Protocol Buffers language guide and encoding documentation; the gRPC documentation on deadlines, retries and load balancing
- RFC 9113 (HTTP/2)
