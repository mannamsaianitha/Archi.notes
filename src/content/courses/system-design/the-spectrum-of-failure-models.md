---
title: The Spectrum of Failure Models
summary: From crash-stop to Byzantine, and from synchronous to asynchronous networks, failure models say exactly what can go wrong. Learn the ladder, what each model costs, and what real protocols assume.
readTime: 28
level: Intermediate
tags: [failure-models, crash, byzantine, partitions, timing, quorum, FLP]
---

> [!tldr]
> - A **failure model** is a precise statement of *how* components and links may misbehave. Every protocol is correct only relative to one.
> - Models form a ladder: **crash-stop**, **crash-recovery**, **omission**, **timing**, **Byzantine**. Higher rungs are more realistic or more hostile, and cost more replicas and complexity.
> - You also choose a **timing model** (synchronous, asynchronous, partially synchronous). Distinguishing slow from dead is impossible in a pure asynchronous system, which is why timeouts are only guesses.

## What you'll learn

- Why "our system is fault tolerant" means nothing until you say *fault tolerant to what*.
- The five rungs of the failure ladder, in plain words, with an everyday picture for each.
- Why a node that is merely *slow* is more dangerous than a node that is *dead*, and how leases and fencing tokens protect you.
- What a network partition is and how a quorum (a majority vote) stops two halves of a system from fighting.
- What "synchronous", "asynchronous" and "partially synchronous" mean, and why real systems pick the third.
- How to turn all this into a number: how many replicas you need for a given failure model.

## Before you start

You should have read [availability](../availability/) and [fault-tolerance](../fault-tolerance/). If you have not, you can still follow along. The one idea you need is that a **replica** is simply an extra copy of a component (a server or a database) kept so that the system can carry on if one copy breaks.

## Why we need a model at all

### Why do we need this?

Picture a small chain of three bakeries. The owner says, "Our bakeries are safe." Safe from what? Safe from a power cut? Then she needs a generator. Safe from a thief? Then she needs a lock. Safe from a flood? Then she needs a different building. Each answer leads to a different (and differently priced) design. If nobody says what "safe" means, you cannot build the right thing and you cannot tell whether you have built it.

Computer systems are the same. Someone says "our database is fault tolerant". The right reply is "to what?"

- A design that survives a machine losing power may be helpless against a machine that keeps running but returns corrupted data.
- A design that tolerates the loss of one machine may collapse when the network cuts the cluster in two.
- A design that copes with slow machines may quietly assume clocks that real hardware does not keep.

Without a clear statement of the faults you expect, you cannot argue that a design is correct. You also cannot compare two designs fairly.

### What is it?

In plain words: a **failure model** is a written-down list of the ways things are allowed to go wrong.

The precise version: a failure model (also called a **fault model**) is a specification of which components may fail, how they may fail, and how many of them may fail at the same time. A protocol or design is then proved or argued to be correct *under that model*.

The analogy is the safety label on a lift: "maximum 8 people, 600 kg". The lift is safe within those assumptions. Outside them, no promise is made.

A failure model answers three questions:

1. **Which things fail?** Processes (the running programs, which we also call nodes), network links, clocks, disks, whole data centres.
2. **How do they fail?** Do they stop cleanly, forget things, skip messages, run slowly, or behave maliciously?
3. **How many can fail at once?** One node, a minority, up to `f` out of `n` (we will write `f` for "the number that may fail" and `n` for "the total number of nodes").

### How does it work?

The model works as a contract between the designer and the world. The steps are:

1. Look at your real environment (one company's data centre? many untrusting companies? flaky mobile networks?).
2. Pick the **gentlest model that is still honest** about that environment.
3. Choose a protocol proved correct for that model.
4. Provision enough replicas for the number of failures you chose to survive.
5. Write down the assumption, so that when reality drifts you notice.

There is a trade-off hiding in step 2: **the weaker your assumptions about failure, the more robust the system, and the more it costs.** Protocols for gentle models are simple and cheap. Protocols for hostile models need more replicas, more messages and more rounds of talking. Engineering is choosing the cheapest model that is still honest.

## The ladder of process failures

Now to the main idea. Think of a ladder. Each rung allows **everything the rung below allows, plus something worse**. A system built to survive rung 3 also survives rungs 1 and 2.

**How to read this diagram:** start at the top box (the gentlest failure) and read down; each step adds one more nasty behaviour.

```diagram
caption: Fig 1 - the ladder of process failure models. Each rung allows everything below it, plus worse behaviour.
layout: col
tier: Crash-stop|halts forever, never returns|compute
step: 1 add recovery
tier: Crash-recovery|halts, may restart with durable state|cache
step: 2 add skipped messages
tier: Omission|fails to send or receive some messages|queue
step: 3 add slow or late
tier: Timing / performance|responds too late or too early|traffic
step: 4 add arbitrary behaviour
tier: Byzantine|anything, including lies|down
```

Figure 1 in steps:

1. Start with the cleanest failure: a node stops and never returns.
2. Allow it to come back after a restart, which brings the risk of stale or forgotten state.
3. Allow messages to be lost on the way.
4. Allow the node to be alive but too slow.
5. Allow it to do anything at all, including lie.

Throughout this section we use one running picture: a **team of couriers** delivering parcels, coordinated by a dispatcher. Each rung is a different way a courier can let the team down.

### Rung 1: Crash-stop (fail-stop)

#### Why do we need this?

You need *some* starting point simple enough to reason about. If every possible misbehaviour had to be handled from day one, nobody could design or prove anything. Crash-stop is the simplest place to start.

#### What is it?

In plain words: a node works perfectly, then one day it stops and never comes back.

Precisely: a process behaves correctly until some moment, then **halts forever**. It never sends another message and never does anything wrong before it halts. This is also called **fail-stop** (a close cousin of the same idea).

Courier picture: a courier does every delivery correctly, then goes home and never returns. The dispatcher can safely reassign his parcels. He will never reappear, confused, and deliver the same parcel twice.

#### How does it work?

The attraction is that failure is **clean**. A dead node cannot send misleading messages to the survivors. Many textbooks use this model to introduce replication and consensus.

The weakness: real processes restart. So how is crash-stop used in real life? As an engineering stance. When something goes wrong, you **kill the process and start a brand new node with a new identity**. The old identity is "dead forever", exactly as the model says. This is the *fail-fast* idea, discussed in [fault tolerance](../fault-tolerance/).

**Fault budget** (how many nodes you need). To keep a majority-vote service running through `f` crash-stop failures, you need `n >= 2f + 1` nodes. The intuition:

1. A **majority** is more than half the nodes. For 5 nodes, a majority is 3.
2. If `f` nodes die, `n - f` remain. We need those survivors to still form a majority.
3. With `n = 2f + 1`, the survivors number `2f + 1 - f = f + 1`, which is a majority of `2f + 1`.
4. Any two majorities share at least one node (we show why in the quorum section below), so a later vote always includes someone who saw the earlier decision.

Example: to survive 1 crash you need 3 nodes; to survive 2 crashes you need 5.

### Rung 2: Crash-recovery

#### Why do we need this?

Real servers are rebooted, patched, killed by out-of-memory errors, and restarted by orchestrators (tools that start and stop programs automatically). If your model says a crashed node never returns, your design is wrong about the world the first time one returns.

#### What is it?

In plain words: a node can crash and later come back, but it may have forgotten what was only in its memory.

Precisely: a process may crash and **restart later**. It keeps whatever it wrote to **stable storage** (disk or SSD that survives restarts) and loses everything held in memory.

Courier picture: a courier faints, wakes up an hour later, and remembers only what he wrote in his notebook. Anything he only "kept in his head" is gone.

#### How does it work?

New problems appear, each with a standard answer:

| Problem | What happens | Standard fix |
|---|---|---|
| **Forgetting** | A node said "yes, I saved that", crashed, restarted without having really saved it. It broke a promise. | Write to the disk and force it out (this is called **fsync**) *before* replying. Consensus systems write their promises and votes to a durable log first. |
| **Stale return** | A node that was down for an hour comes back with old data. | It must catch up before it may vote or serve reads. |
| **Flapping** | A node crashes and recovers again and again. It looks unreliable but not dead. | Protocols treat a node that keeps crashing and recovering without end as effectively faulty. |
| **Zombie primary** | An old leader restarts and still believes it is the leader. | Leases, epochs and fencing tokens (explained under Rung 4). |

Consensus protocols such as Paxos and Raft (both ways for a group of servers to agree on one answer) are designed for crash-recovery with a stable log. They still need only `n >= 2f + 1`, provided the durable state really is durable.

### Rung 3: Omission failures

#### Why do we need this?

Even when every machine is healthy, the messages between them are not guaranteed to arrive. If your design assumes "I sent it, so they got it", it will eventually lose data silently.

#### What is it?

In plain words: a message goes missing.

Precisely: a process or link **fails to do something it should**. A message is sent but not delivered (a **send omission** or link loss), or delivered but not processed (a **receive omission**, for example a full queue). The node itself may otherwise run correctly.

Courier picture: the courier is healthy, but a parcel falls off the van, or the customer's letterbox is full so the parcel is dropped.

Everyday causes: network packet loss, overloaded servers that drop requests, full socket buffers (the small waiting areas inside the operating system), firewalls that silently discard packets, queues that overflow.

#### How does it work?

How do we build something dependable on top of a lossy network? In layers. Each layer fixes one problem:

1. Start with the raw network, where messages can be dropped or duplicated.
2. Add a **retransmission timer**: if no acknowledgement ("got it") arrives, send again.
3. Add **sequence numbers**: if the same message arrives twice, the receiver can notice and ignore the copy.

| Link abstraction | Guarantee | How it is built |
|---|---|---|
| **Fair-loss link** | If you send infinitely often, it is delivered infinitely often; duplicates and drops are possible | The raw network |
| **Stubborn link** | Keeps resending until acknowledged | Retransmission timers |
| **Perfect (reliable) link** | Delivered exactly once if both ends stay up; no duplicates; no invention | Retransmit plus duplicate detection by sequence number |

TCP provides something close to a perfect link between two live endpoints, but only while the connection lives. If the connection breaks, the *application*, not TCP, must decide whether the last request was processed. That ambiguity is why [idempotency](../idempotency-and-the-exactly-once-myth/) exists. (An operation is **idempotent** if doing it twice has the same effect as doing it once, so retrying is safe.)

### Rung 4: Timing (performance) failures

#### Why do we need this?

This is the most common failure in production and the most overlooked in theory. Nodes are rarely cleanly dead. They are far more often *alive but too slow*. If your design cannot tell the difference, it will make wrong decisions at the worst moments.

#### What is it?

In plain words: the node gives the right answer, but too late.

Precisely: the process produces correct outputs, but **not within the required time**.

Courier picture: the courier is stuck in traffic for two hours. He is not lost and not dead. But the dispatcher, hearing nothing, assumes the worst and sends a second courier with the same parcel. Then the first one arrives.

Causes: garbage collection pauses (when a language runtime freezes your program for a while to clean up memory), CPU saturation, disk stalls, noisy neighbours in virtual machines, lock contention, network congestion, a slow dependency, a swapped-out process, a virtual machine pause during live migration. In each case the node is *alive*, but unresponsive long enough that others cannot tell it from a dead one.

#### How does it work?

Timing failures raise the most dangerous question in distributed systems: **what if a node that has been declared dead wakes up?** It may keep acting on old beliefs such as "I am the leader" or "I hold the lock", while a new leader has already taken over.

Step by step, the dangerous story:

1. Node A is the leader. It starts writing to storage.
2. Node A freezes for 20 seconds (a long garbage collection pause).
3. The others hear nothing, decide A is dead, and elect node B as the new leader.
4. B starts writing.
5. A wakes up. It does not know time passed. It still believes it is the leader and writes.
6. Now two leaders write to the same data. Data is corrupted.

Standard protections:

- **Leases.** A **lease** is permission that expires automatically unless renewed, like a library book that must be returned by a date. Authority lapses if the holder goes quiet.
- **Fencing tokens.** Every time a lock or leadership is granted, it comes with a number that only grows (33, then 34, ...). Storage remembers the highest number it has seen and **rejects anything older**. A paused node waking up with token 33 is refused after token 34 has been seen. Think of a bouncer who only accepts the newest ticket.
- **Epochs or terms** in consensus protocols do the same job under another name.

**How to read this diagram:** follow the numbers; the storage layer in the middle is the one that protects the data.

```diagram
caption: Fig 2 - a paused leader wakes up after a new leader was elected. The storage layer rejects its stale token.
tier: Old leader|paused 20 s by GC, token 33|down
step: 1 wakes up and writes with token 33
tier: Storage|has seen token 34|storage
step: 2 rejects stale token
tier: New leader|elected, token 34|compute
```

Figure 2 in steps:

1. The old leader wakes up and sends a write stamped with token 33.
2. Storage has already seen token 34 from the new leader, so it refuses the write.
3. The new leader's data is safe.

Notice that this protects the data even though the old leader never realised it was out of date. That is the point: safety must not depend on the old node behaving well.

### Rung 5: Byzantine failures

#### Why do we need this?

Sometimes you cannot trust what a node says. It might be hacked, buggy, or run by someone with a reason to cheat. If your design assumes honest-but-broken nodes, one lying node can silently wreck it.

#### What is it?

In plain words: a node may do absolutely anything, including lying.

Precisely: a **Byzantine failure** is arbitrary behaviour. The node may send conflicting messages to different peers, forge data, lie about what it received, or collude with other faulty nodes. The name comes from the "Byzantine Generals Problem" by Lamport, Shostak and Pease: generals surround a city and must agree on a plan, but some may be traitors who tell different generals different things.

Courier picture: one courier tells the dispatcher "delivered" while keeping the parcel, and tells a second courier "the dispatcher cancelled the order".

Causes:

- A malicious attack or a compromised machine.
- Software bugs that produce wrong output, and bit flips or hardware faults that silently corrupt data. These are not malicious but behave arbitrarily.
- Systems whose participants belong to *different organisations* that do not trust each other, such as public blockchains.

#### How does it work?

**Fault budget:** to reach agreement among `n` nodes despite `f` Byzantine nodes, you need `n >= 3f + 1`, with protocols such as PBFT (Practical Byzantine Fault Tolerance). The intuition, built up slowly:

1. You send a question to all `n` nodes. You cannot wait for everyone, because `f` of them might be silent (crashed or slow), so you wait for `n - f` answers.
2. Among those answers, up to `f` may come from liars.
3. That leaves `n - f - f = n - 2f` honest answers.
4. For the honest ones to **outvote** the liars, you need `n - 2f > f`.
5. Rearranged, that is `n > 3f`, so the smallest `n` is `3f + 1`.

Example: to survive 1 traitor you need 4 nodes; to survive 2 you need 7.

Byzantine tolerance is expensive: more replicas, more message rounds, more complex protocols. So inside one organisation's data centre, most designs assume crash-recovery and deal with corruption by adding **checksums** (a short fingerprint of the data) and **authentication** (proof of who sent it). A corrupted message fails its checksum and becomes simply a lost message, which is rung 3. That is a powerful trick: **reduce a nastier model to a gentler one by detecting the nastiness.**

### The ladder at a glance

| Model | What a faulty node may do | Replicas for `f` faults (majority-style agreement) | Typical environment |
|---|---|---|---|
| Crash-stop | Halt forever | `2f + 1` | Textbooks; "replace on failure" systems |
| Crash-recovery | Halt, restart with durable state | `2f + 1` | Most databases and coordination services |
| Omission | Drop messages | `2f + 1` (with retransmission) | Lossy networks |
| Timing | Respond late | `2f + 1`, with leases/fencing for safety | Real data centres |
| Byzantine | Arbitrary, lying, colluding | `3f + 1` | Blockchains, adversarial or mutually distrustful parties |

## Network failures and partitions

### Why do we need this?

So far we looked at nodes. But nodes talk over a network, and the network can break while every node is perfectly healthy. Ignoring this leads to the scariest bug in distributed systems: two halves of one system both believing they are in charge.

### What is it?

In plain words: the cables between groups of machines stop working, and each group carries on thinking the other has died.

Precisely: a **network partition** splits the system into groups that cannot communicate with each other, while each group keeps running. Partitions are not rare academic events. Data centre network devices fail, configurations are mistyped, and cross-region links get cut.

Analogy: two branches of the same bank lose their phone line. Each branch can still serve customers. If both let the same customer withdraw the last 100, the bank is now 100 short.

Partitions come in several shapes:

- **Clean partition:** nodes divide into two or more groups, each fully connected inside.
- **Asymmetric partition:** A can reach B but B cannot reach A. This breaks the natural assumption that if A hears from B then B hears from A.
- **Partial (non-transitive) partition:** A reaches B, B reaches C, but A cannot reach C. Nodes disagree about who is alive.
- **Slow links:** by definition not a partition, but with timeouts they behave like one.

### How does it work?

**How to read this diagram:** the left clients talk to the left nodes, the right clients to the right node, and the broken link sits between them.

```diagram
caption: Fig 3 - a clean partition leaves both sides alive. Without care, both sides elect their own leader.
tier: Clients on left|connect to A|client ; Clients on right|connect to C|client
step: 1 reach
tier: Node A|alive|compute ; Node B|alive|compute ; Node C|alive|compute
step: 2 link between groups is cut
tier: Partition|A,B cannot reach C|down
```

Figure 3 in steps:

1. Some clients reach node A, others reach node C.
2. The link between {A, B} and {C} is cut. Every node is alive, but C cannot hear A and B.
3. C may decide A and B have died and start acting as leader. A and B may decide the same about C. That is **split brain**: two leaders at once.

The choice every system faces during a partition is what the [CAP theorem](../the-cap-theorem/) formalises: keep serving on both sides (and risk the data diverging), or refuse some requests to stay consistent.

The mechanism for the "refuse" side is a **quorum**: only the side that holds a **majority** may proceed. With three nodes split 2-1, the side with two nodes continues. The single node becomes unavailable, which prevents two competing leaders. See [failover and split-brain](../failover-and-split-brain/).

### Going deeper: why any two majorities overlap

This is the core fact behind every quorum design. Take `n = 5` and a majority of 3.

1. Group X has 3 nodes. Group Y has 3 nodes.
2. Together they name `3 + 3 = 6` slots, but there are only 5 nodes.
3. So at least `6 - 5 = 1` node is in both groups.

In general, two majorities of `n` nodes must share at least one node, because together they exceed `n`. That shared node has "seen" both decisions and can stop them contradicting each other. It also explains why a 2-3 split always has exactly one side that can win: the side with 3 is a majority, and the side with 2 is not.

## The timing model: what can we assume about time?

### Why do we need this?

Separately from *what* fails, we must choose how much to assume about **time**. This matters just as much, because time decides whether failures can be *detected* at all.

Think about the dispatcher again. He is waiting for a courier to report in. How long should he wait before declaring him lost? If he knows the longest any trip can take (say 3 hours), he can be sure after 3 hours. If trips can take any amount of time, he can never be sure. Distributed systems face exactly this problem with messages and nodes.

### What is it?

In plain words: the **timing model** is your assumption about how long things can take.

Precisely: three standard choices, from strictest to loosest assumptions.

### Synchronous model

Assume known upper bounds on message delay, process speed and clock drift. If a node does not respond within the bound, it has definitely failed. **Perfect failure detection** is possible.

Elegant, but unrealistic on the internet, and even inside a data centre, because garbage collection pauses and congestion break the bounds without warning. It is credible only in tightly controlled settings, such as hard real-time systems or networks with reserved bandwidth.

### Asynchronous model

Assume **no bounds at all** on delay or speed, and no usable clocks. A message may take arbitrarily long. This is the pessimistic model, and it is the safe one: an algorithm proven correct here is correct whatever the timing.

Its famous consequence is the **FLP impossibility result** (Fischer, Lynch and Paterson, 1985): in a purely asynchronous system, even with just one crash-faulty process, **no deterministic protocol can guarantee that consensus terminates**. (**Consensus** means getting a group of nodes to agree on one value. **Deterministic** means no randomness.)

The root cause is the observation from the dispatcher story: you cannot tell a dead node from a slow one, so you can never safely stop waiting.

FLP does *not* say consensus is impossible in practice. It says you must give up at least one of: determinism, pure asynchrony, or guaranteed termination under every possible schedule. Real systems relax a little, usually by adding timeouts.

### Partially synchronous model

This is the pragmatic middle ground, due to Dwork, Lynch and Stockmeyer. The system is asynchronous *for a while*, but **eventually** behaves well enough, for long enough, to make progress. Equivalently, bounds exist but the algorithm does not know them.

It matches real systems: most of the time messages arrive within a few milliseconds, occasionally they stall, and the network usually recovers.

Protocols such as Paxos and Raft are designed for it. Their key promise has two halves:

- **Safety:** nothing bad ever happens (never disagree, never lose committed data). This holds under *any* timing.
- **Liveness:** something good eventually happens (a leader is elected, requests are served). This holds only when the system is stable enough.

When the network is flaky, you may stall, but you will not be *wrong*. The separation "safety always, liveness when conditions allow" is one of the most important ideas in distributed systems.

| Timing model | Assumption | Failure detection | Realism | Example use |
|---|---|---|---|---|
| Synchronous | Known bounds on delay, speed, drift | Perfect | Low on general networks | Hard real-time control |
| Asynchronous | No bounds | Impossible to do reliably | Pessimistic, always safe | Impossibility proofs, safety arguments |
| Partially synchronous | Bounds exist eventually | Eventually accurate | High | Paxos, Raft, most consensus systems |

### Going deeper: failure detectors as the bridge

Chandra and Toueg showed that you can get consensus working in an asynchronous system by adding a **failure detector** with certain properties. A failure detector is a small module that guesses which nodes are dead. It is judged on two properties:

- **Completeness:** every crashed node is eventually suspected by every correct node. (Nobody dead is missed forever.)
- **Accuracy:** correct nodes are not suspected (strong accuracy), or are eventually not suspected (eventual accuracy). (Nobody alive is accused forever.)

A realistic detector built on timeouts is *eventually perfect*: it may make mistakes during unstable periods, but settles down. This is exactly what the leader-election timeouts in Raft provide.

## Worked example: sizing a cluster against a model

### Why do we need this?

Models are only useful if they become numbers: how many servers, in which places. Here is the whole chain on one example.

### What is it?

A team wants a replicated **lock service** (a service that hands out "I am the only one allowed to do this" permissions) that keeps working through two simultaneous replica failures and stays safe if replicas restart.

### How does it work?

1. **Choose the model.** Servers run in one organisation's data centre, restart after a crash, and keep state on a local SSD. That is crash-recovery with a partially synchronous network. Data corruption is handled by checksums, which turn it into omission.
2. **Replica count.** Tolerating `f = 2` crash faults with majority quorums needs `n = 2f + 1 = 5`.
3. **Quorum size.** A majority of 5 is 3. Two groups of 3 out of 5 overlap in at least `3 + 3 - 5 = 1` node, so a later quorum always includes someone who saw the last decision.
4. **Partition behaviour.** If a partition splits 5 into 3 + 2, the 3-side stays available and the 2-side refuses writes. However the five nodes are split, at most one side can hold a majority.
5. **Zone placement.** An **availability zone** is a separate building or power area inside a region. To survive the loss of one zone, spread the five nodes as 2 + 2 + 1. Losing a 2-node zone leaves 3 nodes, still a majority. If we had placed them 3 + 1 + 1, losing the 3-node zone would leave 2 nodes and break the majority, even though only one zone failed. The failure model must include failures that happen together, not only independent node losses.
6. **Timing assumptions.** Leases must expire based on bounded clock drift. Pick a lease length of several seconds, well above typical pauses, and use fencing tokens for the resources the lock protects. Leases alone do not protect against a paused client.

If the same service were run by a consortium of banks that do not trust each other, the model becomes Byzantine. Surviving `f = 1` malicious replica would need `n = 3 x 1 + 1 = 4`, with a heavier protocol.

## Correlated failures: where independence breaks

### Why do we need this?

Everything above quietly assumes failures are **independent**: one node breaking tells you nothing about the others. Real outages rarely work that way. A design that survives any 2 of 5 independent failures can still die from a single event.

### What is it?

In plain words: many things break at once because they share one cause.

Precisely: **correlated failures** are failures of many components from a shared cause. Examples:

- A bad software release crashes every replica.
- A leap-second or certificate expiry hits all nodes at the same instant.
- A rack, power feed or cooling system is lost.
- A DNS or identity provider failure affects every service.
- A misconfigured network device partitions an availability zone.

Analogy: five delivery vans in one garage. They look like five independent vans, but a fire in the garage takes out all five.

### How does it work?

A model that says "at most `f` of `n` nodes fail" is quietly assuming independence. Honest design replaces it with a **failure domain** model:

1. List the shared causes: rack, zone, region, software version, deployment wave.
2. Group nodes by which causes they share. Each group is a **failure domain**.
3. State the guarantee as "tolerates the loss of any one failure domain".
4. Place replicas so no single domain holds enough nodes to break the quorum (the 2 + 2 + 1 placement above).
5. Stage releases by domain, so a bad release hits one domain first.

## What goes wrong in practice

- **Designing for a model you do not have.** Assuming crash-stop when real nodes pause and wake up with stale beliefs causes split-brain bugs. Always ask what happens when the "dead" node comes back.
- **Assuming bounded time for safety.** Using clock-based leases as the *only* protection for a critical resource, then suffering a long pause. Pair leases with fencing.
- **Assuming symmetric reachability.** Systems that fall over when A can talk to B but not the other way.
- **Ignoring gray failures.** Components that are neither up nor down. They are timing failures by another name.
- **Using a Byzantine budget for the wrong problem.** Paying for `3f + 1` replicas when the real risk is a software bug present in all of them. Replicas of the same code are not independent voters.
- **Trusting the network.** Writing code as if a successful send means a successful receive.

## Common misconceptions

- **"A timeout means the node is dead."** It means you did not hear back in time. That is all.
- **"Crash faults are the only real faults."** Slow and partial failures are more frequent in production.
- **"Byzantine means malicious."** It includes any arbitrary behaviour, such as unexplained corruption or a software bug.
- **"FLP means consensus does not work."** It means no guarantee of termination in a purely asynchronous system. Real protocols guarantee safety always and liveness under reasonable timing.
- **"Three replicas are always enough."** Enough for one crash with majority quorums; not for correlated failures, not for Byzantine faults.

> [!analogy]
> A failure model is the "terms and conditions" of a promise. A courier company that says "we deliver in 2 days" really means "2 days, unless there is a strike, a flood or an address mistake". The model is the list of unless-clauses you have agreed to be responsible for.

> [!tip]
> **Interview angle.** Whenever you propose a replicated component, state the model in one sentence: "assume crash-recovery nodes, a partially synchronous network, and failures independent across zones, so I need `2f+1` replicas". Then show you know the sharp edges: slow versus dead, paused leaders (fencing tokens), partitions (quorums). Mentioning that you convert corruption into omission with checksums, rather than paying for Byzantine tolerance, shows judgement. If asked about blockchains, contrast them as a Byzantine setting.

## Recap in plain words

- A failure model is a list of the ways things may go wrong. A design is only "correct" relative to such a list.
- The ladder goes: node stops forever, node stops but may return, messages get lost, node is too slow, node lies.
- Each rung allows everything below it, and each step up costs more machines and more complexity.
- A slow node is more dangerous than a dead one, because it can wake up and act on old beliefs. Leases and fencing tokens defend against that.
- A partition splits a healthy system in two. A quorum (a majority) makes sure only one half can make decisions.
- Any two majorities share a node, which is why quorums work.
- With asynchronous timing you can never tell slow from dead. Real systems assume things are mostly fine and stay safe when they are not.
- Failures are often correlated, so spread replicas over failure domains and count domains, not just nodes.

## Key takeaways

- A failure model says how, and how many, components can fail; protocols are correct only relative to one.
- The ladder: crash-stop, crash-recovery, omission, timing, Byzantine. Majority protocols need `2f+1` replicas for the first four (with care) and `3f+1` for Byzantine.
- Partitions leave both sides alive; quorums ensure only one side can make decisions.
- Timing models: in a pure asynchronous system, slow and dead are indistinguishable (FLP). Real systems assume partial synchrony: safe always, live when stable.
- Paused or partitioned nodes that wake up are a core danger; leases, epochs and fencing tokens defend against them.
- Real failures are correlated, so reason in failure domains and not just in counts of nodes.

## Check yourself

1. Your service runs three replicas in a single availability zone. Which failures from this lesson does that survive, and which does it not?
2. A node stops answering heartbeats for 10 seconds. List at least three different explanations (from different rungs of the ladder) and say what could go wrong if you wrongly assume it is dead.
3. Why does a quorum of 3 out of 5 prevent two leaders from existing at the same time, even when the network splits in two?

## Further reading

- *Designing Data-Intensive Applications*, Martin Kleppmann, chapter on the trouble with distributed systems
- *Introduction to Reliable and Secure Distributed Programming*, Christian Cachin, Rachid Guerraoui and Luis Rodrigues
- "The Byzantine Generals Problem", Leslie Lamport, Robert Shostak and Marshall Pease
- "Impossibility of Distributed Consensus with One Faulty Process", Fischer, Lynch and Paterson
- "Consensus in the Presence of Partial Synchrony", Dwork, Lynch and Stockmeyer
- "The Unreliable Failure Detectors for Reliable Distributed Systems", Chandra and Toueg
