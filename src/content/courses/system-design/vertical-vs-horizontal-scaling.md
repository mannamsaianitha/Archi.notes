---
title: Vertical vs Horizontal Scaling
summary: "Scaling up versus scaling out: what each really costs, where each breaks, and how to decide using capacity arithmetic rather than slogans."
readTime: 22
level: Intermediate
tags: [scaling, capacity, availability, architecture]
---

> [!tldr]
> - **Vertical scaling** (scale up) makes one machine bigger; **horizontal scaling** (scale out) adds more machines and spreads work across them.
> - Vertical is simple but has a hard ceiling, rising price per unit, and a single point of failure. Horizontal is nearly unlimited and resilient but needs stateless design, data partitioning and more operational machinery.
> - Real systems use both: scale up until it hurts, scale out the stateless tiers early, and scale the data tier out last and carefully.

## What you'll learn

- The two ways to add capacity: a **bigger machine** or **more machines**.
- Why each one is attractive, and exactly where each one stops working.
- How to do the **capacity arithmetic**: how many servers do I need, including spares?
- Why **state** (remembered data) makes scaling out hard, and how real systems grow in stages.
- A simple decision guide you can use in a design discussion or interview.

**Before you start:** read [scalability](../scalability/) first. This lesson relies on its ideas of stateless versus stateful components and on Amdahl's law. A quick look at [latency, throughput and percentiles](../latency-throughput-and-percentiles/) helps too.

## The two directions

### Why do we need this?

Your service is slow, and when you look, one resource has run out: CPU, memory, disk speed or network. What now? You cannot simply "make it faster" by wishing. You must add more of the scarce resource, and there are exactly two ways to do that. Choosing badly can cost months of work or a lot of money, so it is worth understanding both before you reach for either.

### What is it?

In plain words: either buy a bigger machine, or buy more machines.

Precisely:

- **Vertical scaling** (also **scaling up**): replace or upgrade the machine with a bigger one. More cores, more RAM, faster disks, a faster network card. One node, more powerful.
- **Horizontal scaling** (also **scaling out**): add more machines of similar size and divide the work among them. Many nodes, each ordinary.

A **node** here just means one machine (or one server instance) in your system.

> [!analogy]
> A delivery business. Vertical scaling is replacing your van with a bigger truck. Horizontal scaling is hiring more drivers with vans. A bigger truck is easy to manage, but there is a biggest truck, it costs disproportionately more, and if it breaks down, nothing gets delivered. A fleet needs dispatching, but it keeps going when one van fails, and you can keep adding vans.

### How does it work?

**How to read this diagram:** the first two boxes show the vertical move (swap small for large). The remaining boxes show the horizontal move (keep the size, add a load balancer and more nodes).

```diagram
caption: Fig 1 — the two directions of growth
tier: One small server|2 cores, 8 GB|compute
step: 1 vertical, swap for a larger one
tier: One large server|32 cores, 256 GB|compute
step: 2 horizontal, keep the size and add more
tier: Load balancer|spreads requests|traffic
step: 3 many nodes share the load
tier: Node A|ordinary size|compute ; Node B|ordinary size|compute ; Node C|ordinary size|compute
```

Think of the figure as two stories on one page. The first two boxes tell the vertical story. The last two tell the horizontal story. A **load balancer** is a machine that receives requests and hands each one to one of several servers.

## Vertical scaling in depth

### Why do we need this?

Because it is the first thing almost every team should try. If a bigger machine fixes your problem in an afternoon, you saved weeks of design work. You need to know why it is attractive, and just as important, when it will stop working.

### What is it?

In plain words: make the one machine stronger. Your code does not need to know anything changed.

Precisely, you move the same software onto hardware with more CPU cores, more memory, faster storage or a faster network interface. All state stays in one place.

### How does it work?

**Why it is attractive**

1. **No code or architecture change** in the simple case. The application sees more cores and memory and uses them.
2. **No distribution problems.** All state is in one place, so there are no partial failures, no replication lag (delay while copies catch up), no network between components, and transactions are easy and fast.
3. **Lower operational load.** One machine to patch, monitor and back up.
4. **Data locality.** Reading memory takes nanoseconds, up to roughly a hundred nanoseconds. Even a fast data-center network hop costs a fraction of a millisecond, which is thousands of times slower. Operations that touch lots of data together (joins, large sorts, graph traversals) are much faster on one big machine than across a network.

**Why it eventually stops**

1. **A ceiling.** There is a largest machine you can buy. Cloud providers offer instances with terabytes of RAM and hundreds of vCPUs (virtual CPUs), which is enormous but finite. Past it you have no move left.
2. **Non-linear cost.** Price per unit of capacity typically rises at the top end. The biggest machines cost much more than two machines of half the size. Costs grow faster than capacity.
3. **Diminishing returns inside the box.** More cores help only if the software uses them. By Amdahl's law (see [scalability](../scalability/)), the serial fraction of the program and lock contention limit how many cores are useful. A single-threaded component sees no benefit from 64 cores. Very large machines also have non-uniform memory (**NUMA**), where memory attached to another processor socket is slower to reach.
4. **Single point of failure.** One machine means one **blast radius** (how much breaks when one thing fails). A hardware fault, a kernel panic, or a reboot for patching takes everything down.
5. **Downtime to change.** Resizing a machine often means a restart, which is a disruption window.
6. **Slow recovery.** A 2 TB database that crashes needs time to restart, warm its caches and replay its logs. Bigger boxes mean longer outages.

**Where vertical is the right answer**

- Small and medium databases. A primary (the main copy that takes writes) on a strong machine can serve a surprising amount of traffic. Many successful products ran for years on one well-tuned relational database plus replicas.
- Workloads with tight data coupling that are hard to split, such as a single transactional ledger.
- When engineering time is the scarce resource and a bigger instance is cheaper than a redesign.
- Short-term relief while you build the longer-term fix.

## Horizontal scaling in depth

### Why do we need this?

Because one machine, however big, has a ceiling, a high price at the top, and a single point of failure. For a service that must grow without limits and stay up when hardware dies, you need many machines working together.

### What is it?

In plain words: instead of one strong worker, hire many ordinary workers and split the jobs between them.

Precisely, you run multiple copies of a service (or multiple pieces of a dataset) on separate machines, with a **routing layer** that decides which machine handles which request.

### How does it work?

**Why it is attractive**

1. **Practically unbounded capacity.** Add as many nodes as budget and software allow.
2. **Commodity pricing.** Many mid-sized machines are usually cheaper per unit of capacity than a few giants.
3. **Fault tolerance.** With N nodes, losing one removes about 1/N of capacity instead of everything. You can size capacity for "N+1" survival (enough to keep going after losing one node).
4. **Incremental growth.** Add capacity in small steps, and in the cloud, remove it just as fast.
5. **Rolling changes.** Upgrade or restart one node at a time, with no full outage.
6. **Geographic placement.** Nodes can live in several regions, near users.

**The price you pay**

1. **Distribution is hard.** Networks fail, drop and delay messages, and machines die independently. You inherit **partial failure** (some parts work while others do not), timeouts, retries and ambiguity ("did my call succeed or not?").
2. **State must be handled.** Stateless tiers clone trivially, but data has to be partitioned and replicated, with its consistency trade-offs.
3. **A routing layer is needed.** Load balancers for stateless tiers, shard routers or consistent hashing for data.
4. **Cross-node operations are costly.** Joins across shards, distributed transactions and global ordering become slow or complex.
5. **More operational surface.** Deployment, configuration, service discovery (how nodes find each other) and observability for dozens or thousands of instances.
6. **Coordination overhead** can make big clusters sub-linear or even retrograde (see the Universal Scalability Law in the previous lesson).

## Side-by-side comparison

| Aspect | Vertical (scale up) | Horizontal (scale out) |
|---|---|---|
| Upper limit | Largest available machine | Very high; limited by software and coordination |
| Cost curve | Superlinear near the top | Roughly linear, plus overhead of the fleet |
| Availability | Single point of failure unless replicated | Survives node loss with spare capacity |
| Complexity | Low: one box | High: distribution, routing, state |
| Application changes | Often none | Usually required: stateless design, idempotency, partitioning |
| Latency inside the box | Excellent (memory speed) | Network hops add latency |
| Consistency | Easy: local transactions | Hard: replicas, partitions, coordination |
| Downtime to grow | Often a restart | Often none |
| Capacity granularity | Large jumps | Fine steps |
| Good fit | Small to medium databases, tightly coupled workloads | Web and API tiers, caches, large datasets, queues |

"Superlinear" means the cost grows faster than the capacity does.

## A worked capacity example

### Why do we need this?

Slogans like "just scale out" do not tell you how many machines to buy. In a design discussion, or when you request budget, you need a defensible number. The arithmetic below is short and you will reuse it constantly.

### What is it?

In plain words: work out how much one machine can safely do, divide the total load by that, round up, then add spare machines.

Precisely, `nodes = peak load ÷ (per-node capacity × target utilization)`, rounded up, plus spare nodes for failures. The **target utilization** is the share of a machine's capacity you are willing to use at peak (leaving the rest as breathing room, as the latency lesson explained).

### How does it work?

**Requirement:** serve 12,000 requests per second at peak. One 8-core machine, as measured, completes 1,500 RPS at 100 percent CPU. Policy: run at no more than 70 percent CPU at peak so latency stays low, and keep enough spare to lose one node.

Horizontal plan:

1. Usable throughput per node at 70 percent: 1,500 × 0.7 = **1,050 RPS**.
2. Nodes for peak: 12,000 ÷ 1,050 = 11.43. You cannot buy 0.43 of a machine, so round up to **12**.
3. Add one for N+1 redundancy: **13 nodes**.
4. Check the failure case. With 12 left after losing one, each carries 12,000 ÷ 12 = 1,000 RPS. That is 1,000 ÷ 1,500 = 66.7 percent CPU, still under the 70 percent policy.

Vertical plan: you would need a machine about 8 times as large (12,000 ÷ 1,500) if you ran it at 100 percent, or about 11.4 times as large at the 70 percent policy (12,000 ÷ 1,050), with no redundancy. Even if such a machine existed, it would be one failure away from a total outage. You would buy two and still have a failover story to design. The horizontal plan is more natural here.

The horizontal answer arrives with an availability argument for free: 13 nodes, any one of which can die without hurting. That is the failover capacity discussed in [redundancy and failover](../redundancy-and-failover/).

**How to read this diagram:** read top to bottom. Peak traffic enters a load balancer, which spreads it over twelve working nodes plus one spare. If any one node dies, the other twelve still carry the load.

```diagram
caption: Fig 2 — the sizing result, 12 nodes for peak plus 1 spare, so one failure still leaves 66.7 percent CPU
layout: col
tier: Peak traffic|12,000 RPS|client
step: 1 spread the requests
tier: Load balancer|health checks remove a dead node|traffic
step: 2 each node takes about 1,000 RPS
tier: 12 working nodes|about 67 percent CPU each after one loss|compute ; 1 spare node|the N+1 safety margin|compute
```

### Going deeper: the N+1 and N+2 rule

The fewer nodes you have, the more expensive redundancy is.

1. With 2 nodes, to survive losing one, the survivor must carry everything. So each node can run at no more than 50 percent. Half your fleet is "wasted" as spare.
2. With 10 nodes, losing one leaves 9 to carry the load of 10. Each can safely run up to 90 percent of its capacity (9 ÷ 10).

So many small nodes lower the **cost of redundancy** per unit of capacity. With N nodes you reserve about 1/N of capacity for each failure you want to tolerate.

## State is what makes horizontal scaling hard

### Why do we need this?

You will often hear "just add more servers". That works instantly for some parts of a system and almost not at all for others. The difference is nearly always **state**. If you cannot tell which parts hold state, you cannot tell which parts scale easily.

### What is it?

In plain words: a part that remembers things cannot be cloned freely. A part that remembers nothing can.

Precisely, whether a tier can scale out depends almost entirely on whether it holds state that is unique to it. (Recall from [scalability](../scalability/): **state** is data a component keeps between requests.)

### How does it work?

Sort each tier by what it remembers:

| Tier | State | Scale out easily? | Typical technique |
|---|---|---|---|
| Web and API servers | None, if sessions are externalized | Yes | Clone behind a load balancer |
| Cache | Derived, can be rebuilt | Yes, with care | Partition keys with consistent hashing |
| Message queues and logs | Durable queue contents | Yes, by partition | Split topics into partitions |
| Primary database | The system of record | Hard | Replicas for reads; shard for writes |
| File and object storage | Large blobs | Yes | Hash or range placement, replication |

(**Consistent hashing** is a way to assign keys to nodes so that adding or removing a node moves only a small share of keys. You will study it in the partitioning module.)

### Going deeper: sticky sessions are a trap

If a login lives in one server's memory, the load balancer has to keep sending that user to that server. This is **session affinity**, also called **sticky sessions**. It works, but it defeats the point:

1. Load becomes uneven. A server with many heavy users cannot shed them.
2. Losing that server logs those users out.
3. Newly added instances get no existing traffic.

Moving sessions into a shared store, or into a signed token the client carries, removes the need for stickiness. See [sessions, cookies and JWTs](../sessions-cookies-and-jwts/).

## The scaling path of a typical web system

### Why do we need this?

Systems rarely pick one direction for everything. They pick per tier, based on whether the tier holds state. Knowing the usual path lets you recognize what stage a system is in and what the sensible next step is.

### What is it?

In plain words: scale the easy, stateless parts out first, and leave the hard, stateful database for last.

### How does it work?

**How to read this diagram:** top to bottom, each box is a stage a growing system passes through. Each arrow says what pushed it to the next stage.

```diagram
caption: Fig 3 — a typical evolution, scaling out the cheap stateless parts first
layout: col
tier: Stage 1|one box does everything|compute
step: 1 split tiers
tier: Stage 2|app servers separate from the database|compute
step: 2 clone the stateless tier
tier: Stage 3|load balancer and many app servers|traffic
step: 3 relieve the database
tier: Stage 4|cache plus read replicas plus bigger primary|cache
step: 4 write limit reached
tier: Stage 5|sharded database, queues, regions|storage
```

1. **Stage 1:** web, app and database on one machine. Scale up when it hurts.
2. **Stage 2:** separate the database. Each part gets its own sizing.
3. **Stage 3:** scale **out** the application tier behind a load balancer. This is the cheap win, because stateless servers clone easily.
4. **Stage 4:** the database is now the pressure point. Scale it **up** (a bigger primary), add a cache, add read replicas. These are all steps that avoid splitting the data.
5. **Stage 5:** when the primary's write capacity or storage is the limit, scale out the data tier. Partition (shard) it, and push more work through queues.

The order matters because the data tier is the hardest to scale out. Experienced teams squeeze every vertical and caching option before partitioning, since sharding changes how every query is written and makes some operations (cross-shard joins, global uniqueness) permanently harder.

## Hybrid and diagonal scaling

In practice, "up or out" is a false choice. Ways teams blend them:

- **Right-size the node, then scale out.** Pick a node size large enough to amortize fixed overhead (the operating system, the runtime, per-process costs) but small enough that losing one is cheap. Many fleets settle on mid-sized instances.
- **Scale up a database primary, scale out its readers.** Writes go to one strong node. Reads fan out to replicas.
- **Scale up for hot data, scale out for the rest.** For example, a fat in-memory node for a graph that does not partition, with stateless workers around it.
- **Scale up first because it is faster to do.** Resizing an instance takes minutes. A re-architecture takes quarters. The resize buys time.

## Failure modes and gotchas

> [!warn]
> **Scaling out the front without scaling the back.** Going from 10 to 100 app servers can multiply database connections tenfold and push the database over a connection or lock limit. Plan the whole path: connection pooling (sharing a small set of connections among many callers), query caching, replica reads.

- **The "thundering herd" on restart.** When many nodes start together, they all warm their caches at once and hit the database simultaneously. Stagger starts and pre-warm.
- **Uneven load.** Even with a load balancer, a few heavy requests or unlucky hashing can overload one node while others idle. Use least-connections balancing and watch per-node metrics, not just fleet averages.
- **Hot shards.** Partitioning by user ID is fine until one user is enormous.
- **Autoscaling lag.** New instances take time to boot, join and warm up. A sudden spike can overwhelm the fleet before the autoscaler responds. Keep headroom, or use scheduled and predictive scaling for known peaks.
- **Resizing downtime surprises.** Vertical resizing can require a restart. Plan a maintenance window or a failover to a pre-resized replica.
- **Cost surprises.** Hundreds of small nodes carry per-node overhead (monitoring agents, logging, per-instance licenses). Total cost can exceed that of fewer, larger nodes. Licensing models that bill per core or per node change the math completely.
- **Distributed bugs.** Clock skew (machines disagreeing about the time), partial failure and retries create bugs that never appeared on one machine.

## Decision guide

### Why do we need this?

Knowing both options is not enough. You need a repeatable way to choose, so that your answer in a design review is a sequence of reasons, not a reflex.

### What is it?

In plain words: a short list of questions to ask in order, from "is this part stateless?" to "what will it cost at 10 times the size?".

### How does it work?

1. **Is the tier stateless?** If yes, scale out. It is the default. If no, continue.
2. **Is one bigger machine enough for the foreseeable growth, and is a brief outage during failover acceptable?** If yes, scale up and add a standby replica (a ready backup copy).
3. **Is the bottleneck reads?** Add caching and read replicas before partitioning.
4. **Is the bottleneck writes or total data volume?** Then partition (scale out the data tier), accepting the loss of easy cross-partition operations.
5. **Does availability or locality require several machines or regions anyway?** Then you are horizontal regardless.
6. **What does the cost model look like at 10x?** Compare a vertical and a horizontal bill, including operations time.

> [!example]
> A startup runs a PostgreSQL primary at 60 percent CPU, serving 90 percent reads. The cheap sequence: tune slow queries, add a read replica or two, put a cache in front of the hottest reads, then move to a larger instance for the primary. Each step buys months. Only when the write rate or table size outgrows one machine does the team plan sharding, and by then they know which key to shard on from real traffic.

## How real systems use both

- **Stateless web fleets:** virtually all large web companies scale their request-serving tiers horizontally behind load balancers and autoscaling groups.
- **Relational databases:** commonly scaled up first, then given read replicas, then sharded. Companies running very large MySQL deployments add sharding layers when one primary can no longer hold the data or writes.
- **Distributed stores** such as Cassandra, DynamoDB and Bigtable were designed to scale out from the start, and trade away rich joins and multi-row transactions.
- **Cloud instance families** exist at many sizes precisely so you can scale up in steps and scale out with groups of identical instances.

## Common misconceptions

> [!warn]
> **"Horizontal scaling is always better."** For small systems and for tightly coupled data, one big machine plus a standby is simpler, cheaper and often more reliable than a premature cluster.
>
> **"Vertical scaling does not scale."** It scales until the ceiling. Many real products never reach the ceiling.
>
> **"Adding nodes adds proportional capacity."** Coordination, uneven load and shared dependencies reduce the gain.
>
> **"If I run in containers or Kubernetes, I am horizontally scalable."** Packaging does not remove state. A stateful service in a container is still stateful.

> [!tip]
> **Interview angle.** Do not say "I would scale horizontally" as a reflex. Say which tier, why it can clone, and what stays vertical: "The API tier is stateless, so I scale it out behind a load balancer. The primary database I keep scaling up and add read replicas until write volume forces sharding, because partitioning makes joins and transactions harder." Then show the arithmetic: nodes needed at a target utilization plus one for failure. Interviewers reward the sequence and the reasoning, not the slogan.

## Recap in plain words

- Two ways to add capacity: a bigger machine (up) or more machines (out).
- Up is simple and fast, with no code changes. But there is a biggest machine, the price climbs steeply, and one machine is one point of failure.
- Out has almost no ceiling and survives failures, but you must handle distribution, routing and state.
- State is the real difficulty. Servers that remember nothing clone easily. Databases do not.
- Count nodes like this: peak load divided by (capacity per node x target utilization), round up, add spares.
- More, smaller nodes make spare capacity cheaper.
- Usual path: stateless tier out first, database up and cached, shard last.
- Scaling the front without the back just moves the problem to the database.

## Key takeaways

- Vertical scaling is simple and fast to do but has a ceiling, a superlinear price tag and a single point of failure.
- Horizontal scaling gives near-unlimited capacity and resilience, at the price of distribution complexity, state management and routing.
- Size a horizontal fleet with real arithmetic: nodes = peak load ÷ (per-node capacity × target utilization), plus spare nodes for failures.
- More, smaller nodes make redundancy cheaper: with N nodes you reserve about 1/N of capacity per tolerated failure.
- Scale the stateless tiers out early; scale the data tier up and cache first, and shard last.
- Scaling one tier shifts pressure to the next, so plan connection counts, caches and queues together.

## Check yourself

1. A single machine handles 800 RPS at 100 percent CPU. Your peak is 5,000 RPS, your policy is 60 percent CPU at peak, and you want to survive one node failure. How many nodes do you need, and does the policy still hold after one fails?
2. Your team wants to run a database across ten servers "because that is how big companies do it", but the data is 40 GB. What questions would you ask first?
3. Why is it usually easier to scale out a web tier than a database? Name the property that decides it.

## Further reading

- *Designing Data-Intensive Applications*, Martin Kleppmann: partitioning and replication chapters.
- *The Art of Scalability*, Martin Abbott and Michael Fisher: the scale cube.
- *Site Reliability Engineering*, Beyer et al.: capacity planning and load balancing.
- *Systems Performance*, Brendan Gregg: CPU scalability and NUMA.
