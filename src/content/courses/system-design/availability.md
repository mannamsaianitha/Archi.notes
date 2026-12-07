---
title: Availability
summary: Availability is the share of time, or the share of requests, that your system works for users. Learn to read the nines, do the series and parallel maths, and see why redundancy alone never gets you there.
readTime: 24
level: Beginner friendly
tags: [availability, nines, redundancy, MTBF, MTTR, non-functional]
---

> [!tldr]
> - **Availability** is the fraction of time (or of requests) in which a service does its job for users. It is quoted in "nines": 99.9% is three nines.
> - Components **in series** multiply their availabilities and lose nines. Components **in parallel** multiply their *unavailabilities* and gain nines, but only if their failures are independent.
> - Availability equals `MTBF / (MTBF + MTTR)`. Shrinking repair time is usually cheaper than preventing failure, which is why automation matters more than heroics.

## What you'll learn

- What "available" really means, and why "is it up?" is not a yes-or-no question.
- How to read "the nines" and turn a percentage into minutes of allowed downtime.
- How to predict the availability of a whole system from its parts (series and parallel).
- Why two copies of a server are often not as safe as the maths says.
- The two levers that create availability: failing less often and recovering faster.

**Before you start:** nothing is required. If you want the bigger picture of why we list requirements like this one, read [requirements: functional and non-functional](../requirements-functional-and-non-functional/) first.

## The idea in one story

Picture a small shop that sells phone chargers online. At 2 p.m. the product pages load, but checkout shows an error to 40 out of every 100 customers. Is the shop "up"? The server is running. The health check is green. The dashboard says "all systems operational". Yet people cannot buy anything.

Now picture the same shop vanishing for 90 seconds at 3 a.m. while a database switches over to a backup. Almost nobody notices.

Which problem is worse? The first one, clearly. But a simple "up or down" light would call the first case fine and the second case an outage. We need a better way to talk about it. That better way is **availability**, and this lesson builds it step by step.

## 1. What availability means

### Why do we need this?

Without a clear definition, every team uses its own gut feeling. The engineer says "we are fine, the servers are running". The customer says "your site is broken, I cannot pay". Both are honest, and they disagree.

Think of a restaurant. The lights are on and the door is open, but the kitchen has no gas. Is the restaurant "open"? For a hungry customer, no. What matters is whether the customer can get what they came for.

We also need a number. You cannot promise, budget, or improve something you cannot measure.

### What is it?

In plain words: **availability is how often the service works when a user tries to use it.**

The precise definition: **availability** is the proportion of a measurement window during which a service is able to perform its required function for users.

An analogy: a bus that is supposed to run every day. If it ran on 29 days out of 30, its availability is about 96.7%. It does not matter that the engine was fine. If you could not ride it, it was not available.

### How does it work?

There are two common ways to count it.

**Time-based availability** asks how much of the time the service was up:

```
Availability = Uptime / (Uptime + Downtime)
```

**Request-based availability** (also called the success ratio) asks what share of requests succeeded:

```
Availability = Successful requests / Valid requests
```

A tiny worked example for each:

- Time-based. A service is checked over a 30-day month, which is 43,200 minutes. It was down for 43 minutes. Uptime is 43,200 - 43 = 43,157 minutes. Availability is 43,157 / 43,200 = 0.999 (99.9%).
- Request-based. In one hour, users sent 10,000 valid requests and 9,500 succeeded. Availability is 9,500 / 10,000 = 0.95 (95%). The service never fully went "down", but 5% of users had a bad hour.

Request-based counting is usually better for large internet services. A partial outage is neither "up" nor "down", and counting requests captures that. It also gives busy moments more weight than quiet ones, which matches what users feel. Time-based counting is simpler and is what most contracts and cloud provider tables use, so you should know both.

Two rules keep the number honest:

1. **Measure from the user's side.** A server that is alive but returns an HTTP 500 error is down. A request that takes 40 seconds is, for most products, also down. Decide what "working" means (a correct answer, within a time limit) before you measure.
2. **State the window.** "99.9%" means very different things over a day, a month or a year. Monthly and rolling 30-day windows are common.

> [!note]
> Availability describes the *outcome* users see. It says nothing about how you got it. A system can score well because it is well built, or because the month happened to be quiet. Whenever you hear an availability number, ask: over which window, measured where, counting what as a failure?

### Going deeper

Where you measure matters. A health check inside your own data centre can be green while users on the internet cannot reach you (for example, a broken DNS record). The best measurements are **user-facing probes** (a robot that really tries to log in and buy something every minute) and the **real-traffic success ratio** from your load balancer. Internal checks are useful for debugging but are poor judges of availability.

## 2. Reading the nines

### Why do we need this?

Availability numbers cluster very close to 100%. 99.9% and 99.99% look almost the same on paper, but one allows ten times more downtime than the other. Our eyes do not see that. We need a way to turn the percentage into something we can feel, like minutes.

Think of a school with a 99% attendance promise. That sounds great until you realise it allows about 2 absent days in a 200-day school year. Percentages hide the real size of the gap.

### What is it?

In plain words: **"the nines" are a shorthand for how many 9s come first in the percentage.** 99.9% has three nines. 99.99% has four.

The precise idea: because the numbers sit near 100%, we count the leading nines and convert the figure into **allowed downtime**: how long the service may be down in a window and still meet its target.

An analogy: think of a monthly phone data limit. You are not told "you may use 97% of your data". You are told "you have 10 GB". Downtime allowance is the same: a budget you can spend.

### How does it work?

The intuition first: downtime is whatever is *not* availability. If availability is 99.9%, then 0.1% of the window may be bad. Multiply that by the length of the window:

```
Allowed downtime = (1 - availability) x window
```

Worked example. Target: 99.9% over a 30-day month.

1. A 30-day month has 30 x 24 x 60 = 43,200 minutes.
2. The "not available" share is 1 - 0.999 = 0.001.
3. Allowed downtime = 0.001 x 43,200 = 43.2 minutes.

Doing this for several targets, using a 365.25-day year (8,766 hours) and a 30-day month:

| Availability | Nines | Downtime per year | Downtime per 30-day month | Downtime per week |
|---|---|---|---|---|
| 99% | two | 3.65 days | 7.2 hours | 1.68 hours |
| 99.5% | two and a half | 1.83 days | 3.6 hours | 50.4 minutes |
| 99.9% | three | 8.77 hours | 43.2 minutes | 10.1 minutes |
| 99.95% | three and a half | 4.38 hours | 21.6 minutes | 5.0 minutes |
| 99.99% | four | 52.6 minutes | 4.3 minutes | 1.0 minute |
| 99.999% | five | 5.26 minutes | 26 seconds | 6.0 seconds |
| 99.9999% | six | 31.6 seconds | 2.6 seconds | 0.6 seconds |

Three facts fall out of this table.

**Each nine divides allowed downtime by ten.** Going from 99.9% to 99.99% does not make you "a bit better". It cuts your monthly budget from 43 minutes to 4.3.

**Past three nines, humans are too slow.** A typical on-call response means an alert fires, a person notices, opens a laptop, reads dashboards and decides what to do. That easily takes 10 to 20 minutes. One slow response can eat a four-nines monthly budget completely. So four nines and beyond essentially needs automatic detection and automatic recovery.

**Cost grows faster than benefit.** Each extra nine usually needs another layer of redundancy, more testing, more people, and tighter limits on how quickly you may change things. The business value of going from 99.99% to 99.999% is often tiny, because users' own phones and networks fail far more often than five minutes a year. Choose the target that fits the product, not the highest number you can say out loud.

How to read this diagram: read it top to bottom; each box is a target, and each arrow names the extra engineering needed to climb to the next level.

```diagram
caption: Fig 1 - what each nine buys you. Every step down the ladder is ten times less downtime and much more engineering.
layout: col
tier: 99% (two nines)|3.65 days per year|down
step: 1 add redundancy, health checks
tier: 99.9% (three nines)|8.8 hours per year|compute
step: 2 add automatic failover and safe deploys
tier: 99.99% (four nines)|52 minutes per year|traffic
step: 3 add multi-zone, automated recovery, no human in the loop
tier: 99.999% (five nines)|5 minutes per year|storage
```

> [!example]
> A team promises 99.99% monthly availability for an internal API. A bad release breaks it for 6 minutes on the 12th. The monthly budget was 4.3 minutes, so the target is already missed, even though the service was fine for the other 43,194 minutes. One incident decided the whole month. This is why release safety is an availability topic, not a separate one.

### Going deeper

The "error budget" idea turns this table into a management tool: if your target is 99.9%, you have 43 minutes to "spend" per month on risky launches and unlucky incidents. When the budget is gone, you slow down changes. We build that out in [SLIs, SLOs, SLAs and error budgets](../slis-slos-slas-and-error-budgets/).

## 3. Components in series: why chains lose nines

### Why do we need this?

A single request rarely touches only one machine. It passes through a load balancer, an app server, a cache, a database and maybe a payment provider. Each of those can fail. So when someone asks "how available is our system?", the honest answer needs a way to combine the parts.

Without that, teams build long chains of "very reliable" parts and are surprised that the whole thing is not.

### What is it?

In plain words: **in series means every part must work for the request to succeed.** It is like a string of old-fashioned Christmas lights wired one after another: if one bulb dies, the whole string goes dark.

The precise rule: for components in series, the system works only if all components work. If their failures are independent (one failing does not make another more likely to fail), the availabilities **multiply**:

```
A_series = A1 x A2 x ... x An
```

### How does it work?

The intuition: each part is a "gate" that lets through only part of the traffic. A gate that lets through 99.9% of requests, followed by another that lets through 99.9% of those, lets through a bit less than 99.9% overall.

How to read this diagram: a request travels left to right and must pass through every box, so the chain is only as good as all of them combined.

```diagram
caption: Fig 2 - a request that needs all three tiers. The product is lower than the weakest part.
tier: Load balancer|99.99%|traffic
step: 1 then
tier: App server|99.95%|compute
step: 2 then
tier: Database|99.9%|storage
```

Worked example. A load balancer at 99.99%, an app tier at 99.95% and a database at 99.9%:

1. Write them as decimals: 0.9999, 0.9995 and 0.999.
2. Multiply: 0.9999 x 0.9995 = 0.99940005. Then 0.99940005 x 0.999 = 0.998401.
3. So the system is about 99.84% available.
4. The unavailable share is 1 - 0.9984 = 0.0016. Over a year (8,766 hours) that is about 14 hours of downtime. The database alone would have allowed only 8.8 hours.

Two lessons here:

- The whole is **always worse than the worst part** (or equal, if every other part is perfect).
- A quick mental shortcut: when the unavailabilities are small, they roughly **add**. 0.01% + 0.05% + 0.1% = 0.16%. That matches the 0.16% we computed.

Series chains also grow quietly through **dependencies** (other services your service calls). Say your service calls ten internal services on every request, each at 99.9%:

```
0.999^10 = 0.990   (about 99.0%)
```

Ten three-nines services give you only two nines. A fan-out of 100 calls at 99.99% each gives `0.9999^100 = 0.990`, again about 99%. This is why large systems cannot just "inherit" the availability of their parts. Every **hard dependency** (one you cannot work without) taxes your availability, so dependency count is a design metric.

> [!warn]
> Soft versus hard dependencies matter. If recommendations fail and the product page still loads without them, recommendations are a **soft dependency** and sit *outside* the series chain. Turning hard dependencies into soft ones, using caching, default values and [graceful degradation](../graceful-degradation/), is one of the highest-value availability moves you have.

### Going deeper

The multiplication rule assumes independence. In real chains, failures often arrive together (a bad deploy that hits two services at once), which usually makes the true figure for the chain slightly *better* than the product but makes the worst days much worse. Treat the product as a planning number, not a promise.

## 4. Components in parallel: how copies add nines

### Why do we need this?

Series maths is bad news: more parts means less availability. We need a way to push the other direction. The classic answer is to keep spare copies, so one failure does not stop the show.

Think of a hospital with a backup generator. The mains power is good, but not perfect. With a generator, the hospital only goes dark if the grid *and* the generator fail at the same moment, which is far less likely.

### What is it?

In plain words: **in parallel means the request needs at least one of several copies to work.** The service is down only if every copy is down at once.

The precise rule: for redundant components in parallel, **unavailabilities multiply**:

```
A_parallel = 1 - (1 - A1) x (1 - A2) x ... x (1 - An)
```

Here `(1 - A)` is the chance that a copy is down.

### How does it work?

The intuition: if one server is down 1 day in 100, and a second server is down 1 day in 100 *independently*, then the chance that both are down on the same day is 1 in 100 times 1 in 100, which is 1 in 10,000.

How to read this diagram: the load balancer sends each request to any healthy server, so the tier only fails when both servers are down together.

```diagram
caption: Fig 3 - two redundant 99% servers behind a balancer. Both must fail together for the tier to be down.
tier: Load balancer|routes around failures|traffic
step: 1 either one is enough
tier: Server A|99%|compute ; Server B|99%|compute
```

Worked example:

1. Each server is up 99% of the time, so it is down 1% of the time, which is 0.01.
2. Both down at once: 0.01 x 0.01 = 0.0001.
3. Tier availability: 1 - 0.0001 = 0.9999, which is 99.99%.

Two mediocre servers deliver four nines. Three give 1 - 0.01^3 = 99.9999%. The gain per extra copy is huge at first, then flattens, because other things start to dominate (see "Going deeper" below).

> [!analogy]
> Two parachutes packed by the same person on the same morning are not two independent safety systems. If the packer misunderstood one step, both fail the same way. Real independence needs different people, different checks and ideally different designs.

### Going deeper

**What if you need more than one survivor?** Often one server cannot carry the whole load. Suppose you need **at least 2 of 3** servers (each 99% available) to handle peak traffic. This is called a **k-of-n** system. Let `p = 0.99` (up) and `q = 0.01` (down):

```
P(all 3 up)        = p^3      = 0.970299
P(exactly 2 up)    = 3 p^2 q  = 3 x 0.9801 x 0.01 = 0.029403
A (at least 2 up)  = 0.970299 + 0.029403 = 0.999702  (about 99.97%)
```

The "3" in front of the second line counts the three ways that exactly one server can be the one that is down. Compare with the 1-of-2 case (99.99%): needing more survivors pulls availability down. When each survivor must carry a bigger share, you need more spare servers to keep the same nines. This is the **N+1** idea (enough servers for the load, plus at least one spare). More in [redundancy and failover](../redundancy-and-failover/).

**The independence assumption, and why it is dangerous.** The parallel formula quietly assumes the copies fail *independently*. Real copies often share fate:

- They run the **same software**, so one bug crashes both.
- They receive the **same deploy**, so one bad config hits both.
- They sit in the **same rack, zone or power feed**.
- They depend on the **same upstream** service (DNS, login, database).

Add a shared cause to the example. Each server is down 1% of the time (0.01), but 0.0005 of that is a shared cause that takes both down together, such as a bad release or a zone outage. The independent part for each server is 0.0095. The chance both are down:

```
0.0005 (shared)  +  0.0095 x 0.0095 (independent coincidence)
= 0.0005 + 0.00009
= 0.00059     -> availability about 99.94%, not 99.99%
```

A small shared cause turned four nines into just under three and a half. Redundancy still helped (99% became 99.94%), but the shared failure dominates. The rule of thumb: *the availability of a redundant group is limited by its common-mode failures, not by its individual ones.* A big part of availability engineering is hunting for things that two "independent" copies secretly share.

How to read this diagram: top to bottom, two servers that look separate both lean on the same login service and the same database, so those shared boxes decide the real availability.

```diagram
caption: Fig 4 - redundant servers that share a deploy, a zone and a database are one failure waiting to happen.
layout: col
tier: Server A|zone 1|compute ; Server B|zone 2|compute
step: 1 both call
tier: Shared auth service|one deploy, one config|down
step: 2 and both write to
tier: Single database|the real series element|storage
```

## 5. Where availability comes from: MTBF and MTTR

### Why do we need this?

The nines tell you the *result*. They do not tell you what to *do*. If your service is at 99.9% and the goal is 99.99%, which knob do you turn?

Think of a car. It can be "available" more of the time in two ways: it breaks down less often, or the garage fixes it faster. Most people never think about the second, but it is often the cheaper one.

### What is it?

In plain words: **every machine alternates between working and broken. Availability depends on how long it works each time, and how long it stays broken each time.**

The precise terms:

- **MTBF** (mean time between failures): the average time a component works before it fails.
- **MTTR** (mean time to repair, or to recover): the average time from the moment of failure until it works again, including noticing, diagnosing, and fixing.

An analogy: a shop that closes unexpectedly. MTBF is how many days it stays open between surprise closures. MTTR is how many hours each closure lasts.

### How does it work?

The intuition: in one full cycle, the service is up for MTBF and down for MTTR. So the share of the cycle that it is up is:

```
Availability = MTBF / (MTBF + MTTR)
```

Worked example. A service fails on average once every 1,000 hours and takes 1 hour to recover:

1. One cycle is 1,000 + 1 = 1,001 hours.
2. Up for 1,000 of them.
3. 1,000 / 1,001 = 0.999001, about 99.9%.

To reach four nines (99.99%), there are two levers:

| Lever | Change | Result |
|---|---|---|
| Fail less often | MTBF from 1,000 h to 10,000 h (ten times rarer) | 10000 / 10001 = 99.99% |
| Recover faster | MTTR from 60 min to 6 min (ten times quicker) | 1000 / 1000.1 = 99.99% |

Both work on paper, but they are not equally easy:

- Making failures ten times rarer means finding and fixing every cause: better hardware, better code, more testing. And the world will still surprise you.
- Making recovery ten times faster means automation: auto-restart, automatic failover, one-click rollback, feature flags. Recovery work is **general**: it helps against failures you never predicted.

That is why experienced operators say "optimise for MTTR". Many outages come from changes (deploys, config) that you can undo in seconds if you prepared.

Redundancy fits the same picture. With a standby, the "repair" of a failed primary is just the failover time, which might be seconds instead of hours.

MTTR is itself a sum of stages worth tracking separately:

```
MTTR = time to detect + time to diagnose + time to mitigate + time to fully repair
```

- **Detect:** notice something is wrong. For a system with weak monitoring this is often the longest piece. A silent failure nobody notices for 25 minutes costs 25 minutes before any repair begins.
- **Diagnose:** find out why. Good dashboards and runbooks (step-by-step guides for known problems) shorten this.
- **Mitigate:** stop the user pain, for example by rolling back or moving traffic. This is not the same as fixing the root cause.
- **Repair:** fix the underlying cause.

How to read this diagram: read top to bottom as one incident timeline; users are hurting from the first box until the "Impact stops" box.

```diagram
caption: Fig 5 - one incident timeline. Only the final stage is "fixing"; the others are looking and deciding.
layout: col
tier: Failure begins|user impact starts|down
step: 1 detect
tier: Alert fires|monitoring notices|network
step: 2 diagnose
tier: Cause found|dashboards, logs, traces|compute
step: 3 mitigate
tier: Impact stops|rollback or failover|traffic
step: 4 repair
tier: Root cause fixed|follow-up work|storage
```

### Going deeper

MTBF is an *average*, and for software it is a rough idea at best, since bugs do not follow neat statistics. Still, the formula is valuable as a thinking tool: it shows that a team that fails once a week but recovers in one minute can beat a team that fails once a year but needs two days to recover. The reliability lesson looks at MTBF more closely, including a common misreading of it.

## 6. What actually causes downtime

### Why do we need this?

If you only guard against what you imagine, you will build the wrong defences. Teams often spend months making servers redundant, then suffer an outage caused by a typo in a config file.

### What is it?

In plain words: **downtime has a handful of repeat offenders.** When teams study their own outages, the same categories appear again and again.

### How does it work?

Use this as a checklist when you review a design.

| Cause | Plain example | Where to read more |
|---|---|---|
| **Changes** | A deploy, config push or database change goes wrong. Often the largest share. | [rolling, blue-green and canary releases](../rolling-blue-green-and-canary-releases/) |
| **Overload** | A traffic spike or slow dependency uses up threads or memory; retries make it worse. | [backpressure and load shedding](../backpressure-and-load-shedding/) |
| **Dependencies** | A third-party API, DNS provider or internal service goes down. | [graceful degradation](../graceful-degradation/) |
| **Hardware and infrastructure** | Disks, power, network links, whole data centres. At scale these are routine. | [reliability](../reliability/) |
| **Humans** | Typos, wrong environment, expired certificates. | [maintainability](../maintainability/) |
| **Data problems** | One strange input crashes the parser on every replica at once. | [fault tolerance](../fault-tolerance/) |

Notice how few of these are cured by simply adding another identical server. That is the main message of this lesson: copies help with random hardware loss, but most outages need other medicine.

## 7. Designing for availability: a practical routine

### Why do we need this?

Knowing the maths is not enough. You need a repeatable way to look at any architecture diagram and improve it.

### What is it?

In plain words: **a short checklist you apply to every box on the diagram.** The key word is **SPOF** (single point of failure): any one part whose failure alone stops the whole service.

### How does it work?

1. **Set a target and a window.** For example: 99.95% monthly, request-based, counting responses slower than 2 seconds as failures. Without a number you cannot decide how much redundancy is worth paying for.
2. **Walk the request path and mark each SPOF.** For every box ask "if this vanished, what happens?" If the answer is "everything stops", you found a SPOF.
3. **Add redundancy to each SPOF and make failover automatic.** A standby that needs a human to wake up counts for little against a four-nines budget. For stateful parts, see [why replicate](../why-replicate/) and [failover and split-brain](../failover-and-split-brain/).
4. **Spread copies across failure domains.** A **failure domain** is a group of things that can fail together: a rack, a power feed, an availability zone, a region, a software version, even one deploy pipeline. For each domain, ask what happens if it disappears. See [multi-region architectures](../multi-region-architectures/).
5. **Keep spare capacity.** Redundancy is useless if the survivors cannot carry the load. Size for N+1, or N+2 on critical tiers.
6. **Shorten the dependency chain.** Cache, default, queue or drop anything not essential to the core request.
7. **Make changes safe and reversible.** Canary (try on a small share first), gradual rollout, automatic rollback.
8. **Practise failure.** Rehearse failovers and kill instances on purpose, so recovery paths are tested before you need them.

The load balancer itself must also not be a SPOF; see [keeping the load balancer highly available](../keeping-the-load-balancer-highly-available/).

### Going deeper

A quick comparison of the main techniques:

| Technique | Raises | Costs | Typical weakness |
|---|---|---|---|
| Redundant replicas (active-active) | MTBF of the tier, near-zero failover | More servers, more data to keep consistent | Common-mode failures; needs spare capacity |
| Standby (active-passive) | MTTR via failover | Idle hardware; failover mechanism | Failover itself can fail; standby can be stale |
| Multiple zones or regions | Resistance to large-scale failures | Latency, cross-region data cost, complexity | Data consistency; heavy testing burden |
| Automated recovery | MTTR | Engineering and testing effort | Buggy automation can make things worse |
| Safer deployment | MTBF from self-inflicted failures | Slower, more careful rollout | Pressure to skip it |
| Graceful degradation | Perceived availability | Design effort for fallbacks | Fallback paths rot unless exercised |
| Caching and queues | Decouples hard dependencies | Staleness; new components to run | Cache stampedes; queue backlogs |

**Real systems.** Public cloud providers publish availability SLAs per service, usually a monthly percentage with service credits if they miss it, and they define the measurement precisely. They encourage multi-zone designs because a single instance in one zone is rarely covered by the highest tier of promise. Availability is assembled from zones; a single machine does not have it.

Amazon S3 advertises 99.99% availability for its standard storage class and, separately, a durability figure of eleven nines. That illustrates a point from [reliability](../reliability/): *availability* (can I read my object right now?) and *durability* (will my object still exist next year?) are different goals with different mechanisms.

Google's published thinking on site reliability treats 100% as the wrong target for almost everything: users cannot tell very high from perfect, while chasing the last fraction slows every other part of the business.

## Common misconceptions

- **"We have two servers, so we have four nines."** Only if failures are independent, failover always works, and one server can carry all the traffic. Three conditions, any of which can fail.
- **"Availability is the ops team's job."** Most availability is decided in architecture: dependency chains, where state lives, and release strategy.
- **"Green health checks mean we are up."** Health checks measure what you chose to check. Users measure their journey. Prefer user-facing probes and real-traffic success ratios.
- **"Planned maintenance does not count."** Whether it counts is a contract choice for an SLA, but users feel the downtime regardless. Modern designs aim for zero-downtime maintenance.
- **"More nines is always better."** The right target is where the cost of extra reliability matches its value to users. Beyond that you are over-engineering.

> [!tip]
> **Interview angle.** When asked for "a highly available design", do not just say "add replicas". State a target ("three and a half nines, about 22 minutes a month"), draw the request path, circle each SPOF, say how each is removed (replicas, standbys, multi-zone), say how failure is detected and how long failover takes, and mention shared failure domains and spare capacity. Then do one line of arithmetic, such as a series chain losing a nine, to show you can quantify it.

## Recap in plain words

- Availability means "can users get what they came for, right now?", not "is the server running?"
- Count it by time or by requests, always from the user's side and over a stated window.
- The nines are a budget of allowed downtime. Each extra nine means ten times less, and much more work.
- Parts in a chain (series) multiply, so long chains lose nines quickly. Cut hard dependencies.
- Spare copies (parallel) multiply the chance of failing together, so they gain nines, if their failures are really independent.
- Shared causes (same code, same deploy, same zone, same database) quietly cancel the benefit of copies.
- Availability = MTBF / (MTBF + MTTR). Recovering fast is usually cheaper than never failing.
- Most outages come from changes and overload, not dead hardware.

## Key takeaways

- Availability is the share of time or requests that work for users; define the window and the failure criteria first.
- Each nine is a tenfold reduction in allowed downtime; 99.9% is about 43 minutes per 30-day month, 99.99% about 4.3.
- Series: multiply availabilities (unavailabilities roughly add). Parallel: multiply unavailabilities. Fan-out through many dependencies erodes nines quickly.
- Redundancy is limited by common-mode failures and by spare capacity; independence is the assumption most often broken.
- `Availability = MTBF / (MTBF + MTTR)`. Cutting MTTR through detection, automation and rollback is usually the most practical lever.
- Most real downtime comes from changes and overload, not just dead hardware.

## Check yourself

- Your product page depends on 8 internal services, each at 99.95%. Without calculating exactly, would you expect the page to be above or below 99.95%, and why? What could you change to improve it without improving any single service?
- A friend says "we run three copies of everything, so we can never go down". Name two things the three copies might share that would prove them wrong.
- Your service fails once a month and takes 2 hours to recover. You can spend a month on either "fail half as often" or "recover in 30 minutes". Which would you pick, and what would you want to know first?

## Further reading

- *Site Reliability Engineering*, Betsy Beyer, Chris Jones, Jennifer Petoff, Niall Richard Murphy (eds.), Google
- *The Site Reliability Workbook*, Betsy Beyer et al. (eds.), Google
- *Designing Data-Intensive Applications*, Martin Kleppmann, chapter on reliability
- *Release It!*, Michael T. Nygard, on stability patterns
- *Reliability Engineering* texts on series and parallel systems, such as *Introduction to Reliability Engineering* by Ebeling
