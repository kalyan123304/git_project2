/**
 * NEXUSDIST Raft Consensus - Replicated Log Store
 */

class RaftLog {
  constructor() {
    this.entries = [{ term: 0, index: 0, command: null }]; // Sentinel entry at index 0
    this.commitIndex = 0;
    this.lastApplied = 0;
  }

  append(term, command) {
    const index = this.entries.length;
    const entry = {
      term,
      index,
      command,
      timestamp: new Date().toISOString()
    };
    this.entries.push(entry);
    return entry;
  }

  getEntry(index) {
    return this.entries[index] || null;
  }

  getLastEntry() {
    return this.entries[this.entries.length - 1];
  }

  getLastIndex() {
    return this.entries.length - 1;
  }

  getLastTerm() {
    return this.getLastEntry().term;
  }

  truncateFrom(index) {
    if (index < this.entries.length) {
      this.entries.splice(index);
    }
  }

  getEntriesFrom(index) {
    return this.entries.slice(index);
  }

  toJSON() {
    return {
      entries: this.entries,
      commitIndex: this.commitIndex,
      lastApplied: this.lastApplied,
      lastIndex: this.getLastIndex(),
      lastTerm: this.getLastTerm()
    };
  }
}

module.exports = RaftLog;
