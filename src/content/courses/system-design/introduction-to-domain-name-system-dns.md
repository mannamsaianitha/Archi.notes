---
title: Introduction to Domain Name System (DNS)
summary: DNS is the internet's phone book. It turns a name people remember into an IP address that machines can reach.
readTime: 8
tags: [network, dns, latency]
---

> [!tldr]
> - Computers talk using **IP addresses**; people prefer **names** like `example.com`.
> - **DNS** is a distributed, hierarchical database that maps names to IPs.
> - Heavy **caching** at every layer makes it fast, and the **TTL** controls how stale an answer may be.

## Why do we need DNS?

Servers are reached by IP address (`93.184.216.34`). Nobody wants to memorise those, and addresses change when you move hosts. DNS adds a **layer of indirection**: you keep the same name, and change what it points to.

> [!analogy]
> Your phone's contacts list. You tap "Mum", not a 10-digit number. If she changes her number, you update one contact and nothing else about how you call her changes.

## The hierarchy

DNS is not one giant server. It's a tree, read right to left in a name:

```diagram
caption: Fig 1 — resolving www.example.com walks down the hierarchy
tier: Client|stub resolver|client
step: 1 ask
tier: Recursive resolver|your ISP or 8.8.8.8|network
step: 2 ask in turn
tier: Root server|knows .com servers|network ; TLD server (.com)|knows example.com's server|network ; Authoritative server|owns the real answer|network
```

- **Root servers** know who runs each top-level domain (`.com`, `.org`, `.in`…).
- **TLD servers** know who is authoritative for each domain under them.
- **Authoritative servers** hold the actual records for `example.com`.
- The **recursive resolver** does the legwork for you and **caches** the answer.

## Common record types

| Record | Purpose | Example |
|---|---|---|
| **A** | Name → IPv4 | `example.com → 93.184.216.34` |
| **AAAA** | Name → IPv6 | `example.com → 2606:2800:…` |
| **CNAME** | Alias to another name | `www → example.com` |
| **MX** | Mail servers | `mail.example.com` priority 10 |
| **NS** | Which servers are authoritative | `ns1.example.net` |
| **TXT** | Free text, often verification | SPF, domain ownership |

## Caching and TTL

Walking the hierarchy on every request would be slow. So every answer carries a **TTL** (time to live) in seconds, and each layer — browser, OS, resolver — keeps it that long.

- **Long TTL** (hours): fewer lookups, faster, but changes spread slowly.
- **Short TTL** (seconds–minutes): quick failover and migration, but more lookups.

> [!tip]
> Before a planned migration, lower the TTL a day ahead, make the change, then raise it again. In interviews, mention that DNS-based failover is limited by TTL and by resolvers that ignore it.

## DNS as a system-design tool

DNS isn't just lookup. Authoritative servers can return **different answers** to different people:

- **Round-robin DNS**: return several IPs in rotation — crude load distribution.
- **Geo-DNS**: send each user to the nearest data center.
- **Health-checked DNS**: stop returning an IP that fails checks.

It's a first line of global load balancing — covered with proper load balancers in the next module.

## Key takeaways

1. DNS maps names to IPs through a root → TLD → authoritative hierarchy.
2. Caching and TTLs make it fast, and make changes slow to propagate.
3. It can steer traffic by location and health, but only as quickly as TTLs allow.
