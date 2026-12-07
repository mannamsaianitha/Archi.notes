---
title: Latency, Throughput and Percentiles
summary: "How to measure speed honestly: what latency and throughput really mean, why averages lie, and how percentiles, histograms and Little's law keep you straight."
readTime: 24
level: Beginner friendly
tags: [performance, latency, throughput, percentiles, metrics]
---

> [!tldr]
> - **Latency** is how long one request takes; **throughput** is how many requests finish per unit of time. They are related but not the same thing, and improving one can hurt the other.
> - **Averages hide the pain.** Latency is a skewed distribution, so you describe it with **percentiles** (p50, p95, p99) and never by averaging them.
> - **Little's law** (`L = λ × W`) and the queueing curve explain why latency explodes as a system nears full utilization.

## What you'll learn

- The difference between **latency** (how long one thing takes) and **throughput** (how many things get done), and why you need both numbers.
- What a latency number is made of, so you know which part to attack.
- Why the **average** is a poor summary of speed, and how **percentiles** (p50, p95, p99) fix that.
- **Little's law** and the **utilization curve**: two small tools that predict when a system will slow down badly.
- How to measure honestly, so a benchmark does not fool you.

**Before you start:** nothing, start here. If you want the bigger picture first, read [requirements: functional and non-functional](../requirements-functional-and-non-functional/), because speed is one of the non-functional requirements.

## Why we need precise words

### Why do we need this?

Imagine a teammate says, "The site feels slow." Another says, "No, it is fine for me." Who is right? Nobody can tell. One person may be on a bad phone connection. The other may be on office Wi-Fi. They may even be talking about different pages.

Without numbers that mean the same thing to everyone, you cannot decide whether to fix something, whether a fix worked, or how many servers to buy. You end up arguing about feelings.

### What is it?

In plain words: we measure speed in two different ways. One way asks, "How long did **my** order take?" The other asks, "How many orders did the shop finish **today**?"

Precisely:

- **Latency** is the time between a request being made and its answer being complete, measured for **one request**. It is a duration: milliseconds or seconds. (A **request** is one message asking a system to do something, such as "load this page".)
- **Throughput** is the number of units of work completed per unit of time, measured across **many requests**. It is a rate: requests per second (written **RPS** or **QPS**, queries per second), messages per second, or megabytes per second.

> [!analogy]
> Think of a motorway. Latency is how long **one car** takes to get from city A to city B. Throughput is how many cars **per hour** pass a given point. Adding lanes raises throughput without making any single car faster. Raising the speed limit lowers latency for each car. A traffic jam happens when cars arrive faster than the road can pass them: throughput stays at the road's maximum while latency for every car climbs.

A note on words. Some books separate *latency* (time spent waiting) from *response time* (what the client sees: waiting plus being served). In daily design talk, people say "latency" for the total the client sees. This course does the same. When we mean only the time spent actually being processed, we say **service time**.

### How does it work?

Here is a tiny worked example with a coffee stand.

1. One barista makes a coffee in 2 minutes. That is the **service time**.
2. If customers come one at a time, each waits 2 minutes. Latency is 2 minutes.
3. In one hour the barista makes 60 ÷ 2 = 30 coffees. Throughput is 30 per hour.
4. Now hire a second barista. Each coffee still takes 2 minutes (latency is the same), but throughput doubles to 60 per hour.

So more workers raised throughput and left latency alone. Keep this in mind. It will come back many times in this module.

## The anatomy of a latency number

### Why do we need this?

When a user taps a button and sees the page update, they feel one number. But that number is a sum of many small delays, spread across many machines. If you do not know the parts, you will "fix" the wrong one. Imagine a pizza delivery that takes 50 minutes. You cannot speed it up until you know whether the time went on the kitchen, the queue of orders, or the drive.

### What is it?

In plain words: latency is a trip with several legs, and each leg takes some time.

Precisely, one request's latency is the sum of four buckets:

1. **Network propagation**: how long the signal needs to physically travel.
2. **Transmission**: how long it takes to push all the bytes through the link.
3. **Queueing**: how long the request waits in line for something that is busy.
4. **Service time**: how long the actual work takes once it is being handled.

A **queue** is a waiting line. In software it is a list of requests waiting for a free CPU core, a free thread, a database connection, a disk, or a lock.

### How does it work?

**How to read this diagram:** read top to bottom. Each box is a stop on the request's trip, and each arrow label says what delay happens on the way.

```diagram
caption: Fig 1 — one request's latency is a sum of segments, and the largest segment is where the work is
layout: col
tier: Client|device and radio|client
step: 1 DNS lookup + TCP + TLS setup
tier: Network|round trips over distance|network
step: 2 request travels to the data center
tier: Load balancer + queue|waiting for a free worker|traffic
step: 3 queueing delay
tier: App server|CPU work, service time|compute
step: 4 calls to dependencies
tier: Cache|about 0.5 ms on a hit|cache ; Database|about 5 to 50 ms for a query|storage
```

Now each bucket in more detail.

1. **Network propagation.** Signals cannot beat the speed of light in fibre, which is roughly two thirds of its speed in a vacuum. A round trip between two continents costs on the order of 100 ms, no matter how good your code is. This is a floor you cannot optimize away. You can only move the data closer to the user (that is what CDNs and multi-region designs do).
2. **Transmission.** Pushing bytes through a link that has limited **bandwidth** (how many bits per second the link carries). A 5 MB image over a 10 Mbit/s link needs about 4 seconds of pure transmission. The calculation: 5 megabytes × 8 bits per byte = 40 megabits; 40 megabits ÷ 10 megabits per second = 4 seconds.
3. **Queueing.** This is the slippery one, because it grows faster and faster as load rises. We quantify it below.
4. **Service time.** Parsing the request, computing, reading a row, building the response.

> [!example]
> A database query that takes 4 ms of service time can still show up as 400 ms of latency if it spends 396 ms waiting for a free connection from an exhausted **connection pool** (a fixed set of reusable database connections). When someone says "the database is slow", ask which bucket they mean. The fix for 4 ms of work and the fix for 396 ms of waiting are completely different.

## Throughput, and what limits it

### Why do we need this?

Latency tells you what one user feels. But you also need to know whether the system can survive **many** users at once. A shop can serve one customer in 2 minutes yet collapse when 100 arrive in the same hour. Throughput is the "how many can we handle" number.

### What is it?

In plain words: throughput is the speed of the whole factory, not of one item on the belt.

Precisely, the throughput of a single resource is capped by its service time. If one worker needs 10 ms per request and handles them one at a time, the most it can finish is 1 ÷ 0.010 s = **100 requests per second**. Four such workers in parallel reach 400. Throughput is **capacity**. Latency is **experience**.

### How does it work?

The two connect through **utilization**, written ρ (the Greek letter rho). Utilization is the fraction of time a resource is busy. Before the formula, the intuition: if a barista makes a 2-minute coffee and customers arrive once every 4 minutes, the barista is busy half the time. Utilization is 0.5.

As a formula, if requests arrive at rate λ (lambda, requests per second) and each needs `S` seconds of service on one server:

```
ρ = λ × S
```

Worked example:

1. Arrival rate λ = 60 requests per second.
2. Service time S = 10 ms = 0.010 seconds.
3. ρ = 60 × 0.010 = 0.6. The worker is busy 60 percent of the time.
4. The worker cannot go past ρ = 1. At that point work arrives as fast as it is finished, and any extra just piles up in the queue, forever growing.

> [!note]
> Throughput and latency are not opposites, but they trade off through queueing. You can almost always push throughput higher by letting work pile up (batching, deeper queues) at the cost of latency. Most systems are tuned to a throughput target **subject to** a latency limit, such as "10,000 RPS with p99 under 300 ms". They are never tuned to one number alone. (You will meet p99 in a few sections.)

### Going deeper: bandwidth is throughput too

For data-heavy systems, throughput is measured in bytes per second. Watch the unit trap. Network gear quotes **bits** per second (a 1 Gbit/s link). Storage and memory quote **bytes**. One byte is 8 bits, so 1 Gbit/s is at most 125 MB/s (1,000 megabits ÷ 8) before protocol overhead.

## Little's law: the one equation to memorize

### Why do we need this?

Suppose you run a service and your boss asks: "How many threads do we need?" or "If the database gets slower, what breaks first?" You need a way to connect three things: how many requests are being handled at once, how fast they arrive, and how long each takes. Little's law is that connection.

### What is it?

In plain words: the number of people inside a shop equals how fast they arrive times how long each stays.

Precisely, **Little's law** says, for a stable system:

```
L = λ × W
```

- `L`: the average number of items in the system at the same moment (the number "in flight").
- `λ` (lambda): the average arrival rate. In a stable system this equals throughput.
- `W`: the average time an item spends in the system. That is latency.

"Stable" means the queue is not growing forever. The law holds for almost any such system, whatever the arrival pattern or order of service. That generality is why it is so useful.

### How does it work?

Start with the coffee shop. Customers arrive at 30 per hour and each stays 20 minutes, which is one third of an hour.

1. Convert time to one unit: W = 1/3 hour.
2. Multiply: L = 30 × 1/3 = 10.
3. So on average there are 10 customers inside. You can check by intuition: in any 20-minute window, 10 people arrive, and all of them are still inside.

Now a software example.

> [!example]
> A service handles 2,000 requests per second with an average latency of 50 ms. How many requests are in flight at any moment? `L = 2,000 × 0.05 = 100`. If each in-flight request occupies one thread, you need at least 100 threads, plus headroom.
>
> Now the downstream database slows down, and average latency becomes 200 ms. The offered load is unchanged, so `L = 2,000 × 0.2 = 400`. A pool of 200 threads is exhausted. New requests queue at the front door, so latency climbs further. That makes `L` bigger still. This feedback loop is how a small slowdown in one dependency becomes an outage.

The law also works backwards. Rearranged, `λ = L ÷ W` gives the maximum throughput for a fixed limit on concurrency. A client allowed 50 concurrent calls to a service with 100 ms latency tops out at 50 ÷ 0.1 = 500 requests per second, no matter how powerful the server is.

## Why latency explodes near full load

### Why do we need this?

A common belief is: "We are at 90 percent utilization, so we have 10 percent spare. We are fine." That belief causes real outages. Think of a doctor's office. If appointments are booked back to back with zero gaps, one patient who runs over makes everyone after them late. The day never recovers. A little spare time is what absorbs the bumps.

### What is it?

In plain words: the busier a resource is, the longer you wait for it, and the wait grows slowly at first and then suddenly very fast.

Precisely, requests do not arrive evenly spaced. They arrive in random clumps. Occasionally three land within a millisecond while the worker is busy, and two must wait. The fuller the system, the more likely a new arrival finds it busy, and the longer the line in front of it.

### How does it work?

For the textbook model of one server with random arrivals and random service times (called **M/M/1**, a standard name from queueing theory), the average time in the system is:

```
W = S / (1 − ρ)
```

Here `S` is the average service time. Read it in words: the closer ρ gets to 1, the smaller the bottom number `1 − ρ` becomes, so the whole fraction gets huge.

Worked example with S = 10 ms:

1. At ρ = 0.5, the bottom is 1 − 0.5 = 0.5. W = 10 ÷ 0.5 = 20 ms.
2. At ρ = 0.9, the bottom is 0.1. W = 10 ÷ 0.1 = 100 ms.
3. At ρ = 0.99, the bottom is 0.01. W = 10 ÷ 0.01 = 1,000 ms.

| Utilization ρ | Average latency W | Multiple of S |
|---|---|---|
| 0.50 | 20 ms | 2x |
| 0.70 | 33 ms | 3.3x |
| 0.80 | 50 ms | 5x |
| 0.90 | 100 ms | 10x |
| 0.95 | 200 ms | 20x |
| 0.99 | 1,000 ms | 100x |

Real systems are not exactly M/M/1, but the shape holds: a gentle slope until roughly 70 percent busy, then a wall. That is why capacity planners target 50 to 70 percent utilization at peak, not 95. The unused capacity is not waste. It is what buys you low latency and room for spikes.

**How to read this diagram:** follow the arrows left to right in your head, top to bottom here. Requests enter the line, a free worker takes one, and finished work leaves. The danger is the second box: when arrivals outrun the workers, that box grows.

```diagram
caption: Fig 2 — as arrival rate approaches capacity, queues build and latency leaves the floor
layout: col
tier: Arrivals|random, clumpy, rate λ|client
step: 1 requests join the line
tier: Queue|waiting time grows as ρ nears 1|queue
step: 2 a worker is free
tier: Worker pool|service time S each|compute
step: 3 responses leave at rate up to capacity
tier: Completed|throughput caps at capacity|storage
```

> [!warn]
> A load test that ramps to "just below the limit" and shows acceptable averages is not proof you are safe. At 95 percent utilization the model predicts twenty times the idle latency, and the **variance** (how widely the results scatter) is even worse than the average. Always look at the percentiles during the ramp, not just the mean.

## Why the average lies

### Why do we need this?

Your dashboard says "average latency: 88 ms". That sounds fine. But averages can hide the exact users who are suffering. If ten people sit in a room and one of them is a billionaire, the "average wealth" tells you nothing about any of them. Latency data has the same problem: a few huge values drag the average away from what most people actually experience.

### What is it?

In plain words: the average adds everything up and divides, so a few giant slow requests pull it up. A better summary asks, "What did the typical person get? What did the unlucky ones get?"

Precisely, latency data is **skewed**. It has a fast bulk, a long tail of slow outliers, and a hard floor (nothing is faster than zero, or than the speed of light). The arithmetic **mean** (the plain average) is fine for symmetric data like human heights. For latency it describes almost nobody.

### How does it work?

Take 20 request latencies in milliseconds, already sorted from fastest to slowest:

```
12 13 13 14 14 15 15 16 16 17 18 18 19 20 22 25 31 48 210 1200
```

1. **Mean.** Add them all: the sum is 1,756. Divide by 20 requests: **87.8 ms**. Now count: 18 of the 20 requests were faster than 87.8 ms and only 2 were slower. The mean describes nobody.
2. **Median (p50).** The middle value. With 20 values there are two middle ones, the 10th (17) and the 11th (18). Average them: (17 + 18) ÷ 2 = **17.5 ms**. This is the typical experience.
3. **p90.** The value that 90 percent of requests beat: position 0.90 × 20 = 18, so the 18th value, **48 ms**.
4. **p95.** Position 0.95 × 20 = 19, so the 19th value, **210 ms**.
5. **p99.** Position 0.99 × 20 = 19.8, round up to 20, so the 20th value, **1,200 ms**.

(We used the **nearest-rank** method: the P-th percentile of N samples is the value at position `ceil(P/100 × N)` in sorted order, where `ceil` means "round up". Libraries differ in how they interpolate between points, but with large sample sizes the differences vanish.)

One in twenty users waited over 200 ms, and one waited 1.2 seconds. A dashboard showing only "average 88 ms" would pass review while real people suffered.

## Percentiles: the right tool

### Why do we need this?

You need one small set of numbers that says "most people get X, the unlucky few get Y". Percentiles do exactly that, and they let you write promises like "99 percent of requests finish within 300 ms".

### What is it?

In plain words: line up all requests from fastest to slowest. The p99 is the speed of the person standing at the 99 percent mark in the line.

Precisely, the **p-th percentile** is the value below which p percent of observations fall. "p99 = 300 ms" means 99 percent of requests completed in 300 ms or less and 1 percent took longer. The median is p50. The high percentiles (p95, p99, p99.9) are called the **tail** of the distribution.

### How does it work?

Why does the tail matter if it is "only 1 percent"? Three reasons, developed fully in [tail latency and why p99 matters](../tail-latency-and-why-p99-matters/):

1. The slowest requests often belong to your **most valuable users**: those with the most data, the biggest carts, the longest histories.
2. A single page view makes many requests, so the chance of hitting a tail event is far higher than 1 percent.
3. Tail latency is a symptom of contention and queueing, which signals you are close to a cliff.

Which percentile should you pick?

| Percentile | What it tells you | Typical use |
|---|---|---|
| p50 | The typical experience | Sanity baseline, "does the happy path work" |
| p90 / p95 | Where a noticeable minority suffers | Product-level latency targets |
| p99 | The worst 1 in 100 | Service level objectives (SLOs) for user-facing APIs |
| p99.9 | The worst 1 in 1,000 | Payment paths, deep call chains, high-fan-out systems |
| max | A single worst case | Debugging only; one sample, unstable |

An **SLO** (service level objective) is an internal target such as "p99 under 300 ms". You will study it in [SLIs, SLOs, SLAs and error budgets](../slis-slos-slas-and-error-budgets/).

A higher percentile needs far more data to estimate. To say anything about p99.9 you need thousands of samples per measurement window. With 200 requests a minute, p99.9 is effectively just the maximum.

## Do not average percentiles

### Why do we need this?

This is the most common mistake in dashboards. You have 20 servers, each reporting its own p99. The natural idea is "average them to get the fleet's p99". That gives a wrong answer, and it can be wrong by a lot.

### What is it?

In plain words: percentiles are answers about a whole crowd. You cannot combine two crowds' answers by averaging the answers. You must combine the crowds first.

Precisely, percentiles are not additive. You cannot compute the p99 of a fleet by averaging each server's p99, nor the p99 of an hour by averaging 60 per-minute p99s.

### How does it work?

> [!example]
> Server A handles 990 requests, all taking 10 ms. Server B handles 10 requests, all taking 1,000 ms. Server A's p99 is 10 ms and B's p99 is 1,000 ms. The average of those two is (10 + 1,000) ÷ 2 = 505 ms, which matches **neither** reality.
>
> The true p99 over all 1,000 requests: sort them, take position `ceil(0.99 × 1,000) = 990`. The first 990 sorted values are all 10 ms, so the p99 is 10 ms. The true p99.9 (position 999) is 1,000 ms. The averaged number, 505 ms, is meaningless.

To aggregate correctly, **merge the underlying distribution first, then compute the percentile**. In practice, one of three ways:

1. Ship raw samples. Exact, but expensive at scale.
2. Ship **histograms** and merge them. A histogram counts how many requests fell into each time bucket (0-10 ms, 10-20 ms, and so on). Merging is just adding counts per bucket. The percentile is then estimated from the merged buckets. This is how Prometheus-style histograms work. Accuracy depends on bucket width.
3. Use a mergeable **sketch** such as t-digest, DDSketch or HdrHistogram. A sketch is a compact summary with bounded error that can still be merged.

**How to read this diagram:** top to bottom, three servers each send a small histogram, the aggregator adds them up, and only then do we read the percentile.

```diagram
caption: Fig 3 — aggregate distributions first, then read the percentile; never average per-server percentiles
tier: Server A|histogram of latencies|compute ; Server B|histogram of latencies|compute ; Server C|histogram of latencies|compute
step: 1 ship bucket counts
tier: Aggregator|add counts per bucket|queue
step: 2 merged histogram
tier: Percentile estimate|read p50, p95, p99 from the merge|storage
step: 3 graph and alert
tier: Dashboard|per-service tail latency|client
```

## Measuring honestly

### Why do we need this?

A number is only as good as the way it was measured. Teams regularly publish benchmark results that are wrong in ways that make the system look better than it is. Three traps catch almost everyone.

### What is it?

In plain words: where you put the stopwatch, and how your test tool behaves, change the answer.

### How does it work?

**Trap 1: where you measure.** Latency measured **inside** the server (from handler start to handler end) leaves out time spent in the kernel accept queue, the load balancer, the network and the client's own processing. A server-side p99 of 80 ms can coexist with a client-observed p99 of 600 ms. Measure at several points: client, edge, service, dependency. When they disagree, the gap points at the layer that is hiding delay.

**Trap 2: warm-up and noise.** The first requests after a deploy pay for cold caches, JIT compilation (the runtime translating code on the fly), connection setup and lazy initialization. Report warm-up separately, but remember that cold starts are real for users, especially after scaling events. Run tests long enough to include garbage-collection cycles, cron jobs and compaction.

**Trap 3: closed versus open load.**

- A **closed** system has a fixed number of users who think, request, wait, and repeat. Slow responses reduce the arrival rate, because users are stuck waiting. This is typical of internal batch jobs and a fixed set of workers.
- An **open** system receives requests from a very large population regardless of whether earlier ones finished. The public internet behaves this way: if your server slows, new users keep arriving. Test open systems with open-loop load, or you will understate how badly they collapse.

### Going deeper: coordinated omission

This is a subtle benchmarking bug. Here is the story.

1. A load generator sends one request, waits for the response, then sends the next. It aims for one request every 10 ms.
2. One request stalls for 2 seconds.
3. The generator is blocked, so it sends nothing during those 2 seconds. It records **one** slow sample.
4. In real life, about 200 requests (2 seconds ÷ 10 ms) would have arrived during the stall, and all of them would have been delayed.
5. The tool has "coordinated" with the system under test and omitted the evidence. Reported percentiles look healthy while the system is actually terrible during stalls.

The fix is to schedule requests on a fixed clock that does not depend on responses (an **open-loop** generator), and to measure latency from the **intended** send time, not the actual one. Gil Tene described this problem, and tools such as wrk2 and HdrHistogram correct for it.

## Latency, throughput and design choices

### Why do we need this?

Most architecture "tricks" you will meet later in this course are really moves along these two axes. Knowing which axis a trick moves tells you when to use it and what it costs.

### What is it?

In plain words: each technique makes one thing faster and usually costs you something else.

### How does it work?

| Technique | Effect on latency | Effect on throughput | Trade-off |
|---|---|---|---|
| Caching (keeping copies of popular answers in fast memory) | Large drop for hits | Higher (fewer backend calls) | Staleness, invalidation complexity |
| Batching (group many items per call) | Adds waiting time per item | Large gain (amortizes overhead) | Per-item latency worse |
| Asynchronous processing via a queue | User gets a fast acknowledgment, work finishes later | Smooths bursts | Eventual results, more moving parts |
| Compression | Less transmission time, more CPU time | Higher on network-bound paths | CPU cost |
| Parallelism | Lower latency if work divides | Higher | Coordination overhead, tail effects |
| Adding replicas (extra copies of a server) | Little change for a single request | Higher | Cost, consistency |
| Moving data closer (CDN, regions) | Cuts propagation delay | Higher at the edge | Replication and invalidation |

Notice that adding servers (horizontal scaling) mostly buys **throughput and headroom**, not per-request speed. If one request takes 800 ms because it runs a slow query, ten more servers will not make it faster. You must cut service time. Telling these cases apart is the subject of [finding the bottleneck](../finding-the-bottleneck/) and [scalability](../scalability/).

### Going deeper: a worked capacity sketch

Requirement: 3,000 RPS at peak, p99 under 200 ms. A single app server instance on 4 cores spends about 8 ms of CPU per request, and we decide it is safe to run at 60 percent CPU.

1. Capacity per instance at 100 percent: 4 cores ÷ 0.008 s = 500 RPS.
2. Safe target at 60 percent: 500 × 0.6 = 300 RPS per instance.
3. Instances needed: 3,000 ÷ 300 = **10**. Add one so we can survive losing a node: **11**.
4. Check with Little's law. If average latency is 40 ms, concurrency is 3,000 × 0.04 = 120 requests in flight. Spread over 11 instances, that is about 11 each, which fits comfortably in a typical worker pool.

Running at 60 percent instead of 100 is the decision that protects the p99. At 95 percent busy, the same hardware could "carry" 475 RPS each (500 × 0.95), but the queueing table says latency would be many times higher.

## How real systems use these ideas

- **Service level objectives.** Google's site reliability engineering practice expresses latency targets as percentiles over a window, for instance "99 percent of requests complete in under X ms over 28 days". That is where the habit of percentiles in an SLO comes from.
- **Dynamo.** Amazon's Dynamo paper reports its latency targets at the 99.9th percentile, not the mean, because the customers with the most activity often see the slowest responses.
- **HdrHistogram and Prometheus histograms.** Common open-source tools exist because correct percentile aggregation is hard. They implement the bucket-and-merge idea above.

## Common misconceptions

> [!warn]
> **"Average latency is fine for a quick check."** It hides outliers and shifts when outliers shift. Report p50 and p99 together at minimum.
>
> **"If I double the servers, latency halves."** No. Latency of one request is set by its own service time plus queueing. More servers cut **queueing** and raise **throughput**. They leave service time alone.
>
> **"Throughput and latency are the same thing."** A system can have enormous throughput and terrible latency (a batch pipeline) or tiny latency and low throughput (a single fast worker).
>
> **"p99 is only 1 percent of users."** It is 1 percent of **requests**. Because one user action usually makes many requests, a far larger share of users hit the tail.
>
> **"Utilization at 90 percent is efficient."** It is efficient for cost and fragile for latency. Know which one you are optimizing.

## A checklist for reading any performance claim

1. Is it latency or throughput? Over what time window?
2. Which percentile? An average alone is not an answer.
3. Measured where: client, edge or inside the process?
4. At what utilization or load level? A number without a load level is half a number.
5. Did the benchmark avoid coordinated omission, and was it open or closed loop?
6. Were percentiles aggregated correctly, from histograms or sketches rather than averages?

> [!tip]
> **Interview angle.** When an interviewer says "make it fast", ask first: "Fast for whom, measured how? Are we optimizing p50, p99, or total throughput?" State a target such as "p99 under 300 ms at 5,000 RPS". Then use Little's law to size concurrency and the utilization curve to justify headroom: "I will run at about 60 percent so that queueing does not dominate the tail." Candidates who volunteer percentiles and queueing, rather than "add a cache and more servers", stand out immediately.

## Recap in plain words

- Latency is how long one request takes. Throughput is how many requests finish each second.
- A latency number is a sum of four things: travel time, transfer time, waiting in line, and actual work.
- Waiting in line is the part that gets much worse as a system gets busy.
- Little's law says: things inside = arrival rate x time each stays. Use it to size thread pools and to see why a slow dependency causes trouble.
- Near full load, wait times shoot up. Keep busy resources around 50 to 70 percent at peak.
- The average hides slow requests. Use percentiles: p50 for typical, p99 for the unlucky 1 in 100.
- Never average percentiles from different servers. Merge histograms first.
- Measure from the user's side, warm the system up, and use open-loop load tests.

## Key takeaways

- Latency is per-request time; throughput is completed work per second. Design to a throughput target subject to a latency limit.
- Latency is a sum of propagation, transmission, queueing and service time; queueing is the part that grows non-linearly.
- Little's law, `L = λ × W`, connects concurrency, throughput and latency and is the quickest sanity check in capacity work.
- In the simple M/M/1 model, average latency is `S / (1 − ρ)`: gentle below roughly 70 percent utilization, steep above 90.
- Use percentiles (p50, p95, p99, p99.9), never the mean alone, and never average percentiles; merge histograms or sketches instead.
- Measure at several points and beware coordinated omission and closed-loop load generators.

## Check yourself

1. Your service handles 500 requests per second and each request takes 80 ms on average. How many requests are in flight on average, and what would you size your thread pool to?
2. A teammate says "our p99 is fine, the average of our five servers' p99s is 120 ms." What is wrong with that claim, and what would you ask them to do instead?
3. A system runs at 90 percent CPU at peak and the team calls it "well used". What would you want to look at before agreeing, and why?

## Further reading

- *Designing Data-Intensive Applications*, Martin Kleppmann: the chapter on describing performance and load.
- *Systems Performance*, Brendan Gregg: methodology for latency analysis.
- "The Tail at Scale", Jeffrey Dean and Luiz André Barroso.
- "How NOT to Measure Latency" (talk), Gil Tene.
- *The Art of Computer Systems Performance Analysis*, Raj Jain: queueing fundamentals.
- "Dynamo: Amazon's Highly Available Key-value Store", DeCandia et al.
