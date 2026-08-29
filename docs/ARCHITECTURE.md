# NEXUSDIST – Distributed Systems Architecture & Design

This document outlines the architectural specifications, distributed algorithm implementations, consensus mechanisms, and fault-tolerance models implemented across the **NEXUSDIST** platform.

---

## 1. System Topology Overview

NEXUSDIST is constructed as a decentralized, resilient multi-service topology orchestrated via an intelligent API Gateway and peer-to-peer gossip layers:

```
                      +-----------------------------+
                      |       Client / Consumer     |
                      +--------------+--------------+
                                     |
                                     v
                      +-----------------------------+
                      |   API Gateway (:4000)       |
                      | - Rate Limiter / Token Bkt  |
                      | - Zero-Trust Auth Filter    |
                      | - Service Discovery Mesh    |
                      +--------------+--------------+
                                     |
        +---------------+------------+------------+---------------+
        |               |                         |               |
        v               v                         v               v
+---------------+ +---------------+       +---------------+ +---------------+
| Auth Service  | | User Service  |  ...  | Task Service  | | Analytics Svc |
|    (:3001)    | |    (:3002)    |       |    (:3003)    | |    (:3005)    |
+-------+-------+ +-------+-------+       +-------+-------+ +-------+-------+
        |                 |                       |                 |
        +-----------------+-----------+-----------+-----------------+
                                      |
                                      v
                      +-----------------------------+
                      | Distributed Storage Engine  |
                      | - Bitcask / WiscKey Log     |
                      | - Percolator 2-Phase Locks  |
                      | - MVCC & Multi-Granularity  |
                      +-----------------------------+
```

---

## 2. Distributed Consensus Engines

### 2.1 Raft Protocol Implementation
- **Leader Election**: Randomized election timers ($150\text{ms} - 300\text{ms}$) preventing split votes.
- **Joint Consensus**: Dynamic cluster membership changes ($C_{\text{old}} \to C_{\text{old,new}} \to C_{\text{new}}$) allowing runtime node addition and decommissioning without downtime.
- **Pre-Vote Extension**: Discourages disruptive partitioned nodes from forcing unneeded re-elections upon network healing.

### 2.2 Flexible Paxos (FPaxos)
- Deconstructs classic Paxos quorum constraints ($Q_1 \cap Q_2 \neq \emptyset$) to allow leader election quorums ($Q_1$) and replication quorums ($Q_2$) to vary as long as $|Q_1| + |Q_2| > N$.
- Optimized for high write throughput by utilizing small replication quorums ($Q_2 = 2$) across large clusters ($N = 7$).

### 2.3 Egalitarian Paxos (EPaxos)
- Leaderless distributed consensus protocol achieving 1-RTT consensus under zero conflicts.
- Dynamic dependency graphs with topological sorting for deterministic commit orders.

### 2.4 Byzantine Fault Tolerance (BFT)
- **Tendermint-style BFT & PBFT**: Multi-phase proposing, Polka voting ($+2/3$), and pre-commit state machines resilient up to $f < N/3$ arbitrary Byzantine failures.

---

## 3. Storage & Concurrency Control

### 3.1 Google Percolator 2-Phase Snapshot Isolation
1. **Prewrite Phase**: Primary lock placed on designated key; secondary locks placed on remaining batch keys pointing back to primary lock timestamp.
2. **Commit Phase**: Primary lock cleared and commit timestamp written atomically; secondary locks cleared asynchronously.

### 3.2 Multi-Granularity Locking (MGL) & MVCC
- Hierarchical intent lock tree: **Database $\to$ Table $\to$ Page $\to$ Row**.
- Intent Shared (`IS`), Intent Exclusive (`IX`), Shared (`S`), Shared Intent Exclusive (`SIX`), and Exclusive (`X`).
- Cycle-detection Wait-For Graph (WFG) with Deadlock Prevention (Wait-Die & Wound-Wait).

### 3.3 Storage Engines
- **WiscKey**: Key-Value separation decouples SSD log-structured merge trees from large value payloads to eliminate write amplification.
- **Bitcask**: Append-only log files with an in-memory hash index (`KeyDir`) and background hint file compaction.

---

## 4. Zero-Trust Security & Identity

- **SPIFFE / SPIRE Workload Attestation**: Cryptographic X.509 SVID credentials issued per microservice.
- **Open Policy Agent (OPA) Integration**: Fine-grained, decoupled Rego security policy evaluation on every intra-mesh remote procedure call.

---

## 5. Telemetry, Observability & Chaos Injection

- **W3C TraceContext Propagation**: Distributed trace IDs (`traceparent`, `tracestate`) spanning all RPC boundaries.
- **Chaos Injection Mesh**: Programmable latency injection, packet dropping, jitter, and partition generators for automated resilience testing.
