---
title: Maintainability
summary: Most of a system's cost and risk lies in running and changing it, not building it. Learn operability, simplicity and evolvability, and how they decide MTTR, safe releases and long-term speed.
readTime: 22
level: Beginner friendly
tags: [maintainability, operability, simplicity, evolvability, MTTR, DORA]
---

> [!tldr]
> - **Maintainability** is how easily people can operate, understand and change a system over years. Most of a system's lifetime cost is here, not in the first version.
> - Kleppmann splits it into **operability** (easy to run), **simplicity** (easy to understand) and **evolvability** (easy to change).
> - It is directly tied to availability: faster diagnosis and safer changes shrink MTTR and reduce change-caused failures.

## What you'll learn

- Why the first release is the cheap part of a system's life.
- The three pillars of maintainability: operability, simplicity, evolvability.
- How better operations shorten MTTR and raise availability, with real numbers.
- The difference between essential and accidental complexity, and how to reduce the second.
- How small, frequent, reversible changes beat big rare ones, and how to measure that.

**Before you start:** read [availability](../availability/) (for MTBF and MTTR) and [reliability](../reliability/) (for faults and failures). If you already know those two, you can start right here.

## The idea in one story

Two shops open on the same day with the same shelves, the same products and the same takings. Shop X has stock piled in random corners, no labels, and only the owner knows where anything is. Shop Y has labelled shelves, a stock list and a clear opening checklist.

A year later the owner of X falls ill. Nobody can find anything, and the shop closes for a week. Shop Y's new assistant follows the checklist and carries on.

Both shops were equally "good" on day one. They differ in **maintainability**: how easy it is for ordinary people to keep running, understand and change them. In software this is the difference between a team that ships weekly and a team that dreads every release.

## 1. Why maintainability matters

### Why do we need this?

When we sketch a system on a whiteboard, we picture it working. But software is not built and then finished. It is **built once and lived with for years**: bugs to fix, traffic to grow into, laws and customers to adapt to, dependencies to upgrade, people who join and leave. Industry experience repeatedly suggests that most of the total cost of a software system comes from maintenance, not first development.

Consider two systems that behave identically on launch day:

- **System X:** a tangle of special cases, no documentation, deploys that need one engineer's memory, and logs that say "error occurred".
- **System Y:** modular, deploys with a button, and has dashboards that show where time goes.

Both have 99.9% availability in month one. A year later X has had three long outages because nobody understood the failure. Y fixed the same incidents in minutes.

### What is it?

In plain words: **maintainability is how easy it is for people, not just the original authors, to keep the system running, understand it, and change it safely.**

The precise definition: maintainability is the ease with which a system can be kept running correctly, understood, repaired, improved and adapted to new requirements by people other than its original authors.

An analogy: a house. A well-maintainable house has labelled fuse boxes, accessible pipes, and walls you can move without the roof falling. A badly maintainable one works fine until the day something breaks.

### How does it work?

A widely used breakdown, from Martin Kleppmann's *Designing Data-Intensive Applications*, gives three design principles:

| Principle | Whose life it makes easier | Question it answers |
|---|---|---|
| **Operability** | The operations team | Can we keep it healthy, find problems, and fix them without heroics? |
| **Simplicity** | New and existing engineers | Can a newcomer understand the system, and reason about a change? |
| **Evolvability** (also modifiability, plasticity) | Everyone planning change | Can we adapt to new requirements without a rewrite? |

Maintainability is a non-functional requirement as real as latency or availability. The next three sections take each pillar in turn.

## 2. Operability: making the system easy to run

### Why do we need this?

Every system has a person, sooner or later, who gets a phone call at 3 a.m. saying "it is broken". If that person cannot see what is happening, cannot undo a bad change, and has no guide, then a small fault becomes a long outage.

Think of a car dashboard. It shows speed, fuel and warning lights. Imagine a car with no dashboard at all. It might drive perfectly, until the moment it does not, and then you have no clue what is wrong.

### What is it?

In plain words: **operability means making routine tasks easy, so the operations team can spend their time on valuable work instead of firefighting.**

A system with good operability makes it easy to answer "what is it doing?", easy to change it safely, and hard to break it by accident.

An analogy: a well-run airline cockpit. Clear instruments, checklists for every known problem, and a way to switch automatic systems off and fly by hand.

### How does it work?

An operable system provides these things. Each is a concrete question you can ask about your own project:

1. **Visibility into health and behaviour.** Metrics (counts and rates, such as errors and latency), **structured logs** (log lines in a consistent, searchable format), and **traces** (the path one request took across services). Good visibility turns "it feels slow" into "p99 for the checkout endpoint doubled at 14:02 when the payments dependency slowed". Without it, diagnosis is guesswork.
2. **Good defaults and few knobs.** The system should do the sensible thing without tuning, and expose settings only when truly needed. Each knob is another way to misconfigure.
3. **Automation and standard tools.** Deployment, scaling, certificate renewal, backups and restore, failover. Here the SRE community uses a word: **toil**, meaning manual, repetitive, automatable work that grows with the service. Drive it down. Toil is a cost and a source of human error.
4. **Self-healing, with manual override.** Automatic recovery for the common faults, plus a way for humans to step in when automation misjudges.
5. **Predictable behaviour.** No dramatic change in behaviour from minor changes.
6. **Documentation and runbooks.** A **runbook** is a short, tested procedure for a known problem: "if alert X fires, check Y, then do Z". The best runbooks eventually become automation.
7. **Safe change management.** Staged rollouts, **feature flags** (switches that turn behaviour on or off without a new deploy), config validation, instant rollback.
8. **A clear operational model.** Where does each piece run? What depends on what? Who owns it?

### Going deeper

**The MTTR link.** Recall `Availability = MTBF / (MTBF + MTTR)`. MTTR is mostly a maintainability number. Break an incident into stages and see which ones operability controls:

```
MTTR = detect + diagnose + mitigate + repair
```

- **Detect** depends on monitoring and alert quality.
- **Diagnose** depends on logs, traces, dashboards, runbooks and how understandable the system is.
- **Mitigate** depends on rollback, traffic shifting, feature flags and failover.
- **Repair** depends on how easily the code can be changed and deployed safely.

Worked example. A service has an MTBF of 500 hours, so a significant incident about every three weeks, and an MTTR of 90 minutes (1.5 hours).

1. One cycle is 500 + 1.5 = 501.5 hours.
2. `A = 500 / 501.5 = 0.99701`, about 99.7%.

The team invests in observability, one-click rollback and runbooks. MTTR falls to 15 minutes (0.25 hours). Incidents happen just as often.

3. `A = 500 / 500.25 = 0.99950`, about 99.95%.

Downtime per year falls from about 26 hours to about 4.4 hours. (Unavailability 0.00299 x 8,766 hours is about 26.2 hours; 0.0005 x 8,766 is about 4.4 hours.) Faster recovery is an availability gain bought with maintainability.

How to read this diagram: read top to bottom as one incident; each arrow names the maintainability work that shortens the step before it.

```diagram
caption: Fig 1 - where incident time goes. Operability work targets the stages before and after the "fix".
layout: col
tier: Impact starts|users affected|down
step: 1 alerting quality
tier: Detected|alert fires|network
step: 2 observability and runbooks
tier: Diagnosed|cause identified|compute
step: 3 rollback, flags, failover
tier: Mitigated|users recover|traffic
step: 4 testability and safe deploys
tier: Repaired|root cause fixed|storage
```

**Operability for people, not only machines.** A system that pages people at 3 a.m. for every blip burns out its team and trains them to ignore alerts. Good practice:

- Alert on symptoms users feel (error ratio, latency), not every internal cause, and make every page actionable.
- Run **blameless post-incident reviews**: ask "how did our system and process allow this?" rather than "who made the mistake?". People who fear blame hide near-misses, and you lose the learning.
- Keep on-call load sustainable and rotate it.

## 3. Simplicity: managing complexity

### Why do we need this?

As projects grow, they tend to get complicated. Symptoms: modules tightly tied to one another, tangled dependencies, inconsistent names, special-case hacks, and performance workarounds layered on performance workarounds.

Complexity makes everything slower and riskier. A change takes longer and is more likely to introduce bugs, because nobody can hold the whole system in their head. It is like a room where every cable is tangled behind the desk: you dare not unplug one, because you do not know what else will go dark.

### What is it?

In plain words: **simplicity means a new person can understand the system and predict what a change will do.**

A critical distinction, associated with Fred Brooks's essay "No Silver Bullet":

- **Essential complexity** is built into the problem. Tax rules are complicated, so tax software must be.
- **Accidental complexity** is added by our solution, not the problem: awkward tools, needless layers, piled-up hacks.

Simple does not mean "few features". It means no *unnecessary* difficulty.

An analogy: a kitchen where every tool has a place and a clear purpose is quick to cook in, even for a newcomer. A kitchen where tools pile up in drawers over twenty years, some used by one person for one recipe, slows everyone down, and nobody dares throw anything away.

### How does it work?

Your job is to minimise accidental complexity. The most powerful tool is **abstraction**: a clean interface that hides lots of detail. High-level programming languages hide machine code. SQL hides storage and query execution. A good message queue hides retries and persistence. A good abstraction lets many people use something complex without knowing its insides, and lets you change the insides without breaking users.

Practical rules, each of which you can check in a design review:

1. **Fewer moving parts.** Every extra database, queue, language or framework adds something to monitor, secure, upgrade and understand. Add a new technology when its benefit exceeds that standing cost, not because it is fashionable. A common saying among practitioners is "choose boring technology" for most of the system.
2. **Clear boundaries and ownership.** Each module or service has one clear purpose and a small public interface.
3. **Avoid hidden coupling.** Shared databases that several services write to, or global configuration read everywhere, create dependencies nobody can see.
4. **Consistency.** The same problem is solved the same way everywhere.
5. **Delete things.** Dead code, unused features and obsolete services are costs, not assets.

### Going deeper

**Complexity compounds in distributed systems.** Distribution adds a kind of complexity that looks accidental but is really essential: partial failure, ordering, retries, consistency. Each hop between services is a place where messages can be lost, duplicated or delayed. Splitting a system into many services does not remove complexity. It moves it from inside the code to between the pieces. So prefer the simplest architecture that meets the requirements, and split only when scale, team boundaries or fault isolation demand it. The course returns to this in [monolith vs microservices](../monolith-vs-microservices/).

## 4. Evolvability: making change easy

### Why do we need this?

Requirements will change. New features, new regulations, higher scale, a different cloud, a replaced vendor, a core assumption proven wrong. A system that cannot change is a system that has to be thrown away.

Think of a city. A city with sensible roads and utilities can add a new neighbourhood. A city built as one giant sealed block has to be demolished to add anything.

### What is it?

In plain words: **evolvability means being able to change the system in small safe steps instead of risky rewrites.**

It is closely linked to simplicity: simple, well-abstracted systems are easier to modify. It also depends on practices, listed next.

### How does it work?

Practices that make change cheap, each with the reason:

1. **Automated tests.** A good test suite lets you change code with confidence. Unit tests for logic, integration tests for the contracts between parts, and a few end-to-end tests for critical paths.
2. **Continuous integration and delivery (CI/CD).** Small, frequent, automated deploys. Small changes are easier to review, understand and roll back than big batches.
3. **Feature flags.** Separate *deploying* code from *releasing* behaviour. Ship it switched off, turn it on for 1% of users, and turn it off instantly if there is a problem.
4. **Modularity.** Clear boundaries limit the blast radius of a change.
5. **Backward and forward compatible interfaces.** Services deploy at different times, so for a while old and new versions coexist. APIs and data formats must tolerate that: add optional fields instead of renaming existing ones; ignore unknown fields; version your endpoints when you must break something.
6. **Safe database migrations** using the *expand and contract* pattern (below).
7. **Infrastructure as code.** Environments defined in version-controlled files can be reviewed, reproduced and rolled back. See [infrastructure as code](../infrastructure-as-code/).

Worked example: **expand and contract.** Suppose you want to rename a database column from `name` to `full_name` without any downtime, while old and new code are both running.

1. **Expand:** add the new column `full_name`, keep `name`. Nothing breaks.
2. **Dual write:** deploy code that writes to both columns and still reads the old one. Backfill old rows into the new column and check them.
3. **Switch reads:** deploy code that reads from the new column.
4. **Contract:** after a safe period, drop the old column.

Each step is independently reversible and works with the code that is still running. Compare with a one-shot rename: the moment you run it, every old server that still expects `name` starts failing.

How to read this diagram: read top to bottom; each box is a safe stopping point where both old and new code still work.

```diagram
caption: Fig 2 - expand and contract. A schema change split into steps that each work with old and new code at once.
layout: col
tier: 1. Expand|add new column, keep old|storage
step: 1 deploy code writing both
tier: 2. Dual write|old and new in sync|compute
step: 2 backfill and verify
tier: 3. Switch reads|read from new column|traffic
step: 3 after a safe period
tier: 4. Contract|drop the old column|down
```

### Going deeper

**Measuring how well a team changes things.** The DevOps Research and Assessment (DORA) programme identified four measures that correlate with software delivery performance:

| Metric | What it asks | Link to maintainability |
|---|---|---|
| Deployment frequency | How often do you ship? | Small batches signal easy, safe change |
| Lead time for changes | How long from commit to production? | Short means automation and low friction |
| Change failure rate | What share of deploys cause incidents or rollbacks? | Low means good testing and rollout practice |
| Time to restore service | How fast after a failure? | This is MTTR |

A repeatedly reported pattern is that speed and stability go together rather than trade off. Teams that deploy often and in small steps tend to have lower change failure rates and faster recovery, because each change is small and well understood. The counter-intuitive consequence: slowing releases down to "be safe" often makes things *less* safe, since each release is bigger and riskier.

## 5. Technical debt

### Why do we need this?

Every team sometimes takes a shortcut: "we will clean this up later". Without a word for the cost of such shortcuts, the cost stays invisible, and "later" never arrives.

### What is it?

In plain words: **technical debt is the future cost of a quick, messy solution you chose today.**

An analogy that fits well: financial debt. Borrowing can be sensible (shipping a prototype fast to learn whether anyone wants it). But debt accrues **interest**: every later change is slower because of the mess.

### How does it work?

1. A shortcut is taken to hit a date.
2. Each future change in that area takes a little longer and risks more bugs. That is the interest.
3. If you never pay the debt down, the interest grows until the team spends most of its time working around old decisions, and speed collapses.

Pay down debt where it hurts most: the code you change often, the part that causes most incidents, the area everyone is scared of. Leave stable, rarely touched code alone even if it is ugly.

## 6. Comparing maintainability investments

| Investment | Main benefit | Cost | Payoff horizon |
|---|---|---|---|
| Structured logging, metrics, tracing | Faster diagnosis, lower MTTR | Instrumentation effort, storage | Weeks |
| Automated deployment and rollback | Safe frequent change | Pipeline engineering | Weeks to months |
| Test automation | Confidence to change | Writing and maintaining tests | Months |
| Runbooks and drills | Faster, calmer incident response | Time to write and rehearse | Weeks |
| Refactoring and deleting dead code | Lower cognitive load | Engineering time with no visible feature | Months to years |
| Standardising on few technologies | Fewer things to learn and operate | Less freedom per team | Years |
| API versioning and compatibility discipline | Independent deploys, fewer breaking incidents | Care in every change | Ongoing |

## 7. What goes wrong in practice

- **Hero culture.** One engineer knows how to deploy or recover the database. When they are on holiday, an incident lasts hours. Document and automate until anyone on call can do it. The **bus factor** (how many people could be lost before the team stalls) is a reliability metric.
- **Alert fatigue.** Hundreds of noisy alerts; the important one is ignored. Trim aggressively; every alert needs a human action.
- **Snowflake servers.** Hand-configured machines nobody can recreate. Replacing one is a gamble. Use declarative, version-controlled provisioning.
- **Big-bang releases.** Quarterly deployments bundle hundreds of changes; any failure is hard to trace and rollback is impractical.
- **Config drift.** Production differs from staging in ways nobody recorded; bugs appear only in production.
- **Accidental coupling through shared databases.** Changing a column breaks three teams' services you did not know about.
- **Unowned services.** A service with no owner has no upgrades, no on-call and a growing risk. Every service needs a named team.
- **Premature cleverness.** A custom framework only its author understands is a liability, however elegant.
- **Over-abstraction.** The opposite mistake: layers of interfaces anticipating needs that never come. Abstractions should be earned by repeated real use.

> [!warn]
> Knight Capital in 2012 is a cautionary tale about deployment practice: a manual deployment left old code on one of eight servers, and about 440 million dollars was lost in under an hour. Manual, unverified, non-repeatable operations are a maintainability failure that surfaces as a reliability failure.

### Going deeper: real-world practice

- **Google's SRE practice** formalises operability: toil budgets (a cap on the share of an engineer's time spent on manual operations work), blameless post-mortems, error budgets that gate risky launches, and production-readiness reviews before a service takes on on-call responsibility.
- **Continuous delivery pioneers** such as large web companies deploy many times a day using gradual rollouts and automatic rollback, which is possible only because deployment is automated and observable. See [rolling, blue-green and canary releases](../rolling-blue-green-and-canary-releases/).
- **Compatibility discipline** in widely used formats such as Protocol Buffers (field numbers and optional fields) exists specifically to let old and new code coexist during rolling upgrades.
- **Immutable infrastructure and declarative orchestration** (as in container platforms) make replacing a machine a routine, scripted act rather than a repair.

## Common misconceptions

- **"Maintainability is about code style."** Style helps, but the biggest levers are architecture, observability and deployment practice.
- **"We will clean it up later."** Without time explicitly budgeted for it, later never comes, and the interest compounds.
- **"Microservices make systems more maintainable."** They can make teams more independent, but they add distributed-systems complexity and operational overhead. They help at certain scales and hurt at others.
- **"Documentation is enough."** Documentation goes stale. Automation and tests are documentation that cannot be wrong for long.
- **"Slower releases are safer."** Larger batches carry more risk per release and make recovery harder.

> [!tip]
> **Interview angle.** Maintainability rarely gets its own question, so slip it in. When you propose a design, say how you would deploy it safely (canary, feature flags, expand-and-contract migrations), how you would debug it (metrics, structured logs, traces with request IDs) and how the on-call engineer would recover quickly (rollback, runbook, dashboards). Point out that you chose fewer moving parts where possible. Linking MTTR to availability with a one-line calculation signals senior thinking.

> [!note]
> The three principles pull on each other. A feature flag improves evolvability and operability but adds code paths and therefore complexity. A new observability tool improves operability but is another system to run. Maintainability is a series of trade-offs, judged by asking: *will the person on call, a year from now, be glad we did this?*

## Recap in plain words

- Most of a system's cost is paid after launch, in running and changing it.
- Maintainability has three pillars: easy to run (operability), easy to understand (simplicity), easy to change (evolvability).
- Good operations means seeing what is happening, having safe defaults, automating chores, and having runbooks and rollback.
- MTTR is largely a maintainability number. Cutting it from 90 to 15 minutes lifted the example from 99.7% to 99.95% with no change in failure rate.
- Complexity comes in two kinds. Accept the essential kind, remove the accidental kind, and add new technology only when it earns its running cost.
- Small, frequent, reversible changes are safer than rare big ones. Expand and contract is the safe way to change a database.
- Technical debt is a loan with interest. Pay it down where it hurts most.
- Watch for hero culture, alert fatigue and snowflake servers.

## Key takeaways

- Most of a system's cost and risk lies in running and changing it over years, so maintainability is a first-class requirement.
- Operability makes the system easy to run (visibility, automation, safe defaults, runbooks); simplicity makes it understandable (fewer moving parts, good abstractions); evolvability makes it easy to change (tests, small deploys, compatible interfaces).
- MTTR is largely a maintainability quantity: better diagnosis, rollback and automation raise availability without any change in failure rate.
- Complexity is the enemy. Remove accidental complexity, and add technology only when its benefit exceeds its permanent running cost.
- Small, frequent, reversible changes are safer than rare big ones; measure with deployment frequency, lead time, change failure rate and time to restore.

## Check yourself

- Think of a project you have worked on. Name one thing that only one person knew how to do. What would it take to make it routine for anyone on the team?
- Your team wants to add a fourth kind of database "because it is perfect for this one feature". What costs beyond the feature itself would you ask them to count?
- You must rename a field that three other services read. Describe, in your own words, the steps you would use so nothing breaks at any moment.

## Further reading

- *Designing Data-Intensive Applications*, Martin Kleppmann, chapter 1
- *Site Reliability Engineering*, Betsy Beyer et al. (eds.), chapters on eliminating toil and postmortem culture
- *Accelerate*, Nicole Forsgren, Jez Humble and Gene Kim
- *A Philosophy of Software Design*, John Ousterhout
- "No Silver Bullet: Essence and Accident in Software Engineering", Frederick P. Brooks Jr.
