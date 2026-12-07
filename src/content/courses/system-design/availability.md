---
title: Availability
summary: Availability is the share of time a system is up and working. Learn to read "the nines", and to design for them.
readTime: 9
tags: [non-functional, nines, redundancy]
---

> [!tldr]
> - **Availability** = the fraction of time a service is *usable*, usually quoted in "nines".
> - Each extra nine cuts allowed downtime by 10×, and costs far more than 10× to achieve.
> - You get availability by **removing single points of failure**: redundancy, failover, health checks.

## What is availability?

If a user opens your app, does it work? Availability is the percentage of time the answer is yes.

```
Availability = Uptime / (Uptime + Downtime)
```

It's usually measured over a window — a month or a year — and measured **from the user's point of view**. A server that's running but returns errors is *down* as far as users care.

## Reading "the nines"

| Availability | Nickname | Downtime per year | Downtime per month |
|---|---|---|---|
| 99% | two nines | 3.65 days | 7.3 hours |
| 99.9% | three nines | 8.77 hours | 43.8 minutes |
| 99.99% | four nines | 52.6 minutes | 4.4 minutes |
| 99.999% | five nines | 5.26 minutes | 26 seconds |

> [!note]
> Look at four nines: **4.4 minutes a month**. A single slow deployment or one botched failover can blow the whole budget. That's why high availability is mostly about *automation* — humans can't react in 4 minutes.

## Availability of components in series and parallel

Real systems are made of parts. How you connect them changes the maths.

**In series** (a request needs *all* of them) availability **multiplies** and gets *worse*:

```diagram
caption: Fig 1 — three 99.9% parts in series are only ≈ 99.7% together
tier: Load balancer|99.9%|traffic
step: 1 then
tier: App server|99.9%|compute
step: 2 then
tier: Database|99.9%|storage
```

`0.999 × 0.999 × 0.999 ≈ 0.997` — you've lost a nine by chaining three parts.

**In parallel** (any one working is enough) failure probabilities multiply, so availability gets *better*:

```diagram
caption: Fig 2 — two redundant 99% servers give 99.99%
tier: Load balancer|always on|traffic
step: 1 either
tier: Server A|99%|compute ; Server B|99%|compute
```

Chance both are down at once = `0.01 × 0.01 = 0.0001`, so availability = `1 − 0.0001 = 99.99%`. Redundancy is the single biggest lever you have.

> [!analogy]
> One lift in a building: when it breaks, nobody gets upstairs. Install two lifts and a breakdown is an inconvenience, not an outage. But the *stairs-only* people, the front door and the power supply are still single points of failure — you have to look at the whole chain.

## How to design for availability

1. **Eliminate single points of failure (SPOFs).** For every box on your diagram ask "if this dies, what happens?" Then add a replica.
2. **Replicate data.** Keep copies of databases in other servers and zones.
3. **Fail over automatically.** Health checks detect failure; a standby takes over without a human.
4. **Spread across failure domains.** Different racks, availability zones, even regions — so one fire or fibre cut doesn't take everything.
5. **Degrade gracefully.** If recommendations are down, still show the product page.
6. **Deploy safely.** Canary and rolling releases, quick rollback.

## Availability vs reliability

They're related but not the same. A system that crashes for one second every hour has 99.97% availability but poor **reliability** — everything in flight during each crash is lost. Availability asks "is it up?", reliability asks "does it do the right thing, consistently?".

## SLI, SLO and SLA

| Term | Meaning | Example |
|---|---|---|
| **SLI** (indicator) | A measurement | % of requests that return non-5xx |
| **SLO** (objective) | Your internal target | 99.95% over 30 days |
| **SLA** (agreement) | A contract with penalties | 99.9% or customers get credits |

Set the SLO *tighter* than the SLA so you notice problems before you owe refunds. The gap between 100% and the SLO is your **error budget** — time you're allowed to spend on risky releases.

> [!tip]
> When an interviewer says "make it highly available", don't just say "add replicas". Name the target ("let's aim for four nines, ≈4 minutes a month"), list the SPOFs on your diagram, and say how each is removed and how failover is detected.

## Key takeaways

- Availability is measured in nines; each nine is 10× less downtime.
- Series dependencies reduce it; parallel redundancy raises it.
- The path to more nines is redundancy + automatic failover + safe deployments.
- Define SLIs and SLOs so "available" is a number, not a feeling.
