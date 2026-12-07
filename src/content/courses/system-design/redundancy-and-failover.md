---
title: Redundancy and Failover
summary: Redundancy gives you spare parts; failover is the act of switching to them. Learn active-active versus active-passive, standby temperatures, detection, fencing, N+1 sizing and the maths of failover that fails.
readTime: 30
level: Intermediate
tags: [redundancy, failover, active-active, active-passive, standby, N+1, fencing]
---

> [!tldr]
> - **Redundancy** is having spare capacity or copies; **failover** is the process of shifting work to them when something breaks. You need both, plus fast detection and enough capacity.
> - **Active-active** shares load across all copies and has almost no switchover, but needs spare capacity and careful state handling. **Active-passive** is simpler for state but has a failover delay and can fail to fail over.
> - Failover quality, not copy count, usually decides the real availability: detection time, promotion time, data loss (RPO), and the chance that the failover itself goes wrong.

## What you'll learn

- What redundancy and failover are, and why having a spare is not the same as being safe.
- The two basic layouts, active-passive and active-active, and when each one fits.
- How cold, warm and hot standbys trade cost against recovery speed.
- How to count spares (N+1, N+2, 2N) and how many servers you can really afford to lose.
- The seven steps of a failover, and how each can go wrong.
- How to calculate expected downtime when failover itself sometimes fails.

## Before you start

Read [availability](../availability/) first (it explains "nines" and repair time) and, if you can, [fault-tolerance](../fault-tolerance/) and [the spectrum of failure models](../the-spectrum-of-failure-models/). Nothing else is assumed. Every new word is explained when it first appears.

## The problem: spare parts that do nothing

### Why do we need this?

Say you run an online shop on **one** database server. It dies on a Friday evening. You have a backup from last night. Restoring it takes three hours. Your shop is closed for three hours, and you have lost a whole day of orders.

The obvious fix is to keep a second server. But a second server immediately raises questions, and the answers decide whether it helps at all:

- Is it **idle**, or does it also serve customers?
- Does it have **current data**, or yesterday's?
- Who notices that the first one died, and **how quickly**?
- Who **tells everyone** to use the second one?
- What if the first one is not dead, merely unreachable, and **both** now accept orders?
- When the first one comes back, what happens to it?
- Can the second one **carry the whole load** on its own?

Redundancy and failover are the answers to these questions. This lesson builds the vocabulary, the options and the maths. It leans on ideas from [availability](../availability/) (nines, repair time) and [fault tolerance](../fault-tolerance/) (detection and containment), and it sets up the hazards covered in [failover and split-brain](../failover-and-split-brain/).

### What is it?

Plain words: **redundancy** means keeping spares; **failover** means switching to a spare when the main one breaks.

Precisely: redundancy is extra components beyond what is needed when nothing is wrong, so a failure does not remove capability. Failover is the transfer of work from a failed (or suspect) component to a redundant one.

Analogy: a hospital keeps a backup generator. The generator is the redundancy. The automatic switch that moves the hospital onto it, within seconds, is the failover. A generator with no working switch is just an expensive ornament.

### How does it work?

At the highest level, every redundant design is the same five questions answered in some way:

1. **Where is the spare?** (another server, another rack, another zone)
2. **How current is it?** (copied data, or empty)
3. **Who notices a failure?** (health checks, heartbeats)
4. **Who switches?** (a script, a cluster manager, a human)
5. **How do users find the spare?** (IP address, DNS, load balancer)

The rest of this lesson is these five questions in detail.

## Terms

Learn these once; they come up everywhere.

- **Redundancy:** extra components beyond what is needed in the fault-free case.
- **Failover:** moving work from a failed component to a redundant one. Moving it back after the original recovers is **failback**.
- **Switchover:** a planned, controlled move, such as before maintenance. Failover is the unplanned kind.
- **Primary / secondary** (older names: master / slave; also leader / follower, active / standby): the roles in a redundant group. The primary does the main job; the secondary waits or helps.
- **Failure domain:** a set of components that can fail together because they share a cause (a rack, power feed, availability zone, region, software version).
- **RTO** (recovery time objective): the maximum acceptable time to restore service after a failure. "We can be down for at most 5 minutes."
- **RPO** (recovery point objective): the maximum acceptable data loss, measured as time. "We can lose at most the last 5 seconds of writes." RPO of 0 means no acknowledged write may be lost. See [backups, RPO and RTO](../backups-rpo-and-rto/).

## Two basic patterns

### Active-passive (primary and standby)

#### Why do we need this?

Some things can only have **one** boss at a time. A database that accepts writes is the classic case: if two servers both accept "set balance to 50" and "set balance to 70" at the same moment, they disagree and the data is damaged. You still want a spare. Active-passive gives you a spare without giving you two bosses.

#### What is it?

Plain words: one server does the work while a second waits, watching, ready to step in.

Precisely: one instance, the **primary**, serves all traffic. One or more **standbys** are kept up to date with the primary's state and take over when it fails.

Analogy: a pilot and a co-pilot. Only the pilot flies. The co-pilot follows everything and takes the controls if the pilot becomes unwell.

#### How does it work?

**How to read this diagram:** traffic only touches the primary; the arrow below it shows data being copied to the standby.

```diagram
caption: Fig 1 - active-passive. Traffic goes to the primary only; the standby is kept current by replication and promoted on failure.
tier: Clients|apps|client
step: 1 all traffic
tier: Primary|serving|compute
step: 2 replicate changes
tier: Standby|waiting, up to date|cache
```

Figure 1 in steps:

1. All client requests go to the primary.
2. The primary sends each change to the standby. This copying is called **replication**.
3. If the primary fails, the standby is **promoted** (told "you are now the primary") and takes over.

Advantages: simple to reason about for stateful systems, since there is a single writer and no conflicts. Disadvantages: the standby's capacity sits idle (you pay for hardware that earns nothing until a failure), and failover takes time and can go wrong.

#### The standby's temperature

How ready is the standby? We describe this with temperature words. It is a direct trade-off between cost and recovery time.

Think of a restaurant kitchen. A **cold** standby is a spare stove still in its box in the storeroom. A **warm** one is installed and plugged in, but switched off or on low. A **hot** one is already burning at full heat.

| Standby type | State | Time to take over | Cost | Typical data loss |
|---|---|---|---|---|
| **Cold** | Hardware or image exists but is switched off; data restored from backup | Minutes to hours | Lowest | Since last backup |
| **Warm** | Running, receiving replicated data, maybe scaled down; must be promoted and scaled up | Seconds to minutes | Medium | Small (replication lag) |
| **Hot** | Running, fully current, same size as primary, ready to take traffic immediately | Seconds or less | High | None to tiny, depending on sync or async replication |

(**Replication lag** is how far behind the copy is, for instance 200 ms of changes not yet copied.)

### Active-active

#### Why do we need this?

Active-passive wastes the standby. In many cases there is no reason to keep one server idle. Think of a supermarket with five checkouts open. If one closes, the other four absorb its queue immediately. There is no "switch", no "promotion", no waiting.

#### What is it?

Plain words: every server does real work all the time; if one dies, the rest share its work.

Precisely: **all** instances serve traffic simultaneously. A load balancer (a component that spreads incoming requests across servers), DNS or client-side logic distributes requests. When one instance fails, the others absorb its share.

#### How does it work?

**How to read this diagram:** requests enter at the left, the load balancer fans them out to the three nodes on the right.

```diagram
caption: Fig 2 - active-active. Each node serves traffic; losing one removes it from rotation and the rest take its share.
tier: Clients|apps|client
step: 1 requests
tier: Load balancer|health checks|traffic
step: 2 spread
tier: Node A|serving 1/3|compute ; Node B|serving 1/3|compute ; Node C|serving 1/3|compute
```

Figure 2 in steps:

1. Clients send requests to the load balancer.
2. The load balancer sends each request to one of the healthy nodes. It keeps checking each node with **health checks** (small "are you OK?" requests).
3. If node B stops answering, the balancer stops sending it traffic. A and C now serve one half each instead of one third.

Advantages: no idle hardware, almost instant recovery, capacity grows by adding nodes, and the spare nodes are continually proven to work because they handle real traffic. Disadvantages: survivors must have **headroom** (unused capacity to absorb the dead node's share), and stateful services need a plan for keeping copies consistent and avoiding conflicting writes.

For **stateless** tiers (web and application servers, which keep no important data of their own), active-active is the natural default. For **stateful** tiers (databases), it is much harder, which is why many databases use one primary for writes plus replicas for reads and for failover, and why multi-writer designs need conflict resolution. See [leader-follower replication](../leader-follower-replication/), [multi-leader replication](../multi-leader-replication/) and [leaderless replication and quorums](../leaderless-replication-and-quorums/).

### Side by side

| Aspect | Active-passive | Active-active |
|---|---|---|
| Resource use | Standby idle (cost without benefit until failure) | All capacity serves traffic |
| Failover delay | Detection plus promotion, seconds to minutes | Near zero (stop routing to the failed node) |
| State handling | Single writer, simple | Needs partitioning, consensus or conflict resolution |
| Is the spare proven to work? | Only when exercised | Continuously |
| Risk | Failover mechanism fails; stale standby | Insufficient headroom; overload cascade |
| Best for | Single-writer databases, stateful appliances | Stateless services, partitioned and quorum-based stores |

## Redundancy ratios: N+1, N+2, 2N

### Why do we need this?

"Add a spare" is not a number. How many spares? Too few and one more failure brings you down. Too many and you pay for hardware that never works. You need a simple way to talk about it.

### What is it?

Plain words: first work out how many servers you need on your busiest day, then decide how many extra to keep.

Precisely: let `N` be the number of units needed to carry peak load. Then:

- **N+1:** one spare beyond what is needed. Survives one failure. Overhead is `1/N`. Good for large pools: 10 servers plus one is 10% overhead.
- **N+2:** survives two. Wise when one unit can be down for maintenance while another fails, or when repair is slow.
- **2N (full duplication):** an entire second copy of the whole system. Survives losing a whole side. Expensive (100% overhead). Used for critical infrastructure and for whole-site or whole-region redundancy.
- **N+M:** the general form with `M` spares.

Analogy: a bus company needs 4 buses to run the morning timetable. N+1 means keeping a fifth bus parked at the depot.

### How does it work?

To compute how safe a design is, ask: "What is the chance that **at least** the needed number of units are working?"

Build the intuition first with one number. Suppose each server is up 99% of the time, so it is down 1% of the time. If you need all 4 working at once, the chance is `0.99 x 0.99 x 0.99 x 0.99`. That is `0.96`, only about 96%. Each extra server you depend on makes the whole worse.

Now add a fifth server. The system is fine if *all 5* work, **or** if *exactly one* of the 5 is broken (any one of five). The "five ways one can be broken" is what the formula counts.

The general formula (for independent units, each with availability `p`; `n` provisioned; at least `k` must be up):

```
A = sum over i from k to n of  C(n, i) x p^i x (1 - p)^(n - i)
```

In words: add up the chance of "exactly `i` units up" for every `i` from `k` to `n`. `C(n, i)` just means "the number of ways to choose which `i` units are the working ones".

Worked example: each server is 99% available (`p = 0.99`). Peak needs 4 servers.

| Design | n | k needed | Availability |
|---|---|---|---|
| No redundancy | 4 | 4 | 0.99^4 = 96.06% |
| N+1 | 5 | 4 | P(at least 4 of 5) = 0.99^5 + 5 x 0.99^4 x 0.01 = 0.95099 + 0.04803 = 99.90% |
| N+2 | 6 | 4 | about 99.998% |

For N+2, "at least 4 of 6" means 0, 1 or 2 failures: `0.94148 + 0.05706 + 0.00144 = 0.99998`.

Reading the table in plain words:

1. No spares: about 3.94% of the time something is wrong, nearly 14 days a year.
2. One spare: only about 0.1% of the time. A huge jump for one extra server.
3. Two spares: about 0.002%. Unavailability dropped by a factor of about 50 compared with N+1.

Notice the diminishing returns beyond this. Correlated failures and imperfect failover will dominate, which later sections show.

### Spreading across zones

Servers placed in separate **availability zones** (separate buildings with independent power and cooling) can survive the loss of one whole zone. The rule needs a little thought.

1. Suppose you use `z` zones with equal capacity. Total capacity is `C`, so each zone holds `C / z`.
2. If one zone is lost, `z - 1` zones remain, holding `C x (z - 1) / z`.
3. The remaining capacity must still carry peak load. So peak load must not exceed `C x (z - 1) / z`.
4. Put differently, utilisation at peak must stay at or below `(z - 1) / z`.

| Zones | Max safe utilisation at peak |
|---|---|
| 2 | 50% |
| 3 | 66.7% |
| 4 | 75% |

Example: two zones each run at 70% utilisation. Lose one, and the survivor has half the capacity but must carry the whole 70 units of load: 140% of what it can handle. Many teams discover this only during their first zone outage.

## How failover works, step by step

### Why do we need this?

Having a standby does not by itself bring service back. Something has to notice, decide, switch and redirect. Each of those takes time and can break. If you only count the standby and not the process of switching, you will overestimate your availability.

### What is it?

Plain words: failover is a chain of small steps between "the main server died" and "customers are being served again".

Precisely: active-passive failover is a pipeline of detect, confirm, fence, promote, redirect, reconcile and repair.

Analogy: your car gets a flat tyre. Having a spare in the boot is redundancy. Failover is: noticing the flat, pulling over, getting the jack, swapping the wheel, and driving on. A spare you cannot fit is not much help.

### How does it work?

1. **Detect.** Heartbeats (regular "I'm alive" messages) go missing, health checks fail, or an operator raises the alarm. The detection timeout is a trade-off: too short causes false failovers, too long extends the outage. Typical values range from a few seconds to tens of seconds.
2. **Decide and confirm.** Is this really a failure? Often a third party (a quorum, a witness node, a cluster manager) must agree, so one node's flaky link does not trigger a failover.
3. **Fence the old primary.** Make sure it can no longer accept writes. This prevents **split brain** (two nodes both acting as primary). Methods: power it off through its management interface (called **STONITH**, "shoot the other node in the head"), revoke its storage access or network, rely on a lease that has expired, or use **fencing tokens** so downstream storage rejects the old node's writes.
4. **Choose and promote the new primary.** Pick the standby with the most up-to-date data (the highest log position) and tell it to accept writes. With asynchronous replication, the chosen standby may lack the last few acknowledged writes. That loss is the RPO in action.
5. **Redirect traffic.** Clients and other services must find the new primary. Options are in the table below.
6. **Reconcile and resume.** Warm caches, replay anything that was in flight, and let clients retry failed operations (which therefore must be safe to repeat).
7. **Repair and failback.** Rebuild the failed node as a new standby. Decide whether to move the primary role back (often it is better to leave it where it is).

**How to read this diagram:** read left to right in time; the outage lasts from the first box until the last one.

```diagram
caption: Fig 3 - the stages of a failover. The user-visible outage is the sum of the first five.
tier: Primary fails|writes stop|down
step: 1 detection timeout
tier: Failure confirmed|quorum or witness agrees|network
step: 2 fence old primary
tier: Old primary fenced|cannot write|queue
step: 3 promote standby
tier: New primary|accepts writes|compute
step: 4 redirect clients
tier: Traffic resumes|users recover|traffic
```

Figure 3 in steps:

1. The primary fails and writes stop. A timer starts.
2. After the detection timeout, the failure is confirmed by an independent party.
3. The old primary is fenced so it cannot write again, even if it wakes up.
4. The standby is promoted and starts accepting writes.
5. Clients are redirected to it and traffic resumes.

### Redirecting traffic: the options

| Method | How | Speed | Gotchas |
|---|---|---|---|
| Virtual IP (floating IP) | The new primary claims a shared IP address (using a message called gratuitous ARP) | Seconds | Needs same network segment; can need fencing |
| DNS change | Update the record to point at the new node | Limited by TTL (how long answers may be cached) and by caches that ignore it | Clients may keep the old address for minutes or more |
| Load balancer or proxy re-target | Health checks mark the old backend down | Seconds | The balancer itself must be redundant; see [keeping the load balancer highly available](../keeping-the-load-balancer-highly-available/) |
| Service registry or client-side discovery | Clients ask a registry for the current primary | Seconds | Stale caches, registry availability |
| Smart client or driver | The client library knows all nodes and tries the next on failure | Immediate for new calls | Library behaviour must be uniform across languages |

## The maths of failover that can fail

### Why do we need this?

Diagrams often show "two 99% nodes give 99.99%". That calculation assumed a **perfect, instant** failover. Real failover takes time, and sometimes it fails outright. If you ignore that, your promised availability is fiction.

### What is it?

Plain words: expected downtime is the average of "failover worked" outages and "failover broke" outages, weighted by how often each happens.

Precisely: expected downtime per failure = (probability failover works x time when it works) + (probability it fails x time to fix by hand). Multiply by failures per year.

Everyday version: if 95 out of 100 times a fix takes a minute and 5 out of 100 times it takes half an hour, your average is not "a minute".

### How does it work?

Assumptions for a primary-standby pair:

- The primary fails on average 2 times per year.
- Automatic failover completes in 90 seconds when it works.
- Failover works 95% of the time. In the other 5% it fails (for example, the standby is stale or the automation mishandles the case) and a human repairs it, taking 30 minutes (1,800 seconds).

Step by step:

1. Time lost when failover works: `0.95 x 90 s = 85.5 s` on average per failure.
2. Time lost when failover fails: `0.05 x 1800 s = 90 s` on average per failure.
3. Add them: `85.5 + 90 = 175.5 s` per failure.
4. Multiply by 2 failures per year: `351 s` per year, about 5.9 minutes.
5. A year has `31,557,600` seconds, so availability is `1 - 351 / 31,557,600 = 0.999989`, about 99.9989%.

```
Expected downtime per failure = 0.95 x 90 s + 0.05 x 1800 s
                              = 85.5 s + 90 s
                              = 175.5 s

Per year: 2 failures x 175.5 s = 351 s  (about 5.9 minutes)

Availability = 1 - 351 / 31,557,600 s = 0.999989  (about 99.9989%)
```

Two insights jump out:

1. **The 5% failure case contributes about half of the downtime** (90 of 175.5 seconds) although it is rare. Improving failover reliability, by testing and simplifying, matters as much as shaving detection time. If failover reliability were 80% instead of 95%, expected downtime per failure would be `0.8 x 90 + 0.2 x 1800 = 72 + 360 = 432 s`, about two and a half times worse overall, with the manual-repair term alone quadrupling from 90 s to 360 s.
2. If detection takes 30 seconds longer, total downtime rises by `2 x 30 = 60 s` per year, which is modest. Conversely, a fault that happens ten times a year instead of twice multiplies everything by five. Reducing failure frequency still matters.

### Going deeper: data loss and replication modes

Time is only half the story. The other half is how much data you lose. The central trade-off in database failover is how the primary copies data to the standby.

- With **asynchronous** replication and a lag of 200 ms, a failover loses, on average, the writes of the last fraction of a second.
- With **synchronous** replication to the standby, RPO is zero, but every write now waits for a round trip to the standby. If the standby is down, the primary must either block writes or fall back to an unsafe mode.

See [replication lag and its anomalies](../replication-lag-and-its-anomalies/).

| Replication mode | Write latency | Data loss on failover | Behaviour if standby is down |
|---|---|---|---|
| Asynchronous | Primary only | Up to the lag | Primary continues, but you are unprotected |
| Synchronous to one standby | Plus round trip to standby | None | Writes stall or you must degrade |
| Semi-synchronous (wait for one of several) | Plus fastest standby's round trip | None if one acknowledges | Tolerates loss of some standbys |
| Quorum-based (consensus) | Plus majority round trip | None for committed writes | Continues while a majority is alive |

Consensus-replicated systems (Raft or Paxos based, protocols that make a group of servers agree) fold detection, election, fencing and data consistency into one protocol. That is why modern systems increasingly use them for the control plane and for strongly consistent storage, rather than building ad hoc failover scripts.

## Failure modes of failover

### Why do we need this?

Failover is a part of the system that runs rarely and under stress. That is exactly why it is dangerous: it is the least tested code path, executed at the worst moment.

### What is it?

A list of the ways a failover can make things worse, not better.

### How does it work?

Each item is a trap, with the fix in brackets:

- **Split brain.** The old primary was alive but partitioned; now two nodes accept writes, the data diverges, and merging is manual and painful. (Fencing and quorum.)
- **Failover flapping.** A marginal primary triggers failover, the new primary is also under stress, failback, repeat. (Add hysteresis: a minimum time between failovers and a rule for when to stop.)
- **Promoting a stale standby.** Lost writes, or worse, a standby missing part of a transaction history that now accepts conflicting ones. (Promote the most up-to-date node only.)
- **Insufficient capacity.** The surviving node falls over under the whole load, causing a cascade. (Alert when headroom is thin.)
- **Shared fate.** The standby sits in the same rack or relies on the same switch, power feed, DNS or secrets service as the primary, so one event kills both. (Verify independence.)
- **Configuration drift.** The standby has older software, a different schema version, an expired certificate, or missing firewall rules. It looked fine until it was needed. (Manage config as code and compare regularly.)
- **Thundering herd after failover.** Every client reconnects at once, caches are cold, and the new primary is hammered. (Use jittered backoff and warm standby caches.)
- **Automation without brakes.** A failover script misreads a network blip across the whole fleet and triggers a mass failover. (Rate limit automation and require quorum.)
- **The untested path.** The commonest of all. If failover has never been exercised, assume it does not work.

> [!warn]
> Redundancy that is never exercised is redundancy you only believe in. Schedule regular failover drills (planned switchovers in business hours, and larger "game days" where a zone is deliberately removed). A drill that finds a broken standby on a quiet Tuesday is a success; the same discovery during a real outage is an incident.

## Redundancy beyond servers

The same ideas apply at every layer. Each is a place where a **single point of failure** (SPOF, one component whose failure takes everything down) can hide.

- **Power and cooling:** dual feeds, UPS (battery backup) and generators.
- **Network:** multiple links to different providers, redundant switches and routers, multi-path routing, dual-homed servers.
- **DNS:** multiple authoritative providers. See [global and local load balancing](../global-and-local-load-balancing/).
- **Load balancers:** at least two, with a mechanism such as VRRP or anycast to share an address; or a managed load balancer that does this for you.
- **Storage:** RAID, replicated block storage, erasure coding, multi-zone object storage.
- **Data centres and regions:** see [multi-region architectures](../multi-region-architectures/).
- **People:** an on-call rotation with more than one person who can do each critical operation.
- **Vendors and dependencies:** a payment provider with a backup provider; a plan if a cloud service is unavailable.

## How real systems do it

- **Cloud managed databases** typically offer a multi-zone option: a synchronous standby in a different zone, automated detection, promotion, and a DNS or endpoint switch, with failover completing in the order of a minute or two. They also publish an uptime commitment for the multi-zone configuration that differs from single-zone.
- **Distributed stores such as Cassandra and DynamoDB-style systems** are leaderless or partitioned with replicas. There is no single failover event, because any replica in the quorum can serve. That is active-active by design.
- **Raft and Paxos clusters** (etcd, ZooKeeper-style coordination) elect a new leader automatically within a timeout, typically on the order of hundreds of milliseconds to a few seconds depending on configuration.
- **Network edge:** many large operators use **anycast**, announcing the same IP address from many sites so routing carries each client to the nearest live one. A failed site simply stops announcing and traffic reroutes.
- **Stateless web tiers** sit behind load balancers in several zones with autoscaling to replace failed instances.

## Choosing a design

| Question | If yes, lean toward |
|---|---|
| Is the component stateless? | Active-active across zones, N+1 or better |
| One writer is acceptable and data loss must be zero? | Active-passive with synchronous or quorum replication |
| Recovery within tens of minutes is acceptable and cost is critical? | Warm or cold standby |
| Must survive the loss of a region? | Multi-region active-passive or active-active with explicit conflict handling |
| Can the workload be partitioned by key? | Partition and replicate each partition; losing one removes only a slice |
| Is there a trustworthy consensus system for the control path? | Use it for leader election and fencing rather than rolling your own |

## Common misconceptions

- **"Two of them means no single point of failure."** Not if they share a switch, a configuration push, a database or a team's deploy button.
- **"Active-active is always better."** It is better for stateless work; for state it brings consistency problems that can cost more than they save.
- **"Failover time equals the detection timeout."** It is the sum of all steps, plus cache expirations and client reconnection.
- **"If the standby is idle it costs nothing."** It costs hardware, and if neglected it becomes a liability by drifting out of date.
- **"Automatic failover is always safer than manual."** A badly built automatic failover can do more damage than a person would. The safe version is automation with quorum, fencing and rate limits.

> [!tip]
> **Interview angle.** When you add a replica, say which pattern it is (active-active or active-passive), how failure is detected and how long that takes, how the old primary is fenced, how traffic is redirected, and what data may be lost (RPO) versus how long the outage lasts (RTO). Then check capacity: "with three zones, I run at most 66% utilisation so that losing one zone leaves 100%". Mentioning that you would rehearse failover regularly, and what could make it fail, separates a rehearsed answer from an understood one.

> [!analogy]
> A hospital has a backup generator. The question is not whether the generator exists; it is whether it starts within seconds, whether there is fuel, whether the switch-over relay works, and whether anyone has tested it this quarter. Redundancy is the generator; failover is the relay, the fuel check and the test schedule.

## Recap in plain words

- Redundancy means keeping spares. Failover means switching to them. You need both.
- Active-passive: one does the work, one waits. Simple for data, but there is a delay when switching.
- Active-active: everyone works, and the survivors take over a dead node's share. Fast, but they need spare room.
- Cold, warm and hot standbys trade money against how fast and how completely you recover.
- N+1 means one spare beyond what peak needs; going from none to N+1 is a very large gain in availability, the next spare a smaller one.
- With `z` zones, never run above `(z - 1) / z` utilisation if you want to survive losing a zone.
- Failover is seven steps. The outage is the sum of detect, confirm, fence, promote and redirect.
- A rare failed failover can cost as much downtime as all the successful ones. Test it on purpose.

## Key takeaways

- Redundancy is spare components; failover is the switching. Both, plus detection and capacity, determine real availability.
- Active-passive is simple for state but has a failover delay and failure risk; active-active has near-instant recovery but requires headroom and a state strategy.
- Standby temperature (cold, warm, hot) trades cost against recovery time and data loss.
- Provision N+1 or N+2; for `z` zones, run below `(z-1)/z` utilisation to survive a zone loss.
- Failover has stages (detect, confirm, fence, promote, redirect, reconcile), and the probability that it works matters as much as its speed: a 5% failure rate can double the expected outage.
- Test failover regularly; watch for shared failure domains, stale standbys and split brain.

## Check yourself

1. Your web servers are stateless and your database has one primary and one standby. Which pattern fits each, and why?
2. You run two zones at 60% utilisation each. What happens when one zone fails? What would you change?
3. Your failover works 90% of the time in 60 seconds and fails the other 10% (needing 20 minutes by hand). Is it more worthwhile to cut the detection time by 10 seconds or to raise the success rate? How would you check?

## Further reading

- *Designing Data-Intensive Applications*, Martin Kleppmann, chapters on replication and the trouble with distributed systems
- *Site Reliability Engineering*, Betsy Beyer et al. (eds.), Google
- *Release It!*, Michael T. Nygard
- *Database Internals*, Alex Petrov, on replication and consensus
- *High Availability and Disaster Recovery* style guides published by cloud providers for their database offerings
