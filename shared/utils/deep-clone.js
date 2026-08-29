/**
 * NEXUSDIST Deep Clone and Object Diffing Utilities
 * Handles deep cloning, circular references, structural diffing, and merging
 */

class DeepClone {
  /**
   * Deep clone supporting primitives, Date, RegExp, Map, Set, Array, and Plain Objects
   */
  static clone(obj, hash = new WeakMap()) {
    if (obj === null || typeof obj !== 'object') {
      return obj;
    }

    if (obj instanceof Date) {
      return new Date(obj.getTime());
    }

    if (obj instanceof RegExp) {
      return new RegExp(obj.source, obj.flags);
    }

    if (obj instanceof Map) {
      const copy = new Map();
      hash.set(obj, copy);
      for (const [key, value] of obj.entries()) {
        copy.set(this.clone(key, hash), this.clone(value, hash));
      }
      return copy;
    }

    if (obj instanceof Set) {
      const copy = new Set();
      hash.set(obj, copy);
      for (const value of obj.values()) {
        copy.add(this.clone(value, hash));
      }
      return copy;
    }

    if (hash.has(obj)) {
      return hash.get(obj);
    }

    if (Array.isArray(obj)) {
      const copy = [];
      hash.set(obj, copy);
      for (let i = 0; i < obj.length; i++) {
        copy[i] = this.clone(obj[i], hash);
      }
      return copy;
    }

    const copy = Object.create(Object.getPrototypeOf(obj));
    hash.set(obj, copy);

    for (const key of Reflect.ownKeys(obj)) {
      copy[key] = this.clone(obj[key], hash);
    }

    return copy;
  }

  /**
   * Deeply merges target with source objects
   */
  static merge(target, ...sources) {
    if (!sources.length) return target;
    const source = sources.shift();

    if (this._isObject(target) && this._isObject(source)) {
      for (const key in source) {
        if (this._isObject(source[key])) {
          if (!target[key]) Object.assign(target, { [key]: {} });
          this.merge(target[key], source[key]);
        } else {
          Object.assign(target, { [key]: source[key] });
        }
      }
    }

    return this.merge(target, ...sources);
  }

  /**
   * Generates diff between two objects
   */
  static diff(original, updated) {
    const changes = {};

    for (const key of Object.keys(updated)) {
      if (!(key in original)) {
        changes[key] = { type: 'added', newValue: updated[key] };
      } else if (JSON.stringify(original[key]) !== JSON.stringify(updated[key])) {
        changes[key] = {
          type: 'modified',
          oldValue: original[key],
          newValue: updated[key]
        };
      }
    }

    for (const key of Object.keys(original)) {
      if (!(key in updated)) {
        changes[key] = { type: 'removed', oldValue: original[key] };
      }
    }

    return changes;
  }

  static _isObject(item) {
    return item && typeof item === 'object' && !Array.isArray(item);
  }
}

module.exports = DeepClone;
