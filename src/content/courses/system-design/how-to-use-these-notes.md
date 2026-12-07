---
title: How to Use These Notes
summary: A map of the course, how each lesson is built, how to read the diagrams and callouts, and a study method that makes the material stick.
readTime: 16
level: Beginner friendly
tags: [course, study-plan, guide, diagrams]
---

> [!tldr]
> - The course moves from vocabulary and maths, through building blocks and data, to full case-study designs, and ends with outages and interview technique.
> - Every lesson follows the same shape: a concrete problem, a mechanism built from first principles, a worked example with numbers, trade-offs, failure modes, and takeaways.
> - Reading is the weakest way to learn this. Estimate, draw and explain aloud; revisit with spaced gaps; and always ask what each choice costs.

## What you'll learn

- What this course covers, who it is for, and the order of its parts.
- How every lesson is laid out, so you always know where to look.
- How to read the diagrams and the coloured callout boxes.
- Six study habits that make the material stick.
- Three ready-made study paths, and how to practise with the case studies.

**Before you start:** nothing, start here. After this page, continue with [Introduction to Modern System Design](../introduction-to-modern-system-design/).

## What this course is, and who it is for

### Why do we need this?

Many people try to learn system design by memorising famous architectures ("how to design a chat app"). It works until the question changes slightly. Then nothing helps, because they memorised an answer, not the reasoning that produced it. A course needs a clear promise about what it teaches and for whom, so you can tell whether it fits you.

### What is it?

**In plain words:** these notes teach you how to decide how many programs, machines and data stores a product needs, and how they should be arranged, so it keeps working as it grows and as things break.

**Precisely:** a complete course in **system design**: the craft of arranging cooperating programs, machines and data stores so a product stays healthy under growth and failure. It assumes you can program and have a rough idea of what a database, an HTTP request and a server are. It does not assume you have built a **distributed system** (one made of many machines talking over a network). Every term is defined the first time it appears.

**Analogy:** think of the difference between a recipe book and a cooking school. A recipe book gives dishes to copy. A cooking school teaches why heat, salt and timing work, so you can cook a dish you have never seen. These notes aim to be the school.

### How does it work?

It is written for three overlapping kinds of reader:

- **Engineers preparing for design interviews**, who want reasoning they can reproduce under pressure, not memorised diagrams.
- **Working developers** whose services are starting to creak, and who want to know why, and what the standard remedies cost.
- **Learners moving toward senior roles**, where the job shifts from writing code to choosing structure.

The course is deliberately opinionated about one thing: **depth over name-dropping**. Knowing a tool exists is cheap. Knowing why it works, when it breaks and what it trades away is the skill that transfers when the tool changes.

## The shape of the course

### Why do we need this?

Without a map you can read twenty lessons and still feel lost. Knowing what each part is for tells you what to read first, and what to skip.

### What is it?

**In plain words:** seven parts, each building on the one before. You do not have to read strictly in order, but the order is chosen so that nothing relies on an idea you have not yet met.

**Analogy:** building a house. First the foundation and tools (vocabulary and maths), then the walls and plumbing (data and building blocks), then the layout (architecture), then you walk through finished houses (case studies).

### How does it work?

| Part | What it covers | Why it comes here |
|---|---|---|
| **Foundations** | Thinking in systems, networking, scalability and performance, reliability and availability, consistency and time, back-of-the-envelope estimation | The vocabulary and maths everything else uses |
| **Data** | Database types, storage engines, replication, partitioning, transactions, consensus, distributed transactions | Data is the hard part: it is where correctness lives |
| **Building blocks** | DNS, load balancers, proxies and gateways, CDNs, caches, key-value stores, blob stores, queues, pub-sub, stream and batch processing, rate limiters, unique IDs, schedulers, counters, search, geospatial indexing, service discovery, monitoring | The reusable parts every design is assembled from |
| **Architecture** | Monoliths and services, domain boundaries, event-driven design, resilience patterns, security, deployment, multi-region, capacity planning | How the parts are organised and kept healthy |
| **AI systems** | Models as components, embeddings and retrieval, serving within latency and cost budgets | The newest set of building blocks and their failure modes |
| **Case studies** | Full designs of well-known products, each in the same sequence | Practice integrating everything |
| **Failure stories and interview craft** | Real outage patterns, how interviews are scored, structuring time, communicating trade-offs | Learning from what breaks, and presenting what you know |

If you are new to the subject, read Foundations straight through. If you are experienced, skim the foundation lessons for vocabulary, skip to the topic you need, and use the cross-links to fill gaps.

How to read this diagram: it flows left to right; each stage needs the stage before it.

```diagram
caption: Fig 1 — the path through the course. Each stage relies on the one before it.
tier: Foundations|vocabulary, maths|client
step: 1 then
tier: Data|storage, replication, transactions|storage
step: 2 then
tier: Building blocks|caches, queues, balancers|traffic
step: 3 then
tier: Architecture|services, resilience|compute
step: 4 then
tier: Case studies|full designs|queue
```

1. Foundations give you words and arithmetic.
2. Data teaches where information lives and how it stays correct.
3. Building blocks are the reusable parts.
4. Architecture shows how to arrange and keep them healthy.
5. Case studies put it all together on real products.

## How a lesson is built

### Why do we need this?

When every lesson has the same shape, you stop spending effort on finding things and spend it on understanding. You can also jump straight to the part you need.

### What is it?

**In plain words:** each lesson opens with a short summary, starts from a real problem, builds the idea step by step, shows numbers, then lists costs and failures.

### How does it work?

1. **A summary and three bullets at the top.** If you already know the topic, this tells you in ten seconds whether to read on.
2. **What you will learn, and what to read first.** A short list of goals and the lessons it builds on.
3. **A concrete problem.** The mechanism is introduced as the answer to something that actually hurts, so you see why it exists.
4. **Naive solutions and why they fail.** Understanding why the obvious approach breaks is what makes the real design memorable.
5. **The mechanism, step by step.** Precise definitions, then how it works, often with pseudocode (code-like steps written in plain language).
6. **A worked example with numbers.** Design is quantitative; the numbers show how to use the idea.
7. **Alternatives compared.** Tables of options and trade-offs, because the question is almost never "what is the best X" but "which X fits these constraints".
8. **Failure modes and misconceptions.** What goes wrong in practice, and the beliefs that cause people to go wrong.
9. **Real systems.** How named, public systems use the idea, restricted to what is well documented.
10. **Recap, takeaways, questions and reading.** A plain-words recap, a compact list of key points, a few questions to check yourself, and standard references.

Inside each major idea you will see three questions as sub-headings:

- **Why do we need this?** The problem, in a concrete situation.
- **What is it?** A plain-language definition first, then the precise one, then an analogy.
- **How does it work?** Numbered steps, a diagram and a small worked example.

Some parts are marked **Going deeper**. These are the advanced details. If you are new, you may skip them on a first read and return later.

## Callouts

### Why do we need this?

Long pages are hard to scan. Callouts mark the kind of information in a box so you can find, or skip, what you need.

### What is it?

**In plain words:** coloured boxes with a fixed meaning.

### How does it work?

Here is each kind, shown live.

> [!tldr]
> The summary at the top of a lesson. Three bullets that would let you explain the topic in a minute.

> [!analogy]
> A familiar, everyday comparison. Analogies build intuition and are always imperfect; the text will say where they stop working.

> [!example]
> A worked example or a small exercise, usually with arithmetic you can redo.

> [!note]
> A key idea worth underlining. If you only revise the notes, read these.

> [!warn]
> A pitfall: a mistake commonly made in designs or in interviews.

> [!tip]
> Usually an **interview angle**: how the concept shows up in a design discussion and what interviewers listen for.

## Reading the diagrams

### Why do we need this?

System design is mostly about how parts connect, and pictures show that faster than paragraphs. But a picture is only useful if you can read it. Because every diagram here follows the same rules, you can read a new one without a legend.

### What is it?

**In plain words:** boxes are parts of the system. Arrows (and numbered labels) show which part talks to which, and in what order. The box colour tells you the job of the part.

**Analogy:** a subway map. Stations are the boxes, lines show connections, and colours always mean the same line.

### How does it work?

- Boxes are **components**: each has a name, a short subtitle, and a colour that gives its role.
- **Left to right** (or top to bottom, in vertical layouts) is the direction of the request.
- Components in the same column are **peers** doing the same job, such as three identical web servers.
- Numbered labels between columns are **steps**, the order in which things happen.

The colours always mean the same thing:

| Colour | Role | Typical members |
|---|---|---|
| Slate | Client | Browsers, mobile apps, other services calling in |
| Blue | Network | CDNs, gateways, edges |
| Green | Traffic | Load balancers, proxies, routers |
| Violet | Compute | Application servers, workers |
| Orange | Cache | In-memory caches |
| Rose | Storage | Databases, object stores |
| Yellow | Queue | Message queues, logs, streams |
| Dashed grey | Down | A failed or unavailable component |

How to read this diagram: it flows left to right; the dashed box is a failed server.

```diagram
caption: Fig 2 — a typical diagram. Read left to right; numbers show the order of steps.
tier: Client|browser|client
step: 1 request
tier: Load balancer|spreads load|traffic
step: 2 route
tier: Server A|healthy|compute ; Server B|down|down
step: 3 query
tier: Cache|hot data|cache
step: 4 miss
tier: Database|source of truth|storage
```

1. The client sends a request.
2. The load balancer routes it to one of two servers.
3. The chosen server queries the cache.
4. On a miss, the request goes on to the database.

In Fig 2 the dashed box is a failed server, and the figure only makes sense if you ask, "what does the load balancer do about it?" That is exactly the question to ask of every diagram: not just *what is there*, but *what happens when each part fails or slows down*.

A good habit: before reading the text around a diagram, cover the caption and try to narrate the figure yourself. Then compare.

## How to read for retention

### Why do we need this?

Reading about system design produces the feeling of understanding without the ability to use it. The evidence from learning research is consistent: you retain what you retrieve and apply, not what you re-read. If you only read, you will nod along in the lesson and freeze in the interview.

### What is it?

**In plain words:** six small practices that turn reading into skill.

**Analogy:** reading about swimming does not make you a swimmer. You must get in the water.

### How does it work?

**1. Do the arithmetic yourself.** When a lesson says "10 million users at 30 views a day is about 3,500 requests per second", cover the answer and compute it. Estimation is a motor skill; it only grows with repetition. Keep a small card of round numbers: seconds per day (about 86,400), seconds per year (about 31.5 million), typical latency of a memory read, a disk seek and a cross-region round trip. The lessons [powers of two and latency numbers](../powers-of-two-and-latency-numbers/) and [estimating QPS, storage and bandwidth](../estimating-qps-storage-and-bandwidth/) build this card.

**2. Draw it from memory.** After each lesson, close the page and redraw its main diagram on paper. Where you stall is exactly what you did not understand. Then add a failure: kill one box and write what happens.

**3. Explain it aloud.** Teach the idea to an imaginary colleague in two minutes, without jargon you cannot define. If you say "eventual consistency" and cannot say what a reader sees and when, you have found a gap. This is also direct interview practice.

**4. Always ask for the cost.** For every mechanism, complete the sentence "this gives me ___, and it costs me ___". Caches give speed and cost freshness. Replication gives availability and costs consistency. Queues give burst tolerance and cost immediacy. If you cannot name the cost, you do not yet understand the mechanism, and in an interview that is the follow-up you will get.

**5. Space your reviews.** Return to a lesson after a day, then a week, then a month, spending a few minutes each time redoing its worked example and explaining its trade-offs. Short repeated reviews beat one long cram.

**6. Build something small.** Reading about a rate limiter is different from writing one with a token bucket and a clock and noticing the edge cases. You do not need production scale. A hundred lines that you wrote and broke teach more than an hour of reading. Pick one idea per module and implement a toy version.

How to read this diagram: it flows left to right; the attempt comes first, before the answer.

```diagram
caption: Fig 3 — the study loop for every lesson and case study. The attempt comes before the answer.
tier: Attempt|from a blank page|client
step: 1 compare
tier: Read|walkthrough or lesson|compute
step: 2 find the gap
tier: Redraw|from memory, kill a box|cache
step: 3 revisit later
tier: Review|after a day, a week, a month|queue
```

1. Attempt the problem from a blank page, then compare with the lesson.
2. Read the walkthrough, and find where yours differs.
3. Redraw from memory, and kill a box to see what breaks.
4. Review after a day, a week and a month.

## A suggested path

### Why do we need this?

"Read everything" is not a plan. Different goals need different routes, and most people have a deadline.

### What is it?

**In plain words:** three paths for three situations.

### How does it work?

**The four-week interview sprint** (about ten hours a week)
1. Week 1: Foundations, especially the framework, requirements, scalability, availability, consistency and estimation lessons.
2. Week 2: Databases, replication, partitioning, plus caches, load balancers and queues from the building blocks.
3. Week 3: The rest of the building blocks and a few architecture lessons (service boundaries, resilience patterns).
4. Week 4: Case studies. For each, attempt the design yourself first against a timer, then read the walkthrough and compare.

**The deep, from-scratch route** (several months)
Read in order, one or two lessons a day, implement a toy version of one idea per week, and treat the case studies as capstones rather than interview prep.

**The targeted fix**
You have a concrete problem ("our database is the bottleneck", "our deploys cause outages"). Use the outline to find the relevant module, read it plus the lessons it links to, and then read the failure-story lessons for how this goes wrong elsewhere.

> [!note]
> The case studies are the most valuable part, but only if you attempt them *before* reading the answer. Write your own requirements, estimates and sketch for ten minutes. The gap between your version and the walkthrough is where the learning is.

## Cross-links, prerequisites and "soon" lessons

### Why do we need this?

Lessons refer to one another. If you follow every link on a first read, you will never finish a page. If you follow none, you may hit an unfamiliar word.

### What is it?

**In plain words:** a link is an offer, not an instruction. Some lessons in the outline are marked "soon" until they are written.

### How does it work?

1. Lessons link to one another with phrases like "see [availability](../availability/)".
2. Follow a link when a term is truly unfamiliar. Otherwise keep reading and come back.
3. Every lesson lists its prerequisites near the top, under "Before you start".
4. For a "soon" lesson, the outline order is still the intended reading order, and what you need from the missing lesson is summarised where it is first used.

## Common ways learners get stuck

### Why do we need this?

Most learners hit the same walls. Naming them lets you notice and step around them.

### What is it?

**In plain words:** six traps, each with its fix.

### How does it work?

- **Collecting tools instead of ideas.** Memorising a list of products (Kafka, Redis, Cassandra) feels productive but fades. Learn the *category* and its trade-offs; the product is then a detail.
- **Skipping the numbers.** Many people read the prose and ignore the arithmetic, then cannot do estimation under pressure. Make yourself compute.
- **Treating designs as answers to memorise.** A memorised "design of a chat app" breaks the first time the interviewer changes a requirement. Learn the reasoning that generated it.
- **Jumping to scale.** Not every system needs sharding and consensus. A recurring theme here is that the simple design is often right, and complexity must be earned by a requirement.
- **Ignoring failure.** Beginners draw the happy path. This course keeps returning to what happens when a box dies, a network splits, or a message arrives twice, because that is where real systems live.
- **Believing a source uncritically, including this one.** Systems differ and details change. Where a lesson says "typically" or "often", it means there are exceptions. Check claims about specific products against current official documentation before relying on them for a real decision.

## How to practise with the case studies

### Why do we need this?

The case studies are where everything comes together, but reading a finished design teaches far less than producing your own first.

### What is it?

**In plain words:** a loop you repeat for each case study, attempt first, answer second.

### How does it work?

1. **Read only the prompt.** Write requirements and assumptions, then do rough estimates (10 minutes).
2. **Sketch** the high-level design and walk each use case through it aloud.
3. **Choose the hard part** and think about two or three solutions with their trade-offs.
4. **Attack your design**: list single points of failure and the first resource to run out.
5. **Now read the walkthrough** and mark where it differs. Ask why, not just what.
6. **Redo it a week later** from a blank page, faster.

Here is a quick self-check for any design, once you have a sketch:

```
For each box:   what job does it do, and which number or requirement justifies it?
For each arrow: sync or async? what if it is slow? what if it is retried?
For each store: what is the access pattern? how is it copied? how is it split?
Overall:        which requirement is dominant, and what did I sacrifice for it?
```

(**Sync** means the caller waits for the answer. **Async** means it does not wait and gets the answer later or never.)

> [!example]
> **A five-minute daily drill.** Pick a product you used today (a ride app, a streaming service, a messaging app). Spend five minutes: name two core features, guess the daily active users, compute rough peak requests per second for the main feature, and name the one component you would be most worried about failing. Do this every day for a month and system design becomes a way of seeing, not a subject you study.

> [!tip]
> **Interview angle.** Interviewers cannot tell how many pages you read; they can tell whether you reason out loud. Use these notes to build habits: state assumptions, do small calculations visibly, name the cost of each choice, and tour the failure cases before you are asked. The callouts marked as interview angles collect the points that tend to matter most for each topic. Practise saying them in your own words rather than quoting them.

### Going deeper: a note on honesty and currency

System design has few absolute truths. Hardware gets faster and cheaper, cloud services add features, and best practice shifts. The notes aim to teach principles that stay true (queueing, replication, partitioning, the cost of coordination) and to be careful with claims about specific products. Where numbers appear, they are typically round, illustrative figures meant to teach estimation, not benchmarks. If you are making a real purchasing or architecture decision, measure with your own workload. That advice is itself one of the most important lessons in the course.

## Recap in plain words

- The course climbs from foundations, through data, building blocks and architecture, to AI systems, case studies and failure stories.
- Every lesson has the same layout, and each big idea answers three questions: why, what, how.
- "Going deeper" sections are optional on a first read.
- Diagrams read left to right (or top to bottom), colours always mean the same role, and numbers show the order of steps.
- Callouts have fixed meanings: summary, analogy, example, key idea, pitfall, interview angle.
- To learn, do more than read: do the arithmetic, redraw from memory, explain aloud, name every cost, review later, and build small toys.
- Try each case study yourself before you read the answer.
- Prefer principles to product names, and simple designs to clever ones.

## Key takeaways

- The course climbs from foundations, through data and building blocks and architecture, to AI systems, case studies, failure stories and interview craft.
- Lessons share one structure: concrete problem, naive attempts, mechanism, worked example, alternatives, failure modes, real systems, takeaways.
- Diagrams use fixed colours for roles and read left to right (or top to bottom) with numbered steps; always ask what happens when a box fails.
- Callouts have fixed meanings: summary, analogy, example, key idea, pitfall, and interview angle.
- Learn actively: do the arithmetic, redraw from memory, explain aloud, name the cost of every choice, review at spaced intervals, and build small toys.
- Attempt each case study yourself before reading the walkthrough, and revisit it a week later.
- Prefer principles to product names, simplicity to cleverness, and numbers to opinions.

## Check yourself

1. Which of the three paths (sprint, deep route, targeted fix) matches your situation, and what is the first lesson you will read on it?
2. Pick the study habit you are least likely to do. What small change would make it easier to start this week?
3. Look at any architecture diagram you know. Can you name the role of each box from its colour and say what happens if one fails?

## Further reading

- *Designing Data-Intensive Applications* by Martin Kleppmann, the best single companion to this course.
- *Site Reliability Engineering* by Beyer, Jones, Petoff and Murphy, for the operational side of the same ideas.
- *Make It Stick: The Science of Successful Learning* by Peter Brown, Henry Roediger and Mark McDaniel, on retrieval practice and spaced review.
- *A Philosophy of Software Design* by John Ousterhout, on managing complexity.
