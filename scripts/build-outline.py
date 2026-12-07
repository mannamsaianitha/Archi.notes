#!/usr/bin/env python3
"""Source of truth for the System Design course structure.
Run:  python3 scripts/build-outline.py   -> writes outline.json, course.json stages and CURRICULUM.md
"""
import json, re, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
COURSE = ROOT / "src/content/courses/system-design"

def slug(t):
    return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-")

def design(name, extra=()):
    base = [f"{name}: Requirements and Scope", f"{name}: Estimation", f"{name}: High-Level Design",
            f"{name}: Deep Dive", f"{name}: Trade-offs and Evaluation"]
    return base[:3] + list(extra) + base[3:]

# (part title, blurb, [ (module title, summary, [lesson titles]) ])
PARTS = [
 ("Foundations", "The vocabulary, maths and mental models every later module leans on.", [
  ("Start Here: Thinking in Systems", "What system design is, and a repeatable method for tackling any design.", [
    "Introduction to Modern System Design", "Requirements: Functional and Non-Functional", "A Repeatable Framework for Any Design", "How to Use These Notes"]),
  ("Networking Essentials", "How machines actually talk, so you can choose protocols with reasons.", [
    "How Data Travels: IP and the Network Stack", "TCP vs UDP", "HTTP from 1.1 to 3", "TLS and the HTTPS Handshake", "REST APIs", "RPC and gRPC",
    "GraphQL", "Real-Time Communication: Polling, SSE and WebSockets", "API Design: Pagination, Versioning and Idempotency Keys"]),
  ("Scalability and Performance", "Measuring speed and growth honestly, and finding the real bottleneck.", [
    "Latency, Throughput and Percentiles", "Scalability", "Vertical vs Horizontal Scaling", "Finding the Bottleneck", "Tail Latency and Why p99 Matters"]),
  ("Reliability and Availability", "Designing so that failure is expected, contained and recoverable.", [
    "Availability", "Reliability", "Fault Tolerance", "Maintainability", "The Spectrum of Failure Models", "Redundancy and Failover",
    "SLIs, SLOs, SLAs and Error Budgets"]),
  ("Consistency, Time and CAP", "What \"correct\" means when data lives on many machines.", [
    "The Spectrum of Consistency Models", "The CAP Theorem", "PACELC: The Trade-off Even Without Partitions", "Eventual Consistency and CRDTs",
    "Time, Clocks and Ordering of Events", "Idempotency and the Exactly-Once Myth"]),
  ("Back-of-the-Envelope Estimation", "Turn vague scale into numbers you can design against.", [
    "Powers of Two and Latency Numbers", "Estimating QPS, Storage and Bandwidth", "Estimating Servers and Cache Size", "Worked Examples", "Common Estimation Mistakes"]),
 ]),
 ("Data", "Where data lives, how it is stored, copied, split and kept correct.", [
  ("Data Models and Choosing a Database", "Relational, document, wide-column, graph, time-series and vector: when each fits.", [
    "Relational Databases", "Document Databases", "Key-Value and Wide-Column Stores", "Graph Databases", "Time-Series Databases", "Vector Databases", "How to Choose a Database"]),
  ("Storage Engines and Indexing", "What happens on disk, and why reads and writes cost what they cost.", [
    "B-Trees", "LSM Trees and SSTables", "Indexes and Query Plans", "Column Stores and OLAP", "Bloom Filters"]),
  ("Replication", "Keeping copies of data for availability and read scale.", [
    "Why Replicate", "Leader–Follower Replication", "Multi-Leader Replication", "Leaderless Replication and Quorums", "Replication Lag and Its Anomalies", "Failover and Split Brain"]),
  ("Partitioning and Sharding", "Splitting data across machines without creating hot spots.", [
    "Why Partition", "Range and Hash Partitioning", "Consistent Hashing", "Hot Spots and Rebalancing", "Secondary Indexes in a Sharded Database", "Routing Requests to the Right Shard"]),
  ("Transactions", "What ACID really promises, and what isolation levels really prevent.", [
    "ACID, Honestly", "Isolation Levels", "MVCC and Snapshot Isolation", "Locking and Optimistic Concurrency", "Write Skew and Phantoms"]),
  ("Consensus and Coordination", "How machines agree on one answer even when some of them fail.", [
    "Why Consensus Is Hard", "Leader Election", "Raft, Step by Step", "Paxos Intuition", "ZooKeeper and etcd", "Distributed Locks and Fencing Tokens"]),
  ("Distributed Transactions", "Keeping several services and databases consistent without one big lock.", [
    "Two-Phase Commit", "The Saga Pattern", "The Transactional Outbox and Change Data Capture", "Exactly-Once Processing in Practice", "Idempotent Consumers"]),
 ]),
 ("Building Blocks", "The reusable components every large system is assembled from.", [
  ("Introduction to Building Blocks", "The toolbox, and how the blocks fit together.", [
    "Introduction to Building Blocks for Modern System Design", "How the Blocks Fit Together"]),
  ("Domain Name System", "Turning names into addresses, and steering traffic with it.", [
    "Introduction to Domain Name System (DNS)", "How the Domain Name System Works", "DNS Records and Routing Policies", "DNS at Scale"]),
  ("Load Balancers", "Spreading traffic across servers locally and globally.", [
    "Introduction to Load Balancers", "Load-Balancing Algorithms", "Layer 4 vs Layer 7", "Global and Local Load Balancing", "Keeping the Load Balancer Highly Available"]),
  ("Reverse Proxies and API Gateways", "The front door of a system: routing, auth and protection at the edge.", [
    "Forward and Reverse Proxies", "The API Gateway", "Authentication and Throttling at the Edge", "Backend-for-Frontend"]),
  ("Content Delivery Networks", "Serving content from near the user.", [
    "Why a CDN", "Push vs Pull CDNs", "Design of a CDN", "Cache Invalidation at the Edge", "Edge Compute"]),
  ("Caching", "Trading memory for speed, and the bugs that come with it.", [
    "Caching 101", "Cache-Aside, Read-Through and Write-Through", "Write-Back and Write-Around", "Eviction Policies", "Cache Invalidation",
    "Design of a Distributed Cache", "Memcached vs Redis", "Cache Stampede, Penetration and Avalanche"]),
  ("Key-Value Store", "Designing a Dynamo-style store from first principles.", [
    "Requirements of a Key-Value Store", "Design of a Key-Value Store", "Scalability and Replication", "Versioning and Conflict Resolution", "Failure Detection and Recovery"]),
  ("Blob and Object Storage", "Storing huge unstructured files durably and cheaply.", [
    "Requirements of a Blob Store", "Design of a Blob Store", "Durability, Erasure Coding and Tiering", "Evaluation of a Blob Store"]),
  ("Messaging Queues", "Decoupling producers from consumers.", [
    "Why Queues", "Requirements of a Distributed Messaging Queue", "Design of a Distributed Messaging Queue", "Delivery Guarantees and Ordering",
    "Dead-Letter Queues, Retries and Backpressure", "Evaluation of a Messaging Queue"]),
  ("Pub-Sub and Event Streaming", "Many consumers, replayable logs and Kafka-style design.", [
    "Introduction to Pub-Sub", "Design of a Pub-Sub System", "Logs, Partitions and Consumer Groups", "Event Streaming vs Queues"]),
  ("Stream and Batch Processing", "Turning event firehoses and big datasets into answers.", [
    "Batch Processing and MapReduce", "Stream Processing", "Windowing and Late Data", "Lambda and Kappa Architectures", "Data Lakes and Warehouses"]),
  ("Rate Limiter", "Protecting a service from too much traffic.", [
    "Requirements of a Rate Limiter", "Rate-Limiting Algorithms", "Design of a Distributed Rate Limiter", "Evaluation of a Rate Limiter"]),
  ("Unique ID Generation (Sequencer)", "Producing unique, sortable identifiers at scale.", [
    "Why Unique IDs Are Hard", "Design of a Unique ID Generator", "Unique IDs with Causality"]),
  ("Distributed Task Scheduler", "Running the right job at the right time exactly once.", [
    "Requirements of a Task Scheduler", "Design of a Distributed Task Scheduler", "Failures, Retries and Idempotent Jobs", "Evaluation of a Task Scheduler"]),
  ("Counting at Scale", "Sharded counters and probabilistic data structures.", [
    "The Problem with Hot Counters", "Design of Sharded Counters", "HyperLogLog", "Count-Min Sketch", "Top-K and Heavy Hitters"]),
  ("Distributed Search", "Indexing and querying text across many machines.", [
    "Requirements of a Search System", "Inverted Indexes", "Design of a Distributed Search", "Scaling Search and Indexing", "Ranking and Relevance Basics"]),
  ("Geospatial Indexing", "Finding things near a point on Earth.", [
    "Why Location Queries Are Hard", "Geohash", "Quadtrees", "S2 and H3 Cells", "Choosing a Spatial Index"]),
  ("Service Discovery and Configuration", "How services find each other and share settings.", [
    "Service Discovery", "Client-Side vs Server-Side Discovery", "Health Checks and Heartbeats", "Distributed Configuration and Feature Flags"]),
  ("Observability: Monitoring, Logging and Tracing", "Seeing inside a running distributed system.", [
    "Introduction to Distributed Monitoring", "Metrics, Logs and Traces", "Design of a Monitoring System", "Design of a Distributed Logging Service",
    "Distributed Tracing", "Monitoring Client-Side Errors", "Alerting Without Noise"]),
 ]),
 ("Architecture Patterns", "How the blocks are arranged into whole systems that survive in production.", [
  ("Monoliths and Microservices", "Choosing service boundaries, and the cost of choosing wrong.", [
    "Monolith vs Microservices", "Service Boundaries and Domain-Driven Design", "Communication Between Services", "The Service Mesh"]),
  ("Event-Driven Architecture", "Systems that react to facts instead of calling each other.", [
    "Event-Driven Design", "CQRS", "Event Sourcing", "Choreography vs Orchestration"]),
  ("Resilience Patterns", "Staying up when dependencies are down.", [
    "Timeouts and Retries with Backoff", "Circuit Breakers", "Bulkheads and Isolation", "Backpressure and Load Shedding", "Graceful Degradation"]),
  ("Security for System Designers", "The security questions every design should answer.", [
    "Authentication and Authorization", "OAuth 2.0 and OpenID Connect", "Sessions, Cookies and JWTs", "Encryption in Transit and at Rest", "Secrets, Abuse and DDoS Basics"]),
  ("Deployment, Operations and Disaster Recovery", "Shipping changes safely and recovering from disasters.", [
    "Rolling, Blue-Green and Canary Releases", "Multi-Region Architectures", "Backups, RPO and RTO", "Capacity Planning and Autoscaling", "Infrastructure as Code"]),
 ]),
 ("AI Building Blocks", "The new components modern systems add: models, embeddings and retrieval.", [
  ("AI Building Blocks for System Design", "Treating models as components with latency, cost and failure modes.", [
    "Models as Components in a System", "Ranking, Prediction and Classification Pipelines", "Tokens, Context Windows and Generation", "Embeddings and Retrieval",
    "Retrieval-Augmented Generation", "Serving Models within Latency and Cost Budgets", "Evaluating and Protecting AI Features"]),
 ]),
 ("Design Problems", "Real products designed end to end, using every block above.", [
  ("Design YouTube", "Video upload, processing and streaming at global scale.", design("YouTube", ["YouTube: Video Processing Pipeline"])),
  ("Design Quora", "Questions, answers, feeds and search.", design("Quora")),
  ("Design Google Maps", "Map tiles, routing and live traffic.", design("Google Maps", ["Google Maps: Routing"])),
  ("Design a Proximity Service (Yelp)", "Finding nearby places quickly.", design("Proximity Service")),
  ("Design Uber", "Matching riders and drivers in real time.", design("Uber", ["Uber: Location Tracking and Matching"])),
  ("Design Twitter", "Timelines, fan-out and trends.", design("Twitter")),
  ("Design a Newsfeed System", "Ranking and assembling a personal feed.", design("Newsfeed")),
  ("Design Instagram", "Photo sharing, feeds and stories.", design("Instagram")),
  ("Design a URL Shortener", "Short links, redirects and analytics.", design("URL Shortener")),
  ("Design a Web Crawler", "Crawling the web politely and at scale.", design("Web Crawler")),
  ("Design WhatsApp", "Real-time messaging with delivery guarantees.", design("WhatsApp", ["WhatsApp: Message Delivery and Presence"])),
  ("Design Typeahead Suggestions", "Autocomplete in milliseconds.", design("Typeahead")),
  ("Design Google Docs", "Real-time collaborative editing.", design("Google Docs", ["Google Docs: Operational Transform and CRDTs"])),
  ("Design Dropbox", "File sync across devices.", design("Dropbox")),
  ("Design a Ticket Booking System", "Handling contention for scarce seats.", design("Ticket Booking")),
  ("Design a Deployment System", "Rolling code out to thousands of machines.", design("Deployment System")),
  ("Design a Payment System", "Moving money correctly.", design("Payment System", ["Payment System: Reconciliation"])),
  ("Design a Coding-Contest Platform (LeetCode)", "Running untrusted code safely at scale.", design("Coding-Contest Platform")),
  ("Design Google Calendar", "Events, invites and reminders.", design("Google Calendar")),
  ("Design a Metrics and Alerting System", "Collecting, storing and alerting on metrics.", design("Metrics and Alerting")),
  ("Design a ChatGPT-Style System", "Serving large language models to millions.", design("ChatGPT System")),
  ("Design a Data Infrastructure System", "Pipelines from raw events to analytics.", design("Data Infrastructure")),
  ("Design an LLM-Powered Support Bot", "Retrieval, guardrails and escalation.", design("Support Bot")),
  ("Design an AI Code Assistant", "Low-latency completions with context.", design("Code Assistant")),
 ]),
 ("Interview Playbook", "Turning knowledge into a clear, confident interview performance.", [
  ("Lessons from Real System Failures", "What famous outages teach about design.", [
    "Anatomy of an Outage", "Cascading Failures", "Configuration and Deployment Failures", "Data Loss and Corruption Stories"]),
  ("The System Design Interview Playbook", "A practical guide to the interview itself.", [
    "How the Interview Is Scored", "Structuring Your 45 Minutes", "Communicating Trade-offs", "Handling Follow-Ups and Curveballs", "Common Mistakes and How to Avoid Them", "A Study Plan"]),
 ]),
]

def main():
    chapters, stages, n = [], [], 0
    cur = {}
    for ptitle, pblurb, mods in PARTS:
        nums = []
        for mtitle, msum, lessons in mods:
            n += 1; nums.append(n)
            seen = set(); ls = []
            for t in lessons:
                s = slug(t)
                assert s not in seen, s; seen.add(s)
                ls.append({"slug": s, "title": t})
            chapters.append({"number": n, "title": mtitle, "slug": slug(mtitle), "summary": msum, "lessons": ls})
        stages.append({"title": ptitle, "blurb": pblurb, "chapters": nums})
    allslugs = [l["slug"] for c in chapters for l in c["lessons"]]
    dupes = {s for s in allslugs if allslugs.count(s) > 1}
    assert not dupes, dupes
    (COURSE / "outline.json").write_text(json.dumps(chapters, indent=1, ensure_ascii=False) + "\n")
    meta = json.loads((COURSE / "course.json").read_text())
    meta["stages"] = stages
    (COURSE / "course.json").write_text(json.dumps(meta, indent=2, ensure_ascii=False) + "\n")
    md = ["# System Design — Curriculum", "", f"{len(chapters)} modules · {len(allslugs)} lessons", ""]
    for st in stages:
        md += [f"## Part: {st['title']}", f"_{st['blurb']}_", ""]
        for c in chapters:
            if c["number"] in st["chapters"]:
                md += [f"### {c['number']}. {c['title']}", f"{c['summary']}", ""] + [f"- {l['title']}" for l in c["lessons"]] + [""]
    (ROOT / "CURRICULUM.md").write_text("\n".join(md))
    print(len(chapters), "modules,", len(allslugs), "lessons")

main()
