---
title: Introduction to Modern System Design
summary: What system design really is, why one machine stops being enough, and the small set of ideas every large system is assembled from.
readTime: 20
level: Beginner friendly
tags: [fundamentals, architecture, trade-offs, scalability]
---

> [!tldr]
> - **System design** is the practice of choosing components, and the connections between them, so a product keeps working as users, data and failures grow.
> - Systems get complicated for three reasons you cannot negotiate away: **load** outgrows one machine, **machines fail**, and **data must be in more than one place**.
> - Design is not finding the "best" architecture. It is picking trade-offs on purpose, with numbers, and being able to say what you gave up.

## What you'll learn

- What "system design" means, in plain words, and why a weekend project does not need it.
- The three forces (load, failure, copies of data) that explain almost every box in every architecture diagram.
- How a simple one-server app grows, one idea at a time, into a "real" architecture, and what each step costs.
- How to turn a few guesses about users into numbers that choose the design for you.
- The ordinary ways large systems actually break.

**Before you start:** nothing, start here. If you can write a small web app and know roughly what a server and a database are, you are ready.

## Start with a problem, not a diagram

### Why do we need this?

Imagine you built a small photo-sharing site over a weekend. One server runs your web code. A database sits on the same machine. Uploaded images live on its disk. Twenty friends use it. It is fast, cheap and easy to understand. Nothing about it needs "design".

Now suppose it becomes popular. Over a few months you see this, roughly in order:

1. Pages load slowly every evening, because the processor (CPU) is saturated, meaning it has no spare capacity.
2. You buy a bigger server. It helps for a while, then the same slowness returns.
3. The disk fills up with photos.
4. One night the disk fails and you lose a week of uploads.
5. A user on another continent says every page takes two seconds, even though your server is idle.
6. You deploy a bug fix and the site is down for ten minutes while the program restarts.

Each of these is a different kind of problem. Without a way to think about them, you fix each one in a panic and the fixes pile up into a tangle. Each problem also has a well-known family of answers, and knowing those families is what saves you.

### What is it?

**In plain words:** system design is deciding which pieces your product is made of, what job each piece does, and how the pieces talk to each other, so the whole thing keeps working when it gets big or when something breaks.

**More precisely:** a **system** is a set of cooperating components (programs, machines, networks, data stores) that together deliver a service. **Design** is deciding what the components are, what each is responsible for, how they communicate, and how the whole behaves under growth and failure.

**Analogy:** building a doghouse needs no blueprint. Building a hospital does. You must decide where the emergency entrance goes, what happens when the power fails, and how to add a wing later. System design is the blueprint stage for software.

Notice that the definition names no products. Kafka, Redis, DynamoDB and Kubernetes are **tools**. System design is the reasoning that tells you when a tool earns its place and when it is an expensive distraction.

### How does it work?

You do it in the same loop every time:

1. Find out what the product must do and how big it will get (the next two lessons).
2. Work out which problem will hurt first (slowness, data loss, downtime).
3. Pick the smallest component that solves that problem.
4. Ask what the component costs you, and what new problem it creates.
5. Repeat until the requirements are met.

The rest of this lesson shows that loop in action on the photo site.

## Force 1: load outgrows one machine

### Why do we need this?

Think of a small shop with one cashier. Ten customers an hour is fine. Two hundred an hour and a queue winds out the door. Nobody is doing anything wrong. The cashier simply has limits.

A computer is the same. It has a fixed amount of CPU (thinking power), memory (short-term workspace), disk (long-term storage) and network (how fast bytes can enter and leave). When demand passes any one of these, requests wait in line.

### What is it?

**In plain words:** "load" is how much work arrives. When load is more than a machine can handle, everything gets slower.

**Precisely:** **load** is the rate and size of the work users send (for example, requests per second). **Latency** is how long one request takes from start to finish. When load exceeds capacity, requests queue up and latency climbs sharply.

You have two ways out:

| Option | Plain meaning | Gain | Cost |
|---|---|---|---|
| **Scale up** (vertical scaling) | Buy a bigger machine | Simple, no code change | A ceiling on machine size; prices rise faster than capacity at the top; one machine still means total failure if it dies |
| **Scale out** (horizontal scaling) | Add more machines and share the work | Almost no ceiling | You now have a **distributed system**: many machines cooperating over a network. Splitting work, sharing state and handling slow machines all get harder |

**Analogy:** scaling up is hiring one superhuman cashier. Scaling out is opening five ordinary checkout lanes. The lanes can grow forever, but now you need someone to direct customers, and you must make sure two lanes do not sell the last item twice.

### How does it work?

Here is the queue effect with simple numbers. Suppose one server can finish 100 requests per second.

1. At 80 requests per second, the server keeps up. Each request waits briefly.
2. At 100 requests per second, there is no slack. Any small burst creates a line.
3. At 120 requests per second, 20 extra requests arrive every second and are never cleared. The line grows without limit, and users see timeouts.
4. Add a second identical server and share the traffic: now 120 per second becomes 60 per machine, comfortably under 100.

Scaling out is the root of most of system design. The lessons on [scalability](../scalability/) and [vertical vs horizontal scaling](../vertical-vs-horizontal-scaling/) take it much further.

## Force 2: failure is normal

### Why do we need this?

At home, a laptop that crashes once a year feels reliable. But the software behind a big product runs on thousands of machines. If each is "rarely" broken, something is always broken somewhere. If your design assumes "nothing fails", it will fail regularly.

### What is it?

**In plain words:** at scale, parts of your system are broken at almost every moment. A good design treats that as normal, not as an emergency.

**Precisely:** the expected number of failures at any time is `machines × per-machine failure rate`. It grows as you add machines. A design that survives failures without users noticing is called **fault tolerant** (see [availability](../availability/) for how to measure this).

**Analogy:** an airline with 1,000 planes always has some in maintenance. It does not cancel all flights when one plane is grounded. It has spare planes and spare crews built in.

### How does it work?

Work through the numbers. Suppose each machine has a 1% chance of failing on a given day.

1. One machine: 1% per day, about one failure every 100 days. Rare.
2. Ten machines: `10 × 1% = 0.1` failures per day, about one every ten days.
3. One thousand machines: `1,000 × 1% = 10` failures **every day**.

The idea behind the arithmetic: each machine adds its own small chance, and small chances add up. So at scale the question is never "will something fail?" but "what happens to users when it does?"

Things that break in real life: disks die, networks drop messages, a data centre loses power, a new release ships a bug. Good systems are built so no single one of these events is visible to users.

## Force 3: data wants to be in many places

### Why do we need this?

Back to the photo site. Your only copy of the data is on one disk, and that disk dies. Everything is gone. Or the server is simply being restarted, and for ten minutes nobody can view anything. Or a user is far away and every photo has to cross an ocean.

All three problems have one cure: keep **copies** of the data in more than one place.

### What is it?

**In plain words:** instead of one copy of your data, you keep several, on different machines (or even different countries).

**Precisely:** this is called **replication**: keeping the same data on multiple machines. You do it for three separate reasons, and it helps to keep them apart:

- **Durability**: if one disk burns, another copy survives.
- **Availability**: if one machine is down, another can still answer.
- **Locality and throughput**: a copy near the user is faster, and many copies can serve many readers at once.

**Analogy:** keeping a spare house key with a neighbour. Lose yours, and you are not locked out. But now there are two keys, and if you change the lock, the neighbour's key is out of date.

### How does it work?

That last point is the catch. Walk through it:

1. Alice changes her profile name on machine A (copy 1).
2. One millisecond later, Bob asks machine B (copy 2) for Alice's name.
3. Machine B has not heard about the change yet, so it returns the old name.

Who is right? This question, "what does 'correct' mean when data is copied?", creates whole fields: replication, **consistency models** (rules about what a reader may see), and **consensus** (getting machines to agree). It is why a [CAP-style](../the-cap-theorem/) trade-off exists at all. You do not need those yet. You only need the feeling: copies are powerful and dangerous.

> [!note]
> If you remember only one thing from this lesson: **a single machine gives you a clean, always-agreeing world for free. Every step away from that world buys capacity or resilience and charges you in complexity.** Good design buys only what the requirements justify.

## From one box to a real architecture

### Why do we need this?

Reading a finished architecture diagram with fifteen boxes is overwhelming. But no one drew those fifteen boxes on day one. They appeared one at a time, each answering one pain. Seeing them appear in order makes the final picture understandable.

### What is it?

**In plain words:** a recipe of standard building blocks. Each block solves one kind of pain and brings one kind of cost. Here are the blocks you will meet, defined once.

| Block | Plain meaning | Solves |
|---|---|---|
| **Stateless server** | A server that does not remember anything important between requests, so any copy can answer any request | Easy to duplicate |
| **Load balancer** | A receptionist: takes all incoming traffic at one address and hands each request to one of many servers | Request volume, single server failure |
| **Cache** | A small, very fast store (usually in memory) holding recent or popular answers | Slow or overloaded database reads |
| **Read replica** | An extra copy of the database that only answers read queries | Read volume |
| **Object store** | A service for storing large files by name, built for huge size and safety | Big files crowding the database |
| **CDN** | A worldwide set of caches near users (content delivery network) | Distance, bandwidth |
| **Queue** | A durable waiting line where one part drops work and another picks it up later | Slow work, bursts |

**Analogy:** think of a restaurant. At first the owner cooks, serves and washes up. As it fills, you hire waiters (a front tier you can multiply), build a pass between kitchen and floor (a queue that lets each side work at its own pace), keep popular sauces pre-made (a cache), open a second kitchen (replication), and write recipes down so any cook can make any dish (stateless workers). You did not add staff because staff are fashionable. Each hire answered a specific bottleneck.

### How does it work?

We grow the photo site one idea at a time, noticing what each addition costs.

**Step 0: everything on one machine.**

```diagram
caption: Fig 1 — the starting point. Simple, fast, and one failure away from total loss.
layout: col
tier: Users|browsers and apps|client
step: 1 HTTP requests
tier: One server|web code + database + photo files|compute
```

1. Users send requests to the single server.
2. It runs the code, reads the database and files, and answers.

Strengths: no network hops between parts, trivial to reason about, nothing can disagree. Weakness: the code, database and files compete for the same CPU, memory and disk, and a failure of anything is a failure of everything.

**Step 1: separate the tiers.** A **tier** is a layer with one job. Put the web code, the database and the file storage on separate machines. The database wants fast disks and lots of memory, the web code wants CPU. Each can now be sized for its own work, and one noisy part no longer starves the rest. The cost: parts now talk over a network, which is slower than talking inside one machine and can fail.

**Step 2: many web servers behind a load balancer.** Web servers usually keep no important state between requests (we call that **stateless**). That means you can run ten identical copies. A load balancer sits in front and spreads traffic. See [introduction to load balancers](../introduction-to-load-balancers/).

How to read this diagram: read left to right, each box passes the request on to the next, and the numbers show the order.

```diagram
caption: Fig 2 — stateless web servers behind a load balancer. The database is now the shared bottleneck.
tier: Users|browsers and apps|client
step: 1 requests
tier: Load balancer|one public address|traffic
step: 2 spread
tier: Web 1|stateless|compute ; Web 2|stateless|compute ; Web 3|stateless|compute
step: 3 read / write
tier: Database|one primary|storage
```

1. Users all send requests to one public address, owned by the load balancer.
2. The load balancer picks one web server for each request.
3. The chosen web server reads from or writes to the single database.

This buys capacity and removes the web tier as a single point of failure. It also moves the pressure: now every request from every server lands on one database.

**Step 3: caching and read replicas.** Most products read far more than they write. A photo is uploaded once and viewed thousands of times. So protect the database two ways:

- A **cache** holds answers in fast memory. A request that finds its answer there never touches the database. See [caching 101](../caching-101/).
- **Read replicas** are extra database copies that answer read queries, while one **primary** takes all writes. See [leader-follower replication](../leader-follower-replication/).

Both bring back the "copies can disagree" force. A cache can hold a value the database has since changed. A replica can be a few hundred milliseconds behind the primary. Neither is a bug. Each is a deliberate trade of freshness for speed and capacity.

**Step 4: move bulky data off the database.** Photos are large, **immutable** (they never change after upload) and read whole. A relational database is the wrong home for them. An **object store** is the right one, and a **CDN** serves them from nearby. The database now stores only **metadata** (facts about the photo) and a pointer: "photo 9812 lives at this key".

**Step 5: do slow work asynchronously.** When a user uploads a photo you want to make thumbnails, scan for abuse and update search. None of it must finish before you reply "upload received". **Asynchronous** means "do it later, do not make the user wait". Drop a message on a queue and let background **workers** (programs that take jobs from the queue) handle it.

How to read this diagram: follow the numbers from the user at the left to the workers at the right; each box exists to absorb one pressure.

```diagram
caption: Fig 3 — a mature but ordinary architecture. Each box exists to answer one of the three forces.
tier: Users|worldwide|client
step: 1 static files
tier: CDN|photos near users|network
step: 2 dynamic calls
tier: Load balancer|health checked|traffic
step: 3 spread
tier: Web servers|stateless, many|compute
step: 4 hot reads
tier: Cache|in memory|cache
step: 5 misses and writes
tier: Primary DB|writes|storage ; Read replicas|reads|storage
step: 6 enqueue slow work
tier: Queue|durable buffer|queue
step: 7 consume
tier: Workers|thumbnails, scans|compute ; Object store|photo bytes|storage
```

Every box in Fig 3 earns its place by absorbing one specific pressure: the CDN takes read traffic for large files, the load balancer takes request volume, the cache takes hot reads, replicas take read volume, the queue takes bursts and slow work, and the object store takes bytes. A beginner's mistake is to draw all these boxes on day one. An expert draws only the ones the requirements demand and can say why.

## What "good" means: properties we design for

### Why do we need this?

"Make it good" is not a goal. Two people can disagree about whether a design is good because each is quietly judging by a different property. We need shared words for the ways a system can be good.

### What is it?

**In plain words:** a short list of questions you ask about any system. Here is the map, so the words are not strangers later.

| Property | Plain question | Typical measure |
|---|---|---|
| **Latency** | How long does one request take? | milliseconds, often as a percentile (p50 is the typical request, p99 is nearly the slowest) |
| **Throughput** | How many requests per second can we serve? | requests per second (QPS, queries per second) |
| **Scalability** | If we add machines, does capacity grow? | throughput vs number of machines |
| **Availability** | What fraction of the time is it usable? | "nines", such as 99.9% |
| **Reliability** | Does it do the right thing, consistently? | error rate, data-loss events |
| **Durability** | Once we say "saved", is it really safe? | chance of losing an object per year |
| **Consistency** | Do all readers see the same data? | a named model (strong, eventual, ...) |
| **Cost** | What does it cost to run? | money per million requests |
| **Maintainability** | Can people run and change it safely? | time to deploy, time to debug |

### How does it work?

Two cautions turn this table into a tool.

1. **Properties conflict.** Lower latency often costs more money. Stronger consistency often costs availability or speed. More redundancy costs more and makes operations harder.
2. **You do not need the maximum of each.** Compare two products:
   - A bank ledger needs consistency and durability, and can tolerate a slower answer.
   - A "likes" counter can tolerate being slightly stale, and needs speed.

Deciding which properties matter for *this* product is the heart of the first step of any design (the next lesson, [requirements](../requirements-functional-and-non-functional/)).

## Let numbers choose the design

### Why do we need this?

Without numbers, design is an argument between preferences. One person wants a cache, another wants a bigger database, and nobody can say who is right. A few minutes of arithmetic usually settles it.

### What is it?

**In plain words:** a **back-of-the-envelope estimate** is a quick, rough calculation, done on paper, to find the order of magnitude of load, storage and bandwidth. You do not need exact numbers. You need to know whether the answer is "a thousand" or "a million".

Terms used below: **DAU** is daily active users (people who use the product on a given day). **QPS** is queries (requests) per second.

### How does it work?

Suppose the photo site reaches **10 million DAU**. Each user views 30 photos and uploads 0.1 photos per day (one upload for every ten users).

**Request rate.** Intuition: total requests in a day, spread over the seconds in a day.

1. Views per day: `10,000,000 × 30 = 300,000,000`.
2. A day has 86,400 seconds, so the average is `300,000,000 / 86,400 ≈ 3,470` views per second.
3. Traffic is not flat. A common rule of thumb is that peak is two to five times the average. Taking 3 times, plan for about `3,470 × 3 ≈ 10,000` views per second at peak.

**Write rate.**

1. Uploads per day: `10,000,000 × 0.1 = 1,000,000`.
2. Per second: `1,000,000 / 86,400 ≈ 12` on average, maybe 35 at peak.
3. Compare reads and writes: `3,470 / 12 ≈ 300`. So reads outnumber writes about 300 to 1.

That one ratio tells you the system is read-heavy, so caching and replicas will pay off hugely, and write capacity is a minor worry.

**Storage.** Intuition: how many photos times how big each is.

1. Assume an average stored photo (including a few resized versions) is 2 MB.
2. Per day: `1,000,000 × 2 MB = 2,000,000 MB = 2 TB`.
3. Per year: `2 TB × 365 ≈ 730 TB`.

That will not fit on one machine and does not belong in a relational database. It points straight at an object store, and storage cost will be a headline budget item.

**Bandwidth.** Intuition: bytes per view times views per second.

1. Each view downloads about 300 KB (a display-size version, not the original).
2. At peak: `10,000 × 300 KB = 3,000,000 KB per second = 3 GB per second`.
3. Network speed is quoted in bits, and 1 byte is 8 bits: `3 GB/s × 8 = 24 gigabits per second`.
4. One server's network card handles roughly one to a few tens of gigabits per second, so a handful of machines in one place cannot serve this. A CDN is not optional here. It is how the number becomes manageable.

In four short calculations we learned that the system is read-heavy, storage-heavy and bandwidth-heavy, and not write-heavy. Those facts decide the architecture before we draw anything. The later lesson [estimating QPS, storage and bandwidth](../estimating-qps-storage-and-bandwidth/) turns this into a skill.

> [!tip]
> **Let numbers choose the design; do not let preferences choose it.** If you cannot say which number justifies a box, remove the box.

## Trade-offs: the real subject

### Why do we need this?

Beginners ask "what is the best database?" or "what is the best architecture?". There is no best, only what fits a set of requirements. The skill is seeing what you give up.

### What is it?

**In plain words:** a **trade-off** means you get something good by accepting something bad. Every component in this lesson is a trade-off.

### How does it work?

| Choice | You gain | You pay |
|---|---|---|
| Add a cache | Fast reads, less database load | Stale data, trouble deciding when to throw entries away (invalidation), one more thing to keep running |
| Replicate data | Durability, availability, read capacity | Copies can disagree; switching to a backup copy (failover) is hard to get right |
| Split data across machines (**sharding**) | Capacity beyond one machine | Queries and transactions that span machines become hard |
| Process asynchronously | Fast replies, tolerance for bursts | The result is not ready immediately; more moving parts |

Every row has the same shape: a benefit you can measure, and a cost that is subtle and shows up later, often as a bug at 3 a.m. Beginners remember benefits. Professionals remember costs, because costs are where incidents come from.

## How systems actually break

### Why do we need this?

Knowing the common ways designs fail explains why so many mechanisms in later modules exist. Each is a defence against one of these.

### What is it?

**In plain words:** a short list of the usual suspects.

- **Single point of failure (SPOF).** One component whose failure takes everything down: one load balancer, one database primary, one DNS provider, one engineer who knows how to deploy.
- **Cascading failure.** One part slows down. Callers pile up waiting. Their resources run out. *Their* callers slow down. The failure spreads like a traffic jam. A slow dependency is often worse than a dead one, because a dead one fails fast.
- **Retry storm.** A service gets briefly slow. Clients time out and retry, doubling or tripling the load, which keeps the service slow. The cure is blocked by the behaviour meant to cope.
- **Hot spot.** Load is not spread evenly. One celebrity account or popular product gets a huge share of traffic, so adding machines does not help.
- **Thundering herd.** A popular cache entry expires, and thousands of requests all miss at once and hit the database together.
- **Bad deploys and bad configuration.** Many real outages are caused by our own changes, not by hardware.

### How does it work?

Take the cascading failure as a worked case:

1. The recommendations service becomes slow (not dead).
2. The web server waits for it on every page. Each waiting request holds a worker.
3. All workers are now busy waiting. New requests queue.
4. The home page, which does not even need recommendations, is now slow too.
5. The load balancer sees slow servers and retries on others, spreading the problem.

Each failure has a standard defence you will learn: redundancy, timeouts and backoff, circuit breakers, load shedding, request coalescing, canary releases.

> [!warn]
> The most common pitfall is designing only for the **happy path**. A diagram where every box works and every message arrives is a sketch of the easy 1% of the problem. For each arrow ask: what if it is slow? What if it fails? What if it is delivered twice?

### Going deeper

How real systems reflect these ideas, kept general on purpose:

- **Amazon's Dynamo paper** described a key-value store that stays writable during failures by keeping several copies of each item and letting them temporarily disagree, then reconciling. It is an explicit trade of consistency for availability, and it influenced a generation of databases.
- **Google's published papers** (the Google File System, MapReduce, Bigtable) built storage and computation on big fleets of cheap machines, assuming machines fail constantly and software must hide it.
- **Content delivery networks**, such as those run by Akamai, Cloudflare and the large cloud providers, exist because the speed of light puts a floor under latency. Serving from nearby is the only way to beat it.
- **Message-driven architectures** (for example, companies that publish write-ups about Kafka-style logs) use durable queues to decouple parts, so a downstream slowdown does not instantly become an upstream outage.

You do not need to memorise these. Each famous decision is an answer to load, failure or data placement, made with eyes open about the cost.

## Design as a conversation with constraints

### Why do we need this?

The same words, "a photo site", can mean a hobby project or a global service. If you design without pinning down which, you will design for neither.

### What is it?

**In plain words:** a design is the answer you get after feeding in your constraints. Change a constraint, and the answer changes. As a function:

```
design(requirements, scale, budget, team, risk_tolerance) -> architecture
```

### How does it work?

1. A three-person startup with a small budget and a launch next month should run one well-managed database and a handful of stateless servers.
2. A payments company under a regulator should accept a slower, more conservative design with strong consistency and heavy audit trails.
3. So the first move in every design is to **pin down the inputs**. That is the subject of the next two lessons.

One more idea: architecture comes in **layers of abstraction**. At the top you draw boxes for services. Inside a box are processes. Inside a process are algorithms and data structures. Beneath those sit operating systems, networks and hardware. Real engineers move up and down these layers all day. This course goes both directions: breadth early (what are the building blocks?), depth in the middle (how does a B-tree or a Raft log actually work?), and integration at the end (design a video platform, a chat app, a payment system).

### Going deeper

**Common misconceptions.**

- **"System design means picking the right technology."** Technology is the last choice. First decide the properties you need, then the category of component, then the product.
- **"More components means a better design."** Every component adds operating burden, failure modes and cost. The best design is usually the simplest one that meets the requirements with some headroom.
- **"Microservices are the modern answer."** They solve organisational and independent-deployment problems, and create network, consistency and debugging problems. A well-structured single deployable unit often serves a company for years.
- **"Scaling means handling a million users."** Most products never need that. Knowing when *not* to scale matters. A simple, correct design for 10,000 users beats a premature design for 10 million.
- **"There is a perfect answer an interviewer wants."** Reviewers care how you reason: do you clarify, estimate, notice bottlenecks and name trade-offs?

> [!example]
> **Mini exercise.** A news site publishes 500 articles a day, and each is read about 20,000 times in its first day. Which force dominates: load, failure or data placement?
>
> Reads per day: `500 × 20,000 = 10,000,000`. Per second: `10,000,000 / 86,400 ≈ 115` on average. Writes are 500 a day, so reads to writes are `10,000,000 / 500 = 20,000` to 1. Load from reads dominates, and the content barely changes, so the obvious move is to cache pages at a CDN. A relational database with one replica is plenty. A queue, sharding and consensus would all be over-engineering. The numbers told you that in two lines.

> [!tip]
> **Interview angle.** The signal interviewers look for in the opening minutes is that you treat the problem as design under constraints, not a recital of a famous architecture. Say aloud: "Before drawing anything I want to know the scale and what matters most, consistency or latency." Then do a quick estimate and let it justify each component. Candidates who add a cache, queue and shard "because that's what big systems have" score poorly. Those who say "this box exists because reads outnumber writes 300 to 1" score well. Always mention what each choice costs.

## Recap in plain words

- System design is choosing the pieces of a product and how they connect, so it survives growth and failure.
- Three forces cause nearly all the complexity: too much load for one machine, machines that fail all the time, and data that needs several copies.
- Scaling up means a bigger machine. Scaling out means more machines. Scaling out is the road to distributed systems.
- Architectures grow one idea at a time: separate tiers, load balancer plus stateless servers, cache and replicas, object store and CDN, queue for slow work.
- Every added piece solves one problem and brings one cost, usually "copies can disagree" or "more things to run".
- A few minutes of rough arithmetic (QPS, read/write ratio, storage, bandwidth) tells you which pieces you actually need.
- Real systems break in ordinary ways: single points of failure, cascades, retry storms, hot spots and bad deploys.
- The simplest design that meets the requirements is the best one.

## Key takeaways

- System design is choosing components and connections so a service survives growth and failure, judged against explicit requirements.
- Three forces create nearly all complexity: load beyond one machine, normal failure, and data replicated in many places.
- Architectures grow incrementally. Each addition answers one pressure and charges one cost.
- Back-of-the-envelope numbers (QPS, read/write ratio, storage, bandwidth) decide the architecture; preference should not.
- Properties such as latency, availability and consistency conflict; the job is to choose which to favour for this product, on purpose.
- Design the unhappy path, not only the happy one.
- Simplicity is a feature. Add a component only when you can name the problem it solves.

## Check yourself

1. Take an app you use daily. Which of the three forces (load, failure, copies of data) do you think its team worries about most, and why?
2. In the photo site, which single box would you remove first if the site had only 500 users, and what would you lose?
3. A friend says "we should add a cache because everyone does". What two questions would you ask before agreeing?

## Further reading

- *Designing Data-Intensive Applications* by Martin Kleppmann, especially the opening chapters on reliability, scalability and maintainability.
- *Site Reliability Engineering* by Betsy Beyer, Chris Jones, Jennifer Petoff and Niall Richard Murphy (the Google SRE book), chapters on embracing risk and service-level objectives.
- "Dynamo: Amazon's Highly Available Key-value Store" by DeCandia et al.
- "The Google File System" by Ghemawat, Gobioff and Leung.
- "Notes on Distributed Systems for Young Bloods" by Jeff Hodges.
