---
title: Fault Tolerance
summary: Fault tolerance is how a system keeps serving users while parts of it are broken. Learn redundancy in space, time and information, failure detection, containment, and the limits of each technique.
readTime: 25
level: Intermediate
tags: [fault-tolerance, redundancy, failure-detection, erasure-coding, quorum]
---

> [!tldr]
> - **Fault tolerance** means a component can fail and users do not notice. You get it by detecting faults, **masking** them (with redundancy, retries or error-correcting codes) and **containing** them so they cannot spread.
> - You can only tolerate the faults you designed for. Every design states a *fault model*: how many failures, of what kind, at once.
> - The hardest part is not adding copies; it is **detecting failure correctly**, since a slow node and a dead node look the same from outside.

## What you'll learn

- The four jobs of a fault-tolerant system: detect, contain, mask, repair.
- Three kinds of redundancy: extra machines (space), retries (time) and extra data (information).
- Why you must state a fault model, and how quorum sizes (`2f+1`) come from it.
- Why telling a dead server from a slow one is hard, and what that costs.
- How to stop a fault spreading, and how much spare capacity survivors need.

**Before you start:** read [availability](../availability/) and [reliability](../reliability/) first. This lesson is the "how" that follows their "what" and "why".

## The idea in one story

Think of a pizza shop with one oven. The oven breaks on a Friday night. Orders stop. Customers leave. One broken part took the whole shop down.

Now imagine the shop has two ovens, a spare phone line, and a rule that says "if one oven stops, move all pizzas to the other and call the repair person". The same oven still breaks, but customers wait a few minutes longer and still get pizza.

That is **fault tolerance**: parts break, and users carry on. The rest of this lesson explains how to build it.

## 1. Why failures are normal, so "no failures" cannot be the plan

### Why do we need this?

In the [reliability lesson](../reliability/) we saw that a fleet of 10,000 disks loses about one disk every four days, and that software and human mistakes add to that. If your design is "hope nothing breaks", it will break in the first week.

The question that defines fault-tolerant design is: **when this component fails, what do users see?** If the honest answer is "nothing", you have fault tolerance. If it is "an error page until someone fixes it", you have a **single point of failure** (one part whose failure alone stops everything).

### What is it?

In plain words: **fault tolerance is the ability to keep serving users while some parts are broken.**

The precise definition: fault tolerance is the property of continuing to provide service, perhaps at reduced capacity or quality, in the presence of faults.

An analogy: a plane with several engines. One engine failing is an emergency, but not a crash.

### How does it work?

Think of the life of a fault in four jobs:

1. **Detect** that something is wrong.
2. **Contain** it, so one broken part does not poison others.
3. **Mask or recover**: keep serving using a spare resource.
4. **Repair and learn**: bring redundancy back to full strength and fix the cause.

Skipping any job causes a classic failure:

- Detect without contain: one bad node floods its neighbours with traffic.
- Mask without repair: you silently run on your last spare until the next fault takes you down. This is common enough to have a name: **degraded redundancy**. A three-replica database that has lost two replicas still "works", but it is one failure from an outage, and often nobody has been paged.

How to read this diagram: read left to right; each box is one job, and any of them can be the weak link.

```diagram
caption: Fig 1 - the lifecycle of tolerating a fault. Each stage can be the weak link.
tier: Fault occurs|node stops responding|down
step: 1 monitor
tier: Detect|heartbeats, health checks|network
step: 2 isolate
tier: Contain|timeouts, circuit breaker, bulkhead|traffic
step: 3 switch to spare
tier: Mask|replica serves, retry elsewhere|compute
step: 4 rebuild
tier: Repair|new replica restores redundancy|storage
```

## 2. Three kinds of redundancy

### Why do we need this?

You cannot "tolerate" a fault with nothing extra. If the only copy of a thing breaks, it is gone. Every fault-tolerance technique therefore spends something extra: extra machines, extra time, or extra data. Knowing the three kinds lets you recognise nearly every technique you will meet.

### What is it?

In plain words: **redundancy means having more than you need when everything is fine, so you can survive when something is not.**

The three kinds:

- **Space:** extra components (more machines, more paths).
- **Time:** repeating an operation (retrying).
- **Information:** extra data that lets you detect or repair damage (checksums, parity).

An analogy: carrying luggage on a trip. Space is a spare suitcase. Time is going back to try the shop again tomorrow. Information is a packing list that lets you notice something is missing and rebuild it.

### How does it work?

**Redundancy in space: extra components.** Run more than one of something and let any copy do the work. Examples: several web servers behind a load balancer, three replicas of a database, two network paths, dual power supplies, multiple availability zones. There are two styles:

- **Active-active:** all copies serve traffic. When one fails, the others take its share. No switch-over step is needed, but the survivors must have spare capacity.
- **Active-passive (standby):** one copy serves, the others wait. A failure triggers a **promotion** (the standby becomes the main one). It is simpler for stateful systems, but the failover must be detected, performed and trusted. See [redundancy and failover](../redundancy-and-failover/).

**Redundancy in time: try again.** Repeat an operation that failed. Many faults are **transient** (short-lived): a dropped packet, a brief overload, a leader election in progress. A retry a moment later often succeeds. It costs no hardware, but it costs latency and extra load, and it is only safe if the operation can be repeated without harm (that property is called **idempotency**). See [timeouts and retries with backoff](../timeouts-and-retries-with-backoff/) and [idempotency](../idempotency-and-the-exactly-once-myth/).

**Redundancy in information: extra bits.** Add data that lets you detect or repair damage. Examples: **checksums** (short fingerprints that detect change), **parity** (extra data that can rebuild a missing piece), ECC memory (corrects single-bit errors), and **erasure codes** (rebuild any missing pieces from the rest). This is the cheapest way to tolerate storage and transmission faults.

Worked example comparing replication and erasure coding, where you want to survive losing any 2 disks while storing a large object:

| Scheme | Layout | Survives | Storage used | Repair cost |
|---|---|---|---|---|
| 3-way replication | 3 full copies | any 2 losses | 3.0x | Copy one replica |
| Erasure coding (k=6, m=3) | 6 data + 3 parity pieces | any 3 losses | 1.5x | Read 6 pieces to rebuild 1 |
| Erasure coding (k=10, m=4) | 10 data + 4 parity | any 4 losses | 1.4x | Read 10 pieces to rebuild 1 |

How to calculate "storage used": total pieces divided by data pieces. For k=6, m=3 that is 9 / 6 = 1.5 times the original size.

Erasure coding saves a lot of space for cold, large data, but costs more CPU and more network traffic on rebuild. A slower rebuild also lengthens the dangerous window when you have less redundancy. Hot, small, frequently updated data usually stays replicated.

How to read this diagram: read top to bottom; the object is cut into pieces, spread out, partly lost, and rebuilt from whatever survives.

```diagram
caption: Fig 2 - erasure coding: any 4 of the 6 pieces rebuild the data (k=4 data, m=2 parity). Two lost pieces are tolerated.
tier: Object|split into 4 pieces|client
step: 1 encode
tier: 4 data pieces|D1 D2 D3 D4|compute ; 2 parity pieces|P1 P2|cache
step: 2 spread across failure domains
tier: Disk or node lost|up to 2 of 6 gone|down
step: 3 decode from survivors
tier: Object rebuilt|any 4 pieces suffice|storage
```

### Going deeper

**Voting.** A variant of space redundancy is *triple modular redundancy*, historically used in aerospace and safety-critical control. Three units compute the same answer and a **voter** picks the majority. This masks not only crashes but *wrong answers*, as long as at most one unit is wrong at a time.

## 3. Fault models: tolerate what you planned for

### Why do we need this?

"Our system is fault tolerant" is an almost empty sentence. Tolerant of what? One broken server? A whole data centre? A bug in the code? No system survives everything. If you do not say what you designed for, nobody knows what to expect, and everyone assumes the best.

Think of a house with a fire alarm, a smoke detector and a sprinkler. It is "fire tolerant" to a kitchen fire. It is not tolerant to the whole street burning down. You decide the scale of fire to plan for, based on cost versus likelihood.

### What is it?

In plain words: **a fault model is a written promise of which faults, and how many at once, your design will survive.**

Typical statements:

- "Tolerates the loss of any one server" (this is the **N+1** idea: needed capacity plus one spare).
- "Tolerates the loss of an entire availability zone" (needs spare capacity across the remaining zones).
- "Tolerates the failure of up to f nodes out of 2f+1" (majority quorum systems).
- "Does not tolerate the loss of two zones, or a bug in the replicated software."

### How does it work?

Choose the model by balancing **cost against probability**. Surviving a single machine loss is almost always worth it. Surviving the loss of a whole region is expensive and justified only for the most critical services. The [spectrum of failure models](../the-spectrum-of-failure-models/) describes the kinds of fault in detail (crash, omission, timing, Byzantine).

Two results are worth memorising. First a few words:

- A **quorum** is a majority vote: more than half of the replicas must agree for a decision to count.
- A **crash fault** means a replica simply stops.
- A **Byzantine fault** means a replica may behave arbitrarily, including lying.

The rules:

- With replicas that fail by **crashing**, you need `2f + 1` replicas to tolerate `f` failures, because the surviving `f + 1` still form a majority.
- With replicas that may be **Byzantine**, you need `3f + 1`.

Worked example. You want a replicated configuration store to survive 2 simultaneous crashes.

1. `f = 2`, so you need `2 x 2 + 1 = 5` replicas.
2. If 2 crash, 3 remain, and 3 out of 5 is still a majority.
3. A 3-node cluster tolerates 1 (majority is 2). A 4-node cluster *also* tolerates only 1, since a majority of 4 is 3. So the fourth node adds cost but no crash tolerance. That is why quorum clusters have odd sizes.

## 4. The hard part: detecting failure

### Why do we need this?

Redundancy is pointless if you do not know when to use it. A standby sleeping while the main server is dead helps nobody. So we must *detect* failure. And that turns out to be surprisingly hard.

Imagine texting a friend "are you home?" and getting no reply. They might be out. Their phone might be dead. They might be in the shower. Your text might not have arrived. Their reply might have been lost. From your side, all five look the same: silence.

### What is it?

In plain words: **failure detection is guessing, from silence, that something is dead.**

The precise reason it is a guess: when you send a message to a remote server and get no reply, any of these may be true:

- The server crashed.
- The server is alive but overloaded and slow.
- The network dropped your request.
- The server replied but the reply was lost.
- The server is paused, for instance by a long garbage-collection pause (a runtime freezing to clean memory) or a stalled disk.

This is a basic limit of networks where delays are unbounded, not a flaw in any product.

### How does it work?

Since detection is a guess, it can be wrong in two ways:

- **False positive:** you declare a healthy node dead. You may start a failover while the old primary is still serving, giving **split brain**: two nodes both believing they are in charge. See [failover and split-brain](../failover-and-split-brain/).
- **False negative:** you wait too long to call a dead node dead, extending your outage.

Choosing a **timeout** (how long to wait before giving up) is a direct trade-off between the two:

| Timeout | Real failures | False alarms | Cost |
|---|---|---|---|
| Short (1 second) | Detected fast | Common: pauses and jitter look like death | Needless failovers that themselves hurt availability |
| Long (30 seconds) | Detected slowly | Rare | Every real outage is 30 seconds longer |

Practical detectors, from simple to clever:

1. **Heartbeats:** each node sends "I am alive" every few hundred milliseconds or seconds. Missing several in a row marks it suspect.
2. **Active health checks:** a load balancer or monitor calls an endpoint such as `/health`. Be careful what it checks. A *shallow* check (the process is up) can pass while the database connection is broken. A *deep* check (calls the database) can pull the whole fleet out of rotation when the database hiccups, turning a partial problem into a total one.
3. **Passive detection:** watch real traffic. If 30% of requests to a backend fail, eject it. This reflects what users experience.
4. **Adaptive detectors:** instead of a fixed timeout, learn the usual spacing of heartbeats and compute how *suspicious* the current silence is. The phi accrual failure detector used by systems such as Cassandra and Akka does this. The application chooses a suspicion threshold rather than a number of seconds.
5. **Gossip and consensus-based membership:** nodes share their view of who is alive, so one node's flaky network link cannot cause a unilateral verdict.

> [!warn]
> A failure detector that lies at the wrong moment is more dangerous than none. If every node's health check shares one dependency (a database, a DNS lookup), a brief failure of that dependency makes every node report unhealthy and a load balancer eject them all. Many load balancers therefore have a **panic mode**: if too large a fraction of backends looks unhealthy, assume the checks are wrong and send traffic to all of them anyway.

### Going deeper

**Fail-stop, fail-fast and gray failures.** Life is easiest when components are **fail-stop**: they either work, or stop completely and say so. Real components are messier. A **gray failure** is a partial, subtle slowdown: a disk that is still readable but 100 times slower, a node that answers health checks but drops 10% of real requests, a network link with 2% packet loss. These are the hardest faults in practice because every simple detector says "healthy" while users suffer. That is why percentile latency and real-traffic success rates are monitored, not only liveness. See [tail latency and why p99 matters](../tail-latency-and-why-p99-matters/).

A useful discipline is **fail fast**: when a component notices an internal inconsistency, it should crash or reject work immediately rather than carry on with corrupted state. A crash is simple to detect and recover from. A half-working node is not.

## 5. Containment: stopping faults from spreading

### Why do we need this?

Masking one fault is only half the job. A fault that spreads becomes a bigger fault. A leaking tap is a small nuisance. A leaking tap that floods the whole building is a disaster. Ships solve this with sealed compartments: if one floods, the others stay dry.

In software the "water" is waiting. If one dependency is slow, every caller that waits for it ties up a thread or a connection. Soon those callers are stuck too, and so on up the chain.

### What is it?

In plain words: **containment means building walls so a problem in one place cannot drag everything else down.**

### How does it work?

The common walls, each with the problem it solves:

- **Timeouts** on every remote call. Without them, one hung dependency ties up threads in every caller until the callers hang too.
- **Circuit breakers:** stop calling a dependency that is failing, giving it time to recover and giving callers a fast "no". See [circuit breakers](../circuit-breakers/).
- **Bulkheads:** split resources (thread pools, connection pools, whole cells of infrastructure) so exhaustion in one area does not drain others. Named after ship compartments. See [bulkheads and isolation](../bulkheads-and-isolation/).
- **Backpressure and load shedding:** refuse excess work early so a saturated service stays useful for the work it accepts. See [backpressure and load shedding](../backpressure-and-load-shedding/).
- **Rate limits and quotas:** so one noisy tenant cannot use everything.
- **Cell-based architecture:** split the whole service into independent cells, each serving a subset of customers, so a failure or bad deploy touches only one cell.

How to read this diagram: read left to right; requests are split into separate pools, and only the pool that calls the slow database gets stuck.

```diagram
caption: Fig 3 - without containment a slow database drags down every caller; with a bulkhead only one pool suffers.
tier: Requests|mixed traffic|client
step: 1 routed by type
tier: Checkout pool|20 threads|compute ; Search pool|50 threads|compute ; Reports pool|10 threads|compute
step: 2 reports calls
tier: Slow analytics DB|saturated|down
```

In the figure, the reports pool soaks up the slowness and runs out of its own 10 threads. Checkout and search keep their own pools and keep working. With one shared pool of 80 threads (20 + 50 + 10), slow report queries would eventually occupy all 80 and the whole service would freeze.

## 6. Recovery and capacity: coming back strong

### Why do we need this?

After masking a fault, you are running on fewer parts than planned. Two problems follow. First, you are more exposed to the next failure until redundancy is restored. Second, the survivors now carry extra load. If they were already busy, they will fail too, and the failure spreads in a chain.

### What is it?

In plain words: **recovery is rebuilding what was lost; capacity planning is making sure the survivors can cope in the meantime.**

### How does it work?

Good recovery has these parts:

1. **Automatic replacement.** Orchestrators (such as Kubernetes or cloud auto-scaling groups) start a new instance when one dies.
2. **State rebuild.** A replacement database replica must copy data from a peer; during that time the group is exposed. Throttle rebuild traffic so it does not overload the survivors. Recovery work that itself causes a second failure is a known cause of cascading outages.
3. **Checkpointing and write-ahead logging.** A **checkpoint** is a saved snapshot, and a **write-ahead log** is a record of recent changes. A process that restarts from a checkpoint and replays a short log recovers quickly.
4. **Idempotent recovery.** If recovery is interrupted and restarted, it must not corrupt things.
5. **Graceful degradation** while recovering: disable optional features, serve cached or stale data, shed low-priority work. See [graceful degradation](../graceful-degradation/).

**Capacity: the unglamorous requirement.** The sizing rule: with `n` equal units and tolerance of `f` simultaneous failures, after losing `f` units, the remaining `n - f` must carry **peak** load.

Worked example. Peak load is 9,000 requests per second. Each server handles 1,500 requests per second at its safe maximum.

1. Without redundancy: 9,000 / 1,500 = 6 servers.
2. To tolerate losing 1 server you need 7.
3. Normal utilisation with 7 servers is 9,000 / (7 x 1,500) = 85.7%.
4. After one failure, 6 servers carry it all: 9,000 / (6 x 1,500) = 100%. No headroom at all.
5. A safer design runs at about 70% at normal peak. 9,000 / 0.7 is about 12,857 requests per second of capacity, which is 8.6 servers, so provision 9. After losing one, 8 servers run at 9,000 / 12,000 = 75%.

### Going deeper

**Capacity across zones.** To survive losing one of `z` zones, each zone must hold enough that the other `z - 1` zones can carry peak load. Each zone therefore holds `1/(z-1)` of peak, and total provisioned capacity is `z/(z-1)` times peak. Check with 3 zones: each holds 1/2 of peak, so total is 3 x 0.5 = 1.5 times peak.

| Zones | Capacity needed vs peak | Max safe utilisation at peak |
|---|---|---|
| 2 | 200% | 50% |
| 3 | 150% | 66.7% |
| 4 | 133% | 75% |
| 5 | 125% | 80% |

More zones reduce the overhead of tolerating a zone loss, which is one reason large services spread across three or more.

## 7. How fault tolerance fits with related ideas

| Concept | Meaning | Relationship |
|---|---|---|
| Fault tolerance | Continue serving despite component faults | The mechanism |
| High availability | A high uptime target | The goal, usually met with fault tolerance |
| Reliability | Correct behaviour over time | Fault tolerance protects it |
| Resilience | Ability to adapt and recover from adversity, including unexpected conditions | Broader; includes operations and people |
| Graceful degradation | Partial service when full service is impossible | One form of tolerating a fault |
| Disaster recovery | Restoring service after a catastrophic loss | The fallback when tolerance is exceeded |

## 8. When the safety mechanisms themselves fail

### Why do we need this?

Fault-tolerance machinery is itself software, running on real machines, so it has its own ways to go wrong. A smoke alarm that rings for no reason, or a fire door that jams shut, can cause harm. Knowing these failure modes lets you design against them.

### What is it?

In plain words: **these are the ways your protection can hurt you.**

### How does it work?

Each one with its cure:

- **Retry storms.** A service slows down; every client retries three times; offered load quadruples; the service dies. Fix: exponential backoff with jitter (wait longer after each try, with a random delay), retry budgets, circuit breakers.
- **Failover that was never tested.** The standby has an old schema, an expired certificate, or too little capacity. Cure: regular failover drills.
- **Correlated redundancy.** All replicas share a bug, a deploy, a zone or a dependency. Counter with gradual rollouts, diversity of zones and sometimes of software versions.
- **Split brain.** False failure detection causes two primaries. Counter with fencing tokens, quorum leadership and leases.
- **Self-inflicted outage by the safety mechanism.** An aggressive auto-healer restarts nodes that were merely slow, causing a restart loop; an eviction policy removes all nodes at once. Rate-limit your own automation.
- **Silent loss of redundancy.** You are running on the last copy and nobody knows. Alert on *reduced redundancy*, not only on outage.

> [!example]
> A replicated database has three nodes. One dies at 2 a.m. The cluster elects a leader and keeps serving. Nobody is paged because "users are fine". For three weeks the group runs with two nodes. A second node then fails during a disk replacement and the cluster loses its majority. The incident report says "two simultaneous failures", but the truth is one failure plus three weeks of unmonitored degraded redundancy. Alerting on missing replicas, with a ticket and a deadline, would have turned this into a routine repair.

### Going deeper: how real systems apply it

- **Distributed file and object stores** such as HDFS and Google's file system keep several replicas of each block (three is the classic default) on different machines and racks, detect dead nodes with heartbeats, and re-replicate under-replicated blocks automatically. Several large object stores use erasure coding for colder data.
- **Replicated coordination systems** such as ZooKeeper and etcd use majority quorums, so a cluster of 3 survives one failure and a cluster of 5 survives two.
- **Cloud load balancers and service meshes** eject failing backends based on health checks and observed errors, and retry a request on a different backend when it is safe.
- **Netflix** popularised deliberate fault injection (Chaos Monkey and relatives) to verify that services survive the loss of instances and, at larger scale, zones or regions.
- **Aircraft flight control and spaceflight computers** use redundant computers with voting, a direct industrial form of modular redundancy.

## Common misconceptions

- **"Fault tolerance means no downtime."** It means bounded impact for the faults in the model. Faults beyond the model still cause outages.
- **"Three replicas means we survive any two failures."** For crash faults with a majority quorum, three replicas survive one. To keep writing after two failures you need more replicas or a different protocol.
- **"A health check endpoint returning 200 means healthy."** It means the code path behind that endpoint ran.
- **"Retries make things more reliable."** Retries of non-idempotent operations can duplicate effects, and retries under overload make outages worse.
- **"Add redundancy everywhere."** Each redundant part adds complexity, new failure modes and cost. Redundancy belongs where failure probability times impact justifies it.

> [!tip]
> **Interview angle.** Show the structure: detect, contain, mask, repair. For each box in your diagram, state its fault model ("survives one node, one zone"), its failure detector (heartbeat period and timeout, and what false positives cost), and the capacity headroom for survivors. Naming split brain, retry storms and degraded redundancy as the failure modes of your own design makes your answer stand out. If asked about quorum sizes, say `2f+1` for crash faults and `3f+1` for Byzantine faults.

## Recap in plain words

- Parts will fail, so ask "what do users see when this breaks?" for every box.
- Fault tolerance is four jobs: detect, contain, mask, repair. Skipping one undoes the rest.
- Redundancy comes as extra machines, repeated tries, or extra data such as checksums and parity.
- State a fault model: which faults, how many at once. Crash faults need `2f+1` replicas; lying nodes need `3f+1`.
- Failure detection is a guess made from silence. Short timeouts give false alarms; long ones prolong real outages.
- Walls such as timeouts, circuit breakers and bulkheads stop one problem from spreading.
- Survivors need spare room. Surviving one lost zone out of `z` needs `z/(z-1)` times peak capacity.
- Alert when redundancy is reduced, practise failover, and rate-limit your own automation.

## Key takeaways

- Fault tolerance = detect, contain, mask, repair. Missing any stage defeats the rest.
- Redundancy comes in three kinds: space (copies), time (retries) and information (checksums, parity, erasure codes).
- You tolerate only what your fault model states; crash faults need `2f+1` replicas for a majority, Byzantine faults `3f+1`.
- Failure detection is a guess; timeouts trade false alarms against slow recovery. Gray failures defeat simple health checks.
- Survivors need spare capacity: tolerating loss of one of `z` zones requires `z/(z-1)` times peak capacity.
- Alert on lost redundancy, rehearse failover, and limit your own automation so tolerance mechanisms do not become the cause of outages.

## Check yourself

- Pick one service you know. If its database vanished right now, what would users see? Which of the four jobs (detect, contain, mask, repair) is weakest for it?
- A teammate sets a health-check timeout of 500 ms to "fail over quickly". Describe one good outcome and one bad outcome of that choice.
- You run 3 zones and your peak is 12,000 requests per second. How much total capacity do you need to survive losing one zone, and what does that say about how busy your servers should be on a normal day?

## Further reading

- *Designing Data-Intensive Applications*, Martin Kleppmann, chapters on replication and the trouble with distributed systems
- *Release It!*, Michael T. Nygard, stability patterns
- *Site Reliability Engineering*, Betsy Beyer et al. (eds.), chapters on cascading failures and handling overload
- *Introduction to Reliable and Secure Distributed Programming*, Christian Cachin, Rachid Guerraoui and Luis Rodrigues
- "The Phi Accrual Failure Detector", Hayashibara et al.
