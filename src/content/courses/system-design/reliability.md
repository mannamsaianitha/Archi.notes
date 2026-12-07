---
title: Reliability
summary: Reliability is continuing to do the right thing when things go wrong. Learn faults versus failures, how reliability is quantified, and why correctness and durability are different from being up.
readTime: 22
level: Beginner friendly
tags: [reliability, faults, failures, durability, correctness, non-functional]
---

> [!tldr]
> - **Reliability** means the system keeps working *correctly* at the required performance, even when parts of it misbehave. It is about doing the right thing, not only about being up.
> - A **fault** is one component deviating from its spec; a **failure** is the whole system no longer serving users. Reliable design stops faults from becoming failures.
> - Faults come in three families: hardware (random, mostly independent), software (systematic, correlated) and human (the biggest source in practice).

## What you'll learn

- Why a system can be "up" and still be unreliable.
- The difference between a fault, an error and a failure, with simple examples.
- The three families of faults (hardware, software, human) and what defends against each.
- How to put numbers on reliability, and the common mistake people make with MTBF.
- What correctness and durability mean, and why replication is not a backup.

**Before you start:** read [availability](../availability/) first. This lesson keeps comparing the two, and it reuses the ideas of series, parallel, MTBF and MTTR.

## The idea in one story

Imagine two storage services.

Service A is up 99.99% of the time. But once in a while, when a disk misbehaves, it silently returns the wrong bytes for a file, and nobody finds out for months.

Service B is up only 99.9% of the time. But when it is up, every byte it returns is exactly what was stored, and nothing you wrote is ever lost.

Which one would you trust with your company's financial records? Almost everyone picks B. Yet by the [availability](../availability/) number, A is ten times better. What does B have that A lacks? That quality is **reliability**.

Availability asks "can I reach it?" Reliability asks "can I depend on it?" They overlap, but neither one guarantees the other.

## 1. What reliability means

### Why do we need this?

Availability counts moments when the service answers. It does not check whether the answer was right, whether your data survived, or whether your half-finished payment was lost.

Think of a bank ATM. If it is switched on and shows the menu, it is "available". But if it sometimes dispenses the wrong amount, or takes your card and gives no cash, nobody calls it dependable. We need a word for "does the right thing, again and again, even when parts of it break". That word is reliability.

### What is it?

In plain words: **a reliable system keeps doing the right thing, even when something goes wrong.**

The classic engineering definition: reliability is the probability that a system performs its required function, under stated conditions, for a stated period of time.

An analogy: a reliable car is not one that never has a flat tyre. It is one that gets you there safely, and has a spare tyre and a jack for when the flat tyre happens.

### How does it work?

The definition has three parts that you must pin down for any real system. Think of them as three questions to ask:

1. **What is the required function?** What counts as correct? Returning the right data, putting events in the right order, charging a card exactly once. Correctness is part of the specification.
2. **Under what conditions?** Load, environment, expected input. A system is not unreliable merely because you aimed ten times its design load at it, although a well-built one slows down gently instead of collapsing.
3. **For how long?** "Survives one hour" and "survives ten years" are very different promises.

A friendly working version for system design: **the system continues to work correctly, even when things go wrong.** The things that go wrong are called faults, which is our next topic.

## 2. Faults, errors and failures

### Why do we need this?

People use "bug", "error", "failure", "outage" and "crash" as if they meant the same thing. That causes real confusion in design discussions. If you cannot say *where* a problem started and *where* it became visible, you cannot decide where to put a defence.

Picture a small kitchen. A cook drops an egg (small problem). If the cook cleans it up at once, nobody notices. If nobody does, someone slips, the kitchen stops, and customers wait. The dropped egg and the stopped kitchen are very different things, and your safety rules should aim at the space between them.

### What is it?

In plain words: **a fault is a part going wrong. A failure is the user feeling it.** Between them there can be a wrong internal state, called an error.

The precise definitions:

- A **fault** is a *component* deviating from its specification: a disk returns an error, a process crashes, a network packet is lost, a function receives a null it did not expect.
- An **error** is a wrong internal state caused by a fault (for example, wrong bytes sitting in memory).
- A **failure** is the *system as a whole* not providing the required service to users.

An analogy: a fault is a leaky pipe, an error is water pooling under the floor, a failure is the ceiling falling on a customer.

### How does it work?

The chain runs in three steps. At each step there is a chance to stop it.

1. A **fault** happens in one component. Example: a disk sector goes bad.
2. The fault may cause an **error**: wrong bytes are read into memory.
3. If nothing contains the error, it surfaces as a **failure**: the user sees a corrupted file.

How to read this diagram: read left to right; each box is a stage, and reliability work is about placing barriers on the arrows between them.

```diagram
caption: Fig 1 - fault, error, failure. Reliability engineering is about putting barriers between each step.
tier: Fault|disk sector goes bad|down
step: 1 may cause
tier: Error|wrong bytes in memory|compute
step: 2 if uncontained
tier: Failure|user sees a corrupted file|storage
```

Here a barrier could be a checksum (a short fingerprint of the data). On read, the system compares the fingerprint, sees the mismatch, and fetches the data from another copy. The fault still happened. The failure did not.

The goal is *not* a system with zero faults. That is impossible: components break, bits flip, people make mistakes. The goal is a system in which faults do not turn into failures. The techniques for that are the subject of [fault tolerance](../fault-tolerance/). This lesson focuses on what can go wrong, how to count it, and what "correct" means.

> [!note]
> It can make sense to *increase* the fault rate on purpose. Deliberately killing processes in production, a practice called chaos engineering (popularised by Netflix's Chaos Monkey), exercises your fault-handling code so that real faults find it already tested. A recovery path that is never run is probably broken.

## 3. The three families of faults

### Why do we need this?

Different faults behave differently, and the right defence depends on the type. A defence that works wonderfully for one family can be useless for another. For example, keeping a second copy of a server helps when a disk dies, but does nothing if both copies run the same buggy code.

### What is it?

In plain words: **faults come from three places: machines wearing out, mistakes in code, and mistakes by people.**

### How does it work?

Here is each family, simplest first.

**Hardware faults.** Disks wear out, memory flips bits, power supplies die, network cards fail, data centres lose cooling. Hardware faults are mostly **random and independent**: one server's disk dying says little about another server's disk.

**Software faults.** A bug is in the program, and every copy of the program has the same bug. So software faults are **systematic**. This matters a lot for design:

- They are **correlated**. If one input crashes the program, it crashes every replica that receives that input. More copies do not help against a bug all copies share.
- They can sleep for a long time, then fire when something unusual happens: a leap second, a full disk, a rare input, a slow dependency.
- They can **cascade**. One service slows down; callers pile up waiting threads; then those callers fail; and so on down the line.

Examples: memory leaks that eventually exhaust a host, queues that grow without limit, retry loops that multiply load on a struggling service, a runaway process hogging the CPU, an assumption that all machines agree on the time.

**Human faults.** People write and run the systems. Studies of large internet services have repeatedly found that operator and configuration mistakes are among the leading causes of outages, outranking hardware failure. Typing a command into the wrong environment, pushing a bad config to every server, forgetting that a certificate expires: these are ordinary human errors.

The reliable approach is not "humans must stop making mistakes". It is to make mistakes hard to make and easy to survive:

- Tools that make the safe action the easy action (confirmation for destructive operations, dry runs, a preview of what will change).
- Staging environments where mistakes are cheap.
- Fast, tested rollback.
- Gradual rollouts, so a bad change hits 1% of traffic first.
- Automation for repetitive tasks, since manual repetition is where slips happen.
- A **blameless** culture of reviewing incidents (asking "how did our process allow this?" rather than "who did this?"), so each mistake becomes a systemic fix.

| Fault family | Typical examples | Correlated across replicas? | Main defence |
|---|---|---|---|
| Hardware | Disk death, bit flips, power loss | Mostly independent (except shared power, rack, batch) | Redundancy, replication, checksums |
| Software | Bugs, leaks, bad input, cascading overload | Highly correlated | Testing, isolation, limits, gradual rollout, diversity |
| Human | Wrong config, wrong environment, missed renewal | Correlated by whoever ran the change | Automation, review, safe tooling, rollback, blameless learning |

### Going deeper

**Hardware faults at scale.** Vendors summarise failure with numbers such as MTTF (mean time to failure) of a disk. Do a sanity check with a figure of one million hours:

```
Annual failure rate ~ hours per year / MTTF = 8,766 / 1,000,000 = 0.88%
```

That looks tiny for one disk. Now scale up. A cluster with 10,000 disks expects about 88 failures a year (10,000 x 0.0088 = 88), roughly one every four days. In a large fleet, **hardware failure is a daily routine, not an emergency**. This is the central mental shift of reliable design: at scale, "rare" events happen all the time, so the system must treat them as normal.

**The bathtub curve.** Hardware failure rates are not constant over a part's life. Many components fail more often early on (manufacturing defects, "infant mortality"), then settle into a long steady period, then fail more as they wear out. That is why new batches are often "burned in" before production and old ones are retired on a schedule.

**How hardware faults used to be handled.** People added hardware redundancy: RAID for disks, dual power supplies, hot-swappable parts. Modern large systems instead tolerate the loss of whole machines in software, by copying data and work across many cheap machines.

**A real-world example of a human and deployment fault.** In August 2012 the trading firm Knight Capital lost roughly 440 million dollars in under an hour after a deployment left old code active on one of its servers. A partial, inconsistent deployment is a reliability fault, not just an annoyance.

## 4. Putting numbers on reliability

### Why do we need this?

"Pretty reliable" cannot be compared, budgeted or promised. We need a number, even a rough one, so we can answer: how likely is a part to survive a year? How many failures should we expect each week across the whole fleet?

### What is it?

In plain words: **reliability over a period is the chance that something keeps working for that whole period.**

The precise model, for hardware-like random failures: if failures occur at a constant rate `lambda` (failures per hour) and have no memory of the past, the chance of surviving `t` hours is:

```
R(t) = e^(-lambda x t)        with MTBF = 1 / lambda
```

Here `e` is the mathematical constant about 2.718. You do not need to compute it by hand. Use a calculator.

An analogy: think of a radioactive atom or a lottery that keeps being drawn. Each hour there is a small, fixed chance of "failure". The longer you wait, the more likely it has already happened. It never "remembers" being old.

### How does it work?

The intuition: the failure rate `lambda` is "how many failures per hour". Multiply by time `t` and you get "expected failures so far". The exponential turns that into a survival probability that falls smoothly from 100% toward 0%.

Worked example. A component has an MTBF of 10,000 hours. So `lambda = 1 / 10,000 = 0.0001` per hour.

1. Survive 1,000 hours (about 42 days). `lambda x t = 0.0001 x 1,000 = 0.1`. `R = e^(-0.1) = 0.905`, so 90.5%.
2. Survive 8,766 hours (one year). `lambda x t = 0.0001 x 8,766 = 0.877`. `R = e^(-0.877) = 0.416`, so 41.6%.

So a part with an MTBF of 10,000 hours has *less than a 42% chance of lasting a year without a failure*. That surprises people. They read MTBF as "it will last 10,000 hours". It is an average rate, not a promised lifetime. After one full MTBF has passed, about 63% of units will already have failed (`1 - e^-1`).

**Combining parts.** The series and parallel arithmetic from the availability lesson works over a period too:

- **Series** (all parts needed): `R = R1 x R2 x ... x Rn`. More parts that must all work means lower reliability.
- **Parallel** (any one is enough): `R = 1 - (1-R1) x (1-R2) x ...`

Worked example with our 10,000-hour part and a one-year goal. One part: `R = 0.416`, so the chance it has failed is 1 - 0.416 = 0.584. With two in parallel, both must fail: 0.584 x 0.584 = 0.341. So `R = 1 - 0.341 = 0.659`. With three: `0.584^3 = 0.199`, so `R = 0.80`.

Notice what is left over: even with three copies there is still a 20% chance that *all three* have failed within the year. Over a long enough period, any fixed set of copies eventually loses everyone, **unless failed members are repaired or replaced**. A replica group that notices failures and rebuilds replacements stays reliable essentially forever. That is why repair time (MTTR) matters so much and why replicated storage rebuilds lost copies automatically.

### Going deeper

**Failure rate for a whole fleet.** For a fleet you care about the *expected number of failures per unit time*, which for `N` identical parts is `N x lambda`. A thousand servers with an MTBF of 10,000 hours each is `1,000 / 10,000 = 0.1` failures per hour, or one failure every 10 hours. If recovering from each one needs manual work, you will drown. If recovery is automatic, the same rate is background noise. Reliability at scale is about **how automatically you absorb routine failure**.

**Limits of the model.** The constant-rate model is a convenient simplification. Real parts follow the bathtub curve, and software faults are not random at all. Use the formula for rough estimates and intuition, never as a promise.

## 5. Reliability versus availability

### Why do we need this?

Since the two words are so often confused, you need a quick way to tell which one a requirement is asking for. Mixing them up leads to designs that are reachable but untrustworthy, or trustworthy but often unreachable.

### What is it?

In plain words: **availability is "can I get in?" and reliability is "can I trust what happens once I am in?"**

An analogy: a shop that is open at all hours (available) but sometimes gives the wrong change (unreliable), versus a shop with perfect change that closes at random times (reliable but not very available).

### How does it work?

How to read this diagram: read left to right; both systems get the same request, but only the last column shows who ends up with a trustworthy answer.

```diagram
caption: Fig 2 - two systems with the same availability but different reliability. B quietly returns wrong results while "up".
tier: Request|read my file|client
step: 1 served by
tier: System A|up, correct data|compute ; System B|up, but sometimes wrong data|down
step: 2 result
tier: User trusts it|reliable and available|traffic ; User is misled|available, not reliable|storage
```

Worked example. A service crashes for exactly one second every hour.

1. One second out of 3,600 is 1/3,600 = 0.028% unavailability.
2. Availability is about 99.97%, which sounds excellent.
3. But each crash can cancel transactions in progress, drop open connections and lose unsaved state. If a transaction takes two seconds, a crash can hit it. A user who is mid-payment during that second may be charged without receiving the order.

Availability is high. Reliability, from that user's point of view, is poor.

The reverse also exists: a system that is down a lot but flawless whenever it is up. Safety-critical batch jobs may prefer to stop rather than give wrong answers.

| | Availability | Reliability |
|---|---|---|
| Question | Is the service usable right now? | Does it keep doing the right thing over time? |
| Unit | Fraction of time or requests | Probability of failure-free operation over a period; rate of failures |
| Counts brief glitches? | Barely, if short | Yes, if work is lost or wrong |
| Includes correctness? | Only if you define "success" that way | Yes, centrally |
| Related measures | Nines, MTTR | MTBF, failure rate, error rate, durability |

## 6. Correctness: the failures that look like success

### Why do we need this?

The worst failures are the ones nobody sees at the time. A page that loads fine but shows the wrong balance causes more damage than an error page, because people act on it. Reliability must therefore include "the answer is right".

### What is it?

In plain words: **correctness means the system does what it promised, exactly, even when things were bumpy.**

It can go wrong in four main ways:

- **Silent data corruption.** Bits flip in memory, on disk or on the wire, and nothing complains.
- **Lost writes.** The system said "saved", but the data was never made safe, so a power cut erased it.
- **Duplicates and partial effects.** A retried payment charges twice, or an order is created without its line items.
- **Wrong ordering.** You write, then read, but see old data; or updates are applied out of order.

### How does it work?

Here is the defence for each, with a small picture of the idea.

1. **Against corruption: checksums and scrubbing.** Store a short fingerprint (checksum) with each block of data. Check it on every read. Also run background **scrubbing** jobs that read everything, to find rot while a good copy still exists. A related principle, the **end-to-end argument**, says lower layers help but only the endpoints can guarantee correctness, so applications should check their own data.
2. **Against lost writes: know the difference between "acknowledged" and "durable".** If a database says "done" before the data is forced onto stable storage, a power cut loses it. Real systems write to a log on disk, or to several machines, *before* saying "done".
3. **Against duplicates: make operations safe to repeat.** If retrying "charge $10" could charge twice, attach a unique request ID so the second attempt is recognised and ignored. See [idempotency](../idempotency-and-the-exactly-once-myth/). Transactions make a group of steps happen all together or not at all.
4. **Against wrong ordering:** that is the territory of consistency, covered later in the course.

### Going deeper

The "acknowledged versus durable" gap is the heart of replication and logging design. A database can acknowledge after writing to local memory (fast, risky), after writing to local disk (safer), or after a majority of machines have written (safest, slower). Every choice trades speed for the risk of losing acknowledged data.

## 7. Durability: keeping stored data safe

### Why do we need this?

Imagine you upload your only copy of your wedding photos to a service. You do not mind if the site is down for an hour. You mind a lot if the photos are gone in a year. That is a different promise from availability, and it needs its own name.

### What is it?

In plain words: **durability is the promise that data you were told was saved will still be there, unchanged, later.**

The precise form: durability is the reliability of stored data, often stated as the yearly probability of *not* losing an object. Object stores such as Amazon S3 publicise very high durability (eleven nines per year for the standard class) alongside a much more modest availability figure. Data can be perfectly safe yet temporarily unreachable.

An analogy: a bank vault. Durability is whether the gold is still inside. Availability is whether the vault door is open right now.

### How does it work?

Durability is built from several layers, each handling a different threat:

1. **Replication:** keep several copies, ideally in different failure domains (separate racks, zones, regions). Three copies is a common choice.
2. **Checksums and scrubbing:** detect when a copy has rotted.
3. **Repair:** when a copy is lost, rebuild it quickly. The window when you are one failure away from data loss is where durability is decided, so shorter repair directly raises durability.
4. **Backups and versioning:** protection against logical mistakes such as accidental deletion, which replication happily copies everywhere.

> [!warn]
> Replication is not backup. If an operator or a bug deletes or corrupts data, replication copies the mistake to every replica within seconds. Durability against human error and software bugs needs point-in-time recovery and backups kept apart from the live system. See [backups, RPO and RTO](../backups-rpo-and-rto/).

### Going deeper

**Erasure coding.** Three full copies cost three times the space. Erasure coding gets the same safety for less. The idea: split an object into `k` data pieces, then compute `m` extra **parity** pieces (like a smart checksum that can rebuild missing parts). Any `k` of the `k+m` pieces can rebuild the original.

Worked example with `k = 10, m = 4`:

1. The object becomes 10 data pieces plus 4 parity pieces: 14 pieces.
2. Any 4 of the 14 can be lost and the object still comes back.
3. Space used is 14 / 10 = 1.4 times the original, versus 3 times for triple replication.

The trade-off is more CPU and more network reads to repair a lost piece, because you must read 10 pieces to rebuild 1.

## 8. A working method for designing for reliability

### Why do we need this?

Without a method, reliability becomes a vague hope. A short routine turns it into concrete decisions.

### What is it?

In plain words: **a checklist that goes from "what does correct mean" to "how do we notice and recover".**

### How does it work?

1. **Write down the correctness requirements.** "No acknowledged write is ever lost." "A payment is applied at most once." "Reads return data no older than 5 seconds." Reliability without a spec is a feeling.
2. **List fault sources.** For each component, which faults are plausible: crash, hang, slowness, wrong output, data loss, restart with stale state? The [spectrum of failure models](../the-spectrum-of-failure-models/) gives a vocabulary.
3. **Decide the response to each fault.** Tolerate it (redundancy, retry), contain it (isolation, timeouts), detect it (monitoring, checksums), or accept it and state the consequence.
4. **Make operations safe to repeat and to interrupt.** Idempotent writes, transactions, atomic renames.
5. **Rehearse.** Test restores, kill nodes, inject latency. Untested recovery is a rumour.
6. **Guard against operator error.** Staged rollouts, dry runs, rollback, permission boundaries.
7. **Measure.** Track error rates, data integrity checks, and the age and success of your last restore test.

### Going deeper: what goes wrong in practice

- **Correlated failure of "independent" replicas.** A new software version crashes on a particular input on all replicas at once. Remedy: gradual rollout, sometimes deliberate diversity.
- **Cascading failure.** One slow database makes every service wait; thread pools fill; clients retry; load multiplies; a small fault becomes a total outage. See [timeouts and retries with backoff](../timeouts-and-retries-with-backoff/).
- **Silent failure.** A backup job that has failed every night for three months, noticed only when a restore is needed. The first rule of backups is to test restores.
- **Untested failover.** The standby has stale config, expired credentials or too little capacity.
- **Metastable states.** The system recovers from the trigger but stays broken, because the extra work created by recovery (retries, cache refills) keeps it overloaded.
- **Fixing one fault by adding another.** A tolerant design adds moving parts, which bring new faults. Complexity is itself a reliability cost, which is why [maintainability](../maintainability/) matters.

## Common misconceptions

- **"Reliable means never fails."** No: it means failures are handled so users do not suffer. The aim is tolerating faults, not having none.
- **"MTBF is the lifetime of a component."** It is the inverse of an average failure rate. Units routinely fail well before the MTBF.
- **"Cloud means reliability is someone else's problem."** Providers reduce hardware faults, but your software, configuration and architecture decide how you behave when instances vanish or a zone has trouble.
- **"Replication gives us durability."** It protects against hardware loss, not against deletion or corruption that gets replicated.
- **"If it is up, it is working."** A system can be fully responsive and quietly wrong.

> [!tip]
> **Interview angle.** When the interviewer says "the system must be reliable", ask what that means: no data loss? No duplicate charges? Bounded staleness? Then translate each answer into mechanisms (replication factor and where the copies live, idempotency keys, checksums, backups with tested restores). Distinguish reliability from availability out loud, and mention that at scale hardware failure is routine, so recovery must be automated. If you can say "an annual failure rate of 0.9% on 10,000 disks means about one disk failure every four days", you show you reason with numbers.

## Recap in plain words

- Reliable means "does the right thing, repeatedly, even when parts break". Being up is only part of it.
- A fault is a part going wrong; a failure is the user feeling it. Good design puts barriers between the two.
- Hardware faults are random and independent. Software faults are shared by every copy. Human mistakes are the biggest source.
- At scale, failures are daily events, so recovery must be automatic.
- MTBF is an average rate, not a lifetime. A 10,000-hour part has only about a 42% chance of lasting a year.
- Correctness includes no silent corruption, no lost acknowledged writes, no double effects and the right ordering.
- Durability is about data still being there later. Replication is not a backup.
- Write down what "correct" means first, then decide how each fault is handled.

## Key takeaways

- Reliability is continuing to work correctly despite faults; availability is merely being reachable. Correctness and durability are part of reliability.
- A fault is a component deviation; a failure is a user-visible system outage. Reliable design prevents the first from becoming the second.
- Hardware faults are random and independent; software faults are systematic and correlated; human faults are the largest practical source. Each needs different defences.
- With a constant failure rate, `R(t) = e^(-lambda t)` and `MTBF = 1/lambda`. At fleet scale, routine failure is expected, so automated recovery is essential.
- Replication guards against hardware loss; backups, versioning and validation guard against logical errors and silent corruption.

## Check yourself

- Think of an app you use daily. Describe one fault that could happen inside it, the error it might cause, and the failure you would see. What single barrier would stop it at the middle step?
- Your team says "our storage has 99.99% availability, so our data is safe". What is wrong with that sentence, and what two questions would you ask next?
- If a disk has an MTBF of 100,000 hours and you run 5,000 of them, roughly how often should you expect a disk failure? What does that tell you about whether replacing disks should be a manual job?

## Further reading

- *Designing Data-Intensive Applications*, Martin Kleppmann, chapter 1 on reliable, scalable and maintainable applications
- *Site Reliability Engineering*, Betsy Beyer et al. (eds.), Google
- *Release It!*, Michael T. Nygard
- "End-to-End Arguments in System Design", Saltzer, Reed and Clark
- *The Datacenter as a Computer*, Luiz Andre Barroso, Urs Holzle and Parthasarathy Ranganathan
