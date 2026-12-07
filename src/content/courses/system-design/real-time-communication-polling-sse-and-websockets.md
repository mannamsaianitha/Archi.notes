---
title: "Real-Time Communication: Polling, SSE and WebSockets"
summary: How servers get fresh data to clients without being asked each time, comparing polling, long polling, Server-Sent Events and WebSockets, and what it takes to run millions of open connections.
readTime: 24
level: Intermediate
tags: [networking, websockets, sse, polling, real-time, scalability]
---

> [!tldr]
> - HTTP is request/response: the server cannot speak first. Real-time features need a trick: ask repeatedly (**polling**), hold the request open (**long polling**), stream one-way over HTTP (**Server-Sent Events**), or upgrade to a two-way channel (**WebSockets**).
> - The right choice depends on direction, frequency and scale. Polling is simplest and cache-friendly; SSE is perfect for one-way feeds; WebSockets suit frequent two-way traffic.
> - Persistent connections change your architecture: they are **stateful**, need heartbeats, resume logic, a pub/sub backbone for fan-out, and careful handling of reconnection storms.

## What you'll learn

- Why a web server cannot just "push" data to a browser, and the four classic ways around it.
- How short polling, long polling, SSE and WebSockets each work, with the real cost in numbers.
- How to choose between them for a given feature.
- Why open connections are hard to scale, and how pub/sub, heartbeats, resume and backoff fix it.
- What can go wrong: dead connections, reconnect storms, slow clients and security holes.

## Before you start

You need a basic picture of an HTTP request and a TCP connection. Read [HTTP from 1.1 to 3](../http-from-1-1-to-3/) and [How Data Travels](../how-data-travels-ip-and-the-network-stack/) first if those are new. The later scaling section also mentions [Introduction to Pub-Sub](../introduction-to-pub-sub/), which is helpful but not required.

Chat messages, live scores, delivery tracking, collaborative editing, stock tickers, notifications, multiplayer state: all need data to reach a user the moment it changes. This lesson walks the four classic techniques, shows the cost of each with real numbers, and then deals with what makes real-time systems hard at scale.

## Part 1: The problem, the server cannot initiate

### Why do we need this?

Imagine you order food at a counter. You ask, they answer. If your food is not ready, they cannot walk over and tap your shoulder, because the counter only works when you speak first. So you keep asking "is it ready?" or you stand and wait.

The web works the same way. A chat app needs to show a new message within a second, yet the browser is the one that always speaks first. Without a trick, users would have to refresh the page to see anything new.

### What is it?

**In plain words:** on the web, the browser asks and the server answers. The server has no way to start the conversation.

**Precisely:** HTTP is **request/response**. A browser or app opens a TCP connection and sends a request. The server replies. Unless a request is outstanding, the server has no channel on which to speak. Behind NATs and firewalls (see [How Data Travels](../how-data-travels-ip-and-the-network-stack/)) the server often cannot open a connection to the client either.

**Analogy:** the counter clerk who can only speak when spoken to.

### How does it work?

There are four answers, in rising order of sophistication. Each one is a different way of getting the "server speaks first" effect out of a system where the client always speaks first.

| Technique | One-line idea |
|---|---|
| Short polling | The client asks again and again on a timer |
| Long polling | The client asks, and the server keeps the question open until it has news |
| Server-Sent Events (SSE) | The server keeps one reply open and streams news down it |
| WebSockets | The two sides switch to a permanent two-way channel |

## Part 2: Technique 1, short polling

### Why do we need this?

You want the simplest thing that gives users fresh data, using only what every web server already does.

### What is it?

**In plain words:** the app asks "anything new?" every few seconds, like checking your mailbox every five minutes.

**Precisely:** **short polling** means the client sends an ordinary request on a timer, and the server answers immediately, even if the answer is "nothing".

### How does it work?

```http
GET /messages?since=1042 HTTP/1.1      (every 5 seconds)
-> 200 {"messages": []}
```

1. The client remembers the id of the last message it saw (1042).
2. Every 5 seconds it sends `GET /messages?since=1042`.
3. The server returns anything newer, or an empty list.
4. The client shows new items and updates its id.

**Pros:** trivial to build, works everywhere, stateless, plays well with caches, load balancers and CDNs. Easy to scale because each request is independent.

**Cons:** the average delay is half the interval (2.5 s for a 5 s interval) and the worst case is a full interval. To reduce delay you poll faster, which multiplies wasted load.

**Worked example.** 1,000,000 users have the app open and poll every 5 seconds.

- Request rate: 1,000,000 users / 5 seconds = **200,000 requests per second**. (Each user makes one request every 5 seconds, so total per second is users divided by the interval.)
- Suppose each user gets a real event about once every 5 minutes, which is 300 seconds. With a poll every 5 seconds, that is 300 / 5 = 60 polls per event. So only 1 poll in 60 returns anything. The other 59 are empty, which is 59 / 60, about **98.3 percent**.
- Each empty request still costs a TLS-protected HTTP exchange: headers (hundreds of bytes to kilobytes with cookies), authentication, and a database or cache lookup. At 500 bytes of headers per request, that is 200,000 x 500 bytes = 100,000,000 bytes per second, or **100 MB/s**, of mostly useless header traffic.

Polling is still a legitimate choice when updates are rare and delay is acceptable (a build status page refreshing every 30 seconds), or when you want maximum simplicity.

### Going deeper: cheaper polling

You can improve it with conditional requests (`ETag` and a `304 Not Modified` reply with no body, which tells the client "same as last time") and by backing off when nothing changes.

## Part 3: Technique 2, long polling

### Why do we need this?

Short polling wastes most of its requests. Long polling keeps the same simple HTTP but removes most of the empty trips and cuts the delay.

### What is it?

**In plain words:** the app asks "anything new?", and the server does not answer until it has something. The app then asks again right away.

**Precisely:** the client sends a request and the **server holds it open** until it has data or a timeout (say 30 seconds). When it responds, the client immediately sends the next request.

**Analogy:** standing at the mailbox until the postman arrives, then walking back and standing there again.

### How does it work?

How to read this diagram: follow the steps down the line. The request waits at the server until an event arrives.

```diagram
caption: Fig 1 — long polling: the server parks the request until data exists
tier: Client|sends GET /events?after=1042|client
step: 1 request held open
tier: Server|no data yet, waits up to 30 s|compute
step: 2 event arrives, respond now
tier: Client|receives event, re-requests|client
step: 3 next request parked
tier: Server|waiting again|compute
```

1. The client sends `GET /events?after=1042`.
2. The server has nothing yet, so it keeps the request waiting, up to 30 s.
3. An event arrives, so the server replies with it at once.
4. The client shows it and immediately sends the next request.

Latency drops to roughly one network trip after the event. Requests drop sharply too. With a 30 second hold and rare events you make about 2 requests per minute per user (60 / 30), instead of 12 for 5-second polling (60 / 5).

Costs and details:

- The server holds a connection (and some memory) per waiting client, so it needs an event-driven server, not a thread per request.
- After each response there is a **gap** before the next request arrives, during which events could be missed. Fix it with a **cursor**: the client sends the last event id it saw, and the server replays anything newer.
- Proxies and load balancers have **idle timeouts**, a limit on how long a quiet connection may live. Keep your hold time shorter than the shortest of them (often 60 seconds).
- Each cycle repeats HTTP headers and perhaps a new connection (if keep-alive breaks).

Long polling was the main technique behind early chat and notifications. It is still a robust fallback when WebSockets are blocked by corporate proxies.

## Part 4: Technique 3, Server-Sent Events (SSE)

### Why do we need this?

Long polling reconnects after every message and repeats headers each time. If the server mostly just streams updates, you would rather have one reply that never quite ends.

### What is it?

**In plain words:** the browser opens one request, and the server keeps replying to it forever, sending a new line of news whenever it has some.

**Precisely:** **Server-Sent Events (SSE)** is a standard way to stream a one-way sequence of events from server to client over a **single long-lived HTTP response**. Browsers expose it through the `EventSource` API.

**Analogy:** a pneumatic tube from the post office to your desk. Letters arrive as they are posted, but you cannot send letters back through it.

### How does it work?

1. The client opens a request that says it wants an event stream.
2. The server replies `200` with a special content type and does not finish the reply.
3. Whenever there is news, the server writes a small text block and flushes it.
4. If the connection drops, the browser reconnects by itself and says which event it saw last.

```http
GET /stream/orders/42 HTTP/1.1
Accept: text/event-stream
Last-Event-ID: 1042
```

```http
HTTP/1.1 200 OK
Content-Type: text/event-stream
Cache-Control: no-cache

id: 1043
event: status
data: {"status":"shipped"}

id: 1044
event: location
data: {"lat":12.97,"lng":77.59}

: keep-alive comment

```

The format is plain text. Lines are `id:`, `event:` and `data:`. A blank line ends one event. A line starting with a colon is a comment, which is handy as a heartbeat (a small "still here" signal).

Why SSE is attractive:

- **Built-in reconnection**: if the connection drops, the browser reconnects automatically after a delay and sends `Last-Event-ID`, so the server can resume exactly where it left off.
- **Plain HTTP**: works with standard authentication, load balancers and compression. With HTTP/2 many streams share one connection, which also avoids the old browser limit of about six HTTP/1.1 connections per host.
- **Simple server code**: write chunks to a response and flush.

Limits:

- **One-way** (server to client). The client sends other data with ordinary HTTP requests.
- **Text only** (UTF-8). Binary must be encoded.
- Native `EventSource` cannot set custom headers such as `Authorization`. Authentication is by cookies, query-string tokens (careful: URLs get logged), or libraries that implement SSE over `fetch`.
- Proxies that buffer responses can stall events. Disable buffering (`X-Accel-Buffering: no` on some proxies) and send periodic comments.

SSE is an excellent default for notifications, live dashboards, progress bars, log tails, and token streaming from AI assistants.

## Part 5: Technique 4, WebSockets

### Why do we need this?

Chat, games and shared documents need both sides to talk often and fast. With SSE the client still has to make a separate request each time it speaks. You want one open line where either side can send at any moment.

### What is it?

**In plain words:** a WebSocket is a phone line between browser and server that stays open, so either side can talk whenever it wants.

**Precisely:** WebSocket (RFC 6455) gives a **full-duplex** (both directions at once), message-based channel over one TCP connection, with very low per-message overhead.

**Analogy:** an open phone call. Both sides can speak at any time, but someone pays to keep the line open and must notice if the other end hung up.

### How does it work?

A WebSocket begins life as an ordinary HTTP/1.1 request that asks to switch protocols.

```http
GET /chat HTTP/1.1
Host: api.example.com
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==
Sec-WebSocket-Version: 13
Origin: https://app.example.com
```

```http
HTTP/1.1 101 Switching Protocols
Upgrade: websocket
Connection: Upgrade
Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=
```

How to read this diagram: it moves left to right through the life of the connection, from request to close.

```diagram
caption: Fig 2 — a WebSocket starts as HTTP, then becomes a two-way frame channel
tier: Client|HTTP Upgrade request|client
step: 1 101 Switching Protocols
tier: Server|accepts upgrade|compute
step: 2 frames both ways, any time
tier: Open channel|text, binary, ping, pong, close|traffic
step: 3 either side sends close frame
tier: Closed|TCP connection ends|down
```

1. The client sends an HTTP request with `Upgrade: websocket` and a random `Sec-WebSocket-Key`.
2. The server replies `101 Switching Protocols`. The `Accept` value is derived from the client's key (a SHA-1 hash with a fixed GUID, base64-encoded). This proves the server really understood, and stops a naive HTTP server from accidentally acting as a WebSocket.
3. After `101` the connection stops speaking HTTP and carries **WebSocket frames** (small packets of data) in both directions.
4. Either side sends a **close** frame with a status code to end it.

### Frames and features

- **Frame types**: text, binary, continuation, **ping/pong** (heartbeats), **close**.
- **Overhead**: a frame header is 2 to 14 bytes, versus hundreds of bytes of HTTP headers per request. Client-to-server frames are **masked** (scrambled with a random key) to protect misbehaving intermediaries, which costs little.
- **Message-oriented**: unlike raw TCP, you receive whole messages.
- **Subprotocols** and extensions (such as per-message compression) can be negotiated.
- **Origin check**: browsers send an `Origin` header. The server must verify it, because WebSockets are **not** restricted by the same-origin policy the way `fetch` is. Skipping this enables **cross-site WebSocket hijacking**, where a hostile page opens a socket using the visitor's logged-in cookies.
- **Authentication**: browsers cannot set arbitrary headers in the WebSocket constructor. Typical patterns are cookies, a short-lived single-use **ticket** from a normal authenticated API call (passed in the URL or first message), or an auth message right after open.

### When WebSockets fit best

Frequent small messages in **both** directions with low latency: chat, multiplayer games, collaborative editing, trading terminals, live cursors. For one-way streams SSE is simpler.

### Going deeper: WebSockets over newer HTTP, and WebTransport

WebSockets over HTTP/1.1 take over a whole connection. Extensions let them run over HTTP/2 and HTTP/3 streams, but support varies. A newer option, **WebTransport**, runs over HTTP/3 and offers multiple streams and unreliable datagrams, aimed at gaming and media. Adoption is still growing.

## Part 6: Comparing and choosing

### Why do we need this?

There is no single best technique. Picking the wrong one costs either money (too many requests) or complexity (running sockets you did not need).

### What is it?

**In plain words:** pick by three questions. Who talks (one way or both)? How often? How many users?

### How does it work?

| Property | Short polling | Long polling | SSE | WebSocket |
|---|---|---|---|---|
| Direction | Client pulls | Client pulls (held) | Server to client | Both ways |
| Latency to see an event | Up to the interval | About one network trip | About one network trip | About one network trip |
| Requests per user per minute (idle) | 60 / interval | About 2 (30 s hold) | 0 (one open stream) | 0 (one open socket) |
| Connection state on server | None | Held request | Held response | Held socket plus app state |
| Works through strict proxies | Yes | Yes | Mostly (buffering issues) | Sometimes blocked |
| Auto reconnect and resume | You build it | You build it | Built in (`Last-Event-ID`) | You build it |
| Binary data | Yes | Yes | No (text) | Yes |
| HTTP caching and CDN | Yes | No | No | No |
| Complexity | Lowest | Low | Low | Highest |

A decision guide:

1. **Updates are rare, a delay of seconds is fine** (build status, slow counters): short polling with a sensible interval and `ETag`.
2. **Server pushes updates, client rarely sends** (notifications, live scores, delivery tracking, progress, AI token streaming): SSE.
3. **Both sides send often, low latency** (chat, games, collaboration): WebSockets.
4. **Must work in hostile networks**: long polling as fallback. Libraries such as Socket.IO negotiate transports and fall back automatically.
5. **Mobile apps in the background**: neither SSE nor WebSockets survive the OS suspending the app. Use platform **push notifications** (APNs, FCM) to wake the app, then sync over normal requests.

## Part 7: Scaling the persistent connection

### Why do we need this?

Polling is stateless. Any server can answer any request, so it scales like any web tier. Persistent connections are different. Each one ties a user to one particular server for minutes or hours. That creates new problems, and six of them show up in almost every real-time system.

### What is it?

**In plain words:** once users stay connected, you must keep track of who is connected where, and cope with connections dying and returning at the worst moments.

**Precisely:** persistent connections are **stateful**, meaning the server holds information about each client between messages. This is the opposite of a stateless HTTP request.

### How does it work?

#### Problem 1: many open connections per server

Each connection costs memory (socket buffers in the kernel plus application objects) and a file descriptor (the operating system's handle for an open connection). Event-driven servers (epoll-based, such as those in Go, Node.js, Netty, or Rust async runtimes) handle hundreds of thousands of idle connections on one large tuned machine. The practical number depends on memory per connection and message rate.

**Worked example.** Assume each connection takes about 20 KB (an assumption; measure yours). 1,000,000 connections x 20 KB = 20,000,000 KB, about **20 GB** of RAM across the fleet. If each server comfortably holds 100,000 connections, you need 1,000,000 / 100,000 = **10 servers** at minimum, plus headroom for deploys and failures. The cost that usually dominates is not idle sockets but **message fan-out and CPU**.

#### Problem 2: fan-out, getting an event to the right server

**Fan-out** means sending one event to many recipients. User A sends a chat message to user B. A is connected to server 1. B is connected to server 7. Server 1 has no idea where B is. You need a way to route.

How to read this diagram: the message goes up to a shared hub, and the hub forwards it to whichever server holds the recipient.

```diagram
caption: Fig 3 — a pub/sub backbone routes events to the server holding the recipient's connection
tier: User A|connected to gateway 1|client
step: 1 send message
tier: WebSocket gateway 1|holds A's socket|compute
step: 2 publish to topic user:B
tier: Pub/sub|Redis, Kafka or NATS|queue
step: 3 subscribers get it
tier: WebSocket gateway 7|holds B's socket|compute
step: 4 push over socket
tier: User B|receives instantly|client
```

1. A sends a message over the socket held by gateway 1.
2. Gateway 1 **publishes** it to a topic named for B (`user:B`) on a pub/sub system. **Pub/sub** (publish and subscribe) is a message hub: senders drop messages on a named topic and everyone subscribed to that topic receives them.
3. Gateway 7 is subscribed to `user:B` because B is connected to it, so it receives the message.
4. Gateway 7 pushes it down B's socket.

Common designs:

- **Pub/sub per topic**: gateways subscribe to the topics (users, rooms) their connected clients care about. Redis pub/sub, NATS, Kafka and managed equivalents are typical. Subscribe lazily and unsubscribe on disconnect.
- **Connection registry**: a fast store mapping user id to gateway id (with a TTL, an expiry time), so a sender looks up where to deliver. It must tolerate stale entries.
- **Persist first**: write messages to durable storage (database or log) **before** or alongside pushing, so a disconnected user can catch up later. The socket is a delivery optimisation, not the source of truth. See [Introduction to Pub-Sub](../introduction-to-pub-sub/).

Large rooms (a stream with 500,000 viewers) need **hierarchical fan-out**: one message goes to a few hundred gateways, and each fans out to its local sockets. One machine writing 500,000 times would be too slow.

#### Problem 3: load balancing and routing

- A WebSocket is long-lived, so a load balancer only decides once, at connect time. Balance by **least connections** (send the new one to the server holding the fewest) rather than round robin, and avoid piling a reconnect wave onto one server.
- L7 balancers must support the upgrade. Their idle timeouts must be longer than your heartbeat interval, or they will cut quiet sockets.
- Sticky sessions (always routing a user to the same server) are usually unnecessary if state is in the pub/sub and database, which is the better design. Keep gateways thin.

#### Problem 4: heartbeats and dead connection detection

TCP will not tell you quickly that a phone left the Wi-Fi, or that a NAT dropped the mapping. With no messages in flight, a dead connection looks healthy for minutes or hours.

Fix it with **application-level ping/pong** every 20 to 30 seconds (below the shortest idle timeout), and close sockets that miss two or three in a row. Heartbeats also keep NAT and load balancer entries alive. See [Health Checks and Heartbeats](../health-checks-and-heartbeats/).

#### Problem 5: reconnection, resume and the thundering herd

Connections will drop: deploys, network changes, server crashes. When a server holding 100,000 sockets restarts, all of them try to reconnect at once, and so do the authentication calls and the state sync that follow. This **thundering herd** (a crowd all rushing in together) can knock over the very system that just recovered.

Mitigations:

- **Exponential backoff with jitter** on the client. The idea: wait longer after each failed attempt, and add randomness so clients do not move in lockstep. The formula is wait `random(0, min(cap, base * 2^attempt))`. With base 1 s and cap 60 s: attempt 0 waits a random time up to 1 s, attempt 1 up to 2 s, attempt 2 up to 4 s, attempt 3 up to 8 s, and so on until the ceiling reaches 60 s.
- **Resume tokens**: each event carries an increasing id. On reconnect the client sends the last id it got, and the server replays from a buffer or log. If the gap is too large, tell the client to do a full resync.
- **Connection draining** on deploy: stop accepting new connections, send a "reconnect elsewhere" hint, and spread disconnects over minutes rather than all at once.
- **Idempotent message handling**: after resume, duplicates are possible, so clients deduplicate by id. This is the same exactly-once myth discussed in [Idempotency and the Exactly-Once Myth](../idempotency-and-the-exactly-once-myth/).

#### Problem 6: backpressure and slow consumers

A client on a poor network cannot keep up with a firehose. If the server buffers without limit for it, memory grows until the process dies. This is a **slow consumer** problem.

Set per-connection **send queue limits**. When a queue is full, drop old messages (for state that supersedes itself, like positions), coalesce updates, or disconnect the slow client. Never let one slow consumer harm others.

## Failure modes in practice

| Problem | Cause | Mitigation |
|---|---|---|
| Messages missing after reconnect | No sequence ids or replay buffer | Event ids, resume from last id, durable log |
| Silent dead connections | No heartbeat | Ping/pong, idle timeouts, server-side reaper |
| Sockets dropped every 60 s | LB idle timeout shorter than quiet period | Heartbeat below timeout, raise timeout |
| Reconnect storm after deploy | All clients retry at once | Jittered backoff, staggered drain, rate-limited accepts |
| Server runs out of memory | Unbounded per-connection buffers | Queue limits, drop or coalesce, disconnect slow clients |
| Unauthorized listener | Missing Origin or auth check; token in URL logged | Verify Origin, short-lived tickets, authorize each subscription |
| Duplicated notifications | At-least-once delivery, resume replays | Message ids and client dedupe |
| Uneven load | Round robin at connect time for long-lived sockets | Least-connections, rebalancing on reconnect |
| Works in office, fails at customers | Corporate proxy blocks upgrade | Fallback to long polling or SSE over HTTPS |

> [!warn]
> **Authorization is per subscription, not per connection.** Authenticating a WebSocket once when it opens is not enough: when the client later says "subscribe to room 77" you must check it may. A frequent real-world bug is a socket that authenticates fine but can subscribe to any topic by guessing ids.

## Common misconceptions

- **"WebSockets are faster than HTTP."** Per message, yes (tiny headers, no setup), and latency is similar to SSE or long polling once connected. The gain is lower overhead and two-way capability, not raw speed.
- **"WebSockets scale like HTTP."** They do not. They are stateful and long-lived, and need a broker and different balancing.
- **"SSE is outdated."** It remains the simplest robust solution for server-to-client streams, widely used for notifications and AI response streaming.
- **"Real-time means instant and reliable."** Delivery is best effort over networks that drop. You need ids, replay and persistence to make it dependable.
- **"Use WebSockets for everything live."** If data changes every 30 seconds, polling is cheaper to run and easier to cache.
- **"Push notifications replace sockets."** They wake an app and carry small payloads, with no delivery or timing guarantees. They complement live connections.

> [!analogy]
> Polling is walking to the mailbox every five minutes. Long polling is standing at the mailbox until the postman arrives, then walking back and standing there again. SSE is a pneumatic tube from the post office to your desk: letters arrive as they are posted, but you cannot send letters back through it. A WebSocket is an open phone line: both sides can talk whenever they like, but someone must pay to keep the line open and notice when the other end has hung up.

> [!example]
> A ride-hailing app shows a car moving on a map. The driver app sends GPS every 4 seconds over a WebSocket (or plain HTTP, since it is just uploads). The position goes into a pub/sub topic `ride:991`, and the rider's app receives it over SSE or a WebSocket. Because each position replaces the last, a slow rider connection can safely have old positions dropped. The rider app also stores the ride state in a normal API, so after a subway tunnel disconnect it resyncs the current state first and then resumes live updates.

> [!note]
> The real design question is rarely "which protocol?" but **"where does state live?"** Keep the truth in durable storage and the pub/sub, and treat the live connection as a disposable pipe that can be rebuilt at any moment.

> [!tip]
> **Interview angle.** For any live feature (chat, notifications, location), state your choice with reasons: direction, frequency, scale. Then cover the parts interviewers probe: how a message reaches a user connected to a different server (pub/sub or connection registry), what happens on disconnect (resume with last event id, persisted messages), heartbeats for dead connections, backoff with jitter against reconnect storms, and backpressure for slow clients. Give a rough capacity estimate such as connections per server and servers needed.

## Recap in plain words

- HTTP only works when the client speaks first, so "live" features need a trick.
- Short polling asks on a timer. It is simple but wasteful: 1M users at 5 s is 200,000 requests per second, mostly empty.
- Long polling holds the question open until there is news, which cuts both the delay and the empty trips.
- SSE streams one-way text over a single HTTP response and reconnects and resumes automatically.
- WebSockets switch to a two-way channel with tiny frames, but need more care to run.
- Open connections are stateful, so you need pub/sub to reach the right server and durable storage as the source of truth.
- Heartbeats detect dead connections, and jittered backoff plus draining stop reconnect storms.
- Check Origin on WebSockets and authorize every subscription, not just the connection.

## Key takeaways

- Because HTTP is request/response, live updates come from polling, long polling, SSE or WebSockets, each trading simplicity, latency and statefulness.
- Short polling is cheap to build but wasteful at scale (1M users at 5 s is 200,000 requests per second, mostly empty).
- SSE gives one-way streaming over plain HTTP with built-in reconnect and resume; WebSockets give a two-way channel with small framing but need more operational care.
- Persistent connections are stateful: route events with a pub/sub or registry, persist before pushing, and design resume with event ids.
- Use heartbeats, jittered backoff, connection draining and send-queue limits to survive failures and reconnect storms.
- Authenticate at connect time and authorize every subscription; check `Origin` on WebSockets.

## Check yourself

- A dashboard shows a build's status, and a build changes state about once every two minutes. Which technique would you pick, what interval, and why not a WebSocket?
- A chat app has 500,000 users on 10 gateway servers. User A sends a message to user B on a different server. Walk through exactly how the message reaches B, and what happens if B is offline.
- You deploy a new version and 100,000 sockets on one server drop at once. What goes wrong without backoff and jitter, and how do the two fix it?

## Further reading

- RFC 6455 (The WebSocket Protocol), the HTML Living Standard section on Server-Sent Events, RFC 9114 (HTTP/3) for WebTransport context
- *High Performance Browser Networking*, Ilya Grigorik (chapters on SSE and WebSocket)
- *Designing Data-Intensive Applications*, Martin Kleppmann (messaging systems and event streams)
- *Designing Data-Intensive Applications*, chapter on unreliable networks, for why heartbeats and timeouts are needed
