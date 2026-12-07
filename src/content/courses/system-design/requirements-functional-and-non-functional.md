---
title: "Requirements: Functional and Non-Functional"
summary: How to turn a vague product idea into testable functional and non-functional requirements, with numbers, before drawing a single box.
readTime: 22
level: Beginner friendly
tags: [requirements, non-functional, slo, scope]
---

> [!tldr]
> - **Functional requirements** say what the system does (post a photo, send a message). **Non-functional requirements** say how well it must do it (how fast, how available, how consistent, how secure, how cheap).
> - The architecture is driven far more by the non-functional requirements than by the features. Two products with identical features can need completely different designs.
> - A requirement is only useful if it is specific and measurable: "fast" is a wish; "p99 read latency under 200 ms at 10,000 requests per second" is a requirement.

## What you'll learn

- The difference between what a system does (functional) and how well it does it (non-functional), with everyday examples.
- How to turn a wish like "it should be fast" into a number you can test.
- Where requirements come from, and the questions to ask when nobody tells you.
- How to work through a complete example (a URL shortener) from requirements to design hints.
- How to spot conflicts between requirements and decide what matters most.

**Before you start:** read [Introduction to Modern System Design](../introduction-to-modern-system-design/) first. It explains load, failure and copies of data, which show up here as requirements.

## Why requirements come first

### Why do we need this?

Suppose a friend says, "Design a chat app." You could start drawing servers right away, but you would be guessing. Think about what you do not know:

- Is it for ten people in an office, or a billion people worldwide?
- Must messages arrive in order?
- Is it acceptable to lose one message a year?
- Should it work on a bad mobile connection?
- Can the company read the messages, or only sender and receiver?

Each answer changes the architecture. A chat app for an office can be one server and one database. A chat app for a billion people needs split-up storage, a way to hold hundreds of millions of open connections, servers in many regions, and a path for delivering messages to phones that are switched off. The feature list ("send and receive messages") is identical. What differs is everything the feature list does not say.

Without requirements you either build something far too big (waste) or far too small (it collapses on launch day). Either way you built the right answer to the wrong question.

### What is it?

**In plain words:** requirements are the list of things the finished system must do, and how well it must do them. They are the question; the design is the answer.

**Precisely:** a **requirement** is a statement about the system that can be checked as met or not met. Collecting them is the first step of design, not paperwork before the "real" work.

**Analogy:** when you order a house from an architect, "a house" is not enough. You say how many bedrooms (features), and also that it must stay warm in winter, fit a budget, and survive floods (qualities). The qualities cost more and change the structure far more than the bedroom count.

### How does it work?

The central idea of this lesson: **features tell you what to build; non-functional requirements tell you how to build it.** You collect both, write both down with numbers, and only then draw boxes. The rest of the lesson shows how.

## Two kinds of requirement

### Why do we need this?

If you mix features and qualities in one list, qualities get forgotten. Nobody forgets "upload a photo", but people forget "uploads must never be lost". Splitting the list makes you ask both questions.

### What is it?

**In plain words:** functional means "what it does". Non-functional means "how well it does it".

**Precisely:**

- A **functional requirement** describes a behaviour: an input produces an output. Phrase it with a verb.
- A **non-functional requirement** (NFR) describes a property of the behaviour, such as speed or safety. It is also called a **quality attribute**, or an "-ility" (availability, scalability, maintainability).

**Analogy:** for a taxi service, "takes me to the airport" is functional. "Arrives in 30 minutes, does not crash, charges under 40 dollars" is non-functional. A taxi that takes you to the airport in four hours has met the feature and failed the product.

### How does it work?

**Functional examples (verbs):**

- A user can upload a photo.
- A user can follow another user.
- The system sends a notification when someone replies.
- An admin can ban an account.

These are tested by use: either the feature exists and behaves as described, or it does not. They define the **API surface** (the list of operations the system offers) and the **data model** (the things it remembers: user, photo, follow).

**Non-functional families.** These are the ones that shape the architecture:

| Family | The question | Example, made measurable |
|---|---|---|
| **Performance** | How fast, and how much? | p99 latency under 300 ms; 20,000 requests per second at peak |
| **Scalability** | How does it grow? | Support 10x growth in a year by adding machines, not rewriting |
| **Availability** | How often is it usable? | 99.95% of requests succeed each month (see [availability](../availability/)) |
| **Reliability and durability** | Does it do the right thing and keep data? | No acknowledged write may be lost; annual loss probability below some bound |
| **Consistency** | What can readers see? | A user always sees their own latest post immediately |
| **Security and privacy** | Who may do and see what? | Data encrypted in transit and at rest; per-user access control |
| **Cost** | What may it cost? | Under a fixed monthly infrastructure budget |
| **Maintainability** | Can we change and run it? | A new engineer can deploy safely in the first week |
| **Compliance** | Which rules apply? | Data for EU users stays in the EU |

A few terms in that table, in plain words: **p99 latency** is the time that 99 out of 100 requests beat (more on this below). **Durability** means data you were told is saved really is saved. **Encrypted in transit and at rest** means scrambled while travelling over the network and while sitting on disk.

A word on the name. "Non-functional" is unfortunate. These properties are not optional extras. An app that returns correct answers after thirty seconds is, for most users, broken.

> [!note]
> Functional requirements are usually **binary** (it has the feature or it does not). Non-functional requirements are usually **a number and a condition**: a target value, under a stated load, measured a particular way. If you cannot attach a number, you have not finished the requirement.

## Making a requirement measurable

### Why do we need this?

"The site should be fast." Fast to whom? Compared to what? If two engineers disagree, there is nothing to settle it. An unmeasurable requirement cannot be missed or met, so it drives no decision and can never be tested.

### What is it?

**In plain words:** a measurable requirement says what you measure, what number counts as good, when it applies, and where you measure it.

**Precisely:** four parts you can reuse as a template:

1. **A metric**: what exactly is measured (a latency percentile, a success ratio).
2. **A target**: the number (400 ms, 99.95%).
3. **A condition**: the load or scope it applies under ("at 5,000 requests per second", "the read path").
4. **A measurement point**: where and how (at the server, at the client, over a 30-day window).

**Analogy:** a school rule that says "be on time" gets arguments. "Be in your seat by 8:30 a.m., by the school clock, on school days" does not.

### How does it work?

Take a vague wish and fill in the four parts.

| Vague | Measurable |
|---|---|
| "The site should be fast." | "The p99 time to render the home feed is under 400 ms, measured at the server, at 5,000 requests per second." |
| "It must be highly available." | "Monthly availability of the read path is at least 99.95%, counting any 5xx response as failure." |
| "It should scale." | "Capacity must grow roughly linearly with machine count up to 20x today's load without schema changes." |
| "Data must not be lost." | "A successful upload response means the object is stored on at least three machines in two zones." |
| "It must be secure." | "Passwords are stored as salted slow hashes; all traffic uses TLS 1.2 or higher; each request is authorised against the owner." |

(A **5xx response** is an error status code starting with 5, meaning the server failed. A **salted slow hash** is a one-way scramble of a password that is deliberately expensive to crack. **TLS** is the encryption used by HTTPS.)

This vocabulary leads to **SLIs, SLOs and SLAs**. An **SLI** (service-level indicator) is the metric. An **SLO** (objective) is the internal target. An **SLA** (agreement) is a contract with consequences if you miss it. They get full treatment in [SLIs, SLOs, SLAs and error budgets](../slis-slos-slas-and-error-budgets/).

### Going deeper: percentiles and why averages lie

You will see "p50" and "p99" constantly. First the intuition. Suppose you time 100 requests and line them up from fastest to slowest.

- **p50** (the median) is the time of the request in the middle. Half are faster.
- **p99** is the time of the 99th request in the line. Only the slowest 1% are slower.

Why not use the average? Try it. If 99 requests take 100 ms and one takes 10 seconds (10,000 ms):

1. Total time: `99 × 100 + 10,000 = 19,900 ms`.
2. Average: `19,900 / 100 = 199 ms`. That looks acceptable.
3. Yet one user in a hundred waited ten seconds.

It gets worse. A single page view often triggers dozens of backend calls. If each call has a 1% chance of landing in the slow tail, the chance that at least one of 50 calls is slow is far above 1%. So tail latency matters more than the average suggests. See [latency, throughput and percentiles](../latency-throughput-and-percentiles/).

How to read this diagram: it shows one product with three paths; the numbers show the order a click travels, and each path has its own quality target.

```diagram
caption: Fig 1 — different paths of one product carry different quality targets. Protect the critical path first.
tier: Visitor clicks link|waiting on the result|client
step: 1 redirect, p99 under 100 ms, four nines
tier: Redirect path|cache then store|cache
step: 2 async, off the hot path
tier: Click counter|eventually consistent|queue
step: 3 batch
tier: Analytics|three nines, minutes of lag|storage
```

1. The visitor clicks; the redirect path must answer in under 100 ms at p99 and be up 99.99% of the time ("four nines").
2. Counting the click happens off to the side, later, and may be a little behind.
3. Analytics are batched and may lag by minutes, with a looser availability target of 99.9% ("three nines").

## Where requirements come from

### Why do we need this?

In an interview, the interviewer answers your questions. In real life nobody hands you the list. Requirements hide in people's heads, in contracts and in the old system you must keep working with.

### What is it?

**In plain words:** five places to go and ask.

- **Product and users**: what is the product for, who uses it, how do they behave? This gives features and most scale numbers.
- **Business**: revenue model, growth plan, cost limits, launch date. A flash-sale site must survive a spike on one specific day; a back-office tool must not.
- **Legal and compliance**: where data may live, how long to keep it, audit logs, privacy law, payment-industry rules.
- **Operations**: who runs it, at what hour, with what skill? A system a three-person team cannot operate is the wrong system.
- **Existing systems**: what must it plug into (a legacy database, a partner API with a rate limit)?

### How does it work?

Go through the five in turn and write down what each says. Pay most attention to **tacit** requirements: the ones nobody states because they seem obvious ("of course it should not lose my order"). They are the dangerous ones. Ask the question out loud: "What would be embarrassing or costly if the system got it wrong?"

A common failure is taking requirements only from the product description. Features are easy to see. Qualities almost never appear in a product description.

## A question checklist you can reuse

### Why do we need this?

Under pressure, people forget half the questions. A checklist makes sure the most expensive ones get asked.

### What is it?

**In plain words:** a short list of questions to walk through on any new problem.

### How does it work?

**Scope**
- Who are the users, and how many? What are the two or three core use cases?
- What is explicitly *out of scope* for now? (Saying this protects your time.)

**Scale**
- How many users, and how many are active per day?
- What is the read-to-write ratio? Is traffic steady or spiky?
- How large is the data, and how fast does it grow?
- Where are the users geographically?

**Quality**
- What latency do users expect for the main operations?
- What happens if the system is down for a minute? An hour? (This sets the availability target.)
- What happens if data is lost or stale? (This sets durability and consistency needs.)
- Is there anything legally or financially sensitive?

**Constraints**
- Budget, deadline, team size, mandated technologies?

You will rarely get every answer. When you cannot, **state an assumption out loud** and move on: "I'll assume 50 million daily users and a 10-to-1 read-to-write ratio; tell me if that is far off." Explicit assumptions are a sign of maturity, not weakness.

## Worked example: a URL shortener

### Why do we need this?

Theory is easy to nod along to. Doing it once, on a small product, shows how a short conversation turns into design decisions.

### What is it?

**In plain words:** a URL shortener turns a long web address into a short one, and sends visitors from the short one to the long one. Think of the short links you see in text messages.

**Analogy:** a coat check. You hand over a big coat (long URL) and get a small ticket (short key). Later, show the ticket and you get the coat back.

### How does it work?

**Functional requirements** (the verbs):

1. Given a long URL, create a short URL. (Optionally accept a custom alias.)
2. Given a short URL, redirect the visitor to the original.
3. Short links may expire after a set time.
4. Owners can see how many times a link was clicked.

**Out of scope for now:** user accounts with billing, link editing, abuse review dashboards. Declaring this early keeps the design focused.

**Non-functional requirements.** Reason from the product's nature, one property at a time.

*Read/write skew.* People create links rarely and click them often. Assume 100 million new links a month and 100 clicks per created link.

1. Seconds in a month: `30 × 86,400 = 2,592,000`.
2. New links per second: `100,000,000 / 2,592,000 ≈ 39` on average.
3. Redirects are 100 times that: `39 × 100 ≈ 3,900` per second on average.
4. With a 3x peak factor: about `3,900 × 3 ≈ 12,000` per second at peak.

*Latency.* A redirect sits in the user's critical path (they clicked and are waiting), so it must be very fast: say p99 under 100 ms at the server. Link creation can be slower, say p99 under 500 ms.

*Availability.* If redirects fail, every page that embeds the link is broken, so the redirect path should be highly available: target 99.99%. Link creation is less critical: 99.9% is fine. Notice we split targets by operation. That is a design insight, not a nicety.

*Durability.* A short link that silently stops working is a serious failure. Once we return a short URL, that mapping must not be lost.

*Consistency.* After creating a link, the creator will test it immediately, so a new link must work within about a second. Click counts need not be exact to the second, so the counter can be **eventually consistent** (it catches up a little later).

*Storage.*

1. Each record (short key, long URL, metadata) is around 500 bytes.
2. Five years of links: `100,000,000 × 12 months × 5 years = 6 billion` records.
3. Total: `6,000,000,000 × 500 bytes = 3,000,000,000,000 bytes = 3 TB`.

That is modest. It fits on a few machines, so extreme splitting of data (sharding) is not required on day one.

*Security and abuse.* Short keys must be hard to guess if links are meant to be private-ish, and the service must resist being used to hide malicious destinations.

**What these requirements already imply, before drawing anything:**

- Redirects are read-heavy, latency-critical and tolerant of slightly stale data, which suggests caching the mapping aggressively.
- Creation must generate unique short keys without collision, a small design problem of its own.
- 3 TB is small, so a plain replicated key-value store is plenty. No exotic technology is needed.
- Split availability targets suggest the redirect path should be as independent as possible from the analytics path, so a broken counter never breaks a redirect.

How to read this diagram: it flows top to bottom; each row is shaped by the row above through the numbered step.

```diagram
caption: Fig 2 — requirements flow downward into architecture. Each constraint selects a design decision.
layout: col
tier: Functional|shorten, redirect, expire, count|client
step: 1 defines
tier: API and data model|create(url), get(key); key to URL record|compute
step: 2 shaped by
tier: Non-functional|12k reads/s, p99 100 ms, 99.99% redirect, no lost links|network
step: 3 selects
tier: Architecture|cache in front of replicated key-value store; counters off the hot path|storage
```

1. The features define the API (create a link, get a link) and the data (a key mapped to a URL).
2. The quality targets (12,000 reads per second, p99 100 ms, 99.99%, no lost links) shape those further.
3. Together they select the architecture: a cache in front of a replicated key-value store, with counters off the hot path.

## How the two kinds interact

### Why do we need this?

It is tempting to treat the two lists as independent. They are not, and ignoring that leads to features that cannot be built as specified.

### What is it?

**In plain words:** qualities can change what a feature means, and one product has different quality needs in different places.

### How does it work?

**1. A quality can change what a feature means.** Take "the user sees their own post immediately". That is a feature sentence with a consistency requirement hidden inside it. Walk through the failure:

1. The user posts. The write goes to the main database (the **primary**).
2. The user refreshes the page. The read goes to a **replica** (a copy) that has not caught up yet.
3. The post is missing. The user thinks it was lost.

You must either route that user's reads to the primary for a moment (a "read your writes" guarantee) or accept the surprise. The feature cannot be specified without the quality.

**2. One product has many quality targets.** A payment product has "charge a card", which must be correct, **idempotent** (safe to retry without charging twice) and durable, even if it takes two seconds. It also has "show spending chart", where being a minute stale is fine. Treating the whole product with one level of rigour either wastes money or exposes risk. Good designs assign **different quality targets to different paths**.

## Trade-offs between non-functional requirements

### Why do we need this?

Requirements compete for the same limited resources: money, machines, time and engineer attention. If you ask for everything at maximum, you get a design that is impossible, or a bill nobody expected.

### What is it?

**In plain words:** pushing one quality up usually pushes another down. A **trade-off** is choosing which one wins.

**Analogy:** a car cannot be the fastest, the cheapest and the safest at once. Racing cars are fast and expensive; city cars are cheap and slow.

### How does it work?

| If you push... | ...you usually pay in |
|---|---|
| Lower latency | Cost (more caches, more regions), consistency (serving from nearby copies) |
| Stronger consistency | Latency and availability (coordination across replicas takes time and needs a **quorum**, a majority, to be reachable) |
| Higher availability | Cost and complexity (redundant everything, failover automation) |
| Higher durability | Write latency and cost (more copies, waiting for them) |
| Lower cost | Redundancy, headroom, and sometimes speed |
| Faster feature delivery | Maintainability, if shortcuts accumulate |

The tension between consistency and availability under network failure is formalised in the [CAP theorem](../the-cap-theorem/). You do not need the theorem yet. You need the habit: whenever you ask for one property, ask what it costs another.

How to read this diagram: it flows top to bottom, showing one wish causing a cost, which causes a downside.

```diagram
caption: Fig 3 — a requirement conflict made visible. Each pull toward one property is a push away from another.
layout: col
tier: Strong consistency|every reader sees the latest write|storage
step: 1 costs
tier: Coordination|replicas must agree before answering|network
step: 2 which raises
tier: Latency and fragility|slower answers; unavailable if a quorum is lost|down
```

1. Asking for "every reader sees the latest write" costs coordination: replicas must agree before answering.
2. Coordination takes time and needs enough replicas reachable, so answers get slower and can stop when a quorum is lost.

> [!warn]
> **Gold-plating** is the most common beginner error: demanding five nines, global strong consistency and sub-10 ms latency "because why not". Each is wildly expensive and they pull against each other. A requirement you do not need is not free; it is a cost you chose without noticing. Ask "what happens if we miss this by a bit?" If the answer is "nothing much", relax it and take the simplicity.

### Prioritising: must, should, could

Not every requirement matters equally. Tag each one:

- **Must**: the product fails without it.
- **Should**: important, but we can degrade.
- **Could**: nice to have, the first thing cut.

For the URL shortener:

- Must: redirects work and are fast; created links are never lost.
- Should: analytics are near real time; custom aliases.
- Could: link expiry; per-country click breakdown.

This also tells you **what to protect under stress**. When overloaded, shed the "could" and "should" work to keep the "must" alive. That is the seed of load shedding and graceful degradation, covered later.

## How requirements work goes wrong

### Why do we need this?

Knowing the common mistakes lets you catch them in your own work.

### What is it?

**In plain words:** seven recognisable traps.

- **Unmeasurable requirements.** "Responsive", "robust", "scalable". They cannot be tested.
- **Hidden assumptions.** You assumed read-heavy; the product is actually write-heavy (logging, telemetry). Everything downstream is wrong. Always state the read/write ratio.
- **Average-case thinking.** Planning for the average and being surprised by peaks, launches and viral events. Plan for peak.
- **Contradictions.** "Zero downtime" plus "deploy without a maintenance window" plus "strongly consistent across three continents with 20 ms latency" cannot all be true. Surface conflicts early and make the owner pick.
- **Ignoring growth.** A design that fits today's load exactly breaks next quarter. Ask for expected growth and design for a stated multiple (say 5 to 10x) without a rewrite, and no further.
- **Forgetting operations.** Who gets paged? How is a bad deploy rolled back? How do you debug a request across ten services? These are requirements.
- **Treating requirements as fixed.** They move. Leave room to change targets (add a cache, add a region) without a rewrite.

### How does it work?

Turn the list into a review routine: before you start designing, read your own requirement list and ask of each line, "Could a stranger test this?" and "What number is missing?" Fix gaps before drawing.

### Going deeper: how real systems reflect their requirements

In each of these, the requirement did not merely influence the design. It *was* the design.

- **A shopping cart versus a bank balance.** Amazon's published Dynamo design kept the cart writable even during failures, merging conflicting versions later, because losing the ability to add to a cart costs sales while a briefly odd cart is cheap to fix. A bank transfer cannot make that trade; double-spending costs real money, so banks accept slower, coordinated writes. Same domain (storing data), opposite requirements, opposite designs.
- **Search and recommendations versus payments.** A search result a few seconds stale is invisible. A payment authorised twice is a disaster. So search favours speed and freshness trade-offs; payments favour correctness and idempotency.
- **Video streaming.** Playback must start quickly and keep going, but a few pixels of lower quality are acceptable. So streaming services adapt quality to the network and push content to caches near viewers.
- **Cloud object storage.** Services in this class advertise extremely high durability by keeping redundant copies or erasure-coded fragments (data split into pieces with extra repair pieces) in multiple facilities. Their stated priority is not losing data, with latency secondary.

## Common misconceptions

- **"Non-functional means less important."** Often the opposite. Features are cheap to change. A system whose architecture cannot meet its latency or durability needs often must be rebuilt.
- **"Requirements are the product manager's job."** The designer must surface the quality requirements, because product people rarely state them. Asking "what happens if we lose a message?" is your job.
- **"More nines is always better."** Each extra nine costs disproportionately and has diminishing value if your users' own networks fail more often than that.
- **"We'll think about scale later."** Some choices (the data model, the choice of partition key, the consistency model) are very expensive to change later. Decide the *shape* early and defer only the *size*.
- **"A requirement must be exact."** Estimates within a factor of two or three are enough to choose an architecture. The right order of magnitude is the goal.

## A template to take away

When you start a design, write a short block like this, even if only on a whiteboard:

```
Users / scale:   <DAU, peak QPS, read:write ratio, data size, growth>
Core features:   <3-5 verbs>
Out of scope:    <what we are not doing>
Quality targets: latency <p99 for each critical op>
                 availability <per path>
                 durability / consistency <what may never be lost or stale>
                 security / compliance <constraints>
Constraints:     <budget, team, deadline, tech limits>
Assumptions:     <anything I guessed, stated aloud>
```

Fill it in, get the other person to nod, and every later decision has something to point back to.

> [!example]
> **Rewrite this.** A requirement reads: "The notification system should be reliable and fast." Turn it into something measurable. One version: "At least 99.9% of notifications are handed to the delivery provider within 5 seconds of the triggering event, measured over a rolling 30 days; no notification is silently dropped (a failed one is retried for up to an hour and then recorded as failed); the system sustains 2,000 notifications per second at peak." Now three engineers can disagree about it productively, test it, and design to it.

> [!tip]
> **Interview angle.** Spend the first five to eight minutes of a design interview on requirements and rough numbers; do not skip it, and do not spend twenty. Ask scale questions, name two or three core features, list what is out of scope, then state quality targets in numbers. Interviewers watch whether you identify *which* non-functional requirement dominates (for a chat app, low latency and ordering; for payments, correctness and durability; for a feed, availability and speed over perfect freshness). Naming the dominant one early and designing around it is one of the strongest signals you can send.

## Recap in plain words

- Functional requirements are what the system does. Non-functional requirements are how well it does it.
- The "how well" part (speed, safety, uptime, cost) shapes the architecture the most.
- A good requirement has a metric, a target, a condition and a place where it is measured.
- Averages hide slow requests, so we talk about percentiles such as p99.
- Requirements come from users, business, law, operations and existing systems. Ask for the ones nobody says out loud.
- Different parts of one product deserve different targets. Redirects need four nines; counting clicks does not.
- Qualities conflict, so rank them (must, should, could) and avoid gold-plating.
- When you do not know, state an assumption. A rough number within a factor of two or three is enough.

## Key takeaways

- Functional requirements say what the system does; non-functional requirements say how well, and they mostly determine the architecture.
- A usable requirement has a metric, a target, a condition and a measurement point. "Fast" becomes "p99 under 200 ms at 10,000 requests per second".
- Source requirements from users, business, legal, operations and existing systems, and drag out the tacit ones nobody states.
- Different operations in the same product deserve different quality targets.
- Non-functional properties conflict; prioritise as must, should and could, and avoid gold-plating.
- State assumptions aloud when you lack answers. Order-of-magnitude accuracy is enough.
- Requirements imply design: a few lines of careful analysis (read/write ratio, peak QPS, data size) can select the whole architecture.

## Check yourself

1. Pick an app you use. Write two functional and two non-functional requirements for it, with numbers. Which was harder to write, and why?
2. For a video-calling app, which one non-functional requirement would you protect above all others, and what would you let slip?
3. A teammate says "make it 99.999% available". What questions would you ask before agreeing, and what might it cost?

## Further reading

- *Designing Data-Intensive Applications* by Martin Kleppmann, chapter 1 on reliable, scalable and maintainable applications.
- *Site Reliability Engineering* by Beyer, Jones, Petoff and Murphy, chapters on service level objectives and embracing risk.
- *Software Architecture in Practice* by Bass, Clements and Kazman, on quality attributes and quality attribute scenarios.
- *The Site Reliability Workbook* by Beyer, Murphy, Rensin, Kawahara and Thorne, on implementing SLOs.
