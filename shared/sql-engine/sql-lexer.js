/**
 * NEXUSDIST - SQL Lexical Analyzer (Lexer / Tokenizer)
 * Tokenizes SQL queries into structured tokens with line and column positions.
 */

'use strict';

const TokenType = {
  KEYWORD: 'KEYWORD',
  IDENTIFIER: 'IDENTIFIER',
  STRING: 'STRING',
  NUMBER: 'NUMBER',
  OPERATOR: 'OPERATOR',
  PUNCTUATION: 'PUNCTUATION',
  EOF: 'EOF'
};

const SQL_KEYWORDS = new Set([
  'SELECT', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
  'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'IN', 'LIKE', 'BETWEEN',
  'JOIN', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'OUTER', 'CROSS', 'ON',
  'GROUP', 'BY', 'HAVING', 'ORDER', 'ASC', 'DESC', 'LIMIT', 'OFFSET',
  'AS', 'DISTINCT', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'CREATE', 'TABLE'
]);

class Token {
  constructor(type, value, position) {
    this.type = type;
    this.value = value;
    this.position = position;
  }
}

class SQLLexer {
  constructor(input) {
    this.input = input || '';
    this.pos = 0;
  }

  tokenize() {
    const tokens = [];

    while (this.pos < this.input.length) {
      const char = this.input[this.pos];

      // 1. Whitespace
      if (/\s/.test(char)) {
        this.pos++;
        continue;
      }

      // 2. Comments (-- comment)
      if (char === '-' && this.input[this.pos + 1] === '-') {
        while (this.pos < this.input.length && this.input[this.pos] !== '\n') {
          this.pos++;
        }
        continue;
      }

      // 3. String Literals ('hello' or "hello")
      if (char === "'" || char === '"') {
        const quote = char;
        const start = this.pos;
        this.pos++;
        let strVal = '';

        while (this.pos < this.input.length && this.input[this.pos] !== quote) {
          strVal += this.input[this.pos];
          this.pos++;
        }
        this.pos++; // Skip closing quote
        tokens.push(new Token(TokenType.STRING, strVal, start));
        continue;
      }

      // 4. Numbers
      if (/[0-9]/.test(char)) {
        const start = this.pos;
        let numStr = '';
        while (this.pos < this.input.length && /[0-9\.]/.test(this.input[this.pos])) {
          numStr += this.input[this.pos];
          this.pos++;
        }
        tokens.push(new Token(TokenType.NUMBER, parseFloat(numStr), start));
        continue;
      }

      // 5. Identifiers & Keywords
      if (/[a-zA-Z_]/.test(char)) {
        const start = this.pos;
        let ident = '';
        while (this.pos < this.input.length && /[a-zA-Z0-9_\.]/.test(this.input[this.pos])) {
          ident += this.input[this.pos];
          this.pos++;
        }

        const upper = ident.toUpperCase();
        if (SQL_KEYWORDS.has(upper)) {
          tokens.push(new Token(TokenType.KEYWORD, upper, start));
        } else {
          tokens.push(new Token(TokenType.IDENTIFIER, ident, start));
        }
        continue;
      }

      // 6. Operators (>=, <=, !=, =, >, <)
      if (['=', '>', '<', '!', '+', '-', '*', '/'].includes(char)) {
        const start = this.pos;
        let op = char;
        const nextChar = this.input[this.pos + 1];
        if ((char === '>' || char === '<' || char === '!') && nextChar === '=') {
          op += nextChar;
          this.pos++;
        }
        this.pos++;
        tokens.push(new Token(TokenType.OPERATOR, op, start));
        continue;
      }

      // 7. Punctuation (, ( ) ;)
      if ([',', '(', ')', ';'].includes(char)) {
        tokens.push(new Token(TokenType.PUNCTUATION, char, this.pos));
        this.pos++;
        continue;
      }

      this.pos++;
    }

    tokens.push(new Token(TokenType.EOF, '', this.pos));
    return tokens;
  }
}

module.exports = {
  TokenType,
  Token,
  SQLLexer
};
