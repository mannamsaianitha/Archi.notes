---
title: Introduction to Modern System Design
summary: What system design is, why it matters, and the mental model we'll use to build every system in this course.
readTime: 7
tags: [intro, fundamentals]
---

> [!tldr]
> - **System design** is choosing the parts of a system, how they connect, and what they trade away.
> - Every design answers the same questions: what must it do, how big will it get, and what can fail?
> - This course builds a toolbox of **building blocks**, then combines them to design real products.

## What is system design?

Writing a function that works is programming. Making a **hundred servers, three databases and a million users** keep working together is system design. It's about decisions made *before* the code: which components, how they communicate, where data lives, and what happens when something breaks.

> [!analogy]
> Building a house versus building a city. A house needs good bricks. A city needs roads, water, power and rules for what happens in a flood. System design is the city planning.

## The mental model

Almost every design walks through the same stages:

```diagram
caption: Fig 1 — the loop we'll repeat for every system
tier: Requirements|functional + non-functional|client
step: 1 size it
tier: Estimation|users, storage, traffic|cache
step: 2 pick blocks
tier: Building blocks|DNS, LB, cache, DB, queue|compute
step: 3 stress it
tier: Trade-offs|what fails, what's the cost|storage
```

1. **Clarify requirements.** What must it do (functional)? How well (availability, latency, scale — non-functional)?
2. **Estimate.** Back-of-the-envelope maths tells you whether you need one server or ten thousand.
3. **Choose building blocks.** Load balancers, caches, databases, queues — the reusable parts.
4. **Examine trade-offs.** Every choice costs something. Say what, and why it's acceptable.

## Why trade-offs are the whole game

There's rarely a "best" design — only one that fits the requirements. Strong consistency costs latency. Caching speeds reads but risks stale data. Replication improves availability but complicates writes.

| Choice | You gain | You pay |
|---|---|---|
| Add a cache | Faster reads, less DB load | Stale data, invalidation complexity |
| Add replicas | Availability, read scale | Replication lag, write coordination |
| Use a queue | Absorb spikes, decouple services | Latency, eventual results |

> [!tip]
> In an interview, don't jump to boxes. Spend the first minutes on requirements and numbers. Candidates who draw a database before knowing the read/write ratio usually draw the wrong one.

## How this course is organised

- **Foundations** — RPC, consistency and failure models, non-functional characteristics.
- **Estimation** — turn vague scale into numbers.
- **Building blocks** — DNS, load balancers, databases, caches, queues, rate limiters and more.
- **Design problems** — YouTube, Uber, WhatsApp and others, assembled from those blocks.

Start with the foundations, then follow the numbered modules in order — each one leans on the last.
