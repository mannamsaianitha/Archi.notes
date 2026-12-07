---
title: TCP vs UDP
summary: How TCP turns an unreliable packet network into a dependable byte stream, what that costs, and when the bare simplicity of UDP is the better engineering choice.
readTime: 30
level: Intermediate
tags: [networking, tcp, udp, congestion-control, transport]
---

> [!tldr]
> - **TCP** gives you a reliable, ordered, flow-controlled byte stream between two processes, at the price of a handshake, per-connection state and **head-of-line blocking** when packets are lost.
> - **UDP** gives you almost nothing on top of IP: independent datagrams, no connection, no retransmission. That is a feature when you want low latency, multicast, or custom reliability (DNS, games, live media, QUIC).
> - TCP's speed is governed by **round-trip time** and **congestion control**, not just bandwidth. A new connection starts slow and speeds up, so connection reuse matters.

## What you'll learn

- Why the network needs a transport layer on top of IP, and what problems it has to solve.
- How TCP makes delivery reliable: handshake, sequence numbers, acknowledgements and retransmission.
- How the sliding window and congestion control decide how fast TCP sends.
- Why TCP can stall (head-of-line blocking) and how it can fail silently.
- What UDP is, and how to decide between the two by asking what a late or lost packet means to you.

## Before you start

Read [How Data Travels: IP and the Network Stack](../how-data-travels-ip-and-the-network-stack/) first. You need to know what a packet, a port and a round trip are. If those words are new, spend ten minutes there.

## Why this lesson matters

The internet layer, as we saw in the previous lesson, only promises a best effort for each packet. Yet your bank balance page never shows a missing paragraph. Something above IP is repairing the damage. That something is usually TCP.

This lesson builds TCP from the problem it solves, shows how its machinery works and where it hurts, and then explains why UDP exists and why newer protocols like QUIC are built on it.

## Concept 1: The transport problem

### Why do we need this?

Imagine you post a 720-page book by tearing it into 720 single pages and dropping each into a different postbox. What could go wrong?

- Some pages get lost (a router queue overflowed and **dropped** them).
- Some arrive in the wrong order (routes changed).
- Some arrive twice (**duplicated**).
- A page might be smudged (**corrupted**, rare, and caught by a **checksum**, a small number computed from the data that changes if the data changes).
- The reader might be slower than you (the receiver's buffer overflows).
- The postal system itself might get overloaded by you and everyone else.

A 1 MB file is about 720 IP packets, and all six of these problems are real on the actual internet.

### What is it?

In plain words: the transport layer is the part that fixes these problems for your program, so you can pretend the network is a clean pipe.

Precisely: **TCP** (Transmission Control Protocol) is a transport protocol that turns best-effort packets into a reliable, ordered stream of bytes. **UDP** (User Datagram Protocol) is the other main transport protocol, and it deliberately does almost none of this repair work.

### How does it work?

First, consider the obvious fix. The sender sends one packet, waits for the receiver to say "got it", then sends the next. This is **stop-and-wait**. It is correct but terribly slow.

Worked example. Round-trip time is 80 ms and each packet carries 1,460 bytes.

1. The sender sends one packet and waits 80 ms for the acknowledgement.
2. In that 80 ms it moved 1,460 bytes.
3. Per second that is 1,460 / 0.08 = 18,250 bytes, about 18 KB per second.
4. That is true even on a gigabit link. The pipe is almost always empty.

TCP's job is to fix all six problems while keeping the pipe full. It uses four ideas, which we meet one by one: sequence numbers, acknowledgements with retransmission, a sliding window, and congestion control.

## Concept 2: What TCP promises

### Why do we need this?

Before the machinery, it helps to know the contract. Your code calls `send()` and `recv()` and expects things to just work. What exactly can it rely on?

### What is it?

In plain words: TCP gives you a reliable pipe. Bytes you put in one end come out of the other end, complete and in order.

Precisely, TCP offers:

1. **A connection.** Both sides agree to talk and keep state about it.
2. **A byte stream.** You write bytes and the other side reads the same bytes in the same order. TCP has no concept of messages: a write of 100 bytes may be read as 60 and then 40.
3. **Reliability.** Lost data is retransmitted. Duplicates are discarded.
4. **Ordering.** Data is delivered to the application in sequence.
5. **Flow control.** The sender never overwhelms the receiver's buffer.
6. **Congestion control.** The sender backs off when the network is overloaded.

### How does it work?

What TCP does **not** promise: timing, message boundaries, security (see [TLS](../tls-and-the-https-handshake/)), or that a dead peer will be noticed quickly. Keep these in mind. Several of the failure modes later in this lesson come from assuming TCP does more than it does.

> [!analogy]
> TCP is registered post with tracking, signatures and a rule that letters must be opened in order. Dependable. But if letter 5 goes missing, letters 6 to 20 sit unopened until it is replaced.

## Concept 3: Opening a connection, the three-way handshake

### Why do we need this?

Reliability needs memory. To say "I got bytes up to number 1000", both sides must agree on what the numbering is. They must also confirm the other side is alive and listening before sending large amounts of data.

### What is it?

In plain words: before sending real data, the two machines exchange three short messages to say "hello, I'm ready", "hello, I'm ready too" and "great, let's go".

Precisely: TCP numbers every byte. The **three-way handshake** synchronises the starting **sequence numbers** of both sides. Each side picks a random **initial sequence number (ISN)** so stray packets from old connections are not mistaken for new ones.

### How does it work?

How to read this diagram: time runs downward in the steps; the client and server boxes are shown at the stage each step leaves them.

```diagram
caption: Fig 1 — the three-way handshake costs one round trip before data can flow
tier: Client|connect() called|client
step: 1 SYN seq=x
tier: Server|listening on port 443|compute
step: 2 SYN-ACK seq=y, ack=x+1
tier: Client|connection established|client
step: 3 ACK ack=y+1 (data may ride along)
tier: Server|connection established|compute
```

1. The client sends **SYN** ("synchronise") with its initial sequence number `x`.
2. The server replies **SYN-ACK**: its own number `y`, and an acknowledgement of `x+1` ("I got your x, send me x+1 next").
3. The client sends **ACK** acknowledging `y+1`. It can include the first bytes of data in this very packet.

The client may begin sending after one round trip. The server can send its data after one and a half. At 80 ms RTT that is 80 ms of pure waiting, which is why connection reuse (keep-alive, pooling, HTTP/2) is a performance lever.

### Going deeper: queues, floods and Fast Open

Behind the scenes, the server's operating system keeps two waiting lists. The **SYN queue** holds half-open connections. The **accept queue** holds fully established connections waiting for the application to call `accept()`. If the application is too slow or the queues fill, new connections are dropped or delayed.

A **SYN flood** attack fills the SYN queue with fake half-open connections. **SYN cookies** let the server avoid storing any state until the handshake completes.

A mitigation called **TCP Fast Open** lets repeat clients send data in the SYN using a cookie. Deployment is limited by middleboxes (firewalls and similar devices on the path), so do not count on it.

## Concept 4: Making delivery reliable

### Why do we need this?

Packets get lost. The sender needs a way to learn which ones, and the receiver needs to rebuild the original order even when pieces arrive scrambled.

### What is it?

In plain words: number every byte. The receiver keeps telling the sender "I have everything up to here". If the sender stops hearing progress, it sends the missing part again.

Precisely: every TCP segment carries the **sequence number** of its first byte. The receiver sends back an **acknowledgement number**: the next byte it expects. This is a **cumulative acknowledgement**, meaning "I have everything before byte N". Resending is called **retransmission**.

### How does it work?

Worked example. We use 1,000-byte segments for readability.

| Sender sends | Receiver has | Receiver replies |
|---|---|---|
| bytes 0-999 | 0-999 | ack=1000 |
| bytes 1000-1999 (lost in transit) | 0-999 | nothing |
| bytes 2000-2999 | 0-999, 2000-2999 | ack=1000 (duplicate) |
| bytes 3000-3999 | 0-999, 2000-3999 | ack=1000 (duplicate) |
| bytes 1000-1999 (retransmitted) | 0-3999 | ack=4000 |

Read the last column. The receiver keeps saying "1000" because byte 1000 is the first one it is missing. When the gap is finally filled, it jumps straight to 4000, since it now holds everything up to 3999.

The sender can detect the loss in two ways:

1. **Timeout.** No acknowledgement arrives within the **retransmission timeout (RTO)**, a wait computed from measured round-trip times. The sender resends and doubles the RTO if it fails again (**exponential backoff**). Timeouts are slow, often hundreds of milliseconds to seconds.
2. **Fast retransmit.** Three duplicate acks for the same number (as in the table) strongly suggest one segment was lost while later ones arrived. The sender resends immediately without waiting.

### Going deeper: SACK and checksums

Modern TCP also uses **selective acknowledgements (SACK)**. The receiver tells the sender exactly which ranges it holds, so only the missing pieces are resent, not everything after the gap.

A checksum in each segment detects corruption. Corrupted segments are dropped and handled like losses.

## Concept 5: The sliding window and flow control

### Why do we need this?

Stop-and-wait wasted the pipe. We want many segments in flight at once. But how many? Too few wastes bandwidth. Too many drowns the receiver, which has a limited buffer (a small waiting area in memory).

### What is it?

In plain words: the sender is allowed to send a certain amount of data ahead without waiting for acknowledgements. That allowed amount is the **window**. As acknowledgements arrive, the window slides forward and more can be sent.

Precisely: the usable window is the **minimum of two limits**:

- the **receive window (rwnd)**, advertised by the receiver in every acknowledgement, meaning "I have this much buffer space left". This is **flow control**: it stops a fast sender from drowning a slow receiver.
- the **congestion window (cwnd)**, which the sender maintains itself based on what it infers about the network. This is **congestion control**, the next concept.

> [!analogy]
> A conveyor belt between two workers. The belt can hold some boxes at once. The worker at the start places a new box each time the worker at the end confirms one has been picked up. The belt length is the window.

### How does it work?

How to read this diagram: it is a vertical strip of the byte stream, from already finished at the top to not yet allowed at the bottom.

```diagram
caption: Fig 2 — a sliding window allows many segments in flight
layout: col
tier: Sent and acknowledged|bytes 0-3999 done, buffer freed|storage
step: 1 acks slide the window right
tier: In flight, unacknowledged|bytes 4000-7999, window size|queue
step: 2 allowed to send
tier: Can send now|bytes 8000-9999, window not yet full|compute
step: 3 must wait
tier: Not yet allowed|bytes 10000 onward|down
```

1. Bytes 0 to 3999 are acknowledged. The sender can forget them.
2. Bytes 4000 to 7999 are sent but not yet acknowledged. They stay in memory in case they must be resent.
3. Bytes 8000 to 9999 are inside the window and can be sent right now.
4. Bytes from 10000 on must wait. Each new acknowledgement moves the whole window right.

Throughput is capped by `window / RTT`. The intuition: you can only have one window of data in flight per round trip, so a larger window or a shorter round trip means more data per second.

Worked example. Window 64 KB (65,536 bytes), RTT 80 ms (0.08 s).

1. Each round trip moves at most 65,536 bytes.
2. Per second: 65,536 / 0.08 = 819,200 bytes, about 819 KB/s.
3. In bits: about 6.55 Mbit/s.
4. That is the ceiling even on a 10 Gbit/s link.

To fill a link you need a window at least as large as the **bandwidth-delay product (BDP)**: bandwidth times RTT. A 1 Gbit/s link is 125,000,000 bytes per second. At 80 ms RTT, 125,000,000 x 0.08 = 10,000,000 bytes, so BDP is 10 MB.

This is why long, fast links need **window scaling** (an option that lets windows exceed 64 KB) and larger buffers. It is also why transfers across oceans feel slower than local ones even with the same advertised "speed".

## Concept 6: Congestion control

### Why do we need this?

Flow control protects the receiver. But the network in the middle can also be overloaded. In 1986 the early internet suffered **congestion collapse**. Routers overloaded and dropped packets. Senders saw the drops, retransmitted aggressively, and made the overload worse. Useful throughput fell by orders of magnitude.

Think of a motorway. If every driver speeds up when they see a traffic jam, the jam gets worse. Drivers must slow down when the road is full.

### What is it?

In plain words: each sender slowly speeds up until it sees packet loss, then backs off sharply. If everyone does this, the network shares itself out fairly without a central controller.

Precisely: the sender maintains a **congestion window (cwnd)**, an estimate of how much data the network can hold. The classic scheme is **AIMD**: additive increase, multiplicative decrease. Grow by a small fixed step, cut by a fraction on trouble.

### How does it work?

The classic algorithm has three phases.

1. **Slow start.** Begin with a small cwnd (modern stacks start with 10 segments, about 14,600 bytes). For every acknowledgement, increase cwnd by one segment. That **doubles cwnd each round trip**. Despite the name, growth is exponential.
2. **Congestion avoidance.** Once cwnd reaches a threshold called `ssthresh`, grow it by about one segment per round trip. This is the "additive increase".
3. **React to loss.** On loss detected by fast retransmit, halve cwnd (multiplicative decrease) and continue. On a timeout, cwnd falls back to a very small value and slow start restarts.

The result is the famous sawtooth: climb slowly, drop suddenly, climb again. Competing flows converge toward a fair share.

How to read this diagram: it walks the phases of one connection in time order, left to right.

```diagram
caption: Fig 3 — cwnd doubles in slow start, grows linearly afterward, halves on loss
tier: Slow start|cwnd doubles per RTT|compute
step: 1 cwnd reaches ssthresh
tier: Congestion avoidance|cwnd +1 segment per RTT|traffic
step: 2 packet loss detected
tier: Multiplicative decrease|cwnd halved|down
step: 3 resume growth
tier: Congestion avoidance|sawtooth continues|traffic
```

Worked example. How long to download 1 MB (about 719 segments) over a fresh connection with RTT 80 ms, starting at 10 segments, doubling each round, no loss, ample bandwidth?

| Round trip | Segments sent this round | Total sent |
|---|---|---|
| 1 | 10 | 10 |
| 2 | 20 | 30 |
| 3 | 40 | 70 |
| 4 | 80 | 150 |
| 5 | 160 | 310 |
| 6 | 320 | 630 |
| 7 | 89 (the rest) | 719 |

Each round sends double the previous one, and the totals add up: 10, then 10+20=30, then 30+40=70, and so on. After round 6 we have sent 630, so round 7 only needs 719 - 630 = 89.

Seven round trips at 80 ms is 560 ms, plus the handshake (80 ms) plus TLS and the request. The file is not limited by bandwidth. It is **latency-limited by slow start**. On an already-warm connection with a large cwnd the same download would finish much sooner.

This is why reusing connections, placing servers close to users, and shrinking payloads matter more than buying fatter pipes for small transfers.

### Going deeper: algorithms and the Mathis formula

Different congestion algorithms exist. **Reno** and **CUBIC** (the Linux default for many years) treat loss as the congestion signal. **BBR**, developed at Google, instead estimates bandwidth and minimum RTT and paces packets accordingly. It can do better on paths with random loss or large buffers. Choosing the algorithm is mostly an operating-system setting. The essential lesson is that TCP's speed is a feedback loop with the network, not a fixed number.

A rough rule for loss-based TCP is the **Mathis formula**. The intuition first: longer round trips slow you down because each growth step takes longer, and more loss slows you down because you keep cutting the window. The formula says throughput is about `(MSS / RTT) x (1.22 / sqrt(p))`, where `p` is the packet loss rate (0.01 means 1 percent).

Worked example: loss 1 percent (p = 0.01), RTT 80 ms, MSS 1,460 bytes.

1. MSS / RTT = 1,460 / 0.08 = 18,250 bytes per second.
2. sqrt(0.01) = 0.1, so 1.22 / 0.1 = 12.2.
3. 18,250 x 12.2 is about 223,000 bytes per second, around 223 KB/s or 1.8 Mbit/s for a single flow.

Modest loss on a long path hurts a great deal. This explains why mobile and Wi-Fi paths feel slow even with a decent signal.

## Concept 7: Closing a connection and detecting death

### Why do we need this?

Connections hold memory and state. They must be closed cleanly. And you need to know what happens when a peer disappears, because that will happen in production.

### What is it?

In plain words: closing is a polite goodbye in each direction, and a reset is slamming the phone down. TCP has no automatic way to notice that the other person quietly walked away.

Precisely: closing uses **FIN** segments in each direction (a four-step exchange, since each direction closes independently). A connection can also end abruptly with a **RST** (reset).

### How does it work?

1. The side that closes first sends FIN, then enters **TIME_WAIT**. It stays there for about twice the maximum segment lifetime (commonly 60 seconds on Linux). The wait makes sure late duplicates from the old connection cannot confuse a new connection that reuses the same four-tuple.
2. On a busy server or proxy that opens and closes thousands of short connections per second, thousands of sockets sit in TIME_WAIT. They are cheap on the server side but can exhaust ephemeral ports on a client or proxy making many connections to one destination. The cure is connection pooling and keep-alive, not tuning TIME_WAIT blindly.
3. A **RST** is sent, for example, when a packet arrives for a connection that no longer exists, or when an application closes with unread data. "Connection reset by peer" errors mean the other side (or a middlebox such as a load balancer with an idle timeout) killed the connection.

The important failure: **TCP does not notice a silently dead peer**. If a machine loses power or a NAT forgets the connection, neither side sends anything, and an idle connection looks alive forever.

This is why long-lived connections use **keep-alive** probes or application-level **heartbeats** (small "are you there?" messages your own code sends). The theme returns in [Real-Time Communication](../real-time-communication-polling-sse-and-websockets/).

## Concept 8: Head-of-line blocking

### Why do we need this?

TCP's strict ordering is what makes it easy to use. But it has a hidden cost that shapes the design of newer protocols.

### What is it?

In plain words: when one packet is missing, everything behind it has to wait, even if it already arrived.

Precisely: TCP delivers bytes strictly in order. If segment 5 is lost but segments 6 to 20 arrive, the kernel holds 6 to 20 in its buffer and the application sees **nothing** until 5 is retransmitted and arrives, typically at least one extra RTT. That stall is **head-of-line (HOL) blocking**.

> [!analogy]
> A queue at a single checkout. If the first customer's card fails, everyone behind them waits, even those who only wanted to buy a loaf of bread.

### How does it work?

1. Segments 1 to 4 arrive and are handed to the application.
2. Segment 5 is lost. Segments 6 to 20 arrive.
3. TCP cannot give 6 to 20 to the application, because that would break the order guarantee. It holds them.
4. The sender detects the loss (duplicate acks or timeout) and resends 5. That takes at least one RTT.
5. Segment 5 arrives. TCP delivers 5 to 20 at once.

For a single stream this is exactly what you want. But when several independent things share one TCP connection, as HTTP/2 does with its multiplexed streams, one lost packet stalls all of them even though the other streams' data is sitting in the buffer. This is the central motivation for HTTP/3 and QUIC; see [HTTP from 1.1 to 3](../http-from-1-1-to-3/).

### Going deeper: tuning knobs that surprise people

- **Nagle's algorithm** holds back small writes until earlier data is acknowledged, to avoid sending many tiny packets. Combined with the receiver's **delayed ACK** (waiting up to tens of milliseconds to bundle an acknowledgement with other data), it can add stalls of 40 ms or more to request/response protocols with small writes. Latency-sensitive services usually set `TCP_NODELAY` to disable Nagle.
- **Buffer sizes** must match the BDP for long fat paths. Too small and throughput suffers. Too large and you get **bufferbloat**: huge queues in routers or kernels hide congestion and add latency.
- **Slow-start after idle.** Some stacks reset cwnd after an idle period, so a pooled but idle connection may be slow again when reused.
- **Initial window.** Raising it from historically 1 to 3 segments to 10 was a deliberate change to speed up short transfers.

## Concept 9: UDP, the minimalist

### Why do we need this?

Sometimes TCP's guarantees get in the way. In a voice call, a packet delayed by 300 ms is worse than a lost one: replaying it just stalls the conversation. And for a one-packet question like "what is the IP of example.com?", a handshake costs more than the question itself.

### What is it?

In plain words: UDP is "just send the packet". No connection, no resending, no ordering. You get the speed and the responsibility.

Precisely: UDP adds to IP only two things: **port numbers** (so the datagram reaches the right program) and an optional checksum. The header is 8 bytes. A **datagram** is a self-contained packet of data.

| Field | Size |
|---|---|
| Source port | 2 bytes |
| Destination port | 2 bytes |
| Length | 2 bytes |
| Checksum | 2 bytes |

### How does it work?

That table is the whole protocol. Consequences:

- **No connection.** No handshake: the first packet can carry data. No per-peer state in the kernel.
- **Message boundaries preserved.** One `send` of 200 bytes arrives as one datagram of 200 bytes, or not at all.
- **No retransmission, ordering or duplicate suppression.** The application sees what the network delivers.
- **No congestion or flow control.** A UDP sender can transmit as fast as it wants. It can overwhelm the network or receiver, and being well-behaved is the application's duty.
- **Datagram size.** To avoid IP fragmentation, keep payloads under the path MTU: roughly 1,200 to 1,400 bytes in practice for safety.
- **Broadcast and multicast** are possible. One send reaches many receivers, which TCP's one-to-one design cannot do.

> [!analogy]
> UDP is dropping postcards in a postbox. Cheap and instant, but some may never arrive, and you are fine with that because the next postcard supersedes the old one.

### When UDP is the right choice

1. **The data is stale if late.** Voice and game state: the next position replaces the lost one.
2. **Tiny request/response exchanges.** DNS uses UDP for most queries: one packet out, one back, no handshake. The client simply retries if no answer arrives, and falls back to TCP for large responses.
3. **You want your own reliability or ordering model.** This is how **QUIC** works. It runs over UDP and implements reliability, congestion control, encryption and multiplexed streams in user space (inside the application, rather than the operating system). That avoids TCP's cross-stream head-of-line blocking.
4. **Telemetry and logging** where the occasional loss is acceptable.
5. **Service discovery and multicast** on a local network.

### When UDP is a poor choice

Anywhere you need every byte, in order, and do not want to reimplement retransmission, flow control and congestion control. Writing that correctly is hard. Plain UDP with a naive resend loop tends to collapse under load, which is exactly how the early internet failed.

## Side-by-side comparison

| Property | TCP | UDP |
|---|---|---|
| Connection | Yes (3-way handshake) | No |
| Delivery | Reliable, retransmitted | Best effort, may be lost |
| Ordering | In order | Not guaranteed |
| Unit | Byte stream, no boundaries | Datagrams with boundaries |
| Flow control | Yes (receive window) | No |
| Congestion control | Yes | No (application must provide) |
| Header size | 20 bytes minimum | 8 bytes |
| Setup latency | 1 RTT before data (plus TLS) | 0 RTT |
| Per-peer kernel state | Yes | No |
| Multicast/broadcast | No | Yes |
| Typical users | HTTP/1.1 and 2, databases, SSH, email | DNS, VoIP, games, video, QUIC/HTTP/3 |

How to read this diagram: both choices sit on top of the same IP layer; the difference is how much repair work each does for you.

```diagram
caption: Fig 4 — same payload, different guarantees and costs
tier: Application|wants to send data|client
step: 1 chooses transport
tier: TCP|handshake, acks, retransmit, ordered|traffic ; UDP|no handshake, no repair|network
step: 2 both ride on
tier: IP|best-effort packets|compute
step: 3 across
tier: Network|loss, reordering, delay|down
```

## How real systems use each

- **Web and APIs**: HTTP/1.1 and HTTP/2 run over TCP (usually with TLS). HTTP/3 runs over QUIC on UDP.
- **Databases and caches**: PostgreSQL, MySQL, Redis and most message brokers use TCP, because correctness requires every byte.
- **DNS**: UDP for typical lookups, TCP for large responses and zone transfers. Encrypted variants use TCP or QUIC.
- **Real-time media**: voice and video conferencing generally use UDP-based protocols (RTP and WebRTC) with their own loss concealment and adaptive bitrates.
- **Games**: most fast-paced games use UDP with application-level mechanisms for the few messages that must be reliable.
- **Load balancers**: layer-4 balancers can handle both TCP and UDP. A TCP-terminating proxy has two separate TCP connections and two congestion-control loops, which can help on lossy last-mile links. See [Layer 4 vs Layer 7](../layer-4-vs-layer-7/).

## Common misconceptions

- **"UDP is faster than TCP."** UDP has less overhead and no setup, but it is not magically faster for bulk transfer. A single TCP flow with good congestion control can fill a link. A careless UDP flow just loses packets.
- **"TCP guarantees my message arrives."** It guarantees delivery of bytes to the peer's kernel, if the connection stays up. If the peer crashes after the acknowledgement but before processing, the application still lost the message. Only an application-level acknowledgement confirms processing. See [Idempotency and the Exactly-Once Myth](../idempotency-and-the-exactly-once-myth/).
- **"TCP preserves message boundaries."** It does not. You must frame messages yourself (length prefixes, delimiters), which is exactly what HTTP and gRPC do.
- **"More bandwidth fixes slow downloads."** For small and medium transfers the limit is RTT and slow start, not bandwidth.
- **"A connection that is open is healthy."** Silent failures leave both ends believing the connection exists. Use timeouts, keep-alives and heartbeats.

## Failure modes in practice

| Symptom | Likely cause | Mitigation |
|---|---|---|
| First request on a connection is slow, later ones fast | Handshake and slow start | Connection pooling, keep-alive, warm connections |
| Many tiny requests are 40 ms slow | Nagle plus delayed ACK | `TCP_NODELAY`, batch writes |
| Random "connection reset" after idle | Load balancer or NAT idle timeout shorter than client keep-alive | Keep-alive interval below the shortest timeout |
| Throughput low on cross-region link despite spare bandwidth | Window or loss limited, high RTT | Window scaling, tuned buffers, BBR, parallel streams |
| Server stops accepting connections | Accept queue full, file descriptor limit | Raise limits, scale out, fix slow accept loop |
| Spike of errors during deploy | Connections drained abruptly | Graceful shutdown, connection draining |
| Voice stutters on UDP | Burst loss or jitter | Jitter buffers, forward error correction, lower bitrate |

> [!warn]
> Do not retry non-idempotent operations on a TCP error without thinking. A timeout does not tell you whether the server processed the request. The write may have succeeded and only the response was lost. Design operations to be safe to retry, using techniques from [API Design: Pagination, Versioning and Idempotency Keys](../api-design-pagination-versioning-and-idempotency-keys/).

> [!example]
> A multiplayer game sends the player's position 30 times per second. Over TCP, one lost packet delays every later position update by at least an RTT (say 100 ms), and the late updates arrive as an old, useless burst. Over UDP the client simply uses the newest position it has. Chat messages and purchases in the same game, however, must not be lost, so the game layers a small reliable channel (or uses TCP) for those only.

> [!note]
> Reliability is always a trade of **latency for certainty**. TCP chooses certainty and ordering. UDP leaves the decision to you. Many modern protocols (QUIC, WebRTC data channels) sit in between by offering selectable reliability per stream.

> [!tip]
> **Interview angle.** When asked "TCP or UDP?" do not answer with a slogan. Ask what happens if a packet is late or lost: is stale data useless (use UDP-style delivery) or is every byte critical (use TCP)? Then add detail: the handshake costs one RTT, slow start limits fresh connections so pool them, HOL blocking is why HTTP/3 uses QUIC over UDP, and DNS uses UDP for single-packet exchanges. If you propose UDP, say who provides reliability, congestion control and ordering, because that is the follow-up question.

## Recap in plain words

- IP can lose, duplicate and reorder packets. TCP repairs that so your program sees a clean byte stream.
- TCP opens with a three-message handshake that costs one round trip before data flows.
- Every byte has a number. The receiver says "I have everything up to N". Missing data is resent.
- The sliding window lets many segments be in flight. Throughput is at most window divided by round-trip time.
- Congestion control starts slow, doubles each round trip, then grows gently, and halves on loss. Fresh connections are slow, so reuse them.
- One lost packet makes everything behind it wait. That is head-of-line blocking.
- TCP does not notice a silently dead peer. Use keep-alives or heartbeats.
- UDP is just ports and a checksum on top of IP. It is the right tool when late data is useless, the exchange is tiny, or you want to build your own reliability.

## Key takeaways

- TCP builds a reliable, ordered byte stream using sequence numbers, acknowledgements, retransmission, a sliding window and congestion control.
- A new TCP connection costs a round trip to open and starts slowly. Throughput is capped by `window / RTT` and by loss. Reuse connections.
- TCP has no message boundaries and cannot detect a silent dead peer: you must add framing and heartbeats.
- Loss stalls everything behind it on a TCP connection (head-of-line blocking), which motivates QUIC.
- UDP is an 8-byte header on top of IP: no connection, no repair, preserved message boundaries, and the freedom to build exactly the behaviour you need.
- Choose by what late or lost data means to your application, not by which sounds faster.

## Check yourself

- Your service calls another service across regions at 80 ms RTT and downloads small 500 KB responses. Customers say it is slow although the link is nearly idle. What are the likely causes, and what would you change?
- A chat app sends text messages and also streams the sender's "typing..." indicator. Which transport, or mix, would you pick for each, and why?
- A client sees "connection reset by peer" only after the app has been idle for a few minutes. What could be sitting in the middle, and what setting would you look at first?

## Further reading

- RFC 9293 (Transmission Control Protocol, the consolidated specification), RFC 768 (UDP), RFC 5681 (TCP Congestion Control), RFC 9000 (QUIC)
- *TCP/IP Illustrated, Volume 1*, W. Richard Stevens
- "Congestion Avoidance and Control", Van Jacobson
- "BBR: Congestion-Based Congestion Control", Cardwell and colleagues
- *High Performance Browser Networking*, Ilya Grigorik
- *Designing Data-Intensive Applications*, Martin Kleppmann (network faults and timeouts)
