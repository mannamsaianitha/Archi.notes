---
title: TLS and the HTTPS Handshake
summary: How two strangers on a hostile network agree on a secret key and verify identity, from Diffie-Hellman to certificate chains, and what that means for latency, load balancers and operations.
readTime: 30
level: Intermediate
tags: [networking, tls, https, security, certificates, encryption]
---

> [!tldr]
> - **TLS** protects a connection with three guarantees: **confidentiality** (nobody can read it), **integrity** (nobody can alter it undetected) and **authentication** (you are talking to the right server).
> - It works by using slow **asymmetric** cryptography only briefly, to agree on a shared key and verify identity through a **certificate chain**, then switching to fast **symmetric** encryption for the data. Modern key exchange gives **forward secrecy**.
> - TLS 1.3 needs one round trip to set up (zero on resumption, with caveats). Certificates, expiry and termination points are the things that actually break production systems.

## What you'll learn

- What attacks exist on an open network, and which TLS guarantee stops each one.
- Why TLS mixes two kinds of cryptography, and what each is used for.
- How two strangers can agree on a secret key in public (Diffie-Hellman), with a worked example.
- How certificates and certificate authorities let you trust a server's identity.
- How the TLS 1.3 handshake runs step by step, what it costs, and where TLS gets terminated in real systems.

## Before you start

Read [How Data Travels: IP and the Network Stack](../how-data-travels-ip-and-the-network-stack/) and [TCP vs UDP](../tcp-vs-udp/). You should know what a round trip is and that TCP sets up a connection before data flows. Knowing basic [HTTP](../http-from-1-1-to-3/) helps, but is not required.

## Why this lesson matters

When you open `https://bank.example`, your browser and the bank's server have never met. The path between them crosses networks run by strangers who can read, drop, alter and inject packets. Yet within a fraction of a second you have a private channel and a firm belief that the other end really is the bank.

This lesson explains how that is possible, step by step. The same machinery sits behind service-to-service security, load balancer design, and certificate-expiry outages.

You do not need to know advanced maths. We will use a small number example, and we will say in words what every step is for.

## Concept 1: The problem, three attacks on an open network

### Why do we need this?

Picture sending a postcard. Everyone who handles it can read it. Someone could change the amount on a payment instruction. And a stranger could pretend to be the person you are writing to. The plain internet works the same way.

### What is it?

In plain words: on the open internet, anyone along the path can do three bad things. TLS exists to stop all three.

Precisely, anyone on the path can:

1. **Eavesdrop**: read passwords, tokens and personal data. This breaks **confidentiality** (only the intended parties can read the data).
2. **Tamper**: change a bank transfer amount, inject ads or malware. This breaks **integrity** (data arrives unchanged).
3. **Impersonate**: pretend to be the bank at a fake server, via DNS spoofing, a rogue Wi-Fi hotspot, or a hijacked route. This breaks **authentication** (you are talking to who you think you are).

### How does it work?

Here is why the obvious fixes do not work on their own.

**First idea: encrypt everything with a shared secret key.** Encryption scrambles data so only someone with the key can read it. A single shared key is fast. But two parties who have never met must first agree on that key. If you send the key over the open network, the eavesdropper reads it too. And embedding a key per website in every browser does not scale.

**Second idea: public-key (asymmetric) cryptography.** Each party has a **public key**, which can be shared with everyone, and a **private key**, which is kept secret. Anything encrypted to the public key can be decrypted only with the private key. And anything signed with the private key can be verified by anyone with the public key. This solves key distribution. But there are two catches:

- Asymmetric operations are far slower than symmetric ones, by orders of magnitude.
- You still must know that the public key you hold truly belongs to the bank and not to an attacker.

**TLS (Transport Layer Security) combines these ideas:**

- **Asymmetric cryptography** to agree on a key and to prove identity, used briefly.
- **Symmetric encryption** with that key for all the data, used quickly.
- **Certificates and trusted authorities** to bind a public key to a domain name.

SSL was TLS's predecessor. The names are used interchangeably, but SSL versions and TLS 1.0 and 1.1 are obsolete and must be disabled. TLS 1.2 is still widespread and TLS 1.3 is the current version.

> [!analogy]
> Meeting a stranger who claims to be your bank's manager. First you agree a secret code word in a way no onlooker can work out (key exchange). Then you ask for ID issued by an authority you already trust, which the manager must back up by signing something in front of you (certificate and signature). From then on you talk in the code word only you two know (symmetric encryption), and every sentence carries a seal that breaks if anyone alters it (integrity tag).

## Concept 2: The cryptographic building blocks

### Why do we need this?

TLS is a recipe with four ingredients. If you know what each one is for, the handshake later is easy to follow. Skip this and the handshake is a pile of strange acronyms.

### What is it?

In plain words: four tools. One scrambles data fast. One lets strangers agree on a key. One proves who wrote something. One makes a fingerprint to catch tampering.

| Primitive | What it does | Examples | Used for |
|---|---|---|---|
| Symmetric cipher (AEAD) | Encrypts and authenticates data with one shared key; fast | AES-GCM, ChaCha20-Poly1305 | Bulk data of the session |
| Key exchange | Two parties derive a shared secret over an open channel | ECDHE (X25519, P-256) | Session key setup |
| Digital signature | Proves who made a message; anyone can verify | RSA, ECDSA, Ed25519 | Authenticating the server, signing certificates |
| Hash / MAC | Fixed-size fingerprint; keyed variant detects tampering | SHA-256, HMAC | Integrity, key derivation, handshake transcript |

A **hash** is a function that turns any data into a short fixed-size fingerprint. Change one bit of the data and the fingerprint changes completely. A **MAC** (message authentication code) is a hash mixed with a secret key, so only the key holders can make a valid one.

### How does it work?

**AEAD** means authenticated encryption with associated data. Each message is encrypted and carries a small tag, so any modification is detected. Encryption without integrity is not enough: an attacker could flip bits of the ciphertext (the scrambled data) and cause predictable changes in the plaintext (the original data).

The rest of this lesson shows how the four pieces fit: key exchange makes the shared key, signatures and certificates prove identity, AEAD protects the data, and hashes protect the handshake itself.

## Concept 3: Diffie-Hellman, agreeing on a secret in public

### Why do we need this?

We need two strangers to end up with the same secret number, while an eavesdropper hears every message and still cannot work it out. That sounds impossible. It is not.

### What is it?

In plain words: each side mixes a public ingredient with their own private ingredient, and they swap the results. Each side then mixes the other's result with their private ingredient again. Both land on the same final secret. An onlooker who only saw the swapped results cannot reproduce it.

Precisely: **Diffie-Hellman key exchange** uses a maths operation that is easy to do forwards and practically impossible to undo. The eavesdropper would have to solve the **discrete logarithm problem**, finding the private number from the public result, which is infeasible at real sizes.

> [!analogy]
> Mixing paint. You and the other person publicly agree on a base colour, say yellow. Each secretly picks a private colour, mixes it with the yellow, and sends the mixture across the room. Mixing paint is easy but un-mixing is impossible, so onlookers cannot recover your private colours. Each of you now adds your own private colour to the mixture you received. Both end up with the same final shade: yellow plus both private colours. The onlooker cannot.

### How does it work?

First a tiny piece of maths. `x mod p` means "the remainder after dividing x by p", like clock arithmetic: on a 12-hour clock, 14 o'clock is 2, because 14 mod 12 = 2. `g^a` means g multiplied by itself a times.

A worked example with small numbers (real systems use enormous numbers or elliptic curves):

1. Publicly agree on a prime `p = 23` and a base `g = 5`. These are not secret.
2. The client secretly picks `a = 6` and sends `A = g^a mod p = 5^6 mod 23`. Now 5^6 = 15,625. Dividing by 23 gives 679 remainder 8. So A = 8.
3. The server secretly picks `b = 15` and sends `B = g^b mod p = 5^15 mod 23 = 19`.
4. The client computes `B^a mod p = 19^6 mod 23`. 19^6 = 47,045,881, which leaves remainder 2 when divided by 23. The secret is 2.
5. The server computes `A^b mod p = 8^15 mod 23`, which also equals 2.

Both get 2. Why? Both calculations equal `g^(a x b) mod p`, because multiplying exponents commutes: `(g^b)^a = (g^a)^b`. The eavesdropper knows `p`, `g`, `A` (8) and `B` (19), but not `a` or `b`. With tiny numbers she could guess by trial. With real sizes she cannot.

Elliptic-curve variants (**ECDHE**) do the same trick with much shorter keys.

### Forward secrecy and the man-in-the-middle

The "E" in ECDHE means **ephemeral**: a fresh pair of numbers is generated for every connection and thrown away afterwards. This gives **forward secrecy**. Even if the server's long-term private key is stolen next year, past recorded traffic cannot be decrypted, because the session keys were never derived from it.

Plain Diffie-Hellman only protects against eavesdropping. By itself it does nothing about an impersonator who runs a separate exchange with each side. This is a **man-in-the-middle** attack: the attacker agrees one secret with you and another with the bank, and relays everything between them, reading it all. The fix is authentication, next.

## Concept 4: Authentication, certificates and the chain of trust

### Why do we need this?

After key exchange you share a secret with someone. But with whom? The bank, or the attacker in the middle? You need proof that the other end owns the name `bank.example`, and a reason to believe that proof.

### What is it?

In plain words: a **certificate** is a digital ID card for a website. It says "this public key belongs to bank.example", and it carries the signature of an organisation your computer already trusts.

Precisely: a **certificate** (X.509 format) is a signed document stating:

- the **subject**: which names it is valid for (the **Subject Alternative Name**, or SAN, list, such as `bank.example` and `*.bank.example` for a wildcard),
- the server's **public key**,
- the **validity period** (not before, not after),
- the **issuer**: which Certificate Authority signed it,
- the signature.

A **Certificate Authority (CA)** is an organisation that checks that a requester controls a domain (for example by asking them to publish a token at a particular URL or DNS record) and then signs the certificate with its own private key. Your operating system and browser ship with a **trust store**: a list of root CA certificates they trust.

> [!analogy]
> A passport. You do not know the person, but you trust the government that issued the passport, and the passport has security features that are hard to forge. A certificate is the same: you trust the issuer, not the stranger.

### How does it work?

Roots keep their private keys offline and rarely sign server certificates directly. Instead they sign **intermediate** CAs, which sign **leaf** certificates (the server's own). The server sends its leaf and the intermediates. The client builds a path to a root it already trusts.

How to read this diagram: read from the top down; each box vouches for the one below it with a signature.

```diagram
caption: Fig 1 — the client verifies a chain from the server certificate up to a trusted root
layout: col
tier: Root CA|in client trust store, self-signed|storage
step: 1 signs
tier: Intermediate CA|sent by server, signed by root|queue
step: 2 signs
tier: Leaf certificate|bank.example plus public key|compute
step: 3 server proves it holds the private key
tier: Server|signs handshake transcript|traffic
```

The client checks, for the leaf and each intermediate:

1. The signature verifies using the issuer's public key.
2. The current time is within the validity period.
3. The name it connected to matches an entry in the SAN list.
4. The certificate is allowed for this use, and is not revoked.
5. The chain ends at a trusted root.

Then the **server proves it owns the private key** matching the certificate's public key, by signing the handshake transcript (a record of the messages so far). A stolen certificate alone is useless, since it is public by design.

### Going deeper: revocation and transparency

What if a private key leaks before the certificate expires? **Certificate Revocation Lists (CRLs)** and **OCSP** (Online Certificate Status Protocol) let a CA say "this one is revoked". Both have operational weaknesses: extra lookups, privacy leaks, and soft-fail when the responder is unreachable (clients proceed anyway).

Two mitigations help. **OCSP stapling**: the server includes a fresh signed OCSP response in the handshake. And **short-lived certificates**. Public CAs have moved towards short lifetimes. Automatic issuance, such as with ACME, commonly yields 90-day certificates. That shrinks the damage window and forces automation.

**Certificate Transparency** is a related safeguard. Browsers expect public certificates to be logged in append-only public logs, so mis-issuance by a rogue or hacked CA can be spotted by domain owners monitoring the logs.

## Concept 5: The TLS 1.3 handshake, step by step

### Why do we need this?

Now we have all the ingredients. The handshake is the sequence of messages that uses them to set up a secure channel, quickly. Older versions needed many messages and allowed weak options. TLS 1.3 was redesigned to be shorter and safer.

### What is it?

In plain words: the handshake is a short conversation where the client and server agree on how to encrypt, swap key halves, and the server shows its ID. After it, everything is encrypted.

Precisely: TLS 1.3 (RFC 8446) removed legacy features (RSA key transport, weak ciphers, compression, renegotiation), leaving only AEAD ciphers and ephemeral key exchange.

### How does it work?

How to read this diagram: it runs top to bottom in time order, with the client and server taking turns.

```diagram
caption: Fig 2 — TLS 1.3 completes in one round trip after TCP is established
tier: Client|browser|client
step: 1 ClientHello: versions, ciphers, key share, SNI, ALPN
tier: Server|bank.example|compute
step: 2 ServerHello with key share, then encrypted: certificate, signature, Finished
tier: Client|derives keys, verifies chain|client
step: 3 Finished, then application data
tier: Server|encrypted session begins|compute
```

1. **ClientHello.** The client sends the TLS versions it supports, a list of **cipher suites** (the combinations of algorithms it can use), random bytes, and, speculatively, its **key share**: its half of an ECDHE exchange for the group it expects the server to accept. It also includes **SNI** (Server Name Indication: which hostname it wants, so one IP can host many certificates) and **ALPN** (which application protocols it can speak, such as `h2` or `http/1.1`).
2. **ServerHello and the rest of the server flight.** The server picks the parameters and replies with its own key share. Now both sides can compute the shared secret and derive keys, so **everything after the ServerHello is already encrypted**. The server sends its certificate chain, a **CertificateVerify** signature over the handshake transcript, and a **Finished** message (a MAC over the whole transcript confirming nobody tampered with the negotiation).
3. **Client verification.** The client validates the chain, the name, the signature and the Finished message, and replies with its own Finished. It can already send its HTTP request in the same flight.

Total cost: **one round trip** on top of the TCP handshake.

Worked example. TCP plus TLS 1.3 at an 80 ms RTT:

1. TCP handshake: 80 ms.
2. TLS 1.3 handshake: 80 ms.
3. Total before the request goes out: 160 ms.
4. With TLS 1.2 (two round trips) the same setup is 80 + 160 = 240 ms.

Over QUIC the two handshakes merge into one, as in [HTTP from 1.1 to 3](../http-from-1-1-to-3/).

### Going deeper: key derivation and the record layer

From the ECDHE shared secret and hashes of the handshake transcript, a key-derivation function (HKDF) produces separate keys for each direction and each stage (handshake traffic, then application traffic). Because the keys are bound to the **transcript**, any tampering with the early negotiation changes the keys, and the Finished check fails. This defeats **downgrade attacks**, in which a man-in-the-middle tries to convince both sides to use weaker algorithms.

After the handshake, application data is split into **records** (up to about 16 KB of plaintext). Each record is encrypted and authenticated with the AEAD cipher under a sequence-numbered nonce (a number used once). Replayed, reordered or modified records fail authentication and the connection is torn down. TLS runs on top of TCP, so it relies on TCP for reliable ordered delivery. A lost packet stalls records (head-of-line blocking again).

## Concept 6: The older handshake, TLS 1.2

### Why do we need this?

TLS 1.2 is still common on older clients and internal systems, so you should recognise it and know how it differs.

### What is it?

In plain words: the same idea as 1.3, with more messages and more options, some of them weak.

### How does it work?

The negotiation takes **two round trips**:

1. ClientHello (versions, ciphers, random) goes to the server, which replies with ServerHello, Certificate, ServerKeyExchange (its ECDHE share, signed), and ServerHelloDone.
2. The client sends ClientKeyExchange (its share), ChangeCipherSpec and Finished. The server replies with ChangeCipherSpec and Finished.

Differences worth knowing: the certificate travels unencrypted (so passive observers see which certificate, and therefore which site, is used). Many cipher suites exist, including weak ones. And static RSA key exchange (no forward secrecy) was permitted in older configurations. For new systems, require TLS 1.2 at minimum with ECDHE and AEAD suites, and prefer 1.3.

| | TLS 1.2 | TLS 1.3 |
|---|---|---|
| Handshake round trips | 2 | 1 |
| Forward secrecy | Optional | Always |
| Certificate visible to observers | Yes | No (encrypted) |
| Legacy/weak algorithms | Possible | Removed |
| Resumption | Session IDs, tickets | PSK-based tickets, optional 0-RTT |

## Concept 7: Resumption and 0-RTT

### Why do we need this?

A full handshake costs CPU (signature verification, key exchange) and a round trip. If a returning client had to repeat all of it each time, mobile apps reconnecting after every screen change would pay that cost again and again.

### What is it?

In plain words: after the first visit the server hands you a ticket. Next time you show the ticket and skip most of the handshake, like showing a wristband at a festival gate instead of re-checking ID.

Precisely: a **session ticket** is an encrypted blob containing the session state, readable only by the server. On reconnect the client presents it and both sides derive new keys from a **pre-shared key (PSK)**, skipping certificate exchange and signing. TLS 1.3 also allows **0-RTT early data**: the client sends application data in its very first flight, using the resumption key.

### How does it work?

1. In the first connection, the server sends the client a ticket after the handshake.
2. On the next connection, the client's ClientHello includes the ticket.
3. The server decrypts it, recovers the shared secret, and both sides derive fresh keys. No certificate is sent.
4. With 0-RTT, the client also sends its first request right inside the ClientHello, saving one more round trip.

0-RTT is faster but comes with a real cost. Early data **can be replayed** by an attacker who records and resends the first flight, and it lacks forward secrecy for that first data. So servers should accept 0-RTT only for requests that are safe to repeat (idempotent reads). Anything with side effects should wait for the full handshake. Many deployments disable 0-RTT for APIs entirely.

If you run several servers behind a load balancer, they must **share the ticket encryption keys** (and rotate them) for resumption to work across instances. Otherwise resumption works only when the client happens to hit the same server.

## Concept 8: Where TLS ends, termination, passthrough and mTLS

### Why do we need this?

Encrypted traffic cannot be read by anything between you and the TLS endpoint. A load balancer that wants to route by URL path needs to read the request, so it must decrypt it. Where you decrypt determines what your infrastructure can see, what can be tampered with, and where CPU is spent.

### What is it?

In plain words: "terminating TLS" means choosing the machine that does the decryption. Sometimes that is the edge. Sometimes it is the final server. Sometimes it is both.

Precisely: **TLS termination** is the point where an encrypted connection is decrypted. **Mutual TLS (mTLS)** is where the server also demands a certificate from the client and verifies it. It is the usual way to authenticate machines to one another.

### How does it work?

How to read this diagram: it shows one path with encryption at the edge and mTLS between services.

```diagram
caption: Fig 3 — three common places to terminate TLS
tier: Client|browser or app|client
step: 1 HTTPS
tier: Load balancer|TLS terminated, re-encrypted|traffic
step: 2 HTTPS or HTTP inside
tier: Service A|plain or mutual TLS|compute
step: 3 mutual TLS between services
tier: Service B|verifies A's certificate|compute
```

| Pattern | How it works | Pros | Cons |
|---|---|---|---|
| **Edge termination** | Load balancer/CDN decrypts, forwards plain HTTP inside | Cheap; the LB can inspect and route by URL/headers (L7); central cert management | Traffic is unencrypted inside the network |
| **Re-encryption** | LB decrypts, inspects, then opens a new TLS connection to the backend | Encrypted end to end on each hop; still L7 routing | Double the TLS work; more certificates |
| **Passthrough** | L4 balancer forwards raw TCP; backend terminates TLS | End-to-end encryption; LB never sees plaintext | Cannot route by URL or inject headers; backends bear CPU |
| **Mutual TLS (mTLS)** | Both sides present certificates | Strong service-to-service identity; basis of zero-trust and service meshes | Certificate issuance and rotation for every workload |

A [service mesh](../the-service-mesh/) automates issuing short-lived workload certificates and handling mTLS inside sidecar proxies (small helper programs running beside each service), so application code does not do it.

The choice interacts with [Layer 4 vs Layer 7](../layer-4-vs-layer-7/) load balancing: reading paths and headers requires decrypting.

## Practical commands

Inspect what a server presents and negotiates:

```bash
# See the protocol, cipher, and the certificate chain
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null

# Check only expiry dates of the leaf
openssl s_client -connect api.example.com:443 -servername api.example.com </dev/null 2>/dev/null \
  | openssl x509 -noout -dates -subject -issuer

# Force a protocol version to test whether it is accepted
openssl s_client -connect api.example.com:443 -tls1_2 </dev/null
```

Note the `-servername` flag: without SNI the server may present a default certificate for another domain.

## Concept 9: What TLS costs

### Why do we need this?

TLS has a reputation for being expensive. You should know where the costs really are, so you spend effort in the right place.

### What is it?

In plain words: today the cost is modest, not zero. A little latency at connection start, a little CPU, and some operational work.

### How does it work?

- **Latency**: 1 RTT with TLS 1.3 (after TCP). Reduce it with persistent connections, resumption, edge termination close to users, and HTTP/3.
- **CPU**: asymmetric operations happen once per full handshake. Bulk encryption with AES-GCM or ChaCha20 uses hardware instructions on modern CPUs and is a small fraction of request cost for most services. Elliptic-curve certificates (ECDSA) are cheaper to sign with than large RSA keys.
- **Certificate size**: a chain of several kilobytes can spill past TCP's initial congestion window and add a round trip. Keep chains short, and avoid unnecessary intermediates.
- **Handshake storms**: after a restart of a large front-end fleet, millions of clients reconnect at once and hit full handshakes. Ticket resumption and gradual rollouts reduce the spike.

## Failure modes and what goes wrong in practice

| Failure | Typical cause | Prevention |
|---|---|---|
| Sudden outage for everyone at midnight | Certificate expired | Automated renewal, monitoring on days-to-expiry, alerting at 30/14/7 days |
| "Certificate name mismatch" | Domain missing from SAN; wrong cert served without SNI | Correct SAN; test with SNI; wildcard or per-host certs |
| Old devices cannot connect | Server disabled old protocols or the old root expired in their trust store | Know your client population; keep a compatibility plan |
| Intermediate missing | Server sent only the leaf; some clients cannot fetch the intermediate | Always serve the full chain |
| mTLS fails between services | Clock skew, expired short-lived cert, wrong CA bundle | Time sync, automated rotation, observability on cert errors |
| Resumption not working behind LB | Ticket keys differ across servers | Share and rotate ticket keys |
| Security scanner flags weak ciphers | Legacy suites enabled | Use maintained baseline configs, test regularly |
| Private key leaked | Key in repo, backups, or logs | Secret managers/HSMs, rotate and revoke, short lifetimes |

> [!warn]
> **Certificate expiry is one of the most common self-inflicted outages** in the industry, and it affects large, well-run companies. The fix is cultural as much as technical: automate issuance and renewal, monitor the *served* certificate from outside (not only the file on disk), and alert with generous lead time. Internal certificates used for mTLS and service-to-service links are the ones most often forgotten.

## Concept 10: HSTS and the first request

### Why do we need this?

If a user types `bank.example` without `https://`, the browser may first try plain HTTP. An attacker on the path can intercept that first request and keep the user on plain HTTP, never upgrading. This is **SSL stripping**.

### What is it?

In plain words: HSTS is a note the site leaves in your browser saying "from now on, only ever use HTTPS for me".

Precisely: **HTTP Strict Transport Security (HSTS)** is a response header, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, that tells the browser to use HTTPS only for that domain for the stated time (here 31,536,000 seconds, one year).

### How does it work?

1. The user visits the site once over HTTPS and receives the header.
2. The browser remembers it for the stated time.
3. On later visits the browser upgrades `http://` to `https://` itself, before any network request.

Browsers also ship a **preload list** of domains that are HTTPS-only even on the very first visit. Use HSTS once you are sure every subdomain supports HTTPS, because rolling it back is slow.

## Common misconceptions

- **"HTTPS means the site is trustworthy."** It means the connection is encrypted and the server controls the name. A phishing site can have a perfectly valid certificate for its own malicious domain.
- **"HTTPS hides which site I visit."** The DNS lookup (unless encrypted) and the SNI field in the ClientHello can still reveal the hostname. The IP address does too. TLS hides paths, query strings and content. Encrypted ClientHello is an extension that addresses SNI, with partial deployment.
- **"TLS stops everything."** It protects data in transit between endpoints. It does not protect against a compromised server, malicious client code, SQL injection, or stolen credentials.
- **"Internal traffic does not need TLS."** Attackers who gain a foothold move laterally by reading plaintext internal traffic. Many organisations now encrypt inside the network (often via a mesh).
- **"Encryption makes caching and inspection impossible."** CDNs and proxies terminate TLS legitimately, which is exactly how they cache and filter. The trust decision is who gets your certificate private key.
- **"A longer key is always better."** Algorithm choice and correct implementation matter more. Standard modern curves and 2048-bit or larger RSA are adequate, and most failures come from configuration, not mathematics.

> [!example]
> A company runs `api.example.com` behind a cloud load balancer that terminates TLS 1.3 using a certificate issued and renewed automatically every 60 days. The balancer re-encrypts to services over HTTP/2 using mTLS with workload certificates that rotate every 24 hours. An engineer sets a calendar reminder for the public certificate but forgets the internal root CA, which expires in five years. On the day it expires, every service-to-service call fails handshake verification. The lesson: every certificate in the system, including roots and intermediates for internal PKI, needs an owner, automation and an alarm.

> [!note]
> A good mental model: **key exchange gives secrecy, signatures give identity, certificates give a way to believe the identity, and AEAD gives integrity**. Remove any one and an attacker finds the gap.

> [!tip]
> **Interview angle.** When asked "how does HTTPS work?", structure the answer as: (1) TCP connects; (2) ClientHello with key share, server replies with its key share and certificate; (3) client validates the chain and name; (4) both derive symmetric keys via ephemeral Diffie-Hellman, giving forward secrecy; (5) data flows encrypted and authenticated. Then add design-level points: where TLS terminates and why (L7 routing, offload, re-encryption or passthrough), how you rotate certificates automatically, mTLS for service-to-service identity, and why 0-RTT is only for idempotent requests.

## Recap in plain words

- On an open network anyone can read, change or fake traffic. TLS gives you privacy, tamper detection and proof of who you are talking to.
- TLS uses slow public-key maths briefly to agree a key and prove identity, then fast shared-key encryption for the data.
- Diffie-Hellman lets two strangers create the same secret in public. Using a fresh key each time gives forward secrecy.
- A certificate links a public key to a domain name and is signed by an authority your device trusts.
- The client follows the signatures from the server's certificate up to a trusted root and checks the name and dates.
- TLS 1.3 sets up in one round trip. Resumption and 0-RTT can be faster, but 0-RTT can be replayed.
- You choose where to decrypt: at the edge, again to the backend, or only at the final server. mTLS makes both sides prove who they are.
- Most real outages are operational: expired certificates, missing intermediates, wrong names.

## Key takeaways

- TLS combines asymmetric cryptography (key exchange and signatures, used briefly) with symmetric AEAD encryption (used for all data).
- Ephemeral Diffie-Hellman gives forward secrecy. Certificates plus signatures give authentication. AEAD tags give integrity.
- A client trusts a server certificate by following a chain of signatures to a root in its trust store and checking name, validity and the server's proof of key possession.
- TLS 1.3 needs one round trip (TLS 1.2 needs two). Resumption and 0-RTT shorten it further, with 0-RTT limited by replay risk.
- Decide where to terminate TLS: edge termination, re-encryption, or passthrough. Use mTLS for strong service identity.
- Operations break more often than cryptography: expired certificates, missing intermediates, name mismatches and non-shared ticket keys.

## Check yourself

- An attacker records all your encrypted traffic for a year, then steals your server's private key. Which property decides whether they can read the old traffic, and how does TLS 1.3 provide it?
- Your load balancer needs to route `/api` and `/images` to different backends, but compliance says traffic must be encrypted on every hop. Which termination pattern fits, and what does it cost?
- What would you set up so that an expired certificate never causes a surprise outage, including the internal ones nobody remembers?

## Further reading

- RFC 8446 (TLS 1.3), RFC 5246 (TLS 1.2), RFC 5280 (X.509 PKI), RFC 6797 (HSTS), RFC 8555 (ACME)
- *Bulletproof TLS and PKI*, Ivan Ristic
- *Serious Cryptography*, Jean-Philippe Aumasson
- "New Directions in Cryptography", Diffie and Hellman
- *High Performance Browser Networking*, Ilya Grigorik (TLS chapter)
