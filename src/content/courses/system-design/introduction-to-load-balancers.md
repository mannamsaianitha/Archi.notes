---
title: Introduction to Load Balancers
summary: When one server can't keep up, you add more. A load balancer is the traffic cop that decides which server gets each request.
readTime: 10
tags: [traffic, scalability, availability]
---

> [!tldr]
> - A load balancer (LB) sits between clients and a **pool of servers** and spreads requests across them.
> - It gives you **scalability** (add servers), **availability** (skip dead servers) and **performance** (use idle capacity).
> - It can sit at several tiers: in front of web servers, app servers and even databases.

## The problem: one server has a ceiling

Every server has limits: CPU, memory, network bandwidth, open connections. Imagine a single server that handles **1,000 requests per second**. On a normal day you get 600, and life is good. Then a marketing email goes out and you get 3,000. The server queues requests, replies slow down, then it falls over — and **everyone** gets an error, not just the extra 2,000.

There are two ways out:

| Approach | What you do | Limit |
|---|---|---|
| **Vertical scaling** (scale up) | Buy a bigger machine | There's a biggest machine, and it's one point of failure |
| **Horizontal scaling** (scale out) | Add more ordinary machines | Needs something to share the traffic among them |

Horizontal scaling is the cheaper, safer path — and that "something" is the load balancer.

## Where does it sit?

Requests reach the load balancer first. It checks which servers are healthy, picks one using an **algorithm**, and forwards the request. The client only ever knows one address — the LB's.

```diagram
caption: Fig 1 — health checks keep traffic away from Server C
tier: Clients|browsers & apps|client
step: 1 request
tier: Load balancer|one public address|traffic
step: 2 pick a healthy one
tier: Server A|healthy|compute ; Server B|healthy|compute ; Server C|failed health check|down
```

Notice what the client does **not** see: how many servers there are, or that Server C is down. That invisibility is what lets you add, remove and replace servers without anyone noticing.

> [!analogy]
> A supermarket manager opening checkout lanes and pointing each shopper to the shortest queue — and closing a lane the moment its till breaks. Shoppers just walk in; they never think about which till they'll get.

## What it actually gives you

- **Scalability.** Need more capacity? Add servers behind the LB. Traffic drops? Remove some. Clients notice nothing.
- **Availability.** The LB sends periodic **health checks** (for example `GET /health` every 5 seconds). A server that fails a few in a row is taken out of rotation, and put back when it recovers.
- **Performance.** Work goes to servers with spare capacity, so no one server becomes the slow one.
- **Safer deployments.** Drain one server, upgrade it, put it back, repeat — zero downtime.
- **Security boundary.** Backend servers can live on private IPs; only the LB is exposed. It can also terminate TLS so servers don't each need certificates.

## How does it pick a server?

The LB's decision rule is a **load-balancing algorithm**.

| Algorithm | How it picks | Good when | Watch out |
|---|---|---|---|
| **Round robin** | A, B, C, A, B, C… | Servers are identical, requests are similar | Ignores that some requests are heavy |
| **Weighted round robin** | Like round robin, but bigger servers get more turns | Mixed hardware | Weights need maintenance |
| **Least connections** | Server with fewest active connections | Requests vary a lot in duration | Needs connection tracking |
| **Least response time** | Fastest recent responder | Latency matters most | Noisy under bursts |
| **IP hash** | `hash(client IP) % N` | You want the same client on the same server | Adding a server reshuffles everyone |
| **Consistent hashing** | Hash ring | Caches and sticky data | More complex to build |

A tiny round-robin picker looks like this:

```python
class RoundRobin:
    def __init__(self, servers):
        self.servers = servers
        self.i = 0

    def pick(self):
        healthy = [s for s in self.servers if s.healthy]
        if not healthy:
            raise RuntimeError("no healthy servers")
        server = healthy[self.i % len(healthy)]
        self.i += 1
        return server
```

> [!example]
> Three servers, requests arrive as R1…R6. Round robin sends R1→A, R2→B, R3→C, R4→A, R5→B, R6→C. Now suppose R1 and R4 are huge file uploads: Server A is busy twice over while B and C idle. **Least connections** would have noticed A was loaded and steered R4 elsewhere.

## Layer 4 vs Layer 7

Load balancers work at different levels of the network stack.

| | **Layer 4 (transport)** | **Layer 7 (application)** |
|---|---|---|
| Sees | IPs, ports, TCP/UDP | Full HTTP: URL, headers, cookies |
| Decides by | Connection info only | Content — `/api/*` to one pool, `/images/*` to another |
| Speed | Faster, lighter | Slower, but smarter |
| Can do | Simple forwarding | TLS termination, routing, rewrites, caching |

Most web systems use L7 at the edge for its routing power, and sometimes L4 inside for raw speed.

## Sticky sessions and stateless servers

If a server stores your login session **in its own memory**, the next request must return to the same server — so the LB uses **sticky sessions** (a cookie or IP hash pins you to one server). That works, but it weakens balancing and loses sessions if that server dies.

The cleaner design: keep servers **stateless** and put session data in a shared store such as a cache or database. Then *any* server can handle *any* request, and the LB is free to balance perfectly.

## Is the load balancer a single point of failure?

Good catch — you've just moved the single point of failure from the server to the LB. The fix is to run **more than one**:

```diagram
caption: Fig 2 — an active–passive LB pair removes the single point of failure
tier: Clients|via DNS|client
step: 1 traffic
tier: LB active|owns the virtual IP|traffic ; LB standby|heartbeat watching|traffic
step: 2 route
tier: Server A|healthy|compute ; Server B|healthy|compute
```

The standby watches the active LB with a **heartbeat**. If it goes silent, the standby takes over the shared (virtual) IP within seconds. Cloud providers do this for you behind a single managed endpoint.

> [!tip]
> In an interview, after you draw a load balancer, say out loud: *"This is now a potential single point of failure, so I'd run an active–passive pair (or use a managed multi-AZ LB)."* It shows you think about failure, not just the happy path.

## Software vs hardware vs managed

- **Hardware LBs** (dedicated appliances): very fast, expensive, rigid.
- **Software LBs** (NGINX, HAProxy, Envoy): flexible and cheap, run on commodity machines.
- **Managed cloud LBs** (AWS ELB/ALB/NLB, GCP Cloud Load Balancing): no machines to run, scale automatically, multi-zone by default.

## Key takeaways

1. A load balancer hides a pool of servers behind one address.
2. Health checks are what make it improve **availability**, not just spread load.
3. Pick the algorithm to match your traffic: round robin for uniform, least-connections for uneven.
4. Prefer stateless servers; use sticky sessions only when you must.
5. Always mention redundancy for the LB itself.

Next up: how load balancing works **globally** across regions, and locally inside a data center.
