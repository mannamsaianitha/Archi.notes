---
title: Scalability
summary: What it really means for a system to scale, why adding machines rarely gives linear speedup, and the laws (Amdahl, USL) that explain the limits.
readTime: 24
level: Intermediate
tags: [scalability, amdahl, usl, stateless, capacity]
---

> [!tldr]
> - A system is **scalable** if performance stays acceptable as load grows and you can restore headroom by adding resources, at a cost that grows roughly in step with the load.
> - Scaling is limited by the part of the work that cannot be split (**Amdahl's law**) and by the cost of coordination between workers (the **Universal Scalability Law**). More machines can even make things slower.
> - The practical recipe is: make tiers **stateless**, push **state** to systems built to share it, remove **shared bottlenecks**, and scale each dimension (requests, data, geography) separately.

## What you'll learn

- What "will it scale?" really asks, and how it differs from "is it fast?" and "does it autoscale?".
- The different **dimensions** a system can grow along, and why each needs a different fix.
- The big idea of **stateless** versus **stateful** components, and why it decides how easily you can add machines.
- Why doubling the machines does not double the speed (**Amdahl's law**), and why too many machines can even hurt (the **Universal Scalability Law**).
- How **shared-nothing** designs dodge those limits, and how to test scalability with a simple load experiment.

**Before you start:** read [latency, throughput and percentiles](../latency-throughput-and-percentiles/) first. This lesson uses the words latency, throughput, p99 and utilization without re-explaining them.

## What the word actually means

### Why do we need this?

"Will it scale?" is asked constantly and answered badly, because the word is used for several different things. A founder might mean "can we handle a million users?". An engineer might mean "can we add servers?". A finance person might mean "will costs stay sensible?". If the team does not agree on the meaning, the design review is a conversation where everyone is right and nobody is understood.

### What is it?

In plain words: a system scales if, when more people use it, you can keep it working well by adding more stuff, and the amount of stuff you add is fair for the extra work.

Precisely, a system is **scalable** when, as the load on it increases, it can maintain its performance targets by adding resources, and the amount of resource it needs grows in reasonable proportion to the load. Three ingredients are packed in there:

1. **Load**: a measurable demand, described by a few **load parameters**. A load parameter is a number that captures how much the system is being asked to do: requests per second, number of concurrent users, rows in a table, read-to-write ratio, size of the biggest follower list. Which parameters matter depends on the system. Without naming them, "scale" is empty.
2. **Performance targets**: for example p99 latency below 300 ms, or a batch job finishing inside a night window. A system that "handles" ten times the load by becoming ten times slower has not scaled.
3. **Cost of growth**: if doubling the load needs four times the servers, you scale technically but not economically.

> [!analogy]
> A restaurant. "Scalable" does not mean "has a big kitchen today". It means: when the crowd doubles, you can add a second cook and a second oven and be about twice as capable, without rebuilding the building, and without paying four times as much.

Scalability is therefore a property relative to a load parameter, a target and a budget. "This design scales to 50,000 requests per second at p99 under 200 ms" is a claim. "This design scales" is not.

### How does it work?

To tell neighbouring ideas apart, ask which question each one answers:

| Term | Question it answers | Example |
|---|---|---|
| **Performance** | How fast is it at today's load? | p99 is 120 ms at 1,000 RPS |
| **Scalability** | What happens to performance as load grows, and what must I add to keep it? | At 10,000 RPS, 10x the servers keep p99 at 120 ms |
| **Elasticity** | Can capacity expand and shrink automatically, quickly, with demand? | An autoscaler adds nodes at 9 am and removes them at midnight |

A system can be fast but not scalable: a single in-memory process is instant at small load and impossible to grow. It can be scalable but not elastic: you can add machines, but only when a person files a ticket. Elasticity is only worth having on top of scalability.

## The dimensions of growth

### Why do we need this?

Suppose your product is a photo-sharing app and it gets slow. Someone says "add more servers". But if the real problem is that the photo table has grown to 2 billion rows, more web servers change nothing. Growth comes in several different shapes, and each shape has its own medicine.

### What is it?

In plain words: "more load" can mean more people, more data, more places, or more teams. Name which one you mean.

Precisely, the common dimensions:

- **Request load**: more operations per second. Remedy: more compute behind a load balancer, caching, queues.
- **Data volume**: more bytes to store and search. Remedy: **partitioning** (splitting data across machines, also called sharding), tiered storage, indexes. Adding web servers does nothing here.
- **Data per entity (skew)**: one customer or celebrity with 1,000 times more data than average. Remedy: special handling of "hot" keys.
- **Concurrency and connections**: more simultaneously open sessions, such as chat or streaming. Remedy: connection-efficient servers, spreading connections across machines.
- **Geography**: users spread across the globe. Remedy: CDNs (networks of servers near users), regional deployments, data replication.
- **Organization**: more teams and more services. Remedy: clear service boundaries and ownership. This is real scalability too, and it is often what limits growth first.

### How does it work?

Read the picture as a story of a growing product. Each time a new pressure appears, a different remedy is used.

**How to read this diagram:** go top to bottom. Each arrow names a new pressure, and the box below it is the remedy that answers that pressure.

```diagram
caption: Fig 1 — the same product grows along independent axes, each with its own remedy
layout: col
tier: Growing product|more users, more data, more regions|client
step: 1 requests per second rise
tier: Stateless app tier|add instances|compute
step: 2 hot reads
tier: Cache layer|absorbs repeated reads|cache
step: 3 data no longer fits one node
tier: Partitioned storage|split by key across nodes|storage
step: 4 users far away
tier: Regional copies|replicas and CDN near users|network
```

## Starting from one box: the usual growth path

### Why do we need this?

Beginners often hear "design for scale" and imagine building a giant distributed system on day one. That is almost always a mistake. Every extra moving part is something that can break. You need to know the usual order in which real systems grow, so you add complexity only when the numbers demand it.

### What is it?

In plain words: start simple, and add one new idea at a time, each time something really runs out.

Precisely, start with one machine running the web server, the application code and the database. It is wonderful: no network hops, no distributed failure modes, simple to debug. At some load it saturates (runs out of capacity).

### How does it work?

The usual evolution, step by step:

1. **Separate the database** from the app, so each can be sized independently.
2. **Run several app servers** behind a **load balancer** (a machine that spreads incoming requests across servers). This only works if no server holds irreplaceable state in its memory (see the next section).
3. **Add a cache** to avoid repeating expensive reads. A cache keeps copies of popular answers in fast memory.
4. **Add read replicas** to the database: extra copies that answer read questions, so the main database is not asked everything.
5. **Partition the data** when one primary database cannot hold the writes or the volume.
6. **Move slow work off the request path** into queues and background workers, so the user does not wait for it.
7. **Go multi-region** for lower latency and to survive the loss of a whole data center region.

Each step costs complexity. The skill is to take the next step when the data says you must, and not before. Experienced engineers often advise running the simplest architecture that meets today's load and the next order of magnitude (about 10 times more).

## Stateless versus stateful: the central idea

### Why do we need this?

Picture two restaurants. In the first, each waiter memorizes the orders for their own tables. In the second, every order is written on a shared ticket rail that any waiter can read.

If the restaurant gets busy, the second one just hires another waiter and they are useful in minutes. The first cannot do that: a new waiter knows nothing, and if a waiter falls sick, their tables' orders go home with them. This is the most important idea in scaling, and it decides how easily you can add machines.

### What is it?

In plain words: a component is **stateless** if it remembers nothing between requests, so any copy can serve any request. It is **stateful** if it remembers things, so different copies are not interchangeable.

Precisely, a **stateless** component handles each request using only what arrives with the request or what sits in shared storage. A **stateful** component keeps data between requests in its own memory or disk: a user's login session, a half-finished upload, the rows of a table. **State** is simply that remembered data.

### How does it work?

If a server holds nothing unique, then:

1. To add capacity, start another identical instance. The load balancer begins sending it traffic.
2. If one dies, nothing is lost. The next request goes to another server.
3. Deployments become easy: replace instances one at a time.

A stateful component can still be scaled, but each instance is now distinct, so you must decide how the data is split, copied and found. This is why the scaling discussion is largely a discussion about **where state lives**.

**How to read this diagram:** requests flow top to bottom. The three app servers hold nothing of their own. Everything they need sits in the shared stores at the bottom.

```diagram
caption: Fig 2 — stateless servers are interchangeable because state is pushed to shared stores
tier: Clients|many users|client
step: 1 any request, any server
tier: Load balancer|no stickiness required|traffic
step: 2 spread evenly
tier: App server 1|stateless|compute ; App server 2|stateless|compute ; App server 3|stateless|compute
step: 3 read and write state
tier: Session + cache store|fast shared memory|cache ; Database|durable records|storage
```

### Making a tier stateless

Typical moves:

- Store **sessions** (the record that says "this user is logged in") in a shared cache, or in a signed token the client carries, instead of in server memory. See [sessions, cookies and JWTs](../sessions-cookies-and-jwts/).
- Store **uploads** in object storage (a service for large files), not on a server's local disk.
- Make requests **idempotent**, meaning safe to repeat, so a retry is harmless if the load balancer resends a request to another server.
- Keep **configuration** external so all instances agree.

## Why more machines do not mean proportional speedup

### Why do we need this?

You might expect that 10 machines do 10 times the work. If that were true, scaling would be easy: just buy more. In reality, 10 machines often give maybe 6 or 7 times the work, and 1,000 machines might give only 20. You need to understand why, so you can predict where adding machines stops paying off.

Two models explain it. Learn both.

## Amdahl's law: the serial fraction

### Why do we need this?

Picture a group project. Ten people can research in parallel, but only one person can staple the final report, and stapling takes a fixed 10 minutes. Whether you have 10 researchers or 1,000, the stapling still takes 10 minutes. That fixed, one-person step sets a floor on the total time.

### What is it?

In plain words: the part of the job that cannot be split sets the best speedup you can ever get.

Precisely, any job has parts that can be done in parallel and parts that cannot (reading a single config, a global lock, a final merge, one shared database primary). Let `p` be the fraction of the work that can be parallelized, so `1 − p` is the **serial fraction** (the part that must happen one step at a time). **Amdahl's law** gives the maximum speedup with `N` workers.

### How does it work?

First the intuition. With `N` workers, the parallel part shrinks to `p ÷ N` of its old time (split `N` ways). The serial part stays exactly `1 − p`. Total time is the sum, and speedup is "old time divided by new time", where the old time is 1:

```
speedup(N) = 1 / ((1 − p) + p / N)
```

As `N` grows without limit, `p ÷ N` shrinks to nothing. Only the serial part remains, so speedup approaches `1 ÷ (1 − p)`. That is the ceiling.

Worked example with p = 0.95 (a very good job, 95 percent parallel, 5 percent serial):

1. With N = 1 worker: 1 ÷ (0.05 + 0.95) = 1.0. No speedup, as expected.
2. With N = 10: the parallel part is 0.95 ÷ 10 = 0.095. Time = 0.05 + 0.095 = 0.145. Speedup = 1 ÷ 0.145 = 6.9.
3. With N = 100: parallel part 0.0095. Time = 0.0595. Speedup = 16.8.
4. With N = infinity: parallel part is 0. Time = 0.05. Speedup = 1 ÷ 0.05 = 20.

| Workers N | Calculation | Speedup |
|---|---|---|
| 1 | 1 / (0.05 + 0.95) | 1.0x |
| 2 | 1 / (0.05 + 0.475) | 1.90x |
| 10 | 1 / (0.05 + 0.095) | 6.90x |
| 100 | 1 / (0.05 + 0.0095) | 16.8x |
| 1,000 | 1 / (0.05 + 0.00095) | 19.6x |
| infinity | 1 / 0.05 | 20x |

Ten times the machines gives 6.9 times the speed. A thousand gives under 20. If p were 0.5, the ceiling would be 2x no matter how much you spent. The lesson is not "parallelism is useless". It is: **find and shrink the serial part**, because that part decides your maximum.

In a web service the "serial fraction" is often a shared resource: the single database primary taking all writes, a global counter, a lock around a critical section, a single message-broker partition, a leader that sequences everything. Adding more app servers parallelizes the cheap stateless part and leaves the expensive serial part untouched.

> [!example]
> A checkout service spends 30 ms in stateless code, which can run on any number of app servers, and 10 ms in a transaction against one database primary that cannot be parallelized. For **throughput**, what matters is the primary's capacity. If the primary can commit 1,000 such transactions per second, then 10 app servers or 1,000 app servers both cap out at 1,000 per second. You would need to shard the data or relax the transaction to raise that ceiling.

## The Universal Scalability Law: coordination costs

### Why do we need this?

Amdahl's law is optimistic. It says extra workers never hurt, they just help less. But think of a kitchen. Two cooks work fine. Twenty cooks in one small kitchen bump into each other, argue over the same knife, and keep asking "who is doing what?". Output can actually fall. Real systems behave like this too.

### What is it?

In plain words: when workers must talk to each other, the cost of talking grows faster than the number of workers. At some point, adding a worker costs more in chatter than it gives in work.

Precisely, Neil Gunther's **Universal Scalability Law (USL)** adds a second penalty to Amdahl's. With `N` workers, relative capacity is:

```
C(N) = N / (1 + α(N − 1) + β·N(N − 1))
```

- `α` (alpha) is **contention**: queueing for shared resources. It plays the Amdahl role, and grows in a straight line with N.
- `β` (beta) is **coherency**, also called crosstalk: the cost of keeping workers consistent with each other, such as cache coherence, distributed-lock traffic, gossip, or every node needing to know about every other. It grows with the **square** of N, because the number of pairs of nodes grows that way. (With 10 nodes there are 45 pairs. With 100 nodes there are 4,950.)

### How does it work?

Read the formula as: capacity = number of workers divided by a "slowdown factor". The slowdown factor starts at 1 and gets bigger as contention and crosstalk add on.

Worked example with α = 0.05 and β = 0.001. For each N, compute the denominator in three pieces:

1. N = 10: α(N−1) = 0.05 × 9 = 0.45. β·N(N−1) = 0.001 × 90 = 0.09. Denominator = 1 + 0.45 + 0.09 = 1.54. Capacity = 10 ÷ 1.54 = 6.49.
2. N = 50: α part = 0.05 × 49 = 2.45. β part = 0.001 × 2,450 = 2.45. Denominator = 5.90. Capacity = 50 ÷ 5.90 = 8.47.
3. N = 100: α part = 4.95. β part = 0.001 × 9,900 = 9.90. Denominator = 15.85. Capacity = 6.31.

| N | Denominator | Relative capacity C(N) |
|---|---|---|
| 1 | 1 | 1.00 |
| 10 | 1 + 0.45 + 0.09 = 1.54 | 6.49 |
| 20 | 1 + 0.95 + 0.38 = 2.33 | 8.58 |
| 30 | 1 + 1.45 + 0.87 = 3.32 | 9.04 |
| 50 | 1 + 2.45 + 2.45 = 5.90 | 8.47 |
| 100 | 1 + 4.95 + 9.90 = 15.85 | 6.31 |

Capacity peaks near `N = sqrt((1 − α) ÷ β)`, which for these numbers is sqrt(0.95 ÷ 0.001) = sqrt(950), about 31. After that it **declines**. At 100 nodes you have less throughput than at 20. This "retrograde" behaviour is real: lock convoys, inter-node chatter and shared-cache invalidation storms make big clusters worse than medium ones.

Practical meaning: you do not scale by adding nodes forever. You scale by cutting contention (`α`) and cross-talk (`β`), for example by partitioning so that nodes do not need to talk to each other.

**How to read this diagram:** read top to bottom. Each box is a more realistic picture of how capacity grows, and the last box is the design goal.

```diagram
caption: Fig 3 — Amdahl flattens the curve, the USL bends it back down
layout: col
tier: Ideal|capacity equals N|client
step: 1 serial fraction caps it
tier: Amdahl|rises, then flattens at 1 over 1 minus p|compute
step: 2 add coordination cost
tier: Universal Scalability Law|peaks, then declines|queue
step: 3 so redesign to shrink alpha and beta
tier: Partitioned shared-nothing|independent shards keep slopes near linear|storage
```

### Going deeper: where do alpha and beta come from?

You rarely know α and β in advance. Teams measure throughput at several cluster sizes (see "Measuring scalability" below) and fit the USL curve to the points. The fitted values then say whether the limit is mostly contention (fix shared resources) or mostly crosstalk (fix chatter). Treat the fit as a guide, not a guarantee. It is a model of behaviour, not a law of physics.

## Shared-nothing: the architecture that scales

### Why do we need this?

Both laws say the same thing from different angles: **interaction between workers is the enemy of scaling**. If workers never need to wait for each other or talk to each other, there is nothing to cap the speedup.

### What is it?

In plain words: give each machine its own slice of the data and its own work, so machines hardly ever need each other.

Precisely, a **shared-nothing** design splits data and work into independent partitions. Each node owns its own memory, disk and CPU, and requests are routed to the owner. Because partitions do not coordinate, `α` and `β` stay small, and adding a node adds nearly a full node's worth of capacity.

### How does it work?

1. Pick a **partition key**, such as user ID.
2. Use a rule (for example, a hash of the key) to decide which node owns which keys.
3. Route each request straight to the owning node.
4. To grow, add nodes and move some keys onto them.

You pay for it elsewhere. Operations that span partitions (joins, multi-row transactions) become hard, and routing and rebalancing logic appear. The partitioning module covers this in [why partition](../why-partition/). For now, remember: **linear scaling comes from independence, not from hardware.**

## Where scaling breaks in practice

These are the usual culprits when a tier "should scale but does not".

- **A single hot key or row.** All traffic for one popular item lands on one shard, so the other shards sit idle. Remedies: caching, replicating the hot item, splitting the counter into sub-counters.
- **A shared lock or a global sequence.** Every worker waits on one mutex (a lock that lets one thread in at a time) or one auto-increment counter.
- **Connection limits.** Each app instance opens connections to the database. With 200 app instances each holding 50 connections, you have 10,000 connections, which many databases handle poorly. Fix with pooling proxies and smaller pools. Scaling the front tier can melt the back tier.
- **Fan-out amplification.** One user action triggers hundreds of internal calls. Doubling users doubles the internal calls and amplifies tail latency.
- **Synchronous chains.** If A calls B calls C calls D in series, availability and latency multiply across the chain.
- **Cache dependence.** A system that works only because 98 percent of reads hit the cache will collapse if the cache empties. The database cannot absorb the sudden 50 times increase in reads: before, 2 in 100 reads reached it, and now all 100 do.
- **Stateful sessions pinned to servers.** The load balancer cannot rebalance, so new instances stay idle while old ones overload.
- **Non-scalable algorithms.** A step that takes time proportional to n² was fine at 1,000 items (1 million operations) and is a disaster at 1,000,000 items (a million million operations). Growth rates matter at scale.

> [!warn]
> **Scaling the stateless tier moves the bottleneck, it does not remove it.** Doubling web servers doubles the load on the database, queue, cache and downstream APIs. Always ask "what is the next thing to saturate?" before you celebrate. See [finding the bottleneck](../finding-the-bottleneck/).

## Scaling strategies at a glance

This table is a map of the tools you will meet later in the course. Do not memorize it now. Return to it as each tool is taught.

| Strategy | What it scales | How | Cost |
|---|---|---|---|
| Replicate stateless servers | Request throughput | More instances behind a load balancer | Needs externalized state |
| Cache | Read throughput, latency | Serve repeats from memory | Staleness, invalidation |
| Read replicas | Read throughput on databases | Copy data to followers | Replication lag |
| Partition (shard) | Data volume and write throughput | Split data by key | Cross-shard queries, rebalancing |
| Queue and async | Burst absorption | Decouple producers and consumers | Eventual completion |
| Precompute (materialize) | Read cost | Do work at write time | Write cost, storage |
| Denormalize | Read cost | Store data pre-joined | Duplicate data to update |
| CDN | Static and geographic reach | Serve from edge | Invalidation |
| Reduce work | Everything | Better algorithms, less data | Engineering time |

Note the last row. The cheapest scalability is **doing less work per request**. A 2x efficiency gain in code is a 2x capacity gain on the same fleet, with no new moving parts.

## Measuring scalability

### Why do we need this?

Models are guides. Your real system has its own quirks. The only way to know how it scales is to test it. Guessing leads to buying capacity you do not need or discovering a wall during your biggest sale.

### What is it?

In plain words: run the same load test with 1 server, then 2, then 4, then 8, and see how much extra capacity each doubling really gives.

### How does it work?

You change **one thing at a time**:

1. Fix a latency target (say p99 under 200 ms).
2. With 1 instance, increase load until p99 crosses the target. Record the throughput at that point; call it `X1`.
3. Repeat with 2, 4 and 8 instances, keeping the data tier constant or scaling it deliberately.
4. Plot throughput against instances and compare with the "perfect" line `X1 × N`. The gap is your **efficiency**. Where the curve bends tells you which law applies.

A sample result: `X1 = 400` RPS, `X2 = 780`, `X4 = 1,450`, `X8 = 2,300`.

- At 2 nodes, perfect would be 800. Efficiency is 780 ÷ 800 = 97.5 percent.
- At 4 nodes, perfect is 1,600. Efficiency is 1,450 ÷ 1,600 = 90.6 percent.
- At 8 nodes, perfect is 3,200. Efficiency is 2,300 ÷ 3,200 = 72 percent.

The bend between 4 and 8 nodes means something shared is saturating. A profile of that tier is the next move.

> [!note]
> **Scale-up headroom is a feature.** Design so that the next 10x requires adding resources and configuration, not a rewrite. The design for 100x is usually different from the design for 10x, and building for 100x on day one is a classic waste.

## How real systems approach it

- **Web-scale stores.** Dynamo-style key-value stores and Google's Bigtable partition data across many nodes so that capacity grows by adding nodes. Cassandra and DynamoDB expose the same model. They accept restricted query shapes in exchange for near-linear scaling.
- **Stateless web tiers on cloud autoscaling groups.** Nearly all large web companies run horizontally scaled stateless fleets fronted by load balancers. State lives in managed databases, caches and object stores.
- **Sharded relational databases.** Large deployments of MySQL and PostgreSQL scale beyond one machine by sharding at the application layer or with middleware such as Vitess, trading away cross-shard transactions.
- **Message logs.** Kafka scales a topic by splitting it into partitions processed independently, with ordering guaranteed only within a partition. Again independence buys linearity, and ordering is the price.

## Common misconceptions

> [!warn]
> **"Microservices make it scalable."** Splitting a codebase does not scale load. It adds network hops. Scalability comes from independent, partitionable, stateless-where-possible components, whatever their packaging.
>
> **"The cloud scales automatically."** Autoscaling adds instances only to tiers that are designed to be added to. A single-primary database does not become elastic because it runs in a cloud.
>
> **"NoSQL scales, SQL does not."** What matters is the access pattern and whether data partitions cleanly. Relational systems can scale with sharding. NoSQL systems can bottleneck on hot partitions.
>
> **"Scale for a billion users from day one."** Premature scaling costs complexity and delay. Scale for the next order of magnitude and keep the path open.
>
> **"Throughput is the only scaling metric."** A system that sustains the throughput but whose p99 degrades tenfold has not scaled.

> [!tip]
> **Interview angle.** When you propose "just add more servers", an interviewer will ask what the next bottleneck is. Pre-empt it: name the load parameter, say which tier is stateless, point out the serial resource (usually the primary database or a hot key) and say how you would partition or cache around it. Mentioning Amdahl's law in one sentence, "the serial part caps the speedup", signals real understanding. Also state numbers: "At 5,000 writes per second one primary is borderline, so I shard by user ID."

## Recap in plain words

- "Scalable" means: as load grows, you can add resources to keep performance good, and the cost grows fairly.
- Always say which load grows (requests, data, users, regions, teams). Each has a different fix.
- Speed, scalability and elasticity are three different things.
- A stateless server remembers nothing, so you can clone it. State has to live somewhere built to share it.
- Amdahl's law: the part of the work that cannot be split sets a ceiling on speedup.
- The Universal Scalability Law: talking between machines costs more as the group grows, so a very big cluster can be slower than a medium one.
- Machines that share nothing scale best, because they never wait for each other.
- Test it: run the same load with 1, 2, 4, 8 instances and compare to perfect scaling.
- Fixing one tier just moves the pressure to the next one.

## Key takeaways

- Scalability is relative to a named load parameter, a performance target and a cost. It is not the same as speed or elasticity.
- Name the dimension of growth (requests, data, concurrency, geography, teams) because each has its own remedy.
- Stateless tiers scale by cloning. State must live in stores built to share or split it.
- Amdahl's law: the serial fraction sets a speedup ceiling of `1 ÷ (1 − p)`. The USL adds coordination cost, which can make bigger clusters slower.
- Linear scaling comes from independence (shared-nothing partitioning), and the cheapest scaling is doing less work per request.
- Scaling one tier shifts the bottleneck to the next, so plan for what saturates next.

## Check yourself

1. Your web servers are stateless and you doubled them, but throughput barely moved. List two places where the extra capacity could be blocked, and how you would find out which one it is.
2. A job is 80 percent parallel. Using Amdahl's law, what is the best possible speedup, and what would you do to raise it?
3. Why might a 100-node cluster deliver less throughput than a 20-node cluster? What design change would you try first?

## Further reading

- *Designing Data-Intensive Applications*, Martin Kleppmann: the chapters on scalability and partitioning.
- *Guerrilla Capacity Planning*, Neil Gunther: the Universal Scalability Law.
- "Validity of the single processor approach to achieving large scale computing capabilities", Gene Amdahl (1967).
- *Site Reliability Engineering*, Beyer et al.: capacity planning and load.
- *Systems Performance*, Brendan Gregg.
