---
title: Tail Latency and Why p99 Matters
summary: Why the slowest 1 percent of requests dominate user experience in fan-out systems, what causes them, and the techniques (hedging, load shedding, isolation) that tame them.
readTime: 24
level: Advanced
tags: [tail-latency, p99, fan-out, hedged-requests, performance]
---

> [!tldr]
> - The **tail** is the slowest few percent of requests. Because one user action touches many requests and many backends, the tail is what most users actually feel, not an edge case.
> - Fan-out multiplies the effect: if each of 100 backends is slow 1 percent of the time, **63 percent** of requests that wait for all 100 will see at least one slow reply.
> - Tails come from queueing, garbage collection, contention, background work and retries. They are tamed with **hedged requests**, timeouts, load shedding, isolation and by eliminating variability at the source.

## What you'll learn

- What the **tail** of latency is, and why "only 1 percent" is misleading.
- The simple probability trick (`1 − 0.99^n`) that shows why the tail becomes the common case.
- What **fan-out** and **scatter-gather** mean, and why more shards can make things slower.
- The usual **causes** of slow outliers.
- The main **techniques** to tame the tail: hedged requests, deadlines, load shedding, isolation and partial results.

**Before you start:** read [latency, throughput and percentiles](../latency-throughput-and-percentiles/) (you need p50, p99 and histograms) and [finding the bottleneck](../finding-the-bottleneck/) (you need queueing and saturation). [Scalability](../scalability/) helps with the idea of partitioned data.

## What is the tail?

### Why do we need this?

Suppose you run a bakery. 99 customers out of 100 get their bread in under a minute. One customer waits twenty minutes. If you only look at the average, you will not even notice. But that customer tells ten friends. And if the **same** customer buys bread from you every morning, they will experience this more often than you think.

Software has the same problem. A median that looks healthy can sit on top of a miserable experience for a real slice of users.

### What is it?

In plain words: the tail is the small group of requests that are much slower than the rest.

Precisely, recall that latency is a distribution, not a number. The **median (p50)** is the typical request, and **p99** is the value that 99 percent of requests beat. The slice beyond p99, and the neighbouring **p99.9** and **p99.99** (the value 99.9 or 99.99 percent of requests beat), is the **tail**.

### How does it work?

For most systems the shape looks like a tall hill of fast responses, a long thin slope of slower ones, and a rare scatter of terrible ones. A service with p50 = 15 ms, p95 = 80 ms, p99 = 600 ms and p99.9 = 4 s is perfectly ordinary.

The ratio between p99 and p50 is a useful health indicator. Here it is 600 ÷ 15 = 40x. A well-behaved service keeps that ratio small. A large ratio means variability is leaking in somewhere.

So why care about "only 1 percent"? There are three independent reasons. The first two are mathematical, and we take them next.

## Reason 1: users make many requests

### Why do we need this?

You might think: "If only 1 request in 100 is slow, then only 1 user in 100 is affected." That is the mistake that makes teams ignore the tail. It is wrong because a user does not make one request. They make dozens.

### What is it?

In plain words: the more dice you roll, the more likely at least one lands on the bad number.

Precisely, opening one web page typically issues dozens of requests: HTML, scripts, API calls, images. A mobile app screen might call five services. The user's page is "done" when the **slowest important** request returns.

### How does it work?

First, the intuition with coins. If each request has a 1 percent chance of being slow, then each request has a 99 percent chance of being fast. For **all** `n` requests to be fast, you multiply: 0.99 × 0.99 × ... (n times) = `0.99^n`. The chance that **at least one** is slow is everything else:

```
P(at least one slow) = 1 − 0.99^n
```

(This assumes requests are independent, meaning one being slow does not make another slow. Real systems are not perfectly independent, but the picture is right.)

Worked numbers:

1. n = 1: 0.99^1 = 0.99. So 1 − 0.99 = 1.0 percent.
2. n = 10: 0.99^10 is about 0.904. So 1 − 0.904 = 9.6 percent.
3. n = 40: 0.99^40 is about 0.669. So 1 − 0.669 = 33.1 percent.
4. n = 100: 0.99^100 is about 0.366. So 1 − 0.366 = 63.4 percent.

| Requests per page view n | Probability at least one is in the slowest 1% |
|---|---|
| 1 | 1.0% |
| 10 | 9.6% |
| 40 | 33.1% |
| 100 | 63.4% |

At 40 requests, one page view in three experiences a p99 event. The "rare" tail is now the **common** experience. And this is before counting the user's repeated page views in a session. Over a session of 20 page views with 40 requests each, they will almost certainly hit multiple slow responses.

## Reason 2: fan-out inside your system

### Why do we need this?

The same trap exists inside your backend, where you cannot see it from the user's side. A single query from a user can turn into many calls to other servers, and the answer is only ready when **all** of them return.

### What is it?

In plain words: imagine asking 100 people a question and waiting until the last one answers. You are only as fast as your slowest friend.

Precisely, many architectures use **scatter-gather**: a front-end service (the **aggregator**) receives one query, sends it to many **leaf** servers (index shards, recommendation partitions, microservices) and combines the answers. This sending to many is called **fan-out**. The response time equals the **slowest** leaf. (A **shard** is one slice of a dataset held on one machine.)

### How does it work?

**How to read this diagram:** read left to right. The aggregator sends the query to four shards at once. Three answer in about 12 ms, but one pauses for 480 ms, so the final response takes 480 ms.

```diagram
caption: Fig 1 — in scatter-gather the request is as slow as its slowest leaf
tier: Client|one query|client
step: 1 request
tier: Aggregator|fans out, waits for all|compute
step: 2 send to every shard
tier: Shard 1|fast 12 ms|storage ; Shard 2|fast 14 ms|storage ; Shard 3|slow 480 ms, GC pause|down ; Shard 4|fast 11 ms|storage
step: 3 gather, gated by the slowest
tier: Response|480 ms, set by shard 3|client
```

Suppose each leaf is slow 1 percent of the time and the aggregator calls 100 leaves in parallel. As in the table above, the probability that a given query waits on at least one slow leaf is 63 percent. Put differently, the **typical** query (the fleet-level p50) now lands in the leaf's p99 region.

Turn the question around. To keep the overall slow-fraction at 1 percent across 100 leaves, each leaf may be slow only with some tiny probability `q`:

1. We need `(1 − q)^100 = 0.99`.
2. Take the 100th root: `1 − q = 0.99^(1/100)`, which is about 0.9999.
3. So `q` is about 0.0001, which is 0.01 percent.
4. Each leaf must therefore be fast 99.99 percent of the time. That is its **p99.99**.

This is the fundamental reason large systems obsess over high percentiles. A component's p99.99 becomes the user's p99.

> [!example]
> A search page queries 50 index shards. Each shard answers in 20 ms at p50 and 300 ms at p99. The probability a query is held up by at least one shard's tail is `1 − 0.99^50 = 1 − 0.605 = 0.395`, which is 39.5 percent. So roughly four in ten searches take about 300 ms or longer, even though each individual shard looks healthy at "99 percent under 300 ms". Halving the shard count to 25 reduces that to 1 − 0.778 = 22 percent. Improving each shard's p99 is more effective still.

## Reason 3: the tail is where the money and the warnings are

### Why do we need this?

Even without the maths, there are practical reasons to care about the tail.

### What is it?

In plain words: the slow requests often come from your best customers, and they warn you that trouble is coming.

### How does it work?

1. **Your biggest users get the worst latency.** The customer with the longest order history, the largest dataset or the most followers has the heaviest requests and hits slow paths most. Those are often the most valuable accounts.
2. **Tail latency is a smoke alarm.** A rising p99 with a flat median usually signals contention, queue build-up or resource exhaustion that will soon hit everyone. The median may stay flat until the cliff.
3. **Retries and timeouts amplify it.** Clients that give up and retry at the tail increase load precisely when the system is struggling.

Studies reported by large web companies have connected extra latency to lower engagement and revenue, such as the often-cited experiments at Amazon, Google and Bing where small added delays measurably reduced usage. The exact figures vary by context and are best treated as direction rather than constants. But the principle holds: slowness costs real money.

## Where tails come from

### Why do we need this?

You cannot fix what you cannot name. If you know the usual suspects, you can check them one at a time when the p99 climbs.

### What is it?

In plain words: some things make **one** request slow by bad luck. Others make **everyone** wait at the same time.

Precisely, variability in response time falls into two families: per-request variability, and shared-fate variability.

### How does it work?

**Per-request variability**

- **Cache misses** versus hits. A hit might take 0.5 ms and a miss 20 ms, so the miss population forms the tail.
- **Data skew**: a query that scans a large partition, or a user with a huge list.
- **Garbage collection and runtime pauses**: a stop-the-world pause freezes every request in that process. A 300 ms pause hits every request in flight and everything that arrives during it.
- **Disk effects**: reads that miss the operating system's page cache, **fsync** stalls (waiting for the disk to confirm data is safely written), write amplification during compaction in log-structured stores, SSD internal garbage collection.
- **Lock contention**: a thread waiting for a mutex held by another.
- **Network**: retransmissions after packet loss (TCP retransmission timeouts can be hundreds of milliseconds), and connection setup and TLS handshakes on cold connections.

**Shared-fate variability**

- **Queueing**: even a small rise in utilization lengthens queues for everyone. Tails come first, because the unlucky requests join a long queue while the lucky find it empty.
- **Head-of-line blocking**: a heavy request at the front of a queue or a single connection delays all the light ones behind it.
- **Noisy neighbours**: another tenant on the same host, disk or network uses a burst of the shared resource.
- **Background activity**: log rotation, index merges, backups, cron jobs, compaction, replica rebuilds, periodic cache refresh.
- **Power and thermal management**, **CPU frequency scaling** and virtual machine scheduling delays. These are small but real at microsecond scale.
- **Synchronized events**: many clients with the same timer firing together, cache entries all expiring at once, a deploy restarting all nodes.

**How to read this diagram:** read top to bottom. A small slowdown at the top feeds the next box, and the last box feeds back into the first, so the problem grows.

```diagram
caption: Fig 2 — a small slowdown in one dependency becomes a queue, then retries, then a self-reinforcing tail
layout: col
tier: Slow dependency|one node pauses 300 ms|down
step: 1 requests pile up
tier: Queue grows|latency rises for everyone behind|queue
step: 2 callers time out and retry
tier: Retry storm|extra load on a struggling system|traffic
step: 3 more saturation
tier: Wider tail|p99 and error rate climb|client
```

### Going deeper: the queueing view of the tail

In the earlier lessons, the *mean* time in a simple single-server queue (M/M/1) is `S ÷ (1 − ρ)`. The tail is even more sensitive. For that model, response time follows an exponential distribution with mean `S ÷ (1 − ρ)`, so the p-th percentile is `−ln(1 − p) × S ÷ (1 − ρ)`. (`ln` is the natural logarithm.) For p99, `−ln(0.01)` is about 4.6. In words: the p99 is about 4.6 times the mean.

With S = 10 ms:

| Utilization ρ | Mean | p99 (4.6 × mean) |
|---|---|---|
| 0.50 | 20 ms | 92 ms |
| 0.80 | 50 ms | 230 ms |
| 0.90 | 100 ms | 460 ms |
| 0.95 | 200 ms | 921 ms |

Two takeaways.

1. The tail is about 4.6 times the mean in this model, so a service with a mean of 100 ms has a p99 near half a second.
2. Because the mean itself explodes near full load, both rise together. **Keeping utilization moderate is the single cheapest way to control the tail.**

## Techniques to tame the tail

### Why do we need this?

You cannot remove every source of slowness. Garbage collection, network hiccups and noisy neighbours will always exist. So the goal is to build systems that **tolerate** the variability, in the same way fault-tolerant systems work around component failures. Dean and Barroso's paper "The Tail at Scale" is the standard reference.

### What is it?

In plain words: a toolbox of tricks that stop a few slow requests from ruining the whole result.

Precisely, the techniques are listed below, from cheapest and most basic to most specialized.

### How does it work?

#### 1. Reduce variability at the source

Do the unglamorous things first.

- Run at **moderate utilization** to keep queues short.
- Break up **long-running work** so it does not block short requests. Time-slice it, or use separate thread pools or queues for heavy versus light work.
- Throttle **background activity**, or run it at low priority and off-peak, and stagger it across nodes.
- Tune **garbage collection** (smaller heaps, concurrent collectors, fewer allocations) and avoid very large pauses.
- **Warm caches** and pre-establish connections after deployments.
- Use **connection reuse** to avoid repeated handshakes.
- Avoid **synchronized timers**. Add **jitter** (a small random offset) to expirations and periodic jobs.

#### 2. Timeouts that mean something

A request without a timeout can hang for the operating system's default, which can be minutes, tying up resources. Set timeouts from measured latency (for example somewhat above p99 of a healthy dependency). Pair them with a **deadline** carried through the call chain, so downstream services do not keep working on a request the caller has already abandoned. See [timeouts and retries with backoff](../timeouts-and-retries-with-backoff/).

#### 3. Hedged requests

**Why:** if a request to one server is stuck, waiting longer rarely helps. But asking a second server right away would double all your load.

**What, in plain words:** ask one server. If it is slow to answer, ask a second server as well, and use whichever answers first. Like asking one friend a question and, if they are silent for a few seconds, texting a second friend too.

**Precisely:** a **hedged request** sends the same request to a second replica if the first has not answered within a short delay, and uses whichever reply arrives first. The delay is chosen near a high percentile of normal latency, say p95, so that hedges fire only for the slowest few percent.

**How:**

```
send(request, replica_A)
wait up to hedge_delay          # e.g. the measured p95
if no reply yet:
    send(request, replica_B)    # duplicate
return first reply received
cancel the other, if cancellation is supported
```

**How to read this diagram:** read top to bottom. The request goes to replica A first. Only if A is silent after the hedge delay does a copy go to replica B, and the first reply to arrive wins.

```diagram
caption: Fig 3 — a hedged request: ask a second replica only when the first is slow, and take the faster answer
layout: col
tier: Client|sends one request|client
step: 1 send to replica A
tier: Replica A|no reply after the hedge delay|down
step: 2 after about p95 time, send a copy to B
tier: Replica B|replies quickly|compute
step: 3 first reply wins, the other is cancelled
tier: Response|the slow replica no longer sets the latency|client
```

Worked numbers. A backend has p95 = 20 ms and p99 = 200 ms. We hedge after 20 ms.

1. About 5 percent of requests take longer than 20 ms, so about 5 percent trigger a second copy. Extra load is about 5 percent.
2. A request ends up slow only if **both** copies are slow.
3. If the two replicas are independent, the chance that both take longer than 20 ms is 0.05 × 0.05 = 0.0025, which is 0.25 percent.
4. So the share of requests stuck beyond the hedge delay falls from 5 percent to about 0.25 percent, for about 5 percent extra work.

The Tail at Scale paper reports that in one benchmark, hedging after a short delay cut the 99.9th percentile of a large fan-out read by a large factor with only a small increase in load. Take the principle rather than the exact figure.

Caveats:

- Only hedge **idempotent** operations (reads, or writes designed to be safely repeated). See [idempotency and the exactly once myth](../idempotency-and-the-exactly-once-myth/).
- The two replicas must fail independently. If both are slow for the same reason (a shared overloaded database), hedging doubles the load and makes things worse.
- Cap the hedge rate. A budget such as "at most 5 to 10 percent of requests may be hedged" prevents amplification during a real outage.

**Tied requests** go further: send to two replicas at once, but tag each with the other's identity, so as soon as one starts executing it tells the other to cancel. This avoids most of the duplicated work.

#### 4. Micro-partitioning and load balancing

**Why:** a slow or overloaded machine drags down every request routed to it.

**What:** split data into many more small partitions than you have machines, so a small chunk can be moved away from a struggling machine quickly and hot spots are spread out. Pair this with a smarter load balancer.

**How:** a load balancer that uses **least outstanding requests** (send to the server with the fewest unfinished requests) or the **power of two choices** (pick two random servers and send to the less loaded one) avoids sending work to a server that is already behind. See [load balancing algorithms](../load-balancing-algorithms/).

#### 5. Load shedding and admission control

**Why:** when demand exceeds capacity, queues grow without bound and **everybody** gets slow.

**What, in plain words:** it is better to politely turn some people away at the door than to let everyone wait in an endless line.

**How:** **load shedding** drops excess requests early (return an error such as HTTP 503, or a cheaper degraded response), protecting latency for the requests you accept. Pair it with **prioritization** (health checks and paying customers first) and **bounded queues** (queues with a maximum length). See [backpressure and load shedding](../backpressure-and-load-shedding/).

#### 6. Isolation

Use **bulkheads**: separate pools, queues or hosts for different tenants and request classes, so one heavy or failing consumer cannot consume shared capacity. The name comes from ship hulls divided into watertight compartments. See [bulkheads and isolation](../bulkheads-and-isolation/).

#### 7. Good-enough results and graceful degradation

For some systems (search, recommendations), waiting for the last slow shard is not worth it. Return results from the shards that answered in time, flagged as partial, and fill in the rest later or skip it. This turns a hard latency tail into a small quality loss. See [graceful degradation](../graceful-degradation/).

#### 8. Cache wisely

Caches cut the median, but a cache miss path is the tail. Make sure the miss path is protected from **stampedes** (many simultaneous misses for the same key all hitting the database), for example with request coalescing, so only one request recomputes. See [cache stampede, penetration and avalanche](../cache-stampede-penetration-and-avalanche/).

## Comparison of techniques

| Technique | What it targets | Cost | Main risk |
|---|---|---|---|
| Lower utilization | Queueing delay | More hardware | Higher bill |
| Timeouts and deadlines | Hung or abandoned work | Choosing values | Timeouts too tight cause false failures |
| Hedged requests | Random per-replica slowness | A few percent extra load | Amplifies load if replicas share a cause |
| Tied requests | Same, with less duplicate work | Cross-replica signalling | Complexity |
| Micro-partitions | Hot spots and slow nodes | More metadata | Rebalancing logic |
| Load shedding | Overload collapse | Some rejected requests | Dropping valuable traffic if poorly prioritized |
| Isolation and bulkheads | Noisy neighbours | Reduced sharing efficiency | Unused reserved capacity |
| Partial results | Slowest-shard waits | Lower completeness | Product acceptance |
| Remove background jitter | Periodic spikes | Engineering effort | None significant |

## Measuring the tail

- Use **histograms or sketches**, not averaged percentiles, and keep enough data per window for the percentile you report. p99.9 needs thousands of samples per window.
- Record **both** client-side and server-side latency. The difference is queueing and network.
- Slice by **dimension** (endpoint, region, tenant, build version), because the tail often belongs to one slice and washes out in the global number.
- Beware of **coordinated omission** when load testing (see the latency lesson).
- Define latency **SLOs on percentiles**, for example "99 percent of requests under 300 ms over 28 days", and alert on SLO **burn rate** (how fast you are using up the allowed amount of slowness). See [SLIs, SLOs, SLAs and error budgets](../slis-slos-slas-and-error-budgets/).
- Look at **exemplars**: sample traces attached to slow histogram buckets, so a slow bucket links straight to a trace explaining it.

## A worked end-to-end budget

### Why do we need this?

Everything above becomes useful when you can turn it into a budget: "given our target, how fast must each part be?" This is how you decide where to spend engineering effort.

### What is it?

In plain words: split the allowed time among the steps, then check whether each step can meet its share.

### How does it work?

An API call has a user-facing target: p99 under 400 ms. The request calls an aggregator, which queries 20 shards in parallel, then one ranking service.

1. **Leaf requirement.** With 20 shards, a query is slow if any shard is. To keep the aggregate slow-rate at 1 percent, each shard's slow-rate must be about `1 − 0.99^(1/20)`. Since 0.99^(1/20) is about 0.9995, that is about 0.05 percent. So each shard must meet its time budget at its **p99.95**.
2. **Ranking budget.** Reserve 60 ms at p99.
3. **Aggregator and network budget.** 40 ms.
4. **What is left.** 400 − 60 − 40 = 300 ms for the shard fan-out at the aggregate p99. (This adds p99 budgets, which is a conservative simplification. Percentiles do not add exactly, but a budget needs a simple rule.)

If the measured shard p99.95 is 900 ms, the budget fails. Options, in order of cost:

1. Remove variability sources on the shards (GC tuning, compaction scheduling).
2. Add hedging to the shard calls after 40 ms.
3. Return partial results after 250 ms.
4. Shrink fan-out through better partitioning.

Each is a trade between cost, completeness and complexity, and each can be priced.

## How real systems deal with it

- **Google's web search and related systems** are the original motivation for "The Tail at Scale". Queries fan out to thousands of leaf servers, so the paper describes hedged and tied requests, micro-partitioning and selective replication of hot items.
- **Amazon's Dynamo** paper states that its latency service levels are defined at the 99.9th percentile, and reports using techniques such as balanced replica selection to improve the tail rather than just the mean.
- **Cassandra** supports speculative retries, a form of hedged reads, configurable by a percentile threshold.
- **Envoy and other proxies** provide hedging and per-request timeout and retry budgets at the service-mesh level, and gRPC defines hedging policies in its configuration.
- **Cloud load balancers** offer "least outstanding requests" strategies for precisely this reason.

## Common misconceptions

> [!warn]
> **"p99 is only 1 percent of users, so it is fine."** It is 1 percent of requests. With 40 requests per page, a third of page views touch it.
>
> **"If the median is good, the system is healthy."** Medians stay flat until a cliff. Watch p99 and the p99-to-p50 ratio.
>
> **"Adding more replicas fixes the tail."** More replicas help only if you use them cleverly (hedging, good balancing). In a scatter-gather design, **more shards make the tail worse**, because the request waits on more things.
>
> **"Retries are free resilience."** Retries multiply load during overload. Use budgets, exponential backoff with jitter and circuit breakers.
>
> **"Hedge everything."** Hedging non-idempotent writes, or hedging into a shared bottleneck, creates damage.

> [!warn]
> Percentiles of different components do not add. If service A has p99 = 100 ms and service B has p99 = 100 ms, a request that calls both in sequence does **not** have p99 = 200 ms. The sum of two random variables has its own distribution. If the two are independent, its p99 is usually somewhat less than the sum of the p99s. It can be close to the sum when slow periods coincide. Measure end to end.

> [!tip]
> **Interview angle.** When your design includes fan-out, say it out loud: "With 50 shards, the aggregator's latency is the maximum of 50 shard latencies. If each shard is slow 1 percent of the time, `1 − 0.99^50` is about 40 percent of queries will see a slow shard. I will use hedged reads after the p95 delay for idempotent queries, set a deadline with partial results, and keep shard utilization around 50 to 60 percent." Mention queueing, mention load shedding for overload, and note that you would alert on the SLO burn rate rather than on the average.

## Recap in plain words

- The tail is the small share of requests that are much slower than the rest, such as the slowest 1 percent.
- One page makes many requests, and one query can fan out to many servers. Both make you wait for the slowest.
- The chance that at least one of n requests is slow is `1 − 0.99^n`. At 40 requests it is 33 percent, and at 100 it is 63 percent.
- More shards in a scatter-gather design make the tail worse.
- Slow requests come from pauses, cache misses, locks, background jobs, noisy neighbours and, above all, queueing.
- The cheapest defence is to keep utilization moderate.
- Hedging asks a second server if the first is slow. Only do it for safe-to-repeat requests, and cap it.
- Load shedding turns some requests away so the rest stay fast.
- Isolation keeps one bad user or task from hurting others.
- Measure the tail with histograms, and set targets on percentiles.

## Key takeaways

- The tail is the slowest few percent of requests. p99, p99.9 and beyond describe it, and the p99-to-p50 ratio indicates variability.
- Users make many requests and systems fan out to many backends, so `1 − 0.99^n` shows the tail becomes the common case as `n` grows.
- Tails come from queueing, pauses, contention, background work, skew and synchronized events. Moderate utilization is the cheapest defence.
- Tail-tolerant techniques include hedged and tied requests, deadlines, micro-partitioning, load shedding, isolation and partial results.
- Hedge only idempotent work, only with independent replicas, and with a budget.
- Aggregate percentiles from histograms or sketches, slice by dimension, and set SLOs on percentiles.

## Check yourself

1. A page makes 25 independent calls and each is slow 1 percent of the time. Roughly what share of page views will see at least one slow call, and what would you try first to reduce it?
2. Why would hedging requests make an outage worse if both replicas sit in front of the same overloaded database?
3. Your p50 has not changed in a month, but p99 has doubled. What might that be telling you, and what would you check?

## Further reading

- "The Tail at Scale", Jeffrey Dean and Luiz André Barroso.
- "Dynamo: Amazon's Highly Available Key-value Store", DeCandia et al.
- *Designing Data-Intensive Applications*, Martin Kleppmann: the section on percentiles in practice.
- *Site Reliability Engineering*, Beyer et al.: service level objectives and handling overload.
- "How NOT to Measure Latency" (talk), Gil Tene.
- *Systems Performance*, Brendan Gregg.
