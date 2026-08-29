/**
 * NEXUSDIST - Complex Event Pattern Matcher (CEP State Machine)
 * Evaluates temporal event sequence patterns (e.g. "OrderPlaced -> PaymentFailed within 5s")
 * using Non-Deterministic Finite Automata (NFA) pattern matching.
 */

'use strict';

class CEPPattern {
  constructor(name, timeWindowMs = 10000) {
    this.name = name;
    this.timeWindowMs = timeWindowMs;
    this.steps = []; // Array of { name, predicate: (event, prevEvents) => boolean }
  }

  followedBy(stepName, predicateFn) {
    this.steps.push({ name: stepName, predicate: predicateFn });
    return this;
  }
}

class CEPPatternMatcher {
  constructor(pattern) {
    this.pattern = pattern;
    this.activeMatches = []; // Array of { stepIndex, matchedEvents: [], startedAt: number }
    this.completedMatches = [];
  }

  processEvent(event, timestamp = Date.now()) {
    // 1. Purge expired candidate matches
    this.activeMatches = this.activeMatches.filter(m => (timestamp - m.startedAt) <= this.pattern.timeWindowMs);

    // 2. Try advancing existing active matches
    const newActiveList = [];
    for (const match of this.activeMatches) {
      const nextStep = this.pattern.steps[match.stepIndex];
      if (nextStep && nextStep.predicate(event, match.matchedEvents)) {
        const advanced = {
          stepIndex: match.stepIndex + 1,
          matchedEvents: [...match.matchedEvents, event],
          startedAt: match.startedAt
        };

        if (advanced.stepIndex >= this.pattern.steps.length) {
          // Full pattern match found!
          this.completedMatches.push({
            patternName: this.pattern.name,
            matchedEvents: advanced.matchedEvents,
            completedAt: new Date(timestamp).toISOString()
          });
        } else {
          newActiveList.push(advanced);
        }
      } else {
        newActiveList.push(match); // Keep waiting
      }
    }

    // 3. Try starting a new match candidate if event matches step 0
    if (this.pattern.steps.length > 0) {
      const firstStep = this.pattern.steps[0];
      if (firstStep.predicate(event, [])) {
        if (this.pattern.steps.length === 1) {
          this.completedMatches.push({
            patternName: this.pattern.name,
            matchedEvents: [event],
            completedAt: new Date(timestamp).toISOString()
          });
        } else {
          newActiveList.push({
            stepIndex: 1,
            matchedEvents: [event],
            startedAt: timestamp
          });
        }
      }
    }

    this.activeMatches = newActiveList;
  }

  getMatches() {
    return this.completedMatches;
  }
}

module.exports = {
  CEPPattern,
  CEPPatternMatcher
};
