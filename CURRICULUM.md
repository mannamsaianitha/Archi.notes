# System Design — Curriculum

64 modules · 331 lessons

## Part: Foundations
_The vocabulary, maths and mental models every later module leans on._

### 1. Start Here: Thinking in Systems
What system design is, and a repeatable method for tackling any design.

- Introduction to Modern System Design
- Requirements: Functional and Non-Functional
- A Repeatable Framework for Any Design
- How to Use These Notes

### 2. Networking Essentials
How machines actually talk, so you can choose protocols with reasons.

- How Data Travels: IP and the Network Stack
- TCP vs UDP
- HTTP from 1.1 to 3
- TLS and the HTTPS Handshake
- REST APIs
- RPC and gRPC
- GraphQL
- Real-Time Communication: Polling, SSE and WebSockets
- API Design: Pagination, Versioning and Idempotency Keys

### 3. Scalability and Performance
Measuring speed and growth honestly, and finding the real bottleneck.

- Latency, Throughput and Percentiles
- Scalability
- Vertical vs Horizontal Scaling
- Finding the Bottleneck
- Tail Latency and Why p99 Matters

### 4. Reliability and Availability
Designing so that failure is expected, contained and recoverable.

- Availability
- Reliability
- Fault Tolerance
- Maintainability
- The Spectrum of Failure Models
- Redundancy and Failover
- SLIs, SLOs, SLAs and Error Budgets

### 5. Consistency, Time and CAP
What "correct" means when data lives on many machines.

- The Spectrum of Consistency Models
- The CAP Theorem
- PACELC: The Trade-off Even Without Partitions
- Eventual Consistency and CRDTs
- Time, Clocks and Ordering of Events
- Idempotency and the Exactly-Once Myth

### 6. Back-of-the-Envelope Estimation
Turn vague scale into numbers you can design against.

- Powers of Two and Latency Numbers
- Estimating QPS, Storage and Bandwidth
- Estimating Servers and Cache Size
- Worked Examples
- Common Estimation Mistakes

## Part: Data
_Where data lives, how it is stored, copied, split and kept correct._

### 7. Data Models and Choosing a Database
Relational, document, wide-column, graph, time-series and vector: when each fits.

- Relational Databases
- Document Databases
- Key-Value and Wide-Column Stores
- Graph Databases
- Time-Series Databases
- Vector Databases
- How to Choose a Database

### 8. Storage Engines and Indexing
What happens on disk, and why reads and writes cost what they cost.

- B-Trees
- LSM Trees and SSTables
- Indexes and Query Plans
- Column Stores and OLAP
- Bloom Filters

### 9. Replication
Keeping copies of data for availability and read scale.

- Why Replicate
- Leader–Follower Replication
- Multi-Leader Replication
- Leaderless Replication and Quorums
- Replication Lag and Its Anomalies
- Failover and Split Brain

### 10. Partitioning and Sharding
Splitting data across machines without creating hot spots.

- Why Partition
- Range and Hash Partitioning
- Consistent Hashing
- Hot Spots and Rebalancing
- Secondary Indexes in a Sharded Database
- Routing Requests to the Right Shard

### 11. Transactions
What ACID really promises, and what isolation levels really prevent.

- ACID, Honestly
- Isolation Levels
- MVCC and Snapshot Isolation
- Locking and Optimistic Concurrency
- Write Skew and Phantoms

### 12. Consensus and Coordination
How machines agree on one answer even when some of them fail.

- Why Consensus Is Hard
- Leader Election
- Raft, Step by Step
- Paxos Intuition
- ZooKeeper and etcd
- Distributed Locks and Fencing Tokens

### 13. Distributed Transactions
Keeping several services and databases consistent without one big lock.

- Two-Phase Commit
- The Saga Pattern
- The Transactional Outbox and Change Data Capture
- Exactly-Once Processing in Practice
- Idempotent Consumers

## Part: Building Blocks
_The reusable components every large system is assembled from._

### 14. Introduction to Building Blocks
The toolbox, and how the blocks fit together.

- Introduction to Building Blocks for Modern System Design
- How the Blocks Fit Together

### 15. Domain Name System
Turning names into addresses, and steering traffic with it.

- Introduction to Domain Name System (DNS)
- How the Domain Name System Works
- DNS Records and Routing Policies
- DNS at Scale

### 16. Load Balancers
Spreading traffic across servers locally and globally.

- Introduction to Load Balancers
- Load-Balancing Algorithms
- Layer 4 vs Layer 7
- Global and Local Load Balancing
- Keeping the Load Balancer Highly Available

### 17. Reverse Proxies and API Gateways
The front door of a system: routing, auth and protection at the edge.

- Forward and Reverse Proxies
- The API Gateway
- Authentication and Throttling at the Edge
- Backend-for-Frontend

### 18. Content Delivery Networks
Serving content from near the user.

- Why a CDN
- Push vs Pull CDNs
- Design of a CDN
- Cache Invalidation at the Edge
- Edge Compute

### 19. Caching
Trading memory for speed, and the bugs that come with it.

- Caching 101
- Cache-Aside, Read-Through and Write-Through
- Write-Back and Write-Around
- Eviction Policies
- Cache Invalidation
- Design of a Distributed Cache
- Memcached vs Redis
- Cache Stampede, Penetration and Avalanche

### 20. Key-Value Store
Designing a Dynamo-style store from first principles.

- Requirements of a Key-Value Store
- Design of a Key-Value Store
- Scalability and Replication
- Versioning and Conflict Resolution
- Failure Detection and Recovery

### 21. Blob and Object Storage
Storing huge unstructured files durably and cheaply.

- Requirements of a Blob Store
- Design of a Blob Store
- Durability, Erasure Coding and Tiering
- Evaluation of a Blob Store

### 22. Messaging Queues
Decoupling producers from consumers.

- Why Queues
- Requirements of a Distributed Messaging Queue
- Design of a Distributed Messaging Queue
- Delivery Guarantees and Ordering
- Dead-Letter Queues, Retries and Backpressure
- Evaluation of a Messaging Queue

### 23. Pub-Sub and Event Streaming
Many consumers, replayable logs and Kafka-style design.

- Introduction to Pub-Sub
- Design of a Pub-Sub System
- Logs, Partitions and Consumer Groups
- Event Streaming vs Queues

### 24. Stream and Batch Processing
Turning event firehoses and big datasets into answers.

- Batch Processing and MapReduce
- Stream Processing
- Windowing and Late Data
- Lambda and Kappa Architectures
- Data Lakes and Warehouses

### 25. Rate Limiter
Protecting a service from too much traffic.

- Requirements of a Rate Limiter
- Rate-Limiting Algorithms
- Design of a Distributed Rate Limiter
- Evaluation of a Rate Limiter

### 26. Unique ID Generation (Sequencer)
Producing unique, sortable identifiers at scale.

- Why Unique IDs Are Hard
- Design of a Unique ID Generator
- Unique IDs with Causality

### 27. Distributed Task Scheduler
Running the right job at the right time exactly once.

- Requirements of a Task Scheduler
- Design of a Distributed Task Scheduler
- Failures, Retries and Idempotent Jobs
- Evaluation of a Task Scheduler

### 28. Counting at Scale
Sharded counters and probabilistic data structures.

- The Problem with Hot Counters
- Design of Sharded Counters
- HyperLogLog
- Count-Min Sketch
- Top-K and Heavy Hitters

### 29. Distributed Search
Indexing and querying text across many machines.

- Requirements of a Search System
- Inverted Indexes
- Design of a Distributed Search
- Scaling Search and Indexing
- Ranking and Relevance Basics

### 30. Geospatial Indexing
Finding things near a point on Earth.

- Why Location Queries Are Hard
- Geohash
- Quadtrees
- S2 and H3 Cells
- Choosing a Spatial Index

### 31. Service Discovery and Configuration
How services find each other and share settings.

- Service Discovery
- Client-Side vs Server-Side Discovery
- Health Checks and Heartbeats
- Distributed Configuration and Feature Flags

### 32. Observability: Monitoring, Logging and Tracing
Seeing inside a running distributed system.

- Introduction to Distributed Monitoring
- Metrics, Logs and Traces
- Design of a Monitoring System
- Design of a Distributed Logging Service
- Distributed Tracing
- Monitoring Client-Side Errors
- Alerting Without Noise

## Part: Architecture Patterns
_How the blocks are arranged into whole systems that survive in production._

### 33. Monoliths and Microservices
Choosing service boundaries, and the cost of choosing wrong.

- Monolith vs Microservices
- Service Boundaries and Domain-Driven Design
- Communication Between Services
- The Service Mesh

### 34. Event-Driven Architecture
Systems that react to facts instead of calling each other.

- Event-Driven Design
- CQRS
- Event Sourcing
- Choreography vs Orchestration

### 35. Resilience Patterns
Staying up when dependencies are down.

- Timeouts and Retries with Backoff
- Circuit Breakers
- Bulkheads and Isolation
- Backpressure and Load Shedding
- Graceful Degradation

### 36. Security for System Designers
The security questions every design should answer.

- Authentication and Authorization
- OAuth 2.0 and OpenID Connect
- Sessions, Cookies and JWTs
- Encryption in Transit and at Rest
- Secrets, Abuse and DDoS Basics

### 37. Deployment, Operations and Disaster Recovery
Shipping changes safely and recovering from disasters.

- Rolling, Blue-Green and Canary Releases
- Multi-Region Architectures
- Backups, RPO and RTO
- Capacity Planning and Autoscaling
- Infrastructure as Code

## Part: AI Building Blocks
_The new components modern systems add: models, embeddings and retrieval._

### 38. AI Building Blocks for System Design
Treating models as components with latency, cost and failure modes.

- Models as Components in a System
- Ranking, Prediction and Classification Pipelines
- Tokens, Context Windows and Generation
- Embeddings and Retrieval
- Retrieval-Augmented Generation
- Serving Models within Latency and Cost Budgets
- Evaluating and Protecting AI Features

## Part: Design Problems
_Real products designed end to end, using every block above._

### 39. Design YouTube
Video upload, processing and streaming at global scale.

- YouTube: Requirements and Scope
- YouTube: Estimation
- YouTube: High-Level Design
- YouTube: Video Processing Pipeline
- YouTube: Deep Dive
- YouTube: Trade-offs and Evaluation

### 40. Design Quora
Questions, answers, feeds and search.

- Quora: Requirements and Scope
- Quora: Estimation
- Quora: High-Level Design
- Quora: Deep Dive
- Quora: Trade-offs and Evaluation

### 41. Design Google Maps
Map tiles, routing and live traffic.

- Google Maps: Requirements and Scope
- Google Maps: Estimation
- Google Maps: High-Level Design
- Google Maps: Routing
- Google Maps: Deep Dive
- Google Maps: Trade-offs and Evaluation

### 42. Design a Proximity Service (Yelp)
Finding nearby places quickly.

- Proximity Service: Requirements and Scope
- Proximity Service: Estimation
- Proximity Service: High-Level Design
- Proximity Service: Deep Dive
- Proximity Service: Trade-offs and Evaluation

### 43. Design Uber
Matching riders and drivers in real time.

- Uber: Requirements and Scope
- Uber: Estimation
- Uber: High-Level Design
- Uber: Location Tracking and Matching
- Uber: Deep Dive
- Uber: Trade-offs and Evaluation

### 44. Design Twitter
Timelines, fan-out and trends.

- Twitter: Requirements and Scope
- Twitter: Estimation
- Twitter: High-Level Design
- Twitter: Deep Dive
- Twitter: Trade-offs and Evaluation

### 45. Design a Newsfeed System
Ranking and assembling a personal feed.

- Newsfeed: Requirements and Scope
- Newsfeed: Estimation
- Newsfeed: High-Level Design
- Newsfeed: Deep Dive
- Newsfeed: Trade-offs and Evaluation

### 46. Design Instagram
Photo sharing, feeds and stories.

- Instagram: Requirements and Scope
- Instagram: Estimation
- Instagram: High-Level Design
- Instagram: Deep Dive
- Instagram: Trade-offs and Evaluation

### 47. Design a URL Shortener
Short links, redirects and analytics.

- URL Shortener: Requirements and Scope
- URL Shortener: Estimation
- URL Shortener: High-Level Design
- URL Shortener: Deep Dive
- URL Shortener: Trade-offs and Evaluation

### 48. Design a Web Crawler
Crawling the web politely and at scale.

- Web Crawler: Requirements and Scope
- Web Crawler: Estimation
- Web Crawler: High-Level Design
- Web Crawler: Deep Dive
- Web Crawler: Trade-offs and Evaluation

### 49. Design WhatsApp
Real-time messaging with delivery guarantees.

- WhatsApp: Requirements and Scope
- WhatsApp: Estimation
- WhatsApp: High-Level Design
- WhatsApp: Message Delivery and Presence
- WhatsApp: Deep Dive
- WhatsApp: Trade-offs and Evaluation

### 50. Design Typeahead Suggestions
Autocomplete in milliseconds.

- Typeahead: Requirements and Scope
- Typeahead: Estimation
- Typeahead: High-Level Design
- Typeahead: Deep Dive
- Typeahead: Trade-offs and Evaluation

### 51. Design Google Docs
Real-time collaborative editing.

- Google Docs: Requirements and Scope
- Google Docs: Estimation
- Google Docs: High-Level Design
- Google Docs: Operational Transform and CRDTs
- Google Docs: Deep Dive
- Google Docs: Trade-offs and Evaluation

### 52. Design Dropbox
File sync across devices.

- Dropbox: Requirements and Scope
- Dropbox: Estimation
- Dropbox: High-Level Design
- Dropbox: Deep Dive
- Dropbox: Trade-offs and Evaluation

### 53. Design a Ticket Booking System
Handling contention for scarce seats.

- Ticket Booking: Requirements and Scope
- Ticket Booking: Estimation
- Ticket Booking: High-Level Design
- Ticket Booking: Deep Dive
- Ticket Booking: Trade-offs and Evaluation

### 54. Design a Deployment System
Rolling code out to thousands of machines.

- Deployment System: Requirements and Scope
- Deployment System: Estimation
- Deployment System: High-Level Design
- Deployment System: Deep Dive
- Deployment System: Trade-offs and Evaluation

### 55. Design a Payment System
Moving money correctly.

- Payment System: Requirements and Scope
- Payment System: Estimation
- Payment System: High-Level Design
- Payment System: Reconciliation
- Payment System: Deep Dive
- Payment System: Trade-offs and Evaluation

### 56. Design a Coding-Contest Platform (LeetCode)
Running untrusted code safely at scale.

- Coding-Contest Platform: Requirements and Scope
- Coding-Contest Platform: Estimation
- Coding-Contest Platform: High-Level Design
- Coding-Contest Platform: Deep Dive
- Coding-Contest Platform: Trade-offs and Evaluation

### 57. Design Google Calendar
Events, invites and reminders.

- Google Calendar: Requirements and Scope
- Google Calendar: Estimation
- Google Calendar: High-Level Design
- Google Calendar: Deep Dive
- Google Calendar: Trade-offs and Evaluation

### 58. Design a Metrics and Alerting System
Collecting, storing and alerting on metrics.

- Metrics and Alerting: Requirements and Scope
- Metrics and Alerting: Estimation
- Metrics and Alerting: High-Level Design
- Metrics and Alerting: Deep Dive
- Metrics and Alerting: Trade-offs and Evaluation

### 59. Design a ChatGPT-Style System
Serving large language models to millions.

- ChatGPT System: Requirements and Scope
- ChatGPT System: Estimation
- ChatGPT System: High-Level Design
- ChatGPT System: Deep Dive
- ChatGPT System: Trade-offs and Evaluation

### 60. Design a Data Infrastructure System
Pipelines from raw events to analytics.

- Data Infrastructure: Requirements and Scope
- Data Infrastructure: Estimation
- Data Infrastructure: High-Level Design
- Data Infrastructure: Deep Dive
- Data Infrastructure: Trade-offs and Evaluation

### 61. Design an LLM-Powered Support Bot
Retrieval, guardrails and escalation.

- Support Bot: Requirements and Scope
- Support Bot: Estimation
- Support Bot: High-Level Design
- Support Bot: Deep Dive
- Support Bot: Trade-offs and Evaluation

### 62. Design an AI Code Assistant
Low-latency completions with context.

- Code Assistant: Requirements and Scope
- Code Assistant: Estimation
- Code Assistant: High-Level Design
- Code Assistant: Deep Dive
- Code Assistant: Trade-offs and Evaluation

## Part: Interview Playbook
_Turning knowledge into a clear, confident interview performance._

### 63. Lessons from Real System Failures
What famous outages teach about design.

- Anatomy of an Outage
- Cascading Failures
- Configuration and Deployment Failures
- Data Loss and Corruption Stories

### 64. The System Design Interview Playbook
A practical guide to the interview itself.

- How the Interview Is Scored
- Structuring Your 45 Minutes
- Communicating Trade-offs
- Handling Follow-Ups and Curveballs
- Common Mistakes and How to Avoid Them
- A Study Plan
