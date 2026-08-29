# Contributing to NEXUSDIST

Thank you for contributing to **NEXUSDIST**! To maintain code quality, deterministic concurrency behaviors, and rigorous test coverage across our distributed system, please adhere to the following development guidelines.

---

## 1. Development Workflow

1. **Fork or Branch**: Create a feature branch off `main` with appropriate prefixes:
   - `feat/` for new functionality or consensus models.
   - `fix/` for bug fixes or race condition resolutions.
   - `docs/` for documentation updates and architectural guides.
   - `test/` for testing harnesses, chaos injection scenarios, and benchmarks.
   - `ci/` for CI/CD pipeline improvements.
   - `chore/` for dependency updates and build maintenance.

2. **Code Standards**:
   - Write clean, idiomatic JavaScript (Node.js standard modules).
   - Ensure all asynchronous calls handle failure states and timeouts gracefully.
   - Include inline documentation for complex distributed state machine transitions.

---

## 2. Testing Standards

Before creating a Pull Request, verify that all test suites pass locally:

```bash
# Run complete test suite (Unit, Integration, Chaos)
npm test

# Run individual suites
npm run test:unit
npm run test:integration
npm run test:chaos

# Verify LOC count
npm run loc
```

---

## 3. Pull Request Submission

- Ensure PR titles follow Conventional Commits (e.g., `feat: ...`, `fix: ...`, `docs: ...`).
- Provide a clear summary of changes, motivation, and verification steps in the PR description.
- Ensure that CI checks pass cleanly before requesting review.
