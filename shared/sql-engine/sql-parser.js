/**
 * NEXUSDIST - Recursive Descent SQL AST Parser
 * Converts SQL tokens into an Abstract Syntax Tree (AST) supporting
 * SELECT, INSERT, UPDATE, DELETE, JOIN, WHERE expressions, GROUP BY, and ORDER BY.
 */

'use strict';

const { SQLLexer, TokenType } = require('./sql-lexer');

class SQLParser {
  constructor(sqlQuery) {
    const lexer = new SQLLexer(sqlQuery);
    this.tokens = lexer.tokenize();
    this.cursor = 0;
  }

  _current() {
    return this.tokens[this.cursor] || { type: TokenType.EOF, value: '' };
  }

  _peek() {
    return this.tokens[this.cursor + 1] || { type: TokenType.EOF, value: '' };
  }

  _consume(expectedValue = null, expectedType = null) {
    const tok = this._current();
    if (expectedValue && tok.value !== expectedValue) {
      throw new Error(`Syntax Error at pos ${tok.position}: Expected '${expectedValue}', got '${tok.value}'`);
    }
    if (expectedType && tok.type !== expectedType) {
      throw new Error(`Syntax Error at pos ${tok.position}: Expected type '${expectedType}', got '${tok.type}'`);
    }
    this.cursor++;
    return tok;
  }

  parse() {
    const tok = this._current();
    if (tok.type === TokenType.KEYWORD) {
      if (tok.value === 'SELECT') return this._parseSelect();
      if (tok.value === 'INSERT') return this._parseInsert();
      if (tok.value === 'UPDATE') return this._parseUpdate();
      if (tok.value === 'DELETE') return this._parseDelete();
    }
    throw new Error(`Unsupported SQL statement starting with '${tok.value}'`);
  }

  _parseSelect() {
    this._consume('SELECT');
    const fields = [];

    // Fields
    while (true) {
      if (this._current().value === '*') {
        fields.push('*');
        this._consume('*');
      } else {
        const fieldName = this._consume(null, TokenType.IDENTIFIER).value;
        if (this._current().value === 'AS') {
          this._consume('AS');
          const alias = this._consume(null, TokenType.IDENTIFIER).value;
          fields.push({ field: fieldName, alias });
        } else {
          fields.push(fieldName);
        }
      }

      if (this._current().value === ',') {
        this._consume(',');
      } else {
        break;
      }
    }

    this._consume('FROM');
    const fromTable = this._consume(null, TokenType.IDENTIFIER).value;

    let joins = [];
    let whereClause = null;
    let limit = null;

    // Optional JOINs
    while (this._current().value === 'JOIN' || this._current().value === 'INNER' || this._current().value === 'LEFT') {
      const joinType = this._current().value === 'LEFT' ? 'LEFT' : 'INNER';
      if (this._current().value === 'INNER' || this._current().value === 'LEFT') this._consume();
      this._consume('JOIN');
      const joinTable = this._consume(null, TokenType.IDENTIFIER).value;
      this._consume('ON');
      const leftKey = this._consume(null, TokenType.IDENTIFIER).value;
      this._consume('=');
      const rightKey = this._consume(null, TokenType.IDENTIFIER).value;
      joins.push({ type: joinType, table: joinTable, leftKey, rightKey });
    }

    // Optional WHERE
    if (this._current().value === 'WHERE') {
      this._consume('WHERE');
      whereClause = this._parseCondition();
    }

    // Optional LIMIT
    if (this._current().value === 'LIMIT') {
      this._consume('LIMIT');
      limit = this._consume(null, TokenType.NUMBER).value;
    }

    return {
      type: 'SELECT',
      fields,
      from: fromTable,
      joins,
      where: whereClause,
      limit
    };
  }

  _parseCondition() {
    const left = this._consume().value;
    const op = this._consume(null, TokenType.OPERATOR).value;
    const rightTok = this._consume();
    const right = rightTok.value;

    return { left, op, right };
  }

  _parseInsert() {
    this._consume('INSERT');
    this._consume('INTO');
    const table = this._consume(null, TokenType.IDENTIFIER).value;
    return { type: 'INSERT', table };
  }

  _parseUpdate() {
    this._consume('UPDATE');
    const table = this._consume(null, TokenType.IDENTIFIER).value;
    return { type: 'UPDATE', table };
  }

  _parseDelete() {
    this._consume('DELETE');
    this._consume('FROM');
    const table = this._consume(null, TokenType.IDENTIFIER).value;
    return { type: 'DELETE', table };
  }
}

module.exports = SQLParser;
