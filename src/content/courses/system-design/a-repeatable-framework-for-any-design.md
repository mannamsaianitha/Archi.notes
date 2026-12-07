---
title: A Repeatable Framework for Any Design
summary: A seven-step method (clarify, estimate, define the API and data, sketch, deep-dive, find bottlenecks, evaluate) that works for any system design problem.
readTime: 24
level: Beginner friendly
tags: [framework, method, interviews, trade-offs]
---

> [!tldr]
> - A design problem is too big to solve by inspiration. A fixed sequence of steps keeps you from skipping the boring parts that decide whether the design is right.
> - The sequence used throughout this course: **clarify, estimate, define the API and data model, sketch the high-level design, deep-dive on the hard parts, hunt bottlenecks and failures, evaluate trade-offs.**
> - The framework is a thinking tool, not a script. Its job is to make sure every box on your diagram is there for a stated, numbered reason.

## What you'll learn

- Why a step-by-step method beats inspiration, and what goes wrong without one.
- The seven steps, what you do in each, and what output each step must produce.
- How to estimate load and storage with simple arithmetic you can do in your head.
- How to compare options in a deep dive, and how to attack your own design.
- How to adapt the method for interviews, real projects and existing systems.

**Before you start:** read [Introduction to Modern System Design](../introduction-to-modern-system-design/) and [Requirements: Functional and Non-Functional](../requirements-functional-and-non-functional/). This lesson builds directly on both.

## Why you need a method

### Why do we need this?

Imagine being told, "Design a video-sharing site." There is no obvious first move. Most people do one of two things.

- **Freeze**, because the problem is huge and vague.
- **Leap** to an architecture they half remember (a service per noun, a message system everywhere, a database per service) and defend it, whether or not it fits.

Both fail for the same reason: nothing connects the problem to the answer. A cook who tosses ingredients into a pot at random may get lucky once. A cook who follows a recipe gets dinner every time.

### What is it?

**In plain words:** a framework is a fixed order of questions. You always ask them in the same order, so you never forget the important ones.

**Precisely:** a **framework** here is a repeatable procedure that guarantees you ask the right questions in a sensible order, that numbers exist before technology choices, and that the design is tested against failure before you call it done. It also makes your thinking **legible**: a colleague can follow where each decision came from, challenge one step, and see how you recover when an assumption changes.

**Analogy:** a pilot's pre-flight checklist. Experienced pilots do not trust memory. They run the checklist, every flight, because the boring items are the ones that cause crashes when skipped.

### How does it work?

Seven steps, in order. The later case-study modules (a URL shortener, a chat system, a payment system, and so on) each walk through exactly these steps, so you will see them applied dozens of times.

How to read this diagram: read left to right through the seven steps; real work loops back, so an arrow backward is allowed even though none is drawn.

```diagram
caption: Fig 1 — the seven steps. Real work loops back: a bottleneck found in step 6 often changes the sketch from step 4.
tier: 1 Clarify|scope, users, scale|client
step: then
tier: 2 Estimate|QPS, storage, bandwidth|network
step: then
tier: 3 API and data|operations and entities|compute
step: then
tier: 4 High-level design|boxes and arrows|traffic
step: then
tier: 5 Deep dive|the hard 1-2 parts|cache
step: then
tier: 6 Bottlenecks|scale and failure|queue
step: then
tier: 7 Evaluate|trade-offs, what next|storage
```

1. Clarify what you are building.
2. Estimate how big it is.
3. Define the operations and the data.
4. Sketch the boxes and arrows.
5. Go deep on the one or two hard parts.
6. Attack your own design.
7. Check against the requirements and state the costs.

## Step 1: Clarify the problem

### Why do we need this?

"Design a chat app" could mean ten users or a billion. A design for a thousand and a design for a billion are different designs. Skipping this step is the single most common cause of building the wrong thing.

### What is it?

**In plain words:** turn a fuzzy request into a small, clear problem by asking questions.

**Precisely:** the goal is a bounded problem with explicit requirements. This is where you use the previous lesson.

**Analogy:** a waiter asking "any allergies? how hungry are you?" before the kitchen starts cooking.

### How does it work?

1. Restate the problem in one sentence to confirm you understand it.
2. Pick the **core use cases**: two or three verbs that define the product. For a video site: upload a video, watch a video, search. Not comments, not recommendations, not live streaming, unless asked.
3. Say what is **out of scope**. This is not laziness; it is how real teams ship.
4. Ask for the **non-functional requirements**: scale, latency, availability, consistency, durability.
5. Where information is missing, **state an assumption** and keep moving.
6. Finish with a summary: "So we are building X for roughly N users, read-heavy, where Y matters most and Z is out of scope."

What goes wrong: asking questions forever (you must converge), or asking none and assuming a favourite architecture. Aim for a handful of sharp questions, then summarise.

## Step 2: Estimate

### Why do we need this?

Without numbers you cannot tell whether you need one server or one thousand. "Add a cache" and "add sharding" are only sensible if the numbers say so. A guess within a factor of a few is enough, and takes five minutes.

### What is it?

**In plain words:** rough arithmetic to find out how big the system is.

**Precisely:** estimates answer four questions.

1. **Traffic**: requests per second on average and at peak, split into reads and writes. (**QPS** means queries per second.)
2. **Storage**: how much data is created per day, and how much do we hold in total?
3. **Bandwidth**: how many bytes per second flow in and out?
4. **Memory**: how much memory would we need to cache the hot data?

**Analogy:** a caterer asks "how many guests, and how much does each eat?" before ordering food. Nobody needs the exact number; "about 200" decides whether to rent one oven or ten.

### How does it work?

Useful round numbers to remember:

| Quantity | Exact | Round it to |
|---|---|---|
| Seconds in a day | 86,400 | about 100,000 (10^5) for mental maths, about 15% high |
| Seconds in a month | 2,592,000 | about 2.5 million |
| Seconds in a year | 31,536,000 | about 31.5 million |

The skeleton: **requests per day divided by seconds per day gives requests per second.** Then multiply by a **peak factor** (traffic is not flat; use 2 to 5 times the average, 3 is a handy default).

**Worked example.** A messaging product has 50 million daily active users. Each sends 40 messages a day. Messages average 100 bytes of text plus 100 bytes of metadata (facts about the message, such as sender and time).

1. Messages per day: `50,000,000 × 40 = 2,000,000,000` (2 billion).
2. Average rate: `2,000,000,000 / 86,400 ≈ 23,000` per second.
3. Peak with a 3x factor: `23,000 × 3 ≈ 70,000` per second.
4. Bytes per message: `100 + 100 = 200` bytes. Storage per day: `2,000,000,000 × 200 B = 400,000,000,000 B = 400 GB`.
5. Storage per year: `400 GB × 365 ≈ 146,000 GB ≈ 146 TB`.
6. Inbound bandwidth at peak: `70,000 × 200 B = 14,000,000 B/s = 14 MB/s`.

What each number tells you:

- 70,000 writes per second is beyond what a single ordinary relational database primary handles comfortably, which pushes you toward a **partitioned** store (data split across many machines).
- 146 TB per year is already too much for one ordinary machine, and means you must plan retention (do you keep everything forever?) and storage cost.
- 14 MB per second is tiny. Text messages are not bandwidth-bound. Attachments would change that.

The mindset: **round aggressively, show your arithmetic, and name what the answer implies.** A number with no implication is wasted effort. The topic is covered in depth in [estimating QPS, storage and bandwidth](../estimating-qps-storage-and-bandwidth/).

> [!warn]
> Do not chase precision. If your estimate says 23,148 per second, say "about 23 thousand". Being off by 20% changes nothing. Being off by 100x (confusing megabytes with gigabytes, or per-day with per-second) changes everything. Check units on every line.

## Step 3: Define the API and the data model

### Why do we need this?

Before you can draw boxes, you need to know two things: what outsiders may ask of the system, and what the system must remember. Choosing a database before you know how the data will be read is like buying furniture before measuring the room.

### What is it?

**In plain words:** write down the list of actions (the API) and the list of things stored (the data model).

**Precisely:** the **API** (application programming interface) is the set of operations clients can call, with their inputs and outputs. The **data model** is the set of **entities** (kinds of thing, such as User or Message), their fields, and their relationships. The key idea is that a schema is a prediction about queries, so you must write down **access patterns**: how the data will be looked up.

**Analogy:** a library. The API is what the front desk offers ("borrow a book", "return a book"). The data model is how the shelves and catalogue are organised. If most readers search by author, you shelve by author.

### How does it work?

**The API.** List each operation with its parameters and result. For a URL shortener:

```
createLink(longUrl, customAlias?, expiresAt?) -> shortUrl
resolve(shortKey) -> longUrl  (an HTTP redirect)
getStats(shortKey) -> { clicks, byDay[] }
```

Thinking in operations forces useful questions:

1. Is `createLink` safe to retry if the response is lost? If not, it needs an **idempotency key**: a client-chosen token that makes repeats harmless.
2. Does a list endpoint need **pagination** (returning results in pages)?
3. Which operations are the hot path (`resolve`) and which are rare (`getStats`)?

You do not need perfect REST. You need to know which calls exist and how often each is made. See [REST APIs](../rest-apis/) and [API design](../api-design-pagination-versioning-and-idempotency-keys/).

**The data model.** For the messaging product:

- `User(id, name, ...)`
- `Conversation(id, members[])`
- `Message(conversationId, messageId, senderId, text, sentAt)`

Then write the top access patterns. The dominant one is "fetch the most recent messages of one conversation". That tells us to key and cluster messages by `conversationId`, ordered by time, so one conversation's history lives together and is read with one lookup. "Find all messages by user X across all conversations" is a different, secondary pattern that would need its own index. Once access patterns are written, choosing a database ([how to choose a database](../how-to-choose-a-database/)) gets much easier.

What goes wrong: designing the schema from real-world nouns alone ("a user has posts") and discovering later that your hottest query needs a **join** (combining rows from two tables) across tables that are now split over many machines. Write the top three queries before the schema.

## Step 4: Sketch the high-level design

### Why do we need this?

You need a first complete picture that works end to end, before polishing any part. A beautifully designed cache is useless if nothing connects it to the rest.

### What is it?

**In plain words:** draw the boxes and arrows for the simplest system that could work.

**Precisely:** a **high-level design** is a first end-to-end diagram that satisfies the functional requirements at the scale you estimated. Start with the simplest thing and add components only when a number or requirement demands one.

**Analogy:** a floor plan. Rooms and doors, not wiring diagrams.

### How does it work?

How to read this diagram: read left to right; each box is a component and the numbers are the order of a request.

```diagram
caption: Fig 2 — a first sketch for a link shortener. Every box has a job traced to a use case.
tier: Clients|browsers, apps|client
step: 1 create / resolve
tier: Load balancer|spreads and health checks|traffic
step: 2 route
tier: App servers|stateless API|compute
step: 3 hot lookups
tier: Cache|key to long URL|cache
step: 4 miss / write
tier: Key-value store|replicated records|storage
```

1. A client sends a create or resolve request.
2. The load balancer routes it to a healthy app server.
3. The app server looks in the cache for popular keys.
4. On a miss, or for a write, it goes to the replicated key-value store.

A good habit: **walk each use case across the diagram aloud.** "A user clicks a short link. The request reaches the load balancer, then an app server, which looks in the cache. On a hit we return a redirect immediately. On a miss we read the store, fill the cache, and redirect." If you cannot narrate a use case through the picture, the picture is incomplete.

Separate the **read path** from the **write path** when they differ. Reads are usually the volume problem; writes are usually the correctness problem. Drawing them separately shows where caching helps and where it is dangerous.

Choose building blocks by category first (a cache, a queue, an object store) and brand later. Each block gets its own module later: [load balancers](../introduction-to-load-balancers/), [caches](../caching-101/), queues, key-value stores and more.

## Step 5: Deep-dive on the hard parts

### Why do we need this?

No design has equally hard parts. A sketch with ten boxes cannot be examined in full depth. Most of the risk sits in one or two places, and finding them is the point.

### What is it?

**In plain words:** pick the trickiest piece and think it through properly.

**Precisely:** a **deep dive** takes one sub-problem, lists candidate solutions, evaluates them against the numbers, and chooses one while stating what it costs. For the shortener, the hard part is *generating unique short keys without collisions across many servers*. For chat, it is delivering messages in order to users who are offline. For payments, it is never charging twice. Steps 1 to 4 usually reveal which part is hard.

**Analogy:** a doctor does a routine check of everything, then runs further tests only on the organ that looks wrong.

### How does it work?

1. State the sub-problem precisely ("generate unique 7-character keys across N servers without a central bottleneck").
2. List two or three candidate solutions.
3. Evaluate them against the numbers and requirements, with a comparison.
4. Choose one and state what it costs.

A comparison for key generation, to show the form:

| Approach | How | Strength | Weakness |
|---|---|---|---|
| Hash the URL | Take a prefix of a hash of the long URL | Stateless, same URL maps to same key | Collisions need handling; hash prefixes are guessable by brute force |
| Random key + check | Generate a random key, insert if absent | Simple, unpredictable | Retry on collision; collision rate rises as the space fills |
| Counter + encode | Global counter written in base 62 | No collisions, short | A central counter is a bottleneck; sequential keys are guessable |
| Pre-allocated ranges | Each server leases a block of counter values | No per-request coordination, no collisions | Needs a range allocator; gaps if servers crash |

(A **hash** is a function that scrambles input into a fixed-size fingerprint. **Base 62** means writing numbers using 62 symbols: digits, lowercase and uppercase letters.)

**Recomputing with numbers.** How many keys fit in 7 characters of base 62?

1. Each position has 62 choices.
2. Seven positions: `62 × 62 × 62 × 62 × 62 × 62 × 62 = 62^7 ≈ 3.5 trillion`.
3. We need 6 billion keys over five years.
4. `3,500,000,000,000 / 6,000,000,000 ≈ 580`. The space is about 580 times larger than needed.
5. So if we pick random keys, only about 1 in 580 slots is ever used. Collisions will be rare.

Numbers, again, justify the choice. A deep dive is where depth of knowledge shows.

## Step 6: Hunt for bottlenecks and failures

### Why do we need this?

Your first sketch shows the happy path. Production is the unhappy path. Better to attack your own design on paper than to have users attack it at 3 a.m. Many outages come from a component that looked harmless in the diagram.

### What is it?

**In plain words:** go box by box and ask "what runs out first?" and "what if this breaks?".

**Precisely:** a **bottleneck** is the component that limits the whole system's capacity. A **single point of failure** is a component whose failure stops everything. Check every component and arrow against two sets of questions.

**Analogy:** a home inspector walking through a house, testing every tap and switch, not just admiring the rooms.

### How does it work?

**Scale questions**
- What is the first resource to run out as load rises 10x: CPU, memory, disk, network, connections, a lock?
- Is any component handling a disproportionate share (a **hot spot**)? A single celebrity key, shard or counter?
- Which component cannot be scaled by simply adding machines?

**Failure questions**
- If this box dies, what happens? Is it a single point of failure?
- If this call is slow rather than dead, what happens upstream?
- If this message is delivered twice, or never, is the outcome still acceptable?
- If a whole data centre disappears, what survives?

How to read this diagram: read left to right; each box shows what happens when that component fails.

```diagram
caption: Fig 3 — failure walk. For each box, ask what happens if it dies, slows down, or repeats.
tier: Load balancer|dies: second LB takes over|traffic
step: next
tier: App servers|die: others absorb load|compute
step: next
tier: Cache|dies: DB takes full load, may overload|cache
step: next
tier: Database|dies: replica promoted, brief write pause|storage
```

1. If the load balancer dies, a standby one takes over.
2. If an app server dies, the others absorb its load.
3. If the cache dies, the database takes the full load (the dangerous one, below).
4. If the database dies, a replica is promoted and writes pause briefly.

The cache row is the lesson. A cache looks purely beneficial, but check the arithmetic:

1. With a 95% **hit rate** (95 of 100 requests answered from the cache), the database sees the other 5%, so 5 out of 100 requests.
2. If the cache fails, all 100 out of 100 requests hit the database.
3. `100 / 5 = 20`, so database load jumps twenty times, on a database sized for the 5%.
4. The database overloads, and a harmless-looking component has caused a cascading failure.

Fixes belong to this step: replicated caches, rate-limiting the fallback, **request coalescing** (merging identical simultaneous requests into one), and gradual cache warm-up.

Typical remedies you will apply here: replication and failover for state, redundancy for stateless tiers, timeouts and retries with backoff for calls, queues to absorb bursts, rate limiting and load shedding to protect against overload, sharding to scale storage, and monitoring so you know when something goes wrong.

## Step 7: Evaluate and state the trade-offs

### Why do we need this?

A design nobody checked against the original requirements is a guess. And a design presented without its weaknesses is not trusted. Stating costs openly is what separates a justified design from a list of components.

### What is it?

**In plain words:** go back to the requirements, tick them off with evidence, then say honestly what the design costs.

**Precisely:** evaluation compares the design to each requirement from step 1 and names the **trade-offs** (what you gave up) and what would make you change course.

**Analogy:** a final inspection before handing over the keys, with a list of known snags.

### How does it work?

1. Return to the step 1 requirements and tick each with evidence:
   - "Redirect p99 under 100 ms": a cache hit is one in-memory lookup plus network, comfortably under the target; a miss adds a database read, still within budget.
   - "Never lose a created link": records are written to a replicated store before we return success.
   - "99.99% availability for redirects": no single points of failure on the read path; the analytics path is decoupled, so its failure does not affect redirects.
2. State the weaknesses unprompted: "The cost is that analytics counts are eventually consistent and may lag by seconds. A regional outage of our primary region would lose up to a few seconds of writes unless we use synchronous cross-region replication, which would raise write latency. I would start without it and add it if the business needs it."
3. Close by naming what you would do next with more time (multi-region, abuse detection, observability).

> [!note]
> Step 7 is where good designers separate themselves. Anyone can list components. The valuable skill is saying "I chose A over B because of constraint C, it costs us D, and if requirement E changed I would switch to B."

## Putting it together: a compressed run

### Why do we need this?

Seeing all seven steps on one small problem shows how they connect.

### What is it?

**In plain words:** a quick walk through "design a service that returns the top 10 trending hashtags".

### How does it work?

1. **Clarify**: trending over the last hour, globally, updated every minute. 100 million tweets a day. Approximate answers are fine.
2. **Estimate**: `100,000,000 / 86,400 ≈ 1,150` tweets per second on average, maybe 3,500 at peak. If 10% carry a hashtag, that is a few hundred hashtag events per second. That is small.
3. **API and data**: `getTrending() -> [tag, score]`; internal event `(tag, timestamp)`. We need counts per tag per time bucket.
4. **Sketch**: a stream of events into a queue; a stream processor aggregates counts per tag per minute; a store keeps recent buckets; an API reads the top 10 from a precomputed result.
5. **Deep dive**: exact counting of all tags is wasteful. A **count-min sketch** (a small table that estimates counts using little memory) plus a small list of leaders gives approximate top-k. Bucket by minute and slide the window.
6. **Bottlenecks**: one celebrity hashtag causes a hot key; split its counter across shards and merge. If the processor lags, trending is stale: acceptable, but alert on lag.
7. **Evaluate**: approximate and one to two minutes stale, which the requirements allow, and cheap. If exact counts were required, cost and complexity would jump.

Even this sketch shows the pattern: numbers first, then components, then failure, then honesty about the trade-off.

## Adapting the framework

### Why do we need this?

A method that cannot bend breaks the first time the situation changes. The seven steps are a spine, not a straitjacket.

### What is it?

**In plain words:** keep the order, but change how much time or weight each step gets.

### How does it work?

- **A 45-minute interview.** Roughly: 5 to 8 minutes on clarification and estimation, 5 on API and data, 10 on the sketch, 15 on deep dive and bottlenecks, 3 to 5 on evaluation. Treat the sketch as the checkpoint to confirm direction.
- **A real project.** Run the loop repeatedly and write the result as a design document, with a section for alternatives considered and risks.
- **An existing system.** Step 1 includes the current architecture and its pain points. Step 6 is driven by real metrics rather than guesses.
- **Different problem types.** A data pipeline leans on step 3 (data model) and step 6 (failure and reprocessing). A latency-critical read service leans on estimation and caching. An AI feature adds a step for cost per request and quality evaluation.
- **Iterate.** When step 6 shows that a cache failure overloads the database, go back to step 4 and add replication or rate limiting. The framework flows forward, but good designs are found by looping back.

### Going deeper: failure modes of the method itself

Using a framework badly is its own way to fail.

- **Reciting instead of reasoning.** Walking through the seven headings with generic answers ("we will use a cache for speed") proves nothing. Tie every item to a number or a requirement.
- **Spending all the time on estimation or clarification.** Cap each step. You need time for the deep dive, where depth shows.
- **Never committing.** Listing five databases and picking none. Choose, justify, and note what would change your mind.
- **Skipping the unhappy path.** Declaring the design complete after step 4. Step 6 is not optional.
- **Over-engineering to look impressive.** Adding queues, shards and microservices the numbers do not require. A design that handles 10x growth simply beats one that handles 1000x in a tangle.
- **Ignoring the listener.** Check in: "Does this direction make sense before I go deeper?" A design is a conversation.

> [!example]
> **Apply it to "design a paste bin".** Clarify: users paste text, get a link, others read it; pastes may expire; assume 5 million new pastes a day and 100 reads per paste.
>
> Estimate: writes `5,000,000 / 86,400 ≈ 58` per second; reads `58 × 100 ≈ 5,800` per second; storage per day `5,000,000 × 10 KB = 50,000,000 KB = 50 GB`; per year `50 GB × 365 ≈ 18 TB`.
>
> API: `createPaste(text, expiry) -> id`, `getPaste(id)`. Sketch: app servers, a cache for hot pastes, an object store for text bodies, a small database for metadata and expiry. Deep dive: unique ids and expiry cleanup. Bottlenecks: a viral paste (hot key) is served from cache and a CDN. Evaluate: reads are cheap and cacheable; the object store gives durability; the trade-off is that deletion of expired data is lazy. Seven steps, one coherent design, every box justified.

> [!tip]
> **Interview angle.** Narrate the step you are on ("I'm going to do a quick estimate now") so the interviewer can follow and steer. When you finish the sketch, volunteer: "The risky parts are X and Y; shall I go deeper on one?" Interviewers reward candidates who find the hard part themselves. Leave two minutes at the end for trade-offs and next steps; many candidates run out of time right before the part that earns the most credit.

## Recap in plain words

- A method turns a huge vague problem into a series of small questions you can answer.
- The seven steps: clarify, estimate, define API and data, sketch, deep-dive, hunt bottlenecks, evaluate.
- Clarify first. A design for 1,000 users and one for a billion are different designs.
- Estimate with round numbers: requests per day divided by seconds per day gives requests per second; multiply by about 3 for peak.
- Write down the access patterns before the data layout. The questions you will ask decide how data is stored.
- Sketch the simplest thing that works, and walk each use case across it out loud.
- Go deep only where it is genuinely hard, and compare two or three options with numbers.
- Attack your own design: what runs out first, and what happens when each box breaks or slows?
- End by checking the requirements and naming the costs. Loop back whenever a step shows a flaw.

## Key takeaways

- A repeatable sequence turns an open-ended prompt into small, answerable questions and makes your reasoning visible.
- The seven steps: clarify, estimate, define API and data model, sketch the high-level design, deep-dive the hard parts, hunt bottlenecks and failures, evaluate trade-offs.
- Numbers come before technology. Every component should be traceable to a requirement or an estimate.
- Write down the access patterns before the schema; the queries decide the data layout.
- Ask two questions of every box: what is the first resource to run out, and what happens when it fails or slows down?
- Finish by checking the requirements and stating the costs of your choices and what would make you change them.
- Loop back freely. The framework flows forward, but designs improve by returning to earlier steps.

## Check yourself

1. Pick an app you use and run steps 1 and 2 on it only. What scale number surprised you, or would surprise a friend?
2. In your own words, why does the cache failure example show that adding a component can make a design more fragile?
3. Which of the seven steps do you think you would be most tempted to skip, and what could go wrong if you did?

## Further reading

- *Designing Data-Intensive Applications* by Martin Kleppmann, for the reasoning behind the building blocks each step chooses from.
- *Site Reliability Engineering* by Beyer, Jones, Petoff and Murphy, on thinking through failure and risk.
- *The Pragmatic Programmer* by Andrew Hunt and David Thomas, on tracer bullets and making decisions reversible.
- *Software Architecture in Practice* by Bass, Clements and Kazman, on driving architecture from quality attributes.
