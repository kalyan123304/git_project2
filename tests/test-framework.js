/**
 * NEXUSDIST - Lightweight Built-In Asynchronous Test Framework
 * Provides BDD-style describe(), it(), expect(), assert(), and colored test execution reports.
 */

'use strict';

class AssertionError extends Error {
  constructor(message, expected, actual) {
    super(message);
    this.name = 'AssertionError';
    this.expected = expected;
    this.actual = actual;
  }
}

class Expectation {
  constructor(actual, isNegated = false) {
    this.actual = actual;
    this.isNegated = isNegated;
  }

  get not() {
    return new Expectation(this.actual, !this.isNegated);
  }

  toBe(expected) {
    const match = this.actual === expected;
    if (this.isNegated ? match : !match) {
      const msg = this.isNegated
        ? `Expected ${JSON.stringify(this.actual)} NOT to be ${JSON.stringify(expected)}`
        : `Expected ${JSON.stringify(this.actual)} to be ${JSON.stringify(expected)}`;
      throw new AssertionError(msg, expected, this.actual);
    }
  }

  toEqual(expected) {
    const actStr = JSON.stringify(this.actual);
    const expStr = JSON.stringify(expected);
    const match = actStr === expStr;
    if (this.isNegated ? match : !match) {
      const msg = this.isNegated
        ? `Expected ${actStr} NOT to equal ${expStr}`
        : `Expected ${actStr} to equal ${expStr}`;
      throw new AssertionError(msg, expected, this.actual);
    }
  }

  toBeTruthy() {
    const match = !!this.actual;
    if (this.isNegated ? match : !match) {
      throw new AssertionError(`Expected ${this.actual} to be truthy`, true, this.actual);
    }
  }

  toBeFalsy() {
    const match = !this.actual;
    if (this.isNegated ? match : !match) {
      throw new AssertionError(`Expected ${this.actual} to be falsy`, false, this.actual);
    }
  }

  toBeNull() {
    const match = this.actual === null;
    if (this.isNegated ? match : !match) {
      throw new AssertionError(`Expected ${this.actual} to be null`, null, this.actual);
    }
  }

  toBeGreaterThan(val) {
    const match = this.actual > val;
    if (this.isNegated ? match : !match) {
      throw new AssertionError(`Expected ${this.actual} > ${val}`, val, this.actual);
    }
  }

  toBeGreaterThanOrEqual(val) {
    const match = this.actual >= val;
    if (this.isNegated ? match : !match) {
      throw new AssertionError(`Expected ${this.actual} >= ${val}`, val, this.actual);
    }
  }

  toBeLessThan(val) {
    const match = this.actual < val;
    if (this.isNegated ? match : !match) {
      throw new AssertionError(`Expected ${this.actual} < ${val}`, val, this.actual);
    }
  }

  toBeLessThanOrEqual(val) {
    const match = this.actual <= val;
    if (this.isNegated ? match : !match) {
      throw new AssertionError(`Expected ${this.actual} <= ${val}`, val, this.actual);
    }
  }

  toContain(item) {
    let match = false;
    if (Array.isArray(this.actual)) {
      match = this.actual.includes(item);
    } else if (typeof this.actual === 'string') {
      match = this.actual.includes(item);
    }
    if (this.isNegated ? match : !match) {
      throw new AssertionError(`Expected ${JSON.stringify(this.actual)} to contain ${JSON.stringify(item)}`, item, this.actual);
    }
  }

  toThrow() {
    if (typeof this.actual !== 'function') {
      throw new AssertionError('Expected a function to test throwing');
    }
    let threw = false;
    try {
      this.actual();
    } catch (e) {
      threw = true;
    }
    if (this.isNegated ? threw : !threw) {
      throw new AssertionError('Expected function to throw an error', true, threw);
    }
  }
}

class TestSuite {
  constructor(name) {
    this.name = name;
    this.tests = [];
    this.beforeHooks = [];
    this.afterHooks = [];
    this.beforeEachHooks = [];
    this.afterEachHooks = [];
  }

  before(fn) { this.beforeHooks.push(fn); }
  after(fn) { this.afterHooks.push(fn); }
  beforeEach(fn) { this.beforeEachHooks.push(fn); }
  afterEach(fn) { this.afterEachHooks.push(fn); }

  it(description, fn) {
    this.tests.push({ description, fn });
  }

  async run() {
    console.log(`\n\x1b[1m\x1b[36m▶ Suite: ${this.name}\x1b[0m`);
    let passed = 0;
    let failed = 0;
    const errors = [];

    for (const hook of this.beforeHooks) await hook();

    for (const test of this.tests) {
      for (const hook of this.beforeEachHooks) await hook();

      const start = Date.now();
      try {
        await test.fn();
        const duration = Date.now() - start;
        console.log(`  \x1b[32m✔\x1b[0m ${test.description} \x1b[90m(${duration}ms)\x1b[0m`);
        passed += 1;
      } catch (err) {
        const duration = Date.now() - start;
        console.log(`  \x1b[31m✖\x1b[0m ${test.description} \x1b[90m(${duration}ms)\x1b[0m`);
        console.log(`    \x1b[31m${err.message}\x1b[0m`);
        failed += 1;
        errors.push({ test: test.description, error: err });
      }

      for (const hook of this.afterEachHooks) await hook();
    }

    for (const hook of this.afterHooks) await hook();

    return { name: this.name, passed, failed, total: this.tests.length, errors };
  }
}

let currentSuite = null;
const suites = [];

function describe(name, fn) {
  const suite = new TestSuite(name);
  currentSuite = suite;
  suites.push(suite);
  fn();
  currentSuite = null;
}

function it(description, fn) {
  if (!currentSuite) {
    throw new Error('it() must be called inside describe()');
  }
  currentSuite.it(description, fn);
}

function before(fn) { if (currentSuite) currentSuite.before(fn); }
function after(fn) { if (currentSuite) currentSuite.after(fn); }
function beforeEach(fn) { if (currentSuite) currentSuite.beforeEach(fn); }
function afterEach(fn) { if (currentSuite) currentSuite.afterEach(fn); }

function expect(actual) {
  return new Expectation(actual);
}

async function runAllSuites() {
  let totalPassed = 0;
  let totalFailed = 0;
  const start = Date.now();

  for (const suite of suites) {
    const res = await suite.run();
    totalPassed += res.passed;
    totalFailed += res.failed;
  }

  const duration = Date.now() - start;
  console.log('\n' + '='.repeat(60));
  if (totalFailed === 0) {
    console.log(`\x1b[32m\x1b[1m  ✔ ALL ${totalPassed} TESTS PASSED \x1b[0m\x1b[90m(${duration}ms)\x1b[0m`);
  } else {
    console.log(`\x1b[31m\x1b[1m  ✖ ${totalFailed} FAILED, ${totalPassed} PASSED \x1b[0m\x1b[90m(${duration}ms)\x1b[0m`);
  }
  console.log('='.repeat(60) + '\n');

  return { totalPassed, totalFailed, success: totalFailed === 0 };
}

module.exports = {
  describe,
  it,
  before,
  after,
  beforeEach,
  afterEach,
  expect,
  runAllSuites,
  suites
};
