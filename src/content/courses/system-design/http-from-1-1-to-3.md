---
title: HTTP from 1.1 to 3
summary: How HTTP works as a request-response protocol, and how versions 1.1, 2 and 3 each removed a bottleneck of the one before, ending with QUIC over UDP.
readTime: 27
level: Intermediate
tags: [networking, http, http2, http3, quic, performance]
---

> [!tldr]
> - HTTP is a simple request/response protocol: a method, a target, headers and an optional body in; a status, headers and an optional body out. The semantics stayed the same across versions; the **transport of those messages** changed.
> - **HTTP/1.1** reuses connections but handles one request at a time per connection, so browsers open several connections. **HTTP/2** multiplexes many streams over one TCP connection but suffers TCP head-of-line blocking. **HTTP/3** moves to QUIC over UDP so streams are independent.
> - Each step cut round trips and wasted waiting. For a designer the practical effects are connection reuse, fewer sockets, header compression, and a need to keep load balancers and proxies protocol-aware.

## What you'll learn

- What an HTTP request and response contain, and why HTTP is called stateless.
- Why HTTP/1.1 made browsers open many connections, and what hacks that created.
- How HTTP/2 shares one connection between many requests, and where it still gets stuck.
- How HTTP/3 and QUIC fix that, and what they cost.
- How to enable the right versions at the edge and avoid common operational traps.

## Before you start

Read [How Data Travels: IP and the Network Stack](../how-data-travels-ip-and-the-network-stack/) and [TCP vs UDP](../tcp-vs-udp/). You should know what a round trip is, what a TCP handshake costs, and what head-of-line blocking means (one lost packet makes everything behind it wait).

## Why this lesson matters

If you build web services you speak HTTP all day, even when you do not call it that. REST, GraphQL, gRPC and server-sent events all ride on it.

Understanding why it changed three times explains many design choices. It explains why asset bundling mattered in 2012 and matters less now. It explains why a load balancer speaks one HTTP version to browsers and another to your servers. And it explains why mobile apps benefit from HTTP/3.

## Concept 1: The request and the response

### Why do we need this?

Two programs on different machines need a shared way to ask and answer. Without an agreement, a browser would not know how to ask a server for a page, and the server would not know where the request ends. Imagine ordering at a restaurant where each waiter invents their own way to take orders.

### What is it?

In plain words: HTTP is a format for asking a question and getting an answer. The client says what it wants. The server answers with the result.

Precisely: **HTTP** (HyperText Transfer Protocol) is an application-layer protocol. A **client** sends a **request**. A **server** returns a **response**. Each exchange is self-contained: the server does not have to remember earlier requests. That is what **stateless** means. State, when needed, is carried by the client in cookies, tokens or URLs, as covered in [Sessions, Cookies and JWTs](../sessions-cookies-and-jwts/).

> [!analogy]
> Ordering at a counter. You say what you want and show your ticket. The clerk gives you the item. When you come back, the clerk does not remember you, so you show the ticket again.

### How does it work?

A request and a response are just structured text (in HTTP/1.1). Here is one of each.

```http
GET /orders/42?expand=items HTTP/1.1
Host: api.example.com
Accept: application/json
Authorization: Bearer eyJhbGciOi...
```

```http
HTTP/1.1 200 OK
Content-Type: application/json
Content-Length: 87
Cache-Control: private, max-age=30
ETag: "a1b2c3"

{"id":42,"status":"shipped","items":[{"sku":"X1","qty":2}]}
```

The parts, in the order you read them:

1. **Method**: what to do. `GET` reads, `POST` creates or triggers, `PUT` replaces, `PATCH` partially updates, `DELETE` removes. A method is **idempotent** if repeating it has the same effect as doing it once. `GET`, `PUT` and `DELETE` are defined that way. `GET` is also **safe**, meaning no side effects are intended.
2. **Target**: the path and query string. The `Host` header tells a server which site is wanted, so one IP address can serve many domains.
3. **Headers**: key-value metadata such as content type, authentication, caching rules, compression and cookies.
4. **Status code**: a three-digit result in the response. 2xx means success, 3xx redirection, 4xx client error, 5xx server error.
5. **Body**: the payload. Its length is given by `Content-Length` or by chunked transfer (sending the body in pieces when the total length is not known up front).

Important status codes: `200 OK`, `201 Created`, `204 No Content`, `301/302/307/308` redirects, `304 Not Modified`, `400`, `401`, `403`, `404`, `409 Conflict`, `429 Too Many Requests`, `500`, `502 Bad Gateway`, `503 Service Unavailable`, `504 Gateway Timeout`.

The meaning of methods, status codes and headers is called HTTP's **semantics**, defined in a version-independent specification (RFC 9110). The three versions below differ in how these messages are **framed and carried**, not in what they mean. That is why your application code rarely changes when you enable HTTP/2 or HTTP/3.

### Caching in one paragraph

Responses can be reused if the headers allow. `Cache-Control: max-age=N` says "fresh for N seconds". `ETag` and `Last-Modified` let a client **revalidate**: it asks "has it changed?" with `If-None-Match`, and the server may reply `304 Not Modified` with no body. This is the foundation of browser caches and CDNs, covered in depth in the caching module.

## Concept 2: HTTP/1.0 and 1.1, one lane at a time

### Why do we need this?

The first versions had a huge waste built in. To see why persistent connections were needed, start with the earliest behaviour.

### What is it?

In plain words: the earliest HTTP opened a new TCP connection for every single file, which is like hanging up and redialling after every sentence. HTTP/1.1 keeps the line open for the next request. But it still allows only one question at a time per line.

Precisely: HTTP/0.9 and 1.0 opened a TCP connection, sent one request, got one response, and closed. Every request paid the TCP handshake and slow start (TCP's cautious beginning, see [TCP vs UDP](../tcp-vs-udp/)). A page with 30 images needed 30 connections.

HTTP/1.1 (1997, now RFC 9112) made the connection **persistent by default**: after a response, the same TCP connection stays open for the next request. It also added the mandatory `Host` header (virtual hosting), chunked transfer encoding, richer caching, range requests (resume downloads) and `Expect: 100-continue`.

### How does it work?

Persistence removes the repeated handshake but leaves a bigger limit. On one connection HTTP/1.1 is **strictly sequential**.

1. The client sends request 1.
2. It waits for the complete response to request 1.
3. Only then does it send request 2.

If request 1 is a slow database query or a large image, everything behind it waits. This is **application-level head-of-line blocking**.

**Pipelining** was an attempt to fix it: send several requests without waiting, receive responses in order. In practice it had too many problems (responses must still arrive in order so one slow response blocks the rest, buggy proxies, ambiguity about which requests to retry) and browsers disabled it.

The workaround was brute force. Browsers open **multiple parallel connections per host**, typically six. Sites went further:

- **Domain sharding**: spread assets across `img1.example.com`, `img2.example.com` to get six connections per domain.
- **Bundling and spriting**: concatenate scripts and merge images to cut the number of requests.
- **Inlining** small assets into pages.

Each extra connection costs a TCP handshake, a TLS handshake, a slow start from scratch, and server memory. Six connections also compete with each other for bandwidth with separate congestion windows, which is not friendly to the network.

### Worked example: a page with 30 resources

The assumptions: RTT is 80 ms, each resource is small (one round trip to fetch), TLS 1.3, and we ignore transfer time and slow start. After the HTML arrives, the browser knows about 30 more resources.

1. **HTTP/1.1 with 6 new connections.** Opening them costs TCP plus TLS, which is 2 round trips (done in parallel). Then 30 resources over 6 connections is 30 / 6 = 5 sequential rounds of 1 RTT each. Total 2 + 5 = 7 RTT = 560 ms.
2. **HTTP/1.1 with 6 warm connections.** No setup. Just the 5 rounds: 5 RTT = 400 ms.
3. **HTTP/2.** All 30 requests go out together on one connection: 1 RTT = 80 ms. If the connection is new, add 2 RTT of setup, for 3 RTT = 240 ms.
4. **HTTP/3.** All 30 go out together: 1 RTT = 80 ms. A new connection adds only 1 RTT of setup (160 ms total), or 0 with resumption.

| Version | Connections | Behaviour | Approximate time after the HTML |
|---|---|---|---|
| HTTP/1.1 | 6 parallel, new | 2 RTT setup, then 5 sequential rounds | 7 RTT = 560 ms |
| HTTP/1.1, warm | 6 reused | 5 rounds | 5 RTT = 400 ms |
| HTTP/2 | 1 | all 30 sent together | 1 RTT = 80 ms (240 ms if new) |
| HTTP/3 | 1 | all 30 sent together | 1 RTT = 80 ms (160 ms if new, 80 ms with resumption) |

This model is simplified. Real pages have dependencies, and transfer time matters. But it shows where the gains come from: **fewer connection setups and no queueing behind other requests**.

## Concept 3: HTTP/2, many conversations on one connection

### Why do we need this?

Six parallel connections is a hack. It wastes handshakes and memory, and it still queues requests on each connection. We want one connection that can carry many requests at the same time without them blocking each other.

### What is it?

In plain words: HTTP/2 cuts every request and response into small labelled pieces and mixes the pieces from many conversations on one connection. The receiver sorts them out by label.

Precisely: HTTP/2 (2015, now RFC 9113) keeps the HTTP semantics but replaces the text format with a **binary framing layer**. **Multiplexing** means many requests and responses share one connection at the same time.

> [!analogy]
> A shared pipe carrying coloured beads. Each conversation has its own colour. Beads of different colours are interleaved, and at the other end they are sorted back into piles by colour.

### How does it work?

Three terms:

- A **stream** is one independent request-response exchange, identified by an integer.
- A **message** is a request or response, made of frames.
- A **frame** is the smallest unit: a small header (length, type, stream ID, flags) plus payload. Frame types include HEADERS, DATA, SETTINGS, WINDOW_UPDATE, RST_STREAM, PING and GOAWAY.

Frames from different streams are **interleaved** on the single connection, so a large image response does not block a small JSON response.

How to read this diagram: follow the numbered steps downward; S1, S3 and S5 are three streams sharing one connection.

```diagram
caption: Fig 1 — HTTP/2 interleaves frames from many streams over one TCP connection
tier: Browser|one connection, three requests|client
step: 1 frames: S1 H, S3 H, S5 H
tier: TCP connection|interleaved frames in order|traffic
step: 2 demultiplex by stream ID
tier: Server|S1 big file, S3 and S5 small replies|compute
step: 3 frames: S3 D, S5 D, S1 D, S1 D
tier: Browser|S3, S5 done early, S1 streams on|client
```

1. The browser sends HEADERS frames for streams 1, 3 and 5 (a big file and two small calls) on one connection.
2. The server reads the stream IDs and handles them as three separate requests.
3. The server's replies come back as interleaved DATA frames. The two small replies finish early, and the big file keeps streaming.

### Going deeper: other HTTP/2 features

- **Header compression (HPACK).** HTTP headers are verbose and repetitive. The same `User-Agent`, cookies and `Accept` on every request can total several hundred bytes to kilobytes. HPACK keeps a table of recently seen header fields on both ends and sends small indexes instead. It was designed to avoid the compression side-channel attacks that hit earlier schemes.
- **Flow control per stream and per connection.** Receivers advertise how much data they can accept for each stream, so one slow consumer cannot starve the rest. This is separate from TCP's own flow control.
- **Prioritisation.** Clients hint which streams matter more (render-blocking CSS before images). The original tree-based scheme proved complex and was inconsistently implemented. A simpler priority signal replaced it in later specifications.
- **Server push.** The server could send resources before being asked. In practice it was hard to use well (wasting bandwidth on already-cached resources) and major browsers have removed support, so do not design around it. Hints such as `103 Early Hints` and `preload` replaced most of the use cases.
- **Connection management.** `GOAWAY` lets a server announce shutdown and finish in-flight streams, which is how graceful deploys drain HTTP/2 connections. `RST_STREAM` cancels one stream without killing the connection.

### What HTTP/2 changed in how we build

Many HTTP/1.1 hacks became unnecessary or even harmful. Domain sharding hurts, because it defeats the single warm connection. Aggressive bundling can reduce cache efficiency, because changing one line invalidates the whole bundle. Moderate bundling still helps compression and avoids per-request overhead.

Browsers speak HTTP/2 essentially only over TLS. The version is negotiated during the TLS handshake using **ALPN** (Application-Layer Protocol Negotiation): the client lists `h2` and `http/1.1`, and the server picks one. No extra round trip is needed.

## Concept 4: The problem HTTP/2 could not fix

### Why do we need this?

HTTP/2 solved queueing at the HTTP level. But all its streams still share one TCP connection, and TCP has its own queueing rule.

### What is it?

In plain words: TCP does not know the streams exist. It sees one long line of bytes. If one packet goes missing, TCP holds back every byte behind it, no matter which stream those bytes belong to.

Precisely: this is **TCP head-of-line blocking**. TCP withholds all later bytes, for every stream, until the loss is repaired (see [TCP vs UDP](../tcp-vs-udp/)).

### How does it work?

1. Streams 1, 3 and 5 are all sending data in one TCP connection.
2. One packet carrying stream 1's data is lost.
3. Packets carrying streams 3 and 5 arrive fine, but TCP cannot give them to the application until the lost packet is resent, at least one RTT later.
4. All three streams stall, though only one had a loss.

On a clean wired network this rarely matters. On lossy links, such as mobile, a single multiplexed connection can perform **worse** than six HTTP/1.1 connections, because one drop stalls everything. Six connections would stall only one-sixth.

A second structural issue: TCP lives in the operating system kernel, and its behaviour is baked into middleboxes (firewalls, NATs) that interfere with changes. Improving TCP in the wild takes years. This pushed the next step.

## Concept 5: HTTP/3 and QUIC

### Why do we need this?

To remove TCP head-of-line blocking, the transport itself must know about streams. And to improve it faster than operating systems update, it must live outside the kernel.

### What is it?

In plain words: HTTP/3 is HTTP/2's ideas running on a new transport called QUIC, which sits on top of UDP. QUIC rebuilds the good parts of TCP, adds streams and encryption, and keeps each stream's loss separate.

Precisely: HTTP/3 (RFC 9114, 2022) keeps HTTP/2's streams and header compression but runs them over **QUIC** (RFC 9000), a transport protocol built on UDP.

> [!analogy]
> HTTP/1.1 is a single-lane road where trucks cannot overtake, so cities built several parallel roads. HTTP/2 puts all traffic on one wide road with lanes marked per destination, but a breakdown on the shared surface (a lost TCP packet) still halts every lane. HTTP/3 gives each lane its own surface so only the broken lane stops.

### How does it work?

How to read this diagram: each row is a layer; the left box is the TCP-based stack and the right box is the HTTP/3 stack.

```diagram
caption: Fig 2 — the protocol stacks: HTTP/1.1 and 2 over TCP, HTTP/3 over QUIC
layout: col
tier: HTTP semantics|methods, status, headers|client
step: 1 carried by
tier: HTTP/1.1 or HTTP/2|text or binary frames|compute ; HTTP/3|frames per QUIC stream|compute
step: 2 secured by
tier: TLS 1.2 or 1.3|separate layer|traffic ; QUIC with TLS 1.3|encryption built in|traffic
step: 3 transported by
tier: TCP|kernel, one byte stream|network ; UDP|datagrams, QUIC in user space|network
```

QUIC provides:

1. **Independent streams.** QUIC knows about streams natively. A lost packet only blocks the streams whose data was in it. Other streams continue. This is the head-of-line fix.
2. **Faster connection setup.** QUIC integrates TLS 1.3. A new connection needs **one round trip** to set up both transport and encryption (compare TCP's one round trip plus TLS's one more). A client that has talked to the server before can use **0-RTT** resumption to send application data in its very first packet. 0-RTT data can be **replayed** by an attacker, so servers should accept it only for idempotent requests such as `GET`.
3. **Always encrypted.** Almost all of QUIC, including most headers, is encrypted. This also stops middleboxes from meddling, which lets the protocol evolve.
4. **Connection migration.** A TCP connection is identified by the four-tuple (IP and port of each side). When your phone moves from Wi-Fi to cellular, its IP changes and every TCP connection breaks. QUIC identifies a connection by a **connection ID**, so it survives the move and continues on the new path (after validating the path).
5. **User-space implementation.** QUIC runs in applications rather than in the kernel, so it can be updated by shipping new software. Congestion control algorithms can differ per deployment.
6. **QPACK header compression**, a variant of HPACK adjusted to tolerate streams arriving out of order.

### Going deeper: deploying and discovering HTTP/3

A browser does not know a server speaks HTTP/3 before it connects. The server advertises it over an existing HTTP/1.1 or HTTP/2 connection with an `Alt-Svc: h3=":443"` header (or via DNS HTTPS records), and later requests try QUIC. Some networks block or throttle UDP, so clients race or fall back to TCP. Therefore **every HTTP/3 deployment must keep HTTP/2 working**.

Costs of HTTP/3:

- Higher CPU use than TCP in many implementations, because QUIC does packet processing, encryption and loss recovery in user space without the same hardware offloads. This is improving.
- Operational novelty: load balancers must route UDP, and can use the connection ID to keep a connection on the same backend even after the client's address changes.
- Debugging is harder: traffic is encrypted and not visible as plain TCP in older tooling.

## Comparison table

| Feature | HTTP/1.1 | HTTP/2 | HTTP/3 |
|---|---|---|---|
| Transport | TCP | TCP | QUIC over UDP |
| Format | Text | Binary frames | Binary frames |
| Requests in parallel on one connection | No (one at a time) | Yes (multiplexed) | Yes (multiplexed) |
| HOL blocking | At HTTP level | At TCP level | Per stream only |
| Header compression | None | HPACK | QPACK |
| Encryption | Optional (HTTPS) | De facto required in browsers | Mandatory |
| Setup for a new secure connection | TCP 1 RTT + TLS 1 to 2 RTT | Same | 1 RTT (0-RTT on resumption) |
| Survives IP change | No | No | Yes (connection migration) |
| Typical browser connections per host | up to 6 | 1 | 1 |

## Concept 6: Choosing and operating the versions

### Why do we need this?

You will rarely write code against a specific HTTP version. But you will configure edges, balancers and timeouts, and wrong settings cause confusing production errors.

### What is it?

In plain words: put the newest protocols at the front door, where the users are, and keep things simple behind it.

Precisely: most teams enable all three versions at the edge (CDN or load balancer) and let clients negotiate. The servers behind can speak something simpler.

### How does it work?

How to read this diagram: the left side faces users; each step to the right moves deeper into your own network.

```diagram
caption: Fig 3 — a typical deployment terminates modern protocols at the edge
tier: Browsers|HTTP/3 or HTTP/2|client
step: 1 TLS and QUIC terminate here
tier: CDN or load balancer|speaks h3, h2, h1|traffic
step: 2 often HTTP/1.1 or h2 inside
tier: App servers|simple keep-alive pool|compute
step: 3 queries
tier: Database|its own protocol|storage
```

- **Edge.** CDNs and cloud load balancers terminate TLS, speak HTTP/2 and HTTP/3 to browsers, and talk HTTP/1.1 or HTTP/2 to your servers. You get the benefits of the newer versions without changing your servers.
- **Between services.** HTTP/2 is common because it allows many concurrent calls over a few long-lived connections, which is also what [gRPC](../rpc-and-grpc/) requires.
- **Layer 4 pitfall.** A **layer-4 load balancer** balances connections, not requests. With HTTP/2 or gRPC, one client may pin all its requests to one backend. A [layer-7 balancer](../layer-4-vs-layer-7/) that understands streams can spread them.
- **Connection limits.** HTTP/2 servers cap concurrent streams (commonly 100 or more per connection). A client that hits the cap queues requests locally.
- **Timeouts.** Keep idle timeouts on proxies longer than client keep-alive timeouts, or clients will reuse connections the proxy has already closed, causing sporadic errors.

## Failure modes and gotchas

| Problem | Cause | Mitigation |
|---|---|---|
| Sporadic 502/connection reset on reused connection | Proxy idle timeout shorter than client's | Align timeouts; retry idempotent requests |
| One slow request seems to block others on HTTP/1.1 | Sequential per connection | Upgrade to HTTP/2; split slow endpoints |
| HTTP/2 slower than expected on mobile | TCP HOL on lossy links | HTTP/3 |
| Load imbalance with gRPC/HTTP/2 | Layer-4 balancing pins long-lived connection | L7 balancing or client-side balancing |
| HTTP/3 never used | UDP blocked on the network | Keep TCP fallback; expected |
| Giant headers rejected | Proxy header size limits (cookies) | Trim cookies, raise limits carefully |
| 0-RTT replay | Early data can be replayed | Accept 0-RTT only for idempotent requests |
| Request smuggling | Disagreement between proxy and server on message boundaries | Normalise at edge, prefer HTTP/2 end to end |

> [!warn]
> **Request smuggling** is a security failure unique to text-based HTTP/1.1 chains. A front proxy and a back server interpret `Content-Length` and `Transfer-Encoding` differently, so an attacker hides a second request inside the first. Binary framing in HTTP/2 and HTTP/3 removes much of that ambiguity, but downgrading HTTP/2 to HTTP/1.1 behind the edge can bring it back. Keep proxies strict and updated.

## Common misconceptions

- **"HTTP/2 makes everything faster."** It helps most when pages need many parallel small requests. A single large download is not helped, and on lossy networks it can be hurt by TCP head-of-line blocking.
- **"HTTP/3 is just HTTP/2 on UDP."** The transport is a different protocol with independent streams, integrated TLS, and connection migration.
- **"Bundling is dead."** It is less important, but fewer larger files still compress better and reduce per-request overhead.
- **"HTTP is slow because it is text."** Parsing text is rarely the bottleneck. Round trips and head-of-line blocking are.
- **"Stateless means no state."** The protocol is stateless. Applications store state elsewhere (databases, caches, signed tokens) and send identifiers with each request.
- **"POST is not idempotent, so it can never be retried."** It can be, if you design it with an idempotency key (see [API Design](../api-design-pagination-versioning-and-idempotency-keys/)).

> [!example]
> A news site serves its homepage with 90 resources. On HTTP/1.1 it uses three asset domains and a bundled script to keep within six connections per host. After moving to HTTP/2 at the CDN, it removes domain sharding, keeps one connection and splits one 800 KB bundle into route-based chunks so that a change in one article template no longer invalidates the whole file. Mobile users on poor networks gain further when the CDN enables HTTP/3, with p95 page load improving mostly where packet loss was high. The application servers never changed.

> [!note]
> The three versions solve a single recurring problem: **do not make independent things wait for each other**. HTTP/1.1 stopped waiting for connection setup. HTTP/2 stopped waiting for other requests. HTTP/3 stopped waiting for other streams' lost packets.

> [!tip]
> **Interview angle.** Be ready to explain in one minute why HTTP/2 multiplexing still suffers from TCP head-of-line blocking and how QUIC fixes it. Then connect it to system design: "I'd terminate TLS and HTTP/3 at the CDN or load balancer, use HTTP/2 or gRPC between services with an L7 balancer so requests, not connections, are balanced, and keep clients' keep-alive shorter than proxy idle timeouts." Mention which methods are idempotent when asked about retries, and that 0-RTT needs idempotent requests.

## Recap in plain words

- HTTP is ask and answer: a method, a target and headers go in; a status, headers and a body come out. The server remembers nothing between requests.
- The meaning of HTTP stayed the same across versions. Only how the messages are carried changed.
- HTTP/1.1 keeps one connection open but answers one request at a time on it, so browsers open about six connections.
- Those workarounds (sharding, bundling) were hacks to dodge that limit.
- HTTP/2 mixes many conversations on one connection by labelling small frames with a stream ID.
- But HTTP/2 still sits on TCP, so one lost packet stalls every stream.
- HTTP/3 uses QUIC over UDP so each stream recovers on its own, setup is faster, and connections survive a network change.
- In practice, enable all three at the edge and keep HTTP/2 as the fallback.

## Key takeaways

- HTTP semantics (methods, status codes, headers, caching) are constant. Versions change the framing and transport.
- HTTP/1.1 reuses connections but serves one request at a time per connection, driving workarounds like six parallel connections, sharding and bundling.
- HTTP/2 multiplexes streams on one TCP connection with binary frames and HPACK, but one lost packet stalls every stream.
- HTTP/3 runs on QUIC (over UDP): per-stream loss recovery, 1-RTT setup (0-RTT on resumption), mandatory encryption, connection migration.
- Enable all three at the edge. Keep HTTP/2 as a fallback. Use L7 balancing for multiplexed protocols.
- Count round trips and connection setups: they dominate real-world page and API latency.

## Check yourself

- A page loads 60 small files. Using round trips as your unit, how would the load time differ on HTTP/1.1 with 6 connections versus HTTP/2 on one connection? What would you ignore in a first estimate?
- Why can HTTP/2 be slower than HTTP/1.1 on a lossy mobile network, and which change in HTTP/3 addresses exactly that?
- You put a layer-4 load balancer in front of three gRPC servers, and one server gets nearly all the traffic. What is happening, and what would you change?

## Further reading

- RFC 9110 (HTTP Semantics), RFC 9112 (HTTP/1.1), RFC 9113 (HTTP/2), RFC 9114 (HTTP/3), RFC 9000 (QUIC)
- RFC 7541 (HPACK) and RFC 9204 (QPACK)
- *High Performance Browser Networking*, Ilya Grigorik
- *HTTP: The Definitive Guide*, Gourley and Totty
- *Designing Data-Intensive Applications*, Martin Kleppmann (encoding and dataflow through services)
