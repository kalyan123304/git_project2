/**
 * NEXUSDIST Schema and Input Validation Utility
 */

const { ValidationError } = require('../constants/errors');

class Validator {
  /**
   * Validates that an object conforms to required fields and types
   */
  static validate(data, schema, options = { allowUnknown: true }) {
    if (!data || typeof data !== 'object') {
      throw new ValidationError('Input payload must be a non-null object');
    }

    const errors = [];
    const sanitized = {};

    for (const [field, rules] of Object.entries(schema)) {
      const value = data[field];

      // Check required
      if (rules.required && (value === undefined || value === null || value === '')) {
        errors.push({ field, rule: 'required', message: `Field '${field}' is required` });
        continue;
      }

      // If value is missing and not required, set default if available
      if (value === undefined || value === null) {
        if (rules.default !== undefined) {
          sanitized[field] = typeof rules.default === 'function' ? rules.default() : rules.default;
        }
        continue;
      }

      // Check type
      if (rules.type) {
        const typeCheckPassed = this._checkType(value, rules.type);
        if (!typeCheckPassed) {
          errors.push({
            field,
            rule: 'type',
            message: `Field '${field}' must be of type ${rules.type}, received ${typeof value}`
          });
          continue;
        }
      }

      // Check string length
      if (typeof value === 'string') {
        if (rules.minLength && value.length < rules.minLength) {
          errors.push({ field, rule: 'minLength', message: `Field '${field}' must be at least ${rules.minLength} characters` });
        }
        if (rules.maxLength && value.length > rules.maxLength) {
          errors.push({ field, rule: 'maxLength', message: `Field '${field}' cannot exceed ${rules.maxLength} characters` });
        }
        if (rules.pattern && !rules.pattern.test(value)) {
          errors.push({ field, rule: 'pattern', message: `Field '${field}' format is invalid` });
        }
        if (rules.email && !this.isEmail(value)) {
          errors.push({ field, rule: 'email', message: `Field '${field}' must be a valid email address` });
        }
      }

      // Check number range
      if (typeof value === 'number') {
        if (rules.min !== undefined && value < rules.min) {
          errors.push({ field, rule: 'min', message: `Field '${field}' must be >= ${rules.min}` });
        }
        if (rules.max !== undefined && value > rules.max) {
          errors.push({ field, rule: 'max', message: `Field '${field}' must be <= ${rules.max}` });
        }
      }

      // Check enum values
      if (rules.enum && Array.isArray(rules.enum) && !rules.enum.includes(value)) {
        errors.push({
          field,
          rule: 'enum',
          message: `Field '${field}' must be one of [${rules.enum.join(', ')}], received '${value}'`
        });
      }

      // Custom validator function
      if (typeof rules.custom === 'function') {
        try {
          const customResult = rules.custom(value, data);
          if (customResult !== true && typeof customResult === 'string') {
            errors.push({ field, rule: 'custom', message: customResult });
          }
        } catch (err) {
          errors.push({ field, rule: 'custom', message: err.message });
        }
      }

      sanitized[field] = value;
    }

    if (options.allowUnknown) {
      for (const [key, val] of Object.entries(data)) {
        if (!schema[key]) {
          sanitized[key] = val;
        }
      }
    }

    if (errors.length > 0) {
      throw new ValidationError(`Validation failed: ${errors.map(e => e.message).join('; ')}`, errors);
    }

    return sanitized;
  }

  static _checkType(value, expectedType) {
    if (expectedType === 'array') return Array.isArray(value);
    if (expectedType === 'integer') return Number.isInteger(value);
    if (expectedType === 'number') return typeof value === 'number' && !isNaN(value);
    if (expectedType === 'boolean') return typeof value === 'boolean';
    if (expectedType === 'string') return typeof value === 'string';
    if (expectedType === 'object') return typeof value === 'object' && value !== null && !Array.isArray(value);
    return typeof value === expectedType;
  }

  static isEmail(str) {
    if (typeof str !== 'string') return false;
    const re = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    return re.test(str.trim());
  }

  static isUUID(str) {
    if (typeof str !== 'string') return false;
    const re = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return re.test(str.trim());
  }

  static sanitizeString(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/[<>'"&]/g, (tag) => {
      const chars = { '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;', '&': '&amp;' };
      return chars[tag] || tag;
    }).trim();
  }
}

module.exports = Validator;
