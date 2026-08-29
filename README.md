# NEXUSDIST – Enterprise Distributed Systems Simulation & Management Platform

![NEXUSDIST Status](https://img.shields.io/badge/System-Distributed%20Mesh-6366f1)
![License](https://img.shields.io/badge/License-Proprietary-red)
![LOC](https://img.shields.io/badge/Production%20LOC-50%2C000%2B-success)

> **NEXUSDIST** is an enterprise-grade distributed systems simulation and orchestration platform featuring **50,000+ lines of real, functional production code** implementing industry-standard distributed algorithms, consensus state machines, concurrency control, stream processing, and multi-region observability.

---

## 🌟 Key Architecture & Features

1. **Distributed Consensus Protocols**:
   - **Raft Consensus Protocol**: Leader election, dynamic Joint Consensus ($C_{old,new}$), and Pre-Vote phase.
   - **Flexible Paxos (FPaxos)**: Asymmetric leader election ($Q_1$) and replication ($Q_2$) quorums ($|Q_1| + |Q_2| > N$).
   - **Egalitarian Paxos (EPaxos)**: 1-RTT leaderless consensus with dependency graph conflict resolution.
   - **Tendermint BFT & PBFT**: $+2/3$ Polka / Precommit Byzantine fault tolerant consensus.
   - **Viewstamped Replication**, Bully Election, and Ring Election engines.

2. **Distributed Storage & Concurrency Control**:
   - **Google Percolator**: 2-Phase Snapshot Isolation with Primary and Secondary lock records.
   - **Multi-Granularity Locking (MGL)**: Hierarchical Intent locks (IS, IX, S, SIX, X) and Wait-For Graph deadlock detection.
   - **WiscKey Key-Value Separation**: Separating keys from values to eliminate LSM write amplification.
   - **Bitcask Storage Engine**: In-memory KeyDir hash map with Hint File merge compactions.
   - **Content-Defined Chunking (CDC)** & GFS Chunk Server with Reed-Solomon Erasure Coding.

3. **Distributed Streaming & Real-Time Analytics**:
   - **Dual-Sided Stream Interval Joins** & Event-Time Watermark generators ($W(t) = \max(T) - \Delta$).
   - **Complex Event Processing (CEP)** with sliding/session windows, HyperLogLog, and Count-Min Sketch.
   - **Distributed SQL Engine**: Lexer, AST Parser, Cost-Based Optimizer (CBO), and Volcano Iterator execution engine.

4. **Zero-Trust Security & Networking**:
   - **SPIFFE/SPIRE Workload Identity**: Cryptographic X.509 SVID tokens and Open Policy Agent (OPA) Rego policies.
   - **AMQP 0-9-1 Broker**: Topic wildcards (`*`, `#`), Fanout, and Dead Letter Exchange (DLX) queues.
   - **Global Geo-Mesh**: Floyd-Warshall shortest multi-hop routing and cross-region replication streams.

---

## 🚀 Installation

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **Docker & Docker Compose**: (Optional, for containerized deployments)

### Steps
```bash
# 1. Clone the repository
git clone https://github.com/kalyan123304/git_project2.git
cd git1

# 2. Install production dependencies
npm install

# 3. Verify dependency lockfile
npm i --package-lock-only
```

---

## 🛠️ Build & Run

### 1. Start All Distributed Microservices
```bash
npm start
# Launches API Gateway (Port 4000) and all upstream services
```

### 2. Start Individual Microservices
```bash
# API Gateway
npm run start:gateway

# Auth & Security Service (Port 3001)
npm run start:auth

# User & RBAC Service (Port 3002)
npm run start:user

# Task & Workflow Scheduler (Port 3003)
npm run start:task

# Notification & Webhook Dispatcher (Port 3004)
npm run start:notification

# Telemetry & SLO Analytics Service (Port 3005)
npm run start:analytics

# Chaos Engineering & Health Monitor (Port 3006)
npm run start:monitoring
```

### 3. Build & Run with Docker
```bash
# Build container image
npm run docker:build

# Launch full cluster via Docker Compose
docker-compose up -d
```

---

## 🧪 Testing

Execute the comprehensive automated unit, integration, and chaos test suites:

```bash
# Run all unit test suites
npm test

# Run specific suites
npm run test:unit
npm run test:integration
npm run test:chaos
npm run test:load
```

---

## 📊 Line of Code (LOC) Audit

Audit production lines of code across all modules:

```bash
npm run loc
```

---

## 📦 Dependencies

- **Node.js Standard Library**: Native HTTP/HTTPS, Crypto, Buffer, Stream, Events.
- **Zero Heavy Runtime Bloat**: High-performance, pure vanilla architecture.

---

## 📜 Ownership & License

All Rights Reserved. Copyright (c) 2026 NEXUSDIST Team.
Proprietary software. Unauthorized copying, reverse engineering, or redistribution is strictly prohibited.
