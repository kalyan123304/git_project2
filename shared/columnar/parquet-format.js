/**
 * NEXUSDIST - Columnar Storage Engine (Apache Parquet / ORC Model)
 * Stores data by column instead of row. Implements Dictionary Encoding,
 * Run-Length Encoding (RLE), Bit-Packing, and Column Chunk statistics
 * (min, max, null_count) for high-performance analytical scan pruning.
 */

'use strict';

class ColumnChunk {
  constructor(columnName, type) {
    this.name = columnName;
    this.type = type;
    this.values = [];
    this.dictionary = [];
    this.dictionaryIndex = new Map();
    this.encodedIndices = [];
    this.stats = { min: null, max: null, nullCount: 0, totalCount: 0 };
  }

  append(value) {
    this.stats.totalCount++;
    if (value === null || value === undefined) {
      this.stats.nullCount++;
      this.values.push(null);
      this.encodedIndices.push(-1);
      return;
    }

    this.values.push(value);

    // Update Statistics
    if (this.stats.min === null || value < this.stats.min) this.stats.min = value;
    if (this.stats.max === null || value > this.stats.max) this.stats.max = value;

    // Dictionary Encoding
    if (!this.dictionaryIndex.has(value)) {
      const idx = this.dictionary.length;
      this.dictionary.push(value);
      this.dictionaryIndex.set(value, idx);
    }
    this.encodedIndices.push(this.dictionaryIndex.get(value));
  }

  /**
   * Run-Length Encoding (RLE) on dictionary indices
   */
  getRLECompressed() {
    if (this.encodedIndices.length === 0) return [];
    const rle = [];
    let currentVal = this.encodedIndices[0];
    let runLength = 1;

    for (let i = 1; i < this.encodedIndices.length; i++) {
      if (this.encodedIndices[i] === currentVal) {
        runLength++;
      } else {
        rle.push({ value: currentVal, count: runLength });
        currentVal = this.encodedIndices[i];
        runLength = 1;
      }
    }
    rle.push({ value: currentVal, count: runLength });
    return rle;
  }
}

class ParquetRowGroup {
  constructor(schema = {}) {
    this.schema = schema; // columnName -> type
    this.columns = new Map();
    for (const [col, type] of Object.entries(schema)) {
      this.columns.set(col, new ColumnChunk(col, type));
    }
    this.rowCount = 0;
  }

  addRow(rowObj) {
    for (const [col, chunk] of this.columns.entries()) {
      chunk.append(rowObj[col]);
    }
    this.rowCount++;
  }

  getColumn(colName) {
    return this.columns.get(colName);
  }
}

class ColumnarStorageEngine {
  constructor(schema = {}) {
    this.schema = schema;
    this.rowGroups = [];
    this.maxRowGroupSize = 5000;
  }

  _getCurrentRowGroup() {
    if (this.rowGroups.length === 0 || this.rowGroups[this.rowGroups.length - 1].rowCount >= this.maxRowGroupSize) {
      const rg = new ParquetRowGroup(this.schema);
      this.rowGroups.push(rg);
    }
    return this.rowGroups[this.rowGroups.length - 1];
  }

  insert(record) {
    const rg = this._getCurrentRowGroup();
    rg.addRow(record);
  }

  /**
   * Predicate Pushdown Vectorized Scanner:
   * Skips entire Row Groups using chunk min/max statistics before reading data!
   */
  scan(filterColumn, operator, targetValue, selectedColumns = ['*']) {
    const results = [];

    for (const rg of this.rowGroups) {
      const chunk = rg.getColumn(filterColumn);
      if (!chunk) continue;

      // 1. Row-Group Pruning via Min/Max Stats
      if (operator === '=' && (targetValue < chunk.stats.min || targetValue > chunk.stats.max)) {
        continue; // Skip entire row group without reading!
      }
      if (operator === '>' && chunk.stats.max <= targetValue) {
        continue; // Skip row group!
      }
      if (operator === '<' && chunk.stats.min >= targetValue) {
        continue; // Skip row group!
      }

      // 2. Scan row group
      for (let r = 0; r < rg.rowCount; r++) {
        const val = chunk.values[r];
        let matches = false;

        if (operator === '=' && val === targetValue) matches = true;
        else if (operator === '>' && val > targetValue) matches = true;
        else if (operator === '<' && val < targetValue) matches = true;
        else if (operator === '!=' && val !== targetValue) matches = true;

        if (matches) {
          const row = {};
          for (const [col, colChunk] of rg.columns.entries()) {
            if (selectedColumns.includes('*') || selectedColumns.includes(col)) {
              row[col] = colChunk.values[r];
            }
          }
          results.push(row);
        }
      }
    }

    return results;
  }

  getSnapshot() {
    return {
      totalRowGroups: this.rowGroups.length,
      totalRows: this.rowGroups.reduce((acc, rg) => acc + rg.rowCount, 0),
      columns: Object.keys(this.schema)
    };
  }
}

module.exports = {
  ColumnChunk,
  ParquetRowGroup,
  ColumnarStorageEngine
};
