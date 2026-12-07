---
title: "How Data Travels: IP and the Network Stack"
summary: Follow one request from your code to a server on another continent, layer by layer, and learn the addressing, routing and physical limits that every design must respect.
readTime: 28
level: Beginner friendly
tags: [networking, ip, tcp-ip, routing, nat, latency]
---

> [!tldr]
> - Networks are built as **layers**. Each layer solves one problem (physical delivery, addressing across networks, reliable streams, application meaning) and wraps the data from the layer above in its own **header**.
> - **IP** gives every machine an address and moves **packets** hop by hop through routers on a best-effort basis: packets can be lost, duplicated, delayed and reordered. Everything reliable is built on top of that.
> - Distance costs time that no engineering can remove. Light in fibre covers roughly 200 km per millisecond, so a round trip between continents costs tens of milliseconds before any server work starts.

## What you'll learn

- Why networks are split into layers, and what each layer is responsible for.
- How a message gets wrapped in headers on the way out and unwrapped on the way in.
- How IP addresses, CIDR blocks, routers and NAT get a packet from your laptop to a server.
- Why the network is unreliable by design, and why distance puts a hard floor under latency.
- How to count round trips and estimate network delay for any design.

## Before you start

Nothing. Start here. If you can read a URL and have called a web API once, you are ready.

## Why this lesson matters

Every system design diagram has arrows between boxes. This lesson is about what an arrow really is.

When you later choose between TCP and UDP, between HTTP versions, or between a load balancer that works at "layer 4" or "layer 7", you are choosing which part of the network stack to use. If the stack is a blur, those choices are guesses. If it is clear, they are reasoned.

We will build the picture slowly. First the big idea (layers), then each layer from the bottom up, then the whole journey of one web request, then the physics that limits speed.

## Concept 1: Layering

### Why do we need this?

Imagine you must send a 5 KB file from your phone to a server 8,000 km away. Between the two machines sit your home Wi-Fi, an internet provider, several other companies' networks, a data center and the server's own network card. Nobody owns the whole path. Nobody planned it for this one file.

Now imagine one giant program that handled everything: radio signals on Wi-Fi, finding a route across fifty networks, resending lost pieces, and understanding that your file is JSON. It would fail for three reasons.

1. **Hardware changes.** Wi-Fi, Ethernet, fibre, 5G and satellite are all different. A protocol welded to one of them dies when that technology does.
2. **The jobs are different.** Pushing a signal across one cable, choosing a route across many networks, and making sure a file arrives complete are three separate problems.
3. **The people are different.** The company running a router should not need to understand your application. Your application should not need to understand their cables.

### What is it?

In plain words: **layering** means splitting the big job of "send data across the world" into a stack of smaller jobs. Each layer does one job and trusts the layer below it to do its own.

Precisely: a **layer** is a set of protocols that offers one service to the layer above and uses the service of the layer below. A **protocol** is just an agreed set of rules for how two machines talk, like a shared etiquette. Each layer talks only to its neighbours, so any layer can be replaced without the others noticing.

> [!analogy]
> Think of posting a parcel. You write a letter (application). You put it in an envelope with a flat number (transport: which program at the address). The envelope goes in a box labelled with the street address (internet: which machine). A courier loads the box on a van for one leg of the journey (link). At each depot the outer wrapping is read and replaced. The letter inside is never opened.

### How does it work?

The internet uses four layers, called the **TCP/IP model**. You will also hear of the seven-layer **OSI model**. OSI is a teaching framework. People borrow its numbers ("layer 4", "layer 7") as shorthand, so we show both.

| Layer (TCP/IP) | OSI number(s) | Job in plain words | Unit of data | Examples |
|---|---|---|---|---|
| Application | 5, 6, 7 | What the data means | message / request | HTTP, DNS, gRPC, SMTP |
| Transport | 4 | Which program on the machine gets it | segment (TCP) / datagram (UDP) | TCP, UDP, QUIC (over UDP) |
| Internet | 3 | Which machine, across many networks | packet | IP, ICMP |
| Link | 1, 2 | Crossing one single cable or Wi-Fi hop | frame | Ethernet, Wi-Fi |

Read the table from the bottom. Link moves bits across one hop. Internet chains hops into a route across the world. Transport picks the right program at the destination. Application gives the bytes meaning.

Your HTTP code never worries about routes. IP never worries about resending. That separation is the whole point.

## Concept 2: Encapsulation, headers and packet size

### Why do we need this?

Each layer needs to attach its own information to the data. The link layer needs a "next hop" address. The internet layer needs the final destination address. The transport layer needs a program number. Where does that information go? It cannot be mixed into your data, or every layer would have to understand every other layer's format.

### What is it?

In plain words: each layer **wraps** the data from above, like putting a letter in an envelope, then the envelope in a box. The receiver unwraps them in reverse order.

Precisely: **encapsulation** is each layer adding its own **header** (a small block of control information, sometimes with a trailer at the end) in front of the data it receives from the layer above. The data is that layer's **payload**.

### How does it work?

Follow your HTTP request down the stack.

```diagram
caption: Fig 1 — encapsulation: each layer wraps the one above in its own header
layout: col
tier: Application|HTTP request: GET /orders|client
step: 1 hand bytes to transport
tier: Transport|TCP header + data = segment|traffic
step: 2 add source and destination IP
tier: Internet|IP header + segment = packet|compute
step: 3 add MAC addresses and checksum
tier: Link|Ethernet header + packet + trailer = frame|network
```

1. The application produces the bytes of the HTTP request.
2. Transport adds a header with port numbers, making a **segment**.
3. The internet layer adds a header with source and destination IP addresses, making a **packet**.
4. The link layer adds a header and trailer for the local hop, making a **frame**. The frame goes onto the wire or radio.
5. The receiver reverses this: strip the frame, strip the IP header, strip the transport header, hand the bytes to the application.

Worked example of the cost. A minimal IPv4 header is 20 bytes. A minimal TCP header is 20 bytes. An Ethernet frame adds about 18 bytes of header and checksum (14 + 4). So even an empty TCP packet on Ethernet carries 20 + 20 + 18 = 58 bytes of overhead. A one-byte keystroke costs 58 bytes on the wire to send one byte of data. This is why protocols made of many tiny messages are wasteful, and why batching matters.

### The maximum transmission unit

Every link has a size limit. The **maximum transmission unit (MTU)** is the largest packet a link will carry. Standard Ethernet is 1,500 bytes.

Subtract the 20-byte IP header and 20-byte TCP header and you get 1,460 bytes of your own data per packet. That number is the **maximum segment size (MSS)**.

Worked example. You send a 1 MB file (1,048,576 bytes) over TCP.

1. Each packet carries up to 1,460 bytes of data.
2. 1,048,576 divided by 1,460 is about 718.2, so you need 719 packets (the last is partly empty).
3. Each packet has 40 bytes of IP and TCP headers: 719 x 40 = 28,760 bytes, about 28 KB.
4. 28 KB out of about 1 MB is under 3 percent overhead.

Now a 100-byte message. The same 40 bytes of header are added to only 100 bytes of data, so the headers are 40 percent as large as the data itself. Big packets are efficient. Tiny ones are not.

### Going deeper: fragmentation and path MTU discovery

What if a packet is bigger than a link's MTU? IPv4 routers may **fragment** it, which means cutting it into pieces that the destination glues back together. Fragmentation is fragile. If any one piece is lost, the whole packet is lost.

Modern systems avoid it with **path MTU discovery**. They send packets marked "don't fragment" and learn the smallest MTU along the path from error messages, which use a helper protocol called **ICMP** (Internet Control Message Protocol, the network's error-reporting channel).

When a firewall wrongly blocks those ICMP messages, you get a classic mystery: small requests work, large ones hang. IPv6 routers never fragment. Only the sender may.

## Concept 3: The link layer, one hop at a time

### Why do we need this?

Before a packet can cross the world, it must first cross the room: from your laptop to your router. Something has to say "this frame is for that specific network card on this local network".

### What is it?

In plain words: the link layer moves data across one local network, such as your Wi-Fi or one cable in a data center. It uses hardware addresses, not internet addresses.

Precisely: every network card has a **MAC address** (media access control address, 48 bits, written like `3c:22:fb:12:ab:cd`) that identifies it on its local network. MAC addresses are flat identifiers, like national ID numbers. They say *who*, not *where*, so you cannot route by them across the world. That is why IP exists.

### How does it work?

Two small helpers make the local network work.

1. **ARP** (Address Resolution Protocol, used with IPv4). Your laptop knows the router's IP address, `192.168.1.1`, but needs its MAC address. It shouts on the local network: "Who has 192.168.1.1? Tell me your MAC." The router answers. Your laptop remembers the answer for a while.
2. **Switches** are boxes that connect many cables on one local network. A switch learns which MAC address lives on which port, and forwards each frame only to the right port. It does not look at IP at all.

The key idea for system design: **a frame lives for exactly one hop**. At every router the old link wrapper is removed and a new one for the next link is attached. The IP packet inside stays almost the same all the way.

## Concept 4: IP addresses and CIDR

### Why do we need this?

MAC addresses cannot be used to route across the world, because they have no structure. Think of a postal system where addresses were random serial numbers: every sorting office would need a list of every person on Earth. Real addresses are hierarchical (country, city, street), so each sorting office only needs to know the next step.

### What is it?

In plain words: an **IP address** is the number that says where a machine is on the internet. The numbers are grouped so that machines in the same network share the same starting digits, just like houses on the same street.

Precisely: an IPv4 address is 32 bits, written as four decimal numbers from 0 to 255 separated by dots, such as `203.0.113.45`. Each number is one byte (8 bits), and 4 x 8 = 32. That allows 2^32, about 4.3 billion, addresses. That is fewer than the number of internet devices, which is the root of several workarounds later in this lesson.

The grouping is written with **CIDR** (Classless Inter-Domain Routing) notation: an address, a slash, and a number. `10.0.0.0/16` means "the first 16 bits are fixed and name the network, the remaining 16 bits name the machines inside it".

> [!analogy]
> An address like `10.0.1.37` is like "Maple Street, house 37". The `/24` tells you how much of the address is the street (the first three numbers) and how much is the house (the last number).

### How does it work?

Here is the intuition before the formula. Each address has 32 bits. If `n` of them are fixed, then `32 - n` bits are free. Each free bit can be 0 or 1, so the number of addresses is 2 multiplied by itself `32 - n` times, written `2^(32-n)`.

Worked examples:

| CIDR block | Fixed bits | Free bits | Addresses in plain words |
|---|---|---|---|
| `10.0.0.0/8` | 8 | 24 | 2^24 = 16,777,216 (the first number is fixed) |
| `10.0.0.0/16` | 16 | 16 | 2^16 = 65,536 (first two numbers fixed) |
| `10.0.1.0/24` | 24 | 8 | 2^8 = 256 (first three numbers fixed; cloud providers reserve a handful) |
| `10.0.1.64/26` | 26 | 6 | 2^6 = 64 |
| `203.0.113.45/32` | 32 | 0 | 2^0 = 1, exactly one machine |

The longer the prefix (the bigger the number after the slash), the smaller the network. You will use this every time you carve a **virtual private cloud (VPC)**, your own private network inside a cloud provider. A `/16` VPC split into `/24` subnets gives 256 subnets (2^8, since 24 - 16 = 8 bits differ) of about 250 usable addresses each.

Some address ranges are **private**, meaning they are not routable on the public internet: `10.0.0.0/8`, `172.16.0.0/12` and `192.168.0.0/16`. Your home network and your company's internal servers use them. `127.0.0.1` is **loopback**, meaning "this machine itself".

## Concept 5: Routing

### Why do we need this?

Your packet is addressed to `198.51.100.10`. Your laptop has no idea where that is. Somebody must decide which direction to send the packet, and again at every junction on the way. No single machine knows the whole internet map.

### What is it?

In plain words: **routing** is each router making a small local decision, "which neighbour is closer to the destination?", until the packet arrives.

Precisely: a **router** is a machine with several network connections and a **routing table**: a list of rules of the form (destination prefix, next hop). For each packet the router finds the rule whose prefix matches the destination address with the **longest match** (the most specific rule) and forwards the packet to that next hop. If nothing more specific matches, it uses a **default route**, which means "send it to my provider".

> [!analogy]
> A mail sorting office does not know where every house is. It knows "mail for this city goes to the north depot". The north depot knows "mail for this street goes to van 12". Each office only knows the next step.

### How does it work?

How to read this diagram: follow the arrows left to right; each box is a router, and each only decides the next hop.

```diagram
caption: Fig 2 — a packet crosses several routers; each only knows the next hop
tier: Your laptop|192.168.1.20|client
step: 1 default route
tier: Home router|NAT, 203.0.113.9|network
step: 2 to ISP
tier: ISP router|longest-prefix match|network
step: 3 across the backbone
tier: Transit router|BGP-learned routes|network
step: 4 into the data center
tier: Edge router|198.51.100.0/24|network
step: 5 to the host
tier: Server|198.51.100.10|compute
```

1. Your laptop has no specific rule for the destination, so it uses its default route and sends the packet to the home router.
2. The home router also uses its default route, handing the packet to the internet provider (ISP).
3. The ISP's router matches the destination against its table and picks the best next hop towards a larger backbone network.
4. Backbone routers do the same, getting closer each time.
5. The last router recognises `198.51.100.0/24` as directly attached and delivers the packet to the server.

Worked example of longest match. A router has three rules:

| Prefix | Next hop |
|---|---|
| `0.0.0.0/0` (everything) | ISP |
| `198.51.0.0/16` | Router B |
| `198.51.100.0/24` | Router C |

A packet for `198.51.100.10` matches all three. The `/24` rule is the most specific, so the packet goes to Router C. A packet for `198.51.7.1` matches the `/16` and the default, so it goes to Router B. A packet for `8.8.8.8` matches only the default, so it goes to the ISP.

### The TTL: preventing endless loops

What if two routers have a mistake and each thinks the other is the way? The packet would bounce forever. To stop this, every IP packet carries a **time to live (TTL)**, a counter (called hop limit in IPv6) that each router reduces by one. At zero the router throws the packet away and sends back an ICMP "time exceeded" message.

The tool `traceroute` uses this on purpose. It sends packets with TTL 1, then 2, then 3, and so on. Each router that discards one reveals itself in the reply, so you learn each router on the path and its delay.

```bash
$ traceroute example.com
 1  192.168.1.1        1.2 ms     # home router
 2  10.20.0.1          8.4 ms     # ISP
 3  203.0.113.1       11.0 ms
 ...
 9  198.51.100.10     71.3 ms     # destination
```

(Numbers illustrative.) Some routers do not answer, shown as `* * *`. Silence does not mean the path is broken.

### Going deeper: how routers learn their tables

Inside one organisation, routers learn routes with protocols such as OSPF. Between organisations, the internet uses **BGP** (Border Gateway Protocol). Each independent network, called an **autonomous system**, announces to its neighbours which address prefixes it can reach. Routes are chosen by business policy as much as by speed.

BGP runs largely on trust. A wrongly announced prefix can pull traffic into a black hole. Several well-known outages, including some very large ones, came from mistaken BGP announcements or withdrawals.

## Concept 6: Best effort, the IP promise

### Why do we need this?

You might assume the network guarantees that what you send arrives. It does not. Knowing this early saves you from a whole class of design mistakes.

### What is it?

In plain words: IP tries its best to deliver each packet, but makes no promises.

Precisely: IP is a **best-effort** service. It offers:

- no guarantee of delivery (router queues overflow and packets are dropped),
- no guarantee of order (two packets may take different routes),
- no guarantee against duplication,
- no guarantee of timing.

### How does it work?

Picture a router as a small post office with a waiting room. Packets arrive, wait in a queue, and leave. When packets arrive faster than they can leave, the queue fills up. The router has nowhere to put the next packet, so it drops it. It does not tell anyone.

This is deliberate. A simple core can run on any hardware and scale enormously. Smarter behaviour belongs at the edges, an idea called the **end-to-end principle**. If you want reliability, you build it above IP. That is the job of the transport layer, covered in [TCP vs UDP](../tcp-vs-udp/).

## Concept 7: NAT, many devices behind one address

### Why do we need this?

There are about 4.3 billion IPv4 addresses and far more devices than that. Your phone, laptop, TV and watch cannot each have a unique public address. The internet needed a way to share.

### What is it?

In plain words: a device at the edge of your home network, usually your router, lends its single public address to everything inside, and keeps notes so replies find the right device.

Precisely: **network address translation (NAT)** rewrites the source address of outgoing packets to the NAT device's public address and a unique **port** (a number that identifies a conversation, explained in the next concept). It keeps a table to rewrite replies back.

> [!analogy]
> A company's reception desk. Many employees make outside calls through one main phone number. The receptionist writes down who called whom, so when a reply comes in she knows which desk to connect.

### How does it work?

1. Your laptop (`192.168.1.20`, port 51000) sends a packet to `198.51.100.10:443`.
2. The router rewrites the source to its public address and a fresh port, `203.0.113.9:40001`, and records the pairing in its table.
3. The server replies to `203.0.113.9:40001`.
4. The router looks up port 40001 in the table, rewrites the destination back to `192.168.1.20:51000`, and forwards it.

| Inside (private) | Translated (public) | Destination |
|---|---|---|
| 192.168.1.20:51000 | 203.0.113.9:40001 | 198.51.100.10:443 |
| 192.168.1.31:51000 | 203.0.113.9:40002 | 198.51.100.10:443 |

Notice that two devices used the same inside port, 51000. The router told them apart by giving them different public ports.

Consequences you will meet in design work:

- **Outbound is easy, inbound is hard.** A NAT only has table entries for connections started from inside. An outside machine cannot just open a connection to your laptop. This is why peer-to-peer apps use tricks like STUN and relays, and why servers in private subnets can reach the internet through a NAT gateway but cannot be reached from it.
- **NAT tables have limits and timeouts.** A NAT gateway has a finite number of ports per destination. Idle connections are forgotten after some minutes, which is why long-lived connections send periodic **keep-alive** messages (tiny "still here" packets).
- **Many users can share one IP.** Rate limiting or banning by IP address can punish a whole office or mobile carrier. Remember this when you design abuse controls.

### IPv6, the long-term fix

IPv6 uses 128-bit addresses, for example `2001:db8::1`. That gives about 3.4 x 10^38 addresses, enough for every device to have a public one without NAT. It also simplifies headers and removes router fragmentation.

Adoption is substantial but uneven. Real systems are **dual-stack**: they listen on both IPv4 and IPv6. Plan for clients arriving over either.

## Concept 8: Ports and the transport layer

### Why do we need this?

An IP address finds a machine. But one machine runs many programs at once: a web server, a database, an SSH service. When a packet arrives, which program should get it?

### What is it?

In plain words: a **port** is a number that picks the program on the machine, like an apartment number inside a building whose street address is the IP.

Precisely: the transport layer adds a 16-bit port number (0 to 65,535) to each segment. Web servers listen on 80 (HTTP) and 443 (HTTPS), SSH on 22, and PostgreSQL by convention on 5432. The client side picks a random high **ephemeral port** (a temporary one) for each connection.

### How does it work?

A conversation is identified by the **four-tuple**: source IP, source port, destination IP, destination port (plus the protocol). A **socket** is the operating-system handle for one end of such a conversation.

Worked example. Two browser tabs on your laptop both talk to `198.51.100.10:443`.

- Tab 1 uses `192.168.1.20:51000` to `198.51.100.10:443`.
- Tab 2 uses `192.168.1.20:51001` to `198.51.100.10:443`.

The tuples differ in one number, so the server sees two separate conversations.

Two practical limits follow:

- A server can hold a very large number of connections on one listening port, because each client's four-tuple differs. The limits are memory, file descriptors (the operating system's handles for open files and sockets) and CPU, not port numbers.
- A client making many connections to **one** destination IP and port can run out of ephemeral ports (roughly 28,000 to 64,000 depending on configuration). Proxies and load balancers hit this, which is one reason they reuse connections to backends.

What the transport layer does besides this is the subject of [TCP vs UDP](../tcp-vs-udp/).

## Concept 9: DNS, the first hop

### Why do we need this?

People remember `api.example.com`. Routers only understand numbers. Something must translate before any packet can be sent.

### What is it?

In plain words: DNS is the internet's phone book. You give it a name, it gives you an IP address.

Precisely: the **Domain Name System** maps names such as `api.example.com` to one or more IP addresses. Answers are cached for a **TTL** (here a different TTL from the packet one: how long the answer may be reused), which the domain owner sets.

### How does it work?

A cold lookup may need several round trips to different servers, so it adds latency. A cached answer is nearly free. For the full story see [Introduction to the Domain Name System](../introduction-to-domain-name-system-dns/).

## Putting it together: what happens when you fetch a URL

Here is the full journey, simplified, for `https://api.example.com/orders` from a laptop on home Wi-Fi.

How to read this diagram: it shows the four big stages left to right, from your app to the server.

```diagram
caption: Fig 3 — one HTTPS request, start to finish
tier: App|builds HTTP request|client
step: 1 resolve name
tier: DNS resolver|api.example.com → IP|network
step: 2 open connection
tier: Transport|TCP handshake, then TLS|traffic
step: 3 packets via routers
tier: Internet path|NAT, ISP, backbone|network
step: 4 deliver to port 443
tier: Server|reads request, replies|compute
```

1. The application asks the OS to resolve `api.example.com`. DNS returns, say, `198.51.100.10`.
2. The OS opens a TCP connection to that address on port 443. This costs one round trip (the handshake). Then [TLS](../tls-and-the-https-handshake/) sets up encryption, costing one more round trip in modern TLS 1.3.
3. The HTTP request is split into segments, wrapped in IP packets, then wrapped in Wi-Fi frames. Your router applies NAT and forwards it.
4. Routers carry it hop by hop. Each hop unwraps and rewraps the link layer and reduces the TTL.
5. The server's network card receives the frame, the kernel strips the headers, rebuilds the byte stream, and hands the bytes to the web server program listening on port 443.
6. The reply travels back by the same logic, possibly along a different route.

Count the round trips before the **first byte of the response** arrives: about 1 for DNS (if not cached), 1 for TCP, 1 for TLS 1.3, and 1 for the request and response themselves. That is about four round trips on a first visit. Later visits can reuse the connection and skip most of them.

## Concept 10: Latency and the physics you cannot negotiate with

### Why do we need this?

Developers often try to speed up slow pages by tuning code. But sometimes the code takes 5 ms and the network takes 300 ms. You cannot fix that with a better algorithm.

### What is it?

In plain words: **latency** is how long one trip takes. A **round trip time (RTT)** is the time for a message to go to the other side and the reply to come back. Light is fast, but not infinitely fast, and the Earth is big.

Precisely: signals in optical fibre travel at roughly two-thirds the speed of light in vacuum, about 200,000 km per second, which is 200 km per millisecond. That sets a hard floor.

### How does it work?

Worked example, step by step. New York to London is roughly 5,570 km in a straight line.

1. One way in fibre takes at least 5,570 / 200, which is about 28 ms.
2. A round trip doubles that: at least 56 ms.
3. Real cables do not follow straight lines and routers add queuing, so measured round trips are typically 65 to 80 ms.
4. If a page needs four round trips before its first byte, that is 4 x 70 = 280 ms, more than a quarter of a second, spent on distance alone before the server does anything.

| Path | Typical round-trip time (order of magnitude) |
|---|---|
| Same machine (loopback) | well under 0.1 ms |
| Same data center | about 0.1 to 1 ms |
| Same region, different availability zone | about 1 to 2 ms |
| Same continent | roughly 20 to 60 ms |
| Across an ocean | roughly 60 to 150 ms |

An **availability zone** is a separate data center building inside a cloud region. These are order-of-magnitude figures. Measure your own paths.

Two lessons follow for design:

- **Bring data and computation closer to users** (CDNs, regional deployments, caches). You cannot make light faster, but you can shorten the distance.
- **Reduce the number of round trips**, not just the number of bytes. A chatty design that makes ten sequential calls across an ocean wastes about 10 x 70 = 700 ms even if every payload is tiny. This is why connection reuse, HTTP/2 multiplexing and batching exist.

### Going deeper: bandwidth versus latency

**Bandwidth** is how many bits per second a link carries. Latency is how long one bit takes. They are different. A truck full of hard drives has enormous bandwidth and terrible latency. For small requests latency dominates. For big transfers bandwidth does.

The product of the two is the **bandwidth-delay product**: how much data must be "in flight" to keep a long, fast pipe full. For example, 1 Gbit/s is 125,000,000 bytes per second, and at an 80 ms round trip that is 125,000,000 x 0.08 = 10 MB in flight. We will use this again in TCP.

## Failure modes in practice

| Symptom | Usual cause | What to check |
|---|---|---|
| Name does not resolve | DNS misconfiguration, expired record, resolver down | `dig`, `nslookup`, try another resolver |
| Connection timed out | Packets dropped: firewall, security group, route missing, host down | `traceroute`, check security rules |
| Connection refused | Host reachable but nothing listening on that port | service status, port number |
| Small requests work, large hang | MTU problem, ICMP blocked | lower MTU/MSS, allow ICMP "fragmentation needed" |
| Works from inside, not outside | Private address or missing NAT / public route | subnet route tables, security groups |
| Intermittent resets after idle | NAT or firewall dropped an idle connection | keep-alives, shorter idle timeouts |
| Whole region unreachable | BGP or provider incident | multi-provider monitoring, failover |

The difference between **timeout** and **refused** is worth memorising. Refused means a machine answered "nobody here on that port", which is a quick, definite answer. A timeout means silence, which could be anything between you and the destination, and it makes you wait. This matters when you design timeouts and retries, covered in [Timeouts and Retries with Backoff](../timeouts-and-retries-with-backoff/).

## Common misconceptions

- **"The internet delivers my message."** IP makes a best effort per packet. The reliability you rely on is added by TCP or by your application.
- **"An IP address identifies a person or a device."** Through NAT, one address can be thousands of users. Through mobile networks, one device changes addresses often.
- **"Packets take the same path."** Not necessarily. Routes change, and parallel paths are used. Never assume packets arrive in order at the IP level.
- **"Faster internet means lower latency."** A faster plan raises bandwidth. Latency is dominated by distance and hops.
- **"Layer 7 is always better than layer 4."** Higher layers know more but cost more to process. We use that trade-off in [Layer 4 vs Layer 7](../layer-4-vs-layer-7/) load balancing.

## How real systems use this

- **Cloud networks** (a VPC) are CIDR blocks you divide into subnets. Route tables decide which subnets reach the internet through an internet gateway, and which only through a NAT gateway.
- **Load balancers** work at different layers: some route by IP and port, others read HTTP. See [Introduction to Load Balancers](../introduction-to-load-balancers/).
- **Anycast** announces the same IP prefix from many locations via BGP, so each client's packets reach the nearest one. Large DNS providers and CDNs use it to bring services close to users and to absorb attacks.
- **Content delivery networks (CDNs)** exist almost entirely because of the physics section: if the server is 150 ms away, put a copy 10 ms away.

> [!warn]
> Engineers regularly blame the application for slowness that is really the path: a cross-region database call in the middle of a request, a NAT gateway saturated at its port limit, or a chatty service making dozens of sequential network calls. Always ask "how many network hops and round trips does one user action cause?" before profiling code.

> [!note]
> Memorise this chain: **name, then IP address (DNS), then route (IP), then port (transport), then process (application)**. Almost every networking question you meet can be located on it.

> [!example]
> A team deploys an API to a private subnet and cannot call a third-party payment service. Pings to the internet fail. The cause is not DNS or TLS but routing: the private subnet's route table has no default route to a NAT gateway. Adding `0.0.0.0/0 → NAT gateway` fixes outbound calls while still keeping the server unreachable from the outside, exactly the behaviour NAT gives.

> [!tip]
> **Interview angle.** You will rarely be asked to recite layers, but you will be asked "what happens when I type a URL?" or to justify putting a service in another region. A strong answer names the steps (DNS, TCP, TLS, HTTP), counts round trips, and uses numbers: "one round trip across the Atlantic is about 70 ms, so a design that needs five sequential calls pays 350 ms before compute; I'd use a regional replica or a CDN." Mention NAT when discussing private subnets or IP-based rate limits, and mention that IP is best-effort so reliability is the transport's or application's job.

## Recap in plain words

- A network is built in layers so each layer can do one job and be replaced without breaking the others.
- Each layer wraps your data in its own header on the way out, and the receiver unwraps them in reverse.
- A frame lasts one hop. A packet carries the final destination across many hops.
- An IP address names a machine. The CIDR number after the slash says how many leading bits name the network.
- Routers do not know the whole path. Each one picks the next hop using the most specific matching rule.
- IP can lose, duplicate and reorder packets. Anything reliable is built above it.
- NAT lets many private devices share one public address, which makes outbound easy and inbound hard.
- Ports pick the program on a machine. A conversation is the four-tuple of IPs and ports.
- Light in fibre travels about 200 km per millisecond, so distance sets a floor on latency. Count round trips.

## Key takeaways

- Layers separate concerns: link (one hop), internet (host to host), transport (process to process), application (meaning). Each wraps the layer above's data in a header.
- IP is best-effort: packets can be lost, duplicated or reordered. Reliability is built above it.
- CIDR notation `a.b.c.d/n` means n fixed bits; a `/n` block has 2^(32-n) addresses. Private ranges and NAT keep IPv4 going; IPv6 removes the shortage.
- Routers forward by longest-prefix match using only local knowledge; BGP stitches independent networks together.
- Latency is bounded by physics: about 200 km per millisecond in fibre. Count round trips, not just bytes.
- MTU, NAT timeouts, and port exhaustion are the classic hidden failure modes.

## Check yourself

- A teammate says "our API is slow because of our code" but the server logs show 5 ms of work per request while users see 400 ms. What would you measure next, and why?
- Your service in a private subnet can call the internet but cannot be called from it. Which mechanism explains this, and what would you change to make a server in that subnet reachable?
- You must design a feature that makes eight sequential calls between a user's phone in Europe and a server in North America. How would you reduce the delay without changing the server code's speed?

## Further reading

- *Computer Networking: A Top-Down Approach*, Kurose and Ross
- *TCP/IP Illustrated, Volume 1*, W. Richard Stevens (and later editions by Kevin Fall)
- RFC 791 (Internet Protocol), RFC 4632 (CIDR), RFC 1918 (Address Allocation for Private Internets), RFC 8200 (IPv6)
- *Designing Data-Intensive Applications*, Martin Kleppmann, chapter on the trouble with distributed systems (unreliable networks)
- "End-to-End Arguments in System Design", Saltzer, Reed and Clark
