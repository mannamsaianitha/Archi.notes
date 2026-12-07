---
title: Finding the Bottleneck
summary: A systematic method for locating the one resource that limits a system, using utilization, saturation, queueing math, profiling and tracing instead of guesswork.
readTime: 22
level: Intermediate
tags: [performance, bottleneck, profiling, observability, capacity]
---

> [!tldr]
> - The **bottleneck** is the resource with the least spare capacity relative to the demand placed on it; it alone sets the system's maximum throughput. Improving anything else changes nothing.
> - Find it with a method, not hunches: check **utilization, saturation and errors** (USE) for every resource, trace a slow request end to end, and confirm with a controlled experiment.
> - Fix it, then measure again. A fixed bottleneck simply **moves** to the next-weakest resource, so performance work is a loop.

## What you'll learn

- What a **bottleneck** is, and why speeding up anything else is wasted effort.
- How to calculate each resource's limit with one division, and find the bottleneck as the smallest result.
- A step-by-step **method** for diagnosing a slow system, instead of guessing.
- The **USE** and **RED** checklists, **tracing** and **profiling**, and when to use each.
- The **hidden bottlenecks** (pools, locks, limits) that look like free capacity but are not.

**Before you start:** read [latency, throughput and percentiles](../latency-throughput-and-percentiles/) and [scalability](../scalability/). This lesson uses Little's law, utilization and percentiles from the first, and the idea that fixing one tier moves pressure to the next from the second.

## Why guessing fails

### Why do we need this?

A team's site gets slow. Someone says "it is the database". Someone else says "we need more servers". A third person rewrites a function that looked ugly. Weeks later nothing has improved, or something improved by 3 percent. This is the most common failure in performance work: **optimizing something that is not the constraint**.

### What is it?

In plain words: a system is only as fast as its slowest step, so only speeding up the slowest step helps.

Precisely, a request flows through a chain of **resources**: network, load balancer, CPU, locks, connection pool, database, disk. (A resource is anything with limited capacity that requests need.) Total throughput is capped by the **slowest stage in the chain**, exactly as a production line moves no faster than its slowest station. Speeding up a station that has idle time does not move the line.

> [!analogy]
> A kitchen with a fast chef, a slow oven and a single waiter. The oven holds three dishes at once and each takes 20 minutes. So the oven finishes 3 dishes every 20 minutes, which is 9 dishes an hour. No matter how quickly the chef chops or how many waiters you hire, the restaurant serves at most nine dishes an hour. The oven is the bottleneck. Hire a second oven and the next limit appears, probably the chef.

This is the heart of what Eliyahu Goldratt called the **theory of constraints**: improvement is only real at the constraint, and after you relieve it, another constraint takes over.

### How does it work?

The mechanism is simple.

1. Work arrives at the first stage and flows through the others in order.
2. Each stage can pass along work at some maximum rate.
3. If a stage is slower than the stage before it, work piles up in front of it. Stages after it sit partly idle, "starved" of work.
4. The whole system's output rate equals the output rate of that slowest stage.

So if you speed up a stage that already has idle time, nothing changes: it was never what limited the flow.

## What a bottleneck is, precisely

### Why do we need this?

"Find the slow part" is vague. To make the search a calculation instead of a hunt, you need exact definitions: how much of a resource does one request use, and how much of that resource exists?

### What is it?

In plain words: for each resource, divide "how much exists" by "how much one request uses". The smallest answer is your limit.

Precisely, for a given workload, every resource `i` has two numbers:

- **Service demand** `D_i`: how much of that resource's time one request consumes (for example 5 ms of CPU, or 3 disk I/Os).
- **Capacity**: how much of the resource exists (8 cores, 3,000 I/Os per second).

The maximum sustainable throughput of resource `i` is capacity ÷ demand per request. The system's maximum throughput is the **minimum** over all resources. The resource with that minimum is the **bottleneck**.

Utilization of any resource follows the **utilization law**:

```
U = X × D
```

Here `X` is throughput (requests per second) and `D` is the demand in resource-seconds per request, divided by the number of parallel units of that resource. In words: how busy a resource is equals how many requests arrive times how much each one costs it. As `X` rises, the resource with the largest `D` per unit of capacity reaches `U = 1` (fully busy) first. That is the bottleneck.

### How does it work?

A worked example. A request path touches three resources. Measurements per request:

- Web tier: 5 ms of CPU, on 8 cores.
- Database CPU: 2 ms, on 4 cores.
- Database disk: 3 I/O operations (a disk read or write is one **I/O operation**, and a disk's speed is measured in **IOPS**, I/O operations per second), on a volume that delivers 3,000 IOPS.

Maximum throughput for each resource:

1. Web CPU: 8 cores ÷ 0.005 s per request = 1,600 requests per second. (Each core can do 200 requests per second, and there are 8.)
2. Database CPU: 4 cores ÷ 0.002 s = 2,000 requests per second.
3. Database disk: 3,000 IOPS ÷ 3 I/O per request = 1,000 requests per second.

| Resource | Calculation | Max requests per second |
|---|---|---|
| Web CPU | 8 cores ÷ 0.005 s | 1,600 |
| Database CPU | 4 cores ÷ 0.002 s | 2,000 |
| Database disk | 3,000 IOPS ÷ 3 I/O | 1,000 |

The system cannot exceed **1,000 RPS**. Disk is the bottleneck. At 1,000 RPS, web CPU utilization is only 1,000 ÷ 1,600 = 62.5 percent and database CPU is 1,000 ÷ 2,000 = 50 percent. Adding web servers would change nothing at all.

Now apply a cache that serves 60 percent of reads without touching disk:

1. Disk work per request drops to 3 × 0.4 = 1.2 I/O (only 40 percent of requests still go to disk).
2. The disk limit becomes 3,000 ÷ 1.2 = 2,500 RPS.
3. The new minimum is web CPU at **1,600 RPS**. The bottleneck moved.
4. Gain: from 1,000 to 1,600, which is 60 percent, not 150 percent, because the next constraint intervened.

The next investment is web CPU, perhaps through code efficiency or more nodes.

**How to read this diagram:** read top to bottom. Each box is a stage with its capacity in requests per second. The lowest number is the system's limit.

```diagram
caption: Fig 1 — capacity per stage, the lowest bar sets the system's limit
layout: col
tier: Web CPU|1,600 RPS capacity|compute
step: 1 passes work to
tier: Database CPU|2,000 RPS capacity|compute
step: 2 which issues reads to
tier: Database disk|1,000 RPS capacity, the bottleneck|storage
step: 3 after adding a cache, disk rises to 2,500
tier: New limit|web CPU at 1,600 RPS|down
```

## The method: a loop, not a trick

### Why do we need this?

Without a method, people jump to a favourite suspect. A method forces you to measure before you change anything, and to prove your guess before you spend a month on it.

### What is it?

In plain words: write down the problem in numbers, narrow down where time goes, guess one cause, test the guess, fix it, and measure again.

### How does it work?

1. **State the symptom in numbers.** "Checkout p99 is 2.4 s, up from 400 ms; error rate 0.5 percent; started Tuesday 14:00." Without a baseline you cannot tell whether a change helped.
2. **Reproduce or observe under load.** Either use production telemetry or a load test that matches the real mix of requests.
3. **Locate where time goes.** Use a high-level breakdown first, then drill down.
4. **Form a hypothesis** about one resource and predict what you would see if you were right.
5. **Test it** with a measurement or a controlled change.
6. **Fix the confirmed constraint**, then re-measure. Repeat until the target is met.

Step 4 matters. "I think it is the database" is a hunch. "If the database is saturated, its CPU should be near 100 percent and queries should show lock waits, and adding a read replica should reduce p99" is a testable claim.

## Tool 1: the USE method for resources

### Why do we need this?

When something is slow, people look at whichever graph is handy. They miss the real problem because it is on a graph they did not open. You need a checklist that forces you to look at every resource, so nothing hides.

### What is it?

In plain words: for every part of the machine that can run out, ask three questions. Is it busy? Is work waiting for it? Is it throwing errors?

Precisely, Brendan Gregg's **USE method** says: for **every resource** in the system, check three things.

- **Utilization**: the percentage of time the resource was busy (or the percentage of capacity in use).
- **Saturation**: the degree to which work is queued or waiting because the resource is full. A resource at 100 percent utilization with a long queue is saturated.
- **Errors**: counts of error events (disk errors, dropped packets, timeouts, out-of-memory kills).

### How does it work?

Walk the list of resources and fill in all three columns for each:

| Resource | Utilization | Saturation | Errors |
|---|---|---|---|
| CPU | % busy per core | Run-queue length, load average beyond core count, throttled time in containers | Machine check or kernel errors |
| Memory | % used, working set | Swapping, page faults, garbage collection pauses | Out-of-memory kills, allocation failures |
| Disk | % time busy, throughput | Queue depth, await time | Device errors |
| Network | Bytes against link capacity | Retransmits, dropped packets, full socket buffers | Interface errors, resets |
| Thread or connection pool | Slots in use ÷ pool size | Requests waiting for a slot | Rejected or timed-out acquisitions |
| Locks | Hold time share | Threads blocked | Deadlock detections |
| File descriptors, ephemeral ports | Used ÷ limit | Connect failures | `EMFILE`, cannot assign address |

A few terms from the table. The **run queue** is the list of threads ready to run but waiting for a CPU core. **Swapping** is the operating system moving memory to disk because RAM is full, which is very slow. A **file descriptor** is a handle the operating system gives a program for each open file or network connection, and each process has a limit on them.

A resource at **low utilization with high saturation** is a clue worth noticing. It usually means a **logical** limit, not a physical one: a pool size, a lock or a rate limit holds requests back while the hardware idles.

## Tool 2: the RED method for services

### Why do we need this?

USE looks at machines. But users do not feel machines. They feel requests. You also need a service-level view so you can say "the checkout service is the one in trouble".

### What is it?

In plain words: for each service, count how many requests come in, how many fail, and how long they take.

Precisely, **RED** (from Tom Wilkie) looks at services from the request's point of view. For each service track:

- **Rate**: requests per second.
- **Errors**: failed requests per second.
- **Duration**: latency distribution (use percentiles; see [latency, throughput and percentiles](../latency-throughput-and-percentiles/)).

### How does it work?

Use RED to find **which service** is misbehaving. Then use USE to find **which resource** inside that service is the cause. Together they cover the symptom view and the cause view. Picture a hospital: RED is the triage nurse who tells you which ward has a problem, and USE is the doctor who checks each organ in that ward.

## Tool 3: follow one request (tracing)

### Why do we need this?

In a system with many services, one user request may touch ten of them. Averages per service do not tell you where **this** slow request spent its time. You need to follow one request on its whole journey, like a parcel tracking number.

### What is it?

In plain words: tracing stamps one request with an ID and records the time spent at every stop, so you can see a timeline.

Precisely, **distributed tracing** records, for one request, a **span** per hop (a span is one timed step, with a start time and a duration), all linked by a **trace ID**. The output is a waterfall of where time went. See [distributed tracing](../distributed-tracing/).

### How does it work?

**How to read this diagram:** read top to bottom. Each box is one hop in a single request's journey, with the time it took. The longest box is where to look first.

```diagram
caption: Fig 2 — a trace waterfall shows which hop dominates, here the order service waits on inventory
layout: col
tier: Gateway|total 480 ms|traffic
step: 1 20 ms to route
tier: Order service|own work 40 ms|compute
step: 2 calls out
tier: Inventory service|360 ms, the long span|compute
step: 3 which runs
tier: Inventory database|340 ms, a slow query|storage
```

In this example the gateway spends 20 ms routing. The order service does 40 ms of its own work and then calls inventory, which takes 360 ms. Of those 360 ms, 340 ms is a slow database query. The clue is clear: do not tune the gateway or the order service. Look at that query.

When reading a trace, look for:

1. The **longest span** on the critical path. (The **critical path** is the chain of steps that determines total time. Work done in parallel off that path does not add to latency.)
2. **Gaps** between spans, which mean queueing, scheduling delay or an uninstrumented hop.
3. **Serial chains** that could be parallel, and **repeated calls**. The classic "N+1" pattern is one query to get a list, then one more query per item in the list.
4. **Fan-out** to many backends where one slow reply gates the result (see [tail latency](../tail-latency-and-why-p99-matters/)).

## Tool 4: profiling inside a process

### Why do we need this?

The trace points to one service: "it is slow in its own code". But which part of its code? Developers are famously bad at guessing hot spots. A profiler shows the truth by measuring.

### What is it?

In plain words: a profiler takes many quick snapshots of what the program is doing and counts where it spends its time.

Precisely, a **CPU profiler** samples the call stack (the chain of functions currently running) many times a second and aggregates the samples. A **flame graph** draws the result: each box is a function, its width is the share of samples, and boxes are stacked by caller. The widest boxes near the top are the hot spots.

### How does it work?

Pick the profile that matches the symptom.

1. **CPU profile** when the CPU is busy. Look for the widest boxes.
2. **Off-CPU analysis** when the service is slow but CPU is idle. It shows where threads **wait** (locks, I/O, sleeps), which on-CPU profiles miss entirely. A service slow with idle CPUs is waiting, not computing.
3. **Allocation and garbage collection profiles** to reveal memory churn. **Garbage collection (GC)** is the runtime automatically freeing unused memory. Frequent allocation produces frequent collection pauses, which show up as latency spikes.
4. **Query analysis** in the database: slow-query logs, `EXPLAIN` plans (the database's description of how it will run a query), and lock-wait views. A missing index can turn a lookup into a full table scan. At 100 million rows that is a different universe of cost. See [indexes and query plans](../indexes-and-query-plans/).

**How to read this diagram:** read top to bottom. Each step narrows the search, from "something is slow" down to the exact cause.

```diagram
caption: Fig 3 — drill down from symptom to cause, narrowing at each step
tier: Symptom|p99 up, errors rising|client
step: 1 RED per service
tier: Which service|rate, errors, duration|traffic
step: 2 trace a slow request
tier: Which hop|longest span on the critical path|compute
step: 3 USE on that hop's resources
tier: Which resource|utilization, saturation, errors|queue
step: 4 profile or inspect
tier: Root cause|slow query, lock, pool, GC|storage
```

## Tool 5: controlled experiments

### Why do we need this?

Observation suggests a cause. It does not prove one. Two things can rise together by coincidence. Before spending a quarter on a fix, prove the cause with an experiment.

### What is it?

In plain words: change one thing on purpose and see whether the symptom changes the way your theory predicts.

### How does it work?

Useful experiments:

1. **Load test with one change at a time.** Raise load stepwise and watch which resource's utilization or queue rises first. The **knee** of the throughput curve (where throughput stops growing and latency starts rising) shows the saturation point.
2. **Remove the suspect.** Stub a downstream call with a fixed fast reply. If end-to-end latency drops, that call mattered.
3. **Scale one thing.** Double instances of one tier. If throughput does not move, that tier was not the constraint.
4. **Canary a change.** A **canary** sends a small share of traffic (say 1 percent) to the changed version. Compare its percentiles against the control group.

Make sure the load test uses realistic data volumes and request mixes. A test against a 10 MB database says nothing about a 2 TB one: caches fit and scans finish.

## The usual suspects, by symptom

### Why do we need this?

After you have done this a few times, patterns repeat. A symptom table is a shortcut for the first hypothesis. It is not an answer, only a place to start measuring.

### What is it?

In plain words: a lookup from "what I see" to "what is probably wrong" to "what to check next".

### How does it work?

| What you observe | Likely constraint | Next check |
|---|---|---|
| CPU near 100 percent on app servers, throughput flat | CPU-bound code, serialization, regex or compression | CPU flame graph |
| CPU low, latency high, threads many and blocked | Waiting on I/O, downstream or lock | Off-CPU profile, trace spans |
| Latency flat then sudden cliff at a load level | Queue saturation of a pool or worker set | Pool wait metrics, queue depth |
| Database CPU high, a few queries dominate | Missing index, bad plan, hot query | Slow-query log, `EXPLAIN` |
| Database CPU low, queries slow | Lock contention or disk I/O wait | Lock waits, IOPS and queue depth |
| Throughput stuck at a round number such as 500 or 1,000 | A configured limit: pool size, rate limit, file descriptors | Configuration and limits |
| Periodic latency spikes every few minutes | GC pauses, cron job, compaction, cache expiry | Correlate with GC and job logs |
| Fine at low load, collapses at high load with retries | Retry storm or queueing collapse | Retry rates, queue depth |
| One node slow, others fine | Noisy neighbour, bad hardware, hot shard | Per-node metrics |
| Slow only for some users or tenants | Large data per user, skewed key | Slice metrics by tenant |

### Going deeper: hidden, logical bottlenecks

Many real constraints are not hardware. They are **configured or software limits**, and Little's law exposes them.

Worked example. An app has a thread pool of 100 threads. Each request holds one thread for 200 ms.

1. Each thread can finish 1 ÷ 0.2 = 5 requests per second.
2. 100 threads × 5 = 500 requests per second. That is the maximum, no matter how idle the CPUs are.
3. Now the downstream dependency slows down, and each request holds a thread for 400 ms. Each thread finishes only 2.5 requests per second, so capacity halves to 250 RPS.
4. If arrivals stay at 400 RPS, the excess piles up in the queue in front of the pool, and it grows quickly.

The same arithmetic applies to database connection pools, HTTP client connection limits, rate limiters and per-process file descriptors.

Other frequent hidden constraints:

- A **single-threaded** component, such as an event loop, a Redis instance (one core runs the commands) or a Python process under the global interpreter lock. It cannot use extra cores.
- **DNS** lookups on every request, or missing connection reuse so every call pays TCP and TLS setup.
- **Ephemeral port exhaustion** on a proxy that opens many outbound connections to one destination. (Each outbound connection needs a temporary port number, and there are only so many.)
- **Logging or metrics** written synchronously, which turns observability into the bottleneck.
- **Serialization** cost: encoding and decoding large JSON documents can dominate CPU in service-to-service calls.
- **Garbage collection** pauses that freeze all threads.

## Queueing: the amplifier you will see everywhere

### Why do we need this?

You have a chain of services and several look unhealthy. Which one is the real culprit? A single observation helps you decide: where is the queue?

### What is it?

In plain words: lines form in front of the narrowest stage, and the stages after it have little to do.

Precisely, as shown in the latency lesson, delay near a saturated resource grows like `S ÷ (1 − ρ)`. So **the bottleneck is usually where the queue is**.

### How does it work?

1. Measure queue length or wait time at each stage: the accept queue, the pool wait, the run queue, the disk queue.
2. The stage with the longest wait is where capacity is short.
3. Stages **downstream** of the bottleneck are often **starved** (low utilization).
4. Stages **upstream** often show the symptoms of backing up: full buffers, timeouts, rising memory as requests pile up.

So when a downstream service looks healthy at 20 percent CPU and an upstream one looks distressed, do not conclude the upstream is at fault. Trace the wait. The distressed service may simply be waiting on the narrow stage between them.

## After the fix: the bottleneck moves

Each fix exposes the next constraint. Expect it, plan for it, and stop when the system meets its requirement with margin, not when it is "perfect". A good rule: when the **current** bottleneck has headroom to meet next quarter's forecast, and the one behind it does too, further tuning has low return.

Also check that you did not simply **move the problem downstream**. Adding 10 app servers to relieve CPU may raise database connections tenfold and trigger a new limit there. Before scaling a tier, ask what depends on it and compute the new load on each dependency.

## Common mistakes

> [!warn]
> - **Optimizing without profiling.** Developers are famously poor at guessing hot spots. Measure first.
> - **Looking at averages.** A mean CPU of 40 percent can hide one core pegged at 100 percent in a single-threaded component. A mean latency hides the tail.
> - **Measuring in the wrong place.** Server-side timers miss queueing in front of the server. Check from the client or edge too.
> - **Testing with unrealistic data or traffic**, so caches and indexes behave differently from production.
> - **Fixing symptoms.** Adding a retry or a bigger timeout often feeds a retry storm and worsens saturation.
> - **Changing many things at once**, so you cannot tell what worked.
> - **Declaring victory early** because latency improved on a quiet day.

## How real teams apply this

- **Linux performance practice.** Brendan Gregg's USE method and flame graphs came out of performance work at Sun and Netflix and are widely used for server diagnosis.
- **Distributed tracing systems.** Google described its internal tracer, Dapper, in a published paper. Open tools such as Zipkin and Jaeger, and the OpenTelemetry standard, follow the same span model.
- **Google's SRE practice** popularized the **four golden signals** (latency, traffic, errors and saturation) as the minimum dashboard for any service. That is essentially RED plus the S of USE.
- **Capacity testing before launches.** Large retailers and ticketing systems routinely run load tests that find the saturation knee before a big sale, rather than discovering it during one.

> [!tip]
> **Interview angle.** When asked "the system is slow, what do you do?", give a procedure: confirm with percentiles and a baseline; check the four golden signals per service; trace a slow request to find the dominant hop; apply USE to that hop's resources, highlighting utilization versus saturation; then propose a targeted fix and say how you would verify it and what the next bottleneck is likely to be. In design questions, compute per-resource limits as in the worked example (capacity ÷ demand) and name your predicted bottleneck up front, for instance "writes to the single primary will saturate first, at roughly X per second".

## Recap in plain words

- A system is as fast as its slowest stage. Speeding up any other stage does nothing.
- To find the slowest stage, divide each resource's capacity by what one request needs. The smallest result is the limit.
- Do not guess. Write the symptom in numbers, form one testable guess, test it, fix it, measure again.
- USE: for every resource check how busy it is, whether work is waiting, and whether it is failing.
- RED: for every service check request rate, error rate and how long requests take.
- Tracing follows one request across services. Profiling looks inside one process.
- Low busy-ness with lots of waiting often means a hidden limit such as a pool size or a lock.
- The bottleneck is usually where the queue is.
- After a fix the bottleneck moves, so keep measuring.

## Key takeaways

- A system's throughput is capped by its most constrained resource. Improving anything else is wasted effort.
- Compute limits as `capacity ÷ demand per request` for each resource. The minimum is the bottleneck.
- Use USE (utilization, saturation, errors) for resources, RED (rate, errors, duration) for services, tracing for request paths and profiling inside processes.
- Low utilization with high saturation points to a logical limit such as a pool, lock or configured cap. Use Little's law to check it.
- The bottleneck is usually where the queue is, and fixing it moves the constraint elsewhere, so iterate and re-measure.
- Prove hypotheses with controlled experiments and realistic load, not by intuition.

## Check yourself

1. A request needs 4 ms of CPU, and the server has 16 cores. It also needs 2 database I/Os, and the disk gives 4,000 IOPS. Which resource limits you first, and at what throughput?
2. Your app servers show 25 percent CPU, yet requests are slow and timing out. Name two places you would look next, and why CPU is not the answer.
3. After adding a cache, throughput rose by less than you predicted. Using this lesson's ideas, explain why that is normal and what you would do next.

## Further reading

- *Systems Performance*, Brendan Gregg: the USE method and flame graphs.
- *The Goal*, Eliyahu Goldratt: the theory of constraints as a story.
- *Site Reliability Engineering*, Beyer et al.: monitoring and the four golden signals.
- "Dapper, a Large-Scale Distributed Systems Tracing Infrastructure", Sigelman et al.
- *The Art of Computer Systems Performance Analysis*, Raj Jain: operational laws.
- *Observability Engineering*, Majors, Fong-Jones and Miranda.
