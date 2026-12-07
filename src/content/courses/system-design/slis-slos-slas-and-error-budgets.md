---
title: SLIs, SLOs, SLAs and Error Budgets
summary: How to turn "the service should be reliable" into numbers you can measure, promise and spend. Covers choosing indicators, setting objectives, burn-rate alerting and error budget policy, with worked arithmetic.
readTime: 30
level: Intermediate
tags: [SLI, SLO, SLA, error-budget, burn-rate, SRE, monitoring]
---

> [!tldr]
> - An **SLI** is a measurement of service quality (for example, the fraction of requests that succeed fast enough). An **SLO** is a target for that measurement over a window. An **SLA** is a contract with consequences if you miss it.
> - The **error budget** is `1 - SLO`: the amount of unreliability you are allowed to spend. It turns arguments about "stability versus new features" into a shared number.
> - Alert on **burn rate** (how fast you are spending the budget), not on raw error counts. And never aim at 100%: it is unaffordable and users cannot tell the difference.

## What you'll learn

- Why "the service should be reliable" is not a useful sentence, and what to say instead.
- The difference between an SLI (a measurement), an SLO (a goal) and an SLA (a contract).
- How to pick good indicators, targets and time windows.
- What an error budget is, how to calculate it in minutes and in requests, and how teams spend it.
- How burn-rate alerts work, so people are woken up only when it matters.
- Why your target can never be better than the services you depend on.

## Before you start

Read [availability](../availability/) first; it explains "nines" (99.9% and so on) and why they add up the way they do. It also helps to have seen [latency, throughput and percentiles](../latency-throughput-and-percentiles/) and [tail latency and why p99 matters](../tail-latency-and-why-p99-matters/). A **percentile** such as "p99" is the value that 99% of measurements are at or below; both lessons explain it in detail. Nothing else is assumed.

## The problem: reliability without numbers is an argument

### Why do we need this?

Imagine a team meeting. Operations says the service is flaky and releases should slow down. Product says customers are waiting for features and releases must speed up. Both are sincere. Neither can prove anything, because nobody has defined what "flaky" means, how flaky is too flaky, or what the service has actually delivered. The loudest voice or the most recent outage wins.

Now imagine the same meeting with an agreed number: "We promise that 99.9% of requests over any 30 days succeed within 300 ms. So far this month we have used 40% of our allowed failures." The conversation changes. If 40% is gone with three weeks left, you can release freely. If 110% is gone, you stop shipping features and fix reliability. The numbers do not remove judgement, but they focus it.

Without them, three things go wrong:

- Teams argue from feelings, so decisions are slow and political.
- Teams either chase perfection (too slow, too costly) or ignore reliability (users leave).
- Nobody can tell whether last quarter's work made anything better.

### What is it?

In plain words: pick a few numbers that say whether users are happy, agree on a target for each, and use the gap to decide what to do next.

Precisely: this is the practice of **service level indicators, objectives and agreements**, popularised by Google's Site Reliability Engineering (SRE) practice and now standard across the industry.

Analogy: think of a pizza restaurant. "Be good at delivery" is vague. "90% of pizzas arrive within 30 minutes" is a measurement and a target. "If we miss it, you get a free pizza" is a contract. A "we may be late 10% of the time" allowance is the error budget.

### How does it work?

The idea has four layers. Meet them in order:

1. **Measure** something users care about (the SLI).
2. **Set a target** for it over a period (the SLO).
3. **Compute the allowed slack** (the error budget).
4. **Make a looser promise** to customers if you must (the SLA).

## The vocabulary

Three levels, from measurement to promise:

| Term | Meaning | Who sees it | Example |
|---|---|---|---|
| **SLI** (service level indicator) | A quantitative measure of some aspect of service quality | Engineers | Proportion of HTTP requests returning non-5xx within 300 ms |
| **SLO** (service level objective) | A target value or range for an SLI over a window | Engineers and product, internal | 99.9% of requests good, over a rolling 30 days |
| **SLA** (service level agreement) | A contract with explicit consequences (credits, refunds, termination rights) if a level is missed | Customers and lawyers | If monthly availability falls below 99.5%, customer receives a 10% credit |
| **Error budget** | The permitted amount of badness: `1 - SLO` | Engineers and product | 0.1% of requests may fail in 30 days |

(A **5xx** response is an HTTP status code in the 500 range, meaning "the server failed". A **4xx** is the caller's mistake, for example "not found".)

Keep the relationship in mind: **indicators feed objectives, and objectives (with a safety margin) back agreements.**

**How to read this diagram:** start at the top with the raw measurement and read down; each layer builds on the one above.

```diagram
caption: Fig 1 - the ladder from measurement to contract. Each layer is looser than the one below it.
layout: col
tier: SLI|what we measure: good events / valid events|compute
step: 1 aim at a target
tier: SLO|internal goal, for example 99.9% over 30 days|traffic
step: 2 spend what is left
tier: Error budget|0.1%: room for failure and change|cache
step: 3 promise less than the target
tier: SLA|customer contract, for example 99.5%, credits if missed|storage
```

Figure 1 in steps:

1. The SLI is the thing you count: good events out of valid events.
2. The SLO is the target for that count.
3. The leftover room under the target is the error budget, which you spend deliberately.
4. The SLA is a looser promise to customers that sits comfortably below the SLO.

## SLIs: choosing what to measure

### Why do we need this?

You cannot set a target for something you do not measure, and you cannot make users happy by watching the wrong dial. A server can show 5% CPU and be completely broken for customers. So the first job is to measure what users actually feel.

### What is it?

In plain words: an SLI is a score that says how well the service is doing right now, usually "what share of requests went well".

Precisely: an SLI is best written as a **ratio** of good events to valid events:

```
SLI = good events / valid events        (a number between 0 and 100%)
```

Analogy: your exam mark is "questions right out of questions asked". A ratio is easy to compare with a pass mark.

Why a ratio? It goes up when things are good, it compares directly with an objective, and it handles scale: it means the same thing whether you serve 10 requests a second or 10,000.

"Valid" excludes events you do not hold yourself responsible for, such as malformed input (HTTP 400s that are the caller's fault) or traffic from a blocked abuser. Be careful, though: labelling too many failures "not our fault" makes the number look good while users suffer.

### How does it work?

Follow these steps to define an SLI:

1. Pick a **user journey** (log in, search, checkout).
2. Decide what counts as a **valid** event for it (for example, every well-formed request).
3. Decide what counts as **good** (for example, non-5xx and under 300 ms).
4. Count both numbers over a window.
5. Divide.

Worked example: in one hour the checkout API receives 10,000 valid requests. 9,950 return success within 300 ms; 30 return errors; 20 succeed but take longer than 300 ms. Good = 9,950, so the SLI is `9,950 / 10,000 = 99.5%`. The slow ones count as bad, just like the errors, because a user waiting 2 seconds is unhappy too.

#### Choosing indicators by the kind of service

Pick indicators from what users care about, not from what is easy to measure. A starting menu:

| Service type | Typical SLIs |
|---|---|
| Request-driven API or website | **Availability** (non-error responses / valid requests), **latency** (fraction of requests faster than a threshold), sometimes **quality** (fraction served with full, not degraded, content) |
| Data pipeline or batch | **Freshness** (fraction of data younger than X), **coverage** (fraction of expected records processed), **correctness** (fraction of outputs that pass validation), **throughput** |
| Storage | **Durability** (fraction of objects not lost), availability of reads and writes, latency |
| Streaming or messaging | Delivery latency, fraction of messages delivered, end-to-end lag |
| Interactive client applications | Crash-free sessions, time to interactive |

Two practical rules:

1. **Measure as close to the user as practical.** A server-side counter misses requests that never arrived because the load balancer or DNS was broken. A synthetic probe (a test client you run yourself) or client-side telemetry sees what users see. Many teams measure at the load balancer, which includes most of the infrastructure while staying cheap.
2. **Use latency thresholds and percentiles, not averages.** Suppose 99% of requests take 50 ms and 1% take 10 seconds. The average is `0.99 x 50 + 0.01 x 10,000 = 49.5 + 100 = 149.5`, about 150 ms. That looks fine, yet one user in a hundred waits ten seconds. The right SLI is "fraction of requests completing within 300 ms", possibly with two thresholds (a good one and a tolerable one). See [tail latency and why p99 matters](../tail-latency-and-why-p99-matters/).

> [!note]
> A latency SLO written as "99% of requests complete within 300 ms" is exactly equivalent to "the p99 is under 300 ms". The ratio form lets you combine latency and errors in one budget: a request that is too slow counts as bad, just like one that errors.

#### Good SLIs are few

A common mistake is to define dozens of SLIs. Choose a handful (often two to four) per user-facing journey. If too many things can be "red", people stop paying attention. Typical practice: measure many things, but have SLOs only for those that reflect user pain.

### Going deeper: request-based versus time-based SLIs

Two ways to count, with different trade-offs:

- **Request-based:** `good requests / total requests`. It weights busy periods more heavily, which matches user impact, and it handles partial outages gracefully.
- **Time-based (window-based):** divide time into slices (say one minute) and call a slice "good" if some condition held (for instance, the success rate in that minute exceeded 99%). Availability = good minutes / total minutes. Simple to explain and to put in contracts. But a minute with a 2% error rate at 3 a.m. counts the same as the same minute at peak, and a 100% outage during a minute with no traffic is invisible.

## SLOs: choosing targets

### Why do we need this?

An SLI tells you where you are. It does not tell you whether that is good enough. Without a target, nobody knows whether 99.5% is a triumph or a disaster. A target also gives everybody the same finish line, so teams stop arguing about feelings.

### What is it?

In plain words: an SLO is "we want this score to be at least X, measured over this period".

Precisely: an SLO has three parts: the SLI, the **target**, and the **window**.

> Example: *99.9% of valid requests return a non-5xx response within 300 ms, measured over a rolling 30 days.*

Analogy: "I want to run 5 km in under 30 minutes, judged on my last four weeks of runs". The measurement is the run time, the target is 30 minutes, the window is four weeks.

### How does it work?

#### The window

- **Rolling windows** (the last 30 days, evaluated continuously) match user experience: bad events fade out gradually.
- **Calendar windows** (this month) align with business reporting and contracts, but the budget resets abruptly, which can encourage risky releases at the start of a new month.

Shorter windows (a week) respond faster to trouble; longer windows (a quarter) smooth out noise. Many teams use 28 or 30 days.

#### How to pick the number

There is no formula, but there are principles:

1. **Start from user need, not from capability.** Ask what level of failure users would notice and care about, and set the SLO slightly better than that.
2. **Look at what you currently deliver.** If you have measured 99.95% over the last quarter, promising 99.99% is fantasy without investment; promising 99.5% is a chance to relax unnecessarily.
3. **Do not exceed your dependencies.** A service cannot be more available than its hard dependencies in series (see the composition section below).
4. **Make it achievable but tight enough to matter.** An SLO met 100% of the time, with no budget ever spent, is probably too loose, and means you could have shipped faster.
5. **Remember user-side noise.** Users' devices, Wi-Fi and internet providers fail regularly. Going beyond that level of availability gives little perceived benefit.

> [!warn]
> Do not set the SLO at 100%. It is impossible (even the dependencies you do not control, such as the internet, will not allow it), and it implies an error budget of zero, meaning you can never ship any change that carries any risk. Each additional nine costs far more than the last while users notice less. Pick the smallest number that keeps users happy.

#### Internal SLOs tighter than external SLAs

Because an SLA has financial teeth, you want to notice trouble well before you breach it. Set your internal SLO stricter than the SLA: promise customers 99.5% but target 99.9% internally. The gap is your **safety margin**. When the SLO is threatened, you act; you rarely approach the SLA.

## Error budgets

### Why do we need this?

Developers want to ship changes. Every change carries some risk. Operations wants stability. If the only rule is "do not break things", nothing ships. If the only rule is "ship fast", things break constantly. You need a fair, shared way to answer: "how much risk can we afford this month?"

### What is it?

In plain words: the error budget is the amount of failure your target allows. It is slack you are allowed to use up.

Precisely: the error budget is the complement of the SLO:

```
Error budget = 1 - SLO
```

An SLO of 99.9% leaves a budget of 0.1%. The budget is the amount of unreliability you are *allowed* to have, and the key insight is that **it is a resource to be spent deliberately**. Spending it is not failure. You spend it on deployments that occasionally break things, on experiments, on maintenance, on dependency outages beyond your control.

Analogy: a monthly phone data allowance. You are not expected to use zero. You are expected to use it wisely, and not run out on day ten.

### How does it work?

There are two equivalent ways to express the budget.

**As time** (for time-based SLOs):

```
Budget in minutes = (1 - SLO) x minutes in window
99.9% over 30 days: 0.001 x 43,200 = 43.2 minutes
99.95%: 21.6 minutes      99.99%: 4.32 minutes
```

(A 30-day window has `30 x 24 x 60 = 43,200` minutes.)

**As events** (for request-based SLOs):

```
Budget in bad events = (1 - SLO) x expected valid events
```

Worked example, step by step:

1. A service averages 100 requests per second.
2. A 30-day window has `30 x 24 x 60 x 60 = 2,592,000` seconds.
3. Total requests: `100 x 2,592,000 = 259,200,000` (259.2 million).
4. With a 99.9% SLO, the allowed failure share is `0.001`.
5. Budget: `0.001 x 259,200,000 = 259,200` failed requests.

Now a bad deployment causes a full outage for 10 minutes (600 seconds) at the same 100 requests per second:

```
Failed requests = 600 x 100 = 60,000
Share of budget consumed = 60,000 / 259,200 = 23.1%
```

One ten-minute outage uses about a quarter of the month's budget. Two more of the same would exhaust it. A partial incident that fails 5% of requests for two hours (7,200 s) uses `0.05 x 7,200 x 100 = 36,000` requests, or `36,000 / 259,200 = 13.9%`.

Note how request-based counting treats peak hours: the same ten-minute outage at 300 requests per second burns `600 x 300 = 180,000` failures, which is `180,000 / 259,200 = 69%` of that same budget, because more users were affected.

### What the budget is for

The budget links reliability to speed of change:

- **Budget remaining:** ship new features, run risky migrations and experiments. The team has earned room to take risks.
- **Budget nearly or fully spent:** freeze risky changes, spend engineering time on reliability work (better rollouts, fixing the causes of recent incidents) until the budget recovers.

This is formalised in an **error budget policy**, agreed in advance by engineering and product leadership, so nobody has to negotiate in the middle of a crisis. A typical policy:

| Budget state (30-day window) | Action |
|---|---|
| More than 50% remaining | Normal release cadence |
| 25-50% remaining | Increase review and testing for risky changes; prefer small releases |
| Under 25% remaining | Only low-risk changes and reliability fixes; require sign-off for others |
| Exhausted (over 100% used) | Feature releases paused; all effort on reliability until back within SLO; post-incident review required |
| A single incident consumed over 20% of the budget | Mandatory post-incident review with follow-up actions tracked |

The policy aligns incentives: developers who want to ship have a reason to care about stability because instability stops shipping, and operations teams are not the sole guardians of stability.

**How to read this diagram:** follow the arrows from real users, through the measurement, to a decision about what the team does next.

```diagram
caption: Fig 2 - the error budget loop. Measurement drives decisions about shipping versus fixing.
tier: Users|real traffic|client
step: 1 measured as
tier: SLI|good / valid events|compute
step: 2 compared with
tier: SLO and budget|how much is left|cache
step: 3 policy decides
tier: Ship features|budget available|traffic ; Fix reliability|budget exhausted|down
```

Figure 2 in steps:

1. Real traffic is turned into an SLI (good events over valid events).
2. The SLI is compared with the SLO, which shows how much budget is left.
3. The pre-agreed policy picks the path: ship features while budget remains, switch to reliability work when it is gone.

## Alerting on burn rate

### Why do we need this?

You now have a budget. The next question is when to wake a human. The naive approach is "page when the error rate exceeds 0.1%". It has two flaws:

- It fires on a brief blip that consumes almost nothing, so people learn to ignore pages.
- It is too slow (or silent) for a gentle but sustained problem that will quietly exhaust the whole budget within a week.

You want an alert whose urgency matches the *danger to the budget*.

### What is it?

In plain words: burn rate is the speed at which you are using up the budget, compared with the speed that would use it up exactly by the end of the window.

Precisely:

```
Burn rate = (observed error rate) / (allowed error rate = 1 - SLO)
```

Analogy: a car's fuel. Burn rate 1 means you are using fuel at the pace that gets you exactly to your destination with an empty tank. Burn rate 10 means you will run dry at one tenth of the journey.

- Burn rate **1**: at this pace you will spend exactly 100% of the budget at the end of the window. Sustainable.
- Burn rate **10**: you are spending ten times too fast; the budget is gone in one tenth of the window (3 days for a 30-day window).
- Burn rate **0**: no errors.

### How does it work?

Worked example, step by step:

1. SLO 99.9%, so the allowed error rate is 0.1%.
2. Right now 1.44% of requests are failing.
3. Burn rate = `1.44 / 0.1 = 14.4`.
4. A 30-day window has 720 hours, so at this pace the whole budget is gone in `720 / 14.4 = 50` hours.
5. The fraction of the budget used in one hour at burn rate 14.4 is `14.4 / 720 = 2%`.

This yields a method: **page when a large fraction of the budget is spent within a short time; open a ticket when a smaller fraction is being spent steadily.** A widely cited scheme from Google's *Site Reliability Workbook* uses multiple windows and thresholds:

| Severity | Burn rate | Long window | Short window | Budget consumed if it persists for the long window |
|---|---|---|---|---|
| Page | 14.4 | 1 hour | 5 minutes | 2% |
| Page | 6 | 6 hours | 30 minutes | 5% |
| Ticket | 1 | 3 days | 6 hours | 10% |

Check one row: burn rate 6 for 6 hours consumes `6 x 6 / 720 = 5%`. Burn rate 1 for 3 days (72 hours) consumes `72 / 720 = 10%`.

Why two windows? The **short window** is a second condition ("and the problem is still happening now"), so an alert resets quickly after a fix instead of staying red for the rest of the long window. The long window guards against flapping on brief spikes. The alert fires only when both are over the threshold.

**How to read this diagram:** the error ratio on the left is turned into a burn rate, then routed to either a page or a ticket depending on how fast and how long.

```diagram
caption: Fig 3 - burn-rate alerting. A fast burn pages immediately; a slow burn creates a ticket; both are measured relative to the same budget.
tier: Error ratio|measured per window|compute
step: 1 divide by allowed ratio
tier: Burn rate|speed of spending the budget|cache
step: 2 high and sustained
tier: Page on-call|burn 14.4 for 1 h, 6 for 6 h|down
step: 3 low but steady
tier: Open ticket|burn 1 for 3 days|queue
```

Figure 3 in steps:

1. Measure the error ratio over a window.
2. Divide by the allowed ratio (`1 - SLO`) to get the burn rate.
3. If the burn rate is high and has lasted, page the on-call engineer.
4. If it is low but steady, open a ticket for working hours.

> [!example]
> Suppose the 30-day SLO is 99.9% and an upstream dependency starts failing 0.5% of your requests at 10:00. Burn rate is `0.5 / 0.1 = 5`. That is below the 6 and 14.4 paging thresholds, so no one is paged. But at burn rate 5 the whole budget disappears in `720 / 5 = 144` hours, six days. The ticket rule fires once the 3-day average burn reaches 1, which at a steady burn of 5 takes `72 / 5 = 14.4` hours, with roughly 10% of the budget gone by then. Someone looks at it the next morning and fixes it, well before the budget is lost. A raw "error rate above 0.1%" alert would have fired instantly at 10:00 and woken somebody, and then likely been silenced as noise, since nothing was on fire. Burn-rate alerting matches urgency to consequence.

## SLAs: when there are consequences

### Why do we need this?

Customers who pay for a service want something they can rely on in writing. "We try our best" is not good enough for a business that depends on you. At the same time, you cannot promise the number you aim for internally, or one bad week would cost you money.

### What is it?

In plain words: an SLA is a written promise to customers, with a penalty if you break it.

Precisely: an **SLA** is a promise, often in a contract, with specified remedies: service credits, refunds, termination rights.

Analogy: a courier that promises "next-day delivery or your money back". That is an SLA. Inside the company, the manager tells staff "aim to deliver 98% on time". That is the SLO, and it is tighter than the public promise.

### How does it work?

Differences from an SLO:

| | SLO | SLA |
|---|---|---|
| Audience | Internal | External customers |
| Consequence of missing | Slower releases, extra reliability work | Money, reputation, legal |
| Strictness | Tighter | Looser (a safety margin below the SLO) |
| Flexibility | Adjusted as needed | Changed through contract |
| Owner | Engineering and product | Business, legal and engineering |

Features of well-written SLAs:

- A precise **definition of availability**: what counts as down (for instance, error rate over some threshold for a defined interval), which component, which region.
- **Exclusions**: scheduled maintenance, customer-caused errors, force majeure (events outside anyone's control), failures of third parties.
- **Measurement**: who measures, with what tool, and how a customer claims a credit (many cloud providers require the customer to file a claim).
- **Remedies**: typically *credits* scaled to the shortfall (a small percentage for falling below the committed level and a larger one for a much worse level), usually capped well below what the customer actually lost. An SLA is not insurance.

Public cloud providers publish SLAs per service, with a commitment on monthly availability and tiered credits. They often require the *customer* to deploy across multiple zones to qualify for the higher level, which shows how SLAs encode architectural assumptions.

## Composing SLOs across dependencies

### Why do we need this?

Your service rarely stands alone. It calls a database, a login service and a payment provider. If any of them is down, your request fails. So your promise cannot be better than theirs.

### What is it?

In plain words: when a request needs several services to *all* work, the chance that all work is lower than the chance of any one of them.

Precisely: for hard dependencies in series, multiply their availabilities:

```
SLO(service) <= product of SLO(hard dependencies)  (approximately)
```

Analogy: a chain of three links, each 99.9% likely to hold. The chain is weaker than any single link.

### How does it work?

Worked example. Your API needs a database (99.95%), an auth service (99.9%) and a payment provider (99.9%) for every checkout request. Steps:

1. Convert to decimals: `0.9995`, `0.999`, `0.999`.
2. Multiply the first two: `0.9995 x 0.999 = 0.9985` (about).
3. Multiply by the third: `0.9985 x 0.999 = 0.9975`.
4. So the best you can promise is 99.75%, even if your own code never fails.

Promising 99.9% for checkout would be dishonest. Your options: raise dependency quality, cache auth tokens so brief auth outages are invisible, queue payments asynchronously, or degrade gracefully. See [graceful degradation](../graceful-degradation/).

For internal platform teams, it helps to set **SLOs with their consumers**, so dependencies advertise what they actually deliver and you can see which dependency is eating your budget.

## Setting this up in practice: a recipe

1. **List user journeys** (log in, search, checkout, upload).
2. **For each, choose SLIs**: availability and latency at minimum. Define "good" and "valid" events precisely and write them down.
3. **Instrument and measure** for a few weeks before committing. Use real traffic.
4. **Set SLOs** from user need and observed performance; choose a rolling 28 or 30-day window.
5. **Compute the error budget** in both events and minutes and display it on a dashboard with the remaining budget and recent burn rate.
6. **Define the error budget policy** with product and engineering leadership and get it signed off.
7. **Set up burn-rate alerts** with multiple windows. Retire old threshold alerts that duplicate them.
8. **Review regularly**: quarterly, check whether the SLOs still match user expectations, and tune.

## Failure modes and pitfalls

- **Measuring what is easy rather than what matters.** CPU utilisation and server up/down are not SLIs. If the SLI can be green while users are unhappy, it is wrong.
- **Averages instead of distributions.** Mean latency hides tail pain.
- **SLO as a stick.** If missing the SLO leads to blame, teams game the number (reclassifying failures as "invalid", choosing lenient thresholds). The SLO is a tool for decisions, not for punishment.
- **Too many SLOs.** No one knows which matter. Keep the set small and user-centred.
- **SLO equals SLA.** No safety margin, so a bad week means a penalty.
- **Never spending the budget.** Consistently beating the SLO by a wide margin signals that you are too cautious: you could release faster or run with less redundancy. Or that the SLO is not demanding enough to matter.
- **Ignoring the long tail of causes.** The budget is spent by many small causes. Track where it goes, with attribution by cause (deploy, dependency, capacity, infrastructure).
- **A flat budget for everyone.** Different features or customers may deserve different SLOs; internal batch jobs and the checkout flow should not share a target.
- **Excluding too much.** Counting only "our fault" failures undermines trust; users do not care whose fault it is.
- **Window effects.** Calendar-month budgets reset, so teams may rush risky releases right after a reset or hide incidents in the last days. Rolling windows avoid the cliff.

## Common misconceptions

- **"SLO and SLA are the same."** The SLA is the contract; the SLO is the (tighter) internal goal.
- **"Higher is always better."** An SLO has a cost; the best target is the lowest one that keeps users satisfied.
- **"Error budgets mean we are allowed to be unreliable."** They mean unreliability is bounded and measured, and that perfect reliability is neither achievable nor desirable.
- **"Availability is an SLI."** It is one candidate; latency, freshness, correctness and durability can all be SLIs too.
- **"Alert whenever errors occur."** That produces noise. Alert when the budget is at risk.
- **"One nine more is just more of the same."** Each nine costs roughly an order of magnitude more effort in redundancy, testing and process.

> [!analogy]
> A school pass mark works like this. The SLI is your score on each test. The SLO is the pass mark you aim for (say 80%). The error budget is the marks you can drop and still pass. The SLA is the promise the school makes to parents ("90% of pupils will reach grade level"), set a little below what teachers privately aim for, so a rough year does not break the promise.

> [!tip]
> **Interview angle.** When asked how you would make a design reliable, close the loop with measurement: "I would define an availability SLI at the load balancer, say good responses within 300 ms over valid requests, set a 99.9% 30-day SLO, which gives about 43 minutes or 0.1% of requests of budget, and alert on burn rate with a fast window (14.4 over 1 hour) and a slow one." Then state the policy: "if the budget is exhausted, we freeze risky releases." Mentioning that the SLA is looser than the SLO, and that your SLO is bounded by the product of your hard dependencies, shows maturity.

## Recap in plain words

- An SLI is a score: good events divided by valid events.
- An SLO is the target for that score over a period, such as 99.9% over 30 days.
- An SLA is a written customer promise with a penalty. Keep it looser than the SLO.
- The error budget is `1 - SLO`. For 99.9% over 30 days that is 43.2 minutes, or 0.1% of requests.
- Treat the budget as something to spend: ship while there is plenty, fix reliability when it is gone.
- Burn rate says how fast you are spending it. Page for fast burns, ticket for slow ones.
- Use two time windows in an alert, so it fires on real trouble and clears when the problem is fixed.
- Your target cannot beat the services you depend on, and 100% is never the right goal.

## Key takeaways

- SLI is the measurement (good events over valid events), SLO is the target over a window, SLA is the external contract with penalties. The SLO should be tighter than the SLA.
- The error budget is `1 - SLO`. For 99.9% over 30 days that is 43.2 minutes, or 0.1% of requests; for 259.2 million requests it is 259,200 failures.
- Spend the budget deliberately on releases and experiments; when it runs out, shift to reliability work under a pre-agreed policy.
- Alert on burn rate with multiple windows: for example, burn rate 14.4 over one hour consumes 2% of a 30-day budget and pages; burn rate 1 over three days opens a ticket.
- Choose a few user-centred SLIs, measure close to the user, use thresholds on percentiles rather than averages, and never target 100%.
- Your SLO cannot exceed the product of your hard dependencies; decouple them or degrade gracefully.

## Check yourself

1. Pick a service you use daily (a food delivery app, a bank app). Write one SLI for it in the form "good events / valid events". What counts as good? What counts as valid?
2. Your SLO is 99.95% over 30 days. How many minutes of full outage can you afford, and what would you do when 80% of that is gone with 10 days left?
3. A teammate wants to alert whenever the error rate goes above the SLO's allowed rate for even a minute. What problems would that cause, and what would you suggest instead?

## Further reading

- *Site Reliability Engineering*, Betsy Beyer, Chris Jones, Jennifer Petoff and Niall Richard Murphy (eds.), chapters on service level objectives and embracing risk
- *The Site Reliability Workbook*, Betsy Beyer et al. (eds.), chapters on implementing SLOs and alerting on SLOs
- *Implementing Service Level Objectives*, Alex Hidalgo
- *Designing Data-Intensive Applications*, Martin Kleppmann, discussion of response time percentiles and SLAs
- *Accelerate*, Nicole Forsgren, Jez Humble and Gene Kim, on measuring delivery performance
