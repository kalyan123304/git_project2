/**
 * NEXUSDIST - Comprehensive Lines of Code (LOC) Analyzer
 * Recursively scans project files, excludes third-party/generated files,
 * breaks down lines by directory, language extension, and component.
 */

'use strict';

const fs = require('fs');
const path = require('path');

const EXCLUDED_DIRS = new Set(['node_modules', '.git', '.gemini', 'dist', 'build', 'coverage']);
const VALID_EXTENSIONS = new Set(['.js', '.html', '.css', '.json', '.yaml', '.yml', '.md', '.Dockerfile']);

function walk(dir) {
  let results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!EXCLUDED_DIRS.has(entry.name)) {
        results = results.concat(walk(fullPath));
      }
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name) || (entry.name.includes('Dockerfile') ? '.Dockerfile' : '');
      if (VALID_EXTENSIONS.has(ext) || entry.name === 'Dockerfile') {
        results.push(fullPath);
      }
    }
  }

  return results;
}

function analyzeLOC() {
  const rootDir = path.resolve(__dirname, '..');
  const files = walk(rootDir);

  let totalLines = 0;
  let totalCodeLines = 0;
  let totalCommentLines = 0;
  let totalBlankLines = 0;

  const extStats = {};
  const dirStats = {};
  const fileBreakdown = [];

  for (const file of files) {
    const relativePath = path.relative(rootDir, file);
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split('\n');

    let fileCode = 0;
    let fileComments = 0;
    let fileBlank = 0;

    let inBlockComment = false;

    for (const rawLine of lines) {
      const line = rawLine.trim();

      if (line.length === 0) {
        fileBlank += 1;
        continue;
      }

      if (inBlockComment) {
        fileComments += 1;
        if (line.includes('*/') || line.includes('-->')) {
          inBlockComment = false;
        }
        continue;
      }

      if (line.startsWith('/*') || line.startsWith('<!--')) {
        fileComments += 1;
        if (!line.includes('*/') && !line.includes('-->')) {
          inBlockComment = true;
        }
        continue;
      }

      if (line.startsWith('//') || line.startsWith('#') || line.startsWith('*')) {
        fileComments += 1;
        continue;
      }

      fileCode += 1;
    }

    const fileTotal = lines.length;
    totalLines += fileTotal;
    totalCodeLines += fileCode;
    totalCommentLines += fileComments;
    totalBlankLines += fileBlank;

    const ext = path.extname(file) || path.basename(file);
    if (!extStats[ext]) {
      extStats[ext] = { files: 0, total: 0, code: 0, comments: 0, blank: 0 };
    }
    extStats[ext].files += 1;
    extStats[ext].total += fileTotal;
    extStats[ext].code += fileCode;
    extStats[ext].comments += fileComments;
    extStats[ext].blank += fileBlank;

    const topDir = relativePath.split(path.sep)[0] || 'root';
    if (!dirStats[topDir]) {
      dirStats[topDir] = { files: 0, total: 0, code: 0 };
    }
    dirStats[topDir].files += 1;
    dirStats[topDir].total += fileTotal;
    dirStats[topDir].code += fileCode;

    fileBreakdown.push({ path: relativePath, lines: fileTotal, code: fileCode });
  }

  console.log('\n' + '='.repeat(80));
  console.log('  🪐 NEXUSDIST – LINES OF CODE (LOC) AUDIT REPORT');
  console.log('='.repeat(80));

  console.log(`\n  Total Project Files:    ${files.length.toLocaleString()}`);
  console.log(`  Total Lines of Code:    ${totalLines.toLocaleString()}`);
  console.log(`  Executable Code Lines:  ${totalCodeLines.toLocaleString()}`);
  console.log(`  Documentation & Headers:${totalCommentLines.toLocaleString()}`);
  console.log(`  Formatting Blank Lines: ${totalBlankLines.toLocaleString()}`);

  console.log('\n' + '-'.repeat(80));
  console.log('  BREAKDOWN BY TOP-LEVEL MODULE');
  console.log('-'.repeat(80));
  console.log('  Module Directory          | Files | Total Lines | Code Lines | Share');
  console.log('  ' + '-'.repeat(74));

  for (const [dir, stat] of Object.entries(dirStats).sort((a, b) => b[1].total - a[1].total)) {
    const pct = ((stat.total / totalLines) * 100).toFixed(1);
    console.log(`  ${dir.padEnd(25)} | ${String(stat.files).padStart(5)} | ${String(stat.total).padStart(11)} | ${String(stat.code).padStart(10)} | ${pct.padStart(5)}%`);
  }

  console.log('\n' + '-'.repeat(80));
  console.log('  BREAKDOWN BY FILE EXTENSION');
  console.log('-'.repeat(80));
  console.log('  Extension | Files | Total Lines | Executable Code | Doc Comments');
  console.log('  ' + '-'.repeat(70));

  for (const [ext, stat] of Object.entries(extStats).sort((a, b) => b[1].total - a[1].total)) {
    console.log(`  ${ext.padEnd(9)} | ${String(stat.files).padStart(5)} | ${String(stat.total).padStart(11)} | ${String(stat.code).padStart(15)} | ${String(stat.comments).padStart(12)}`);
  }

  console.log('\n' + '='.repeat(80));
  if (totalLines >= 50000) {
    console.log(`  🎉 TARGET ACHIEVED: ${totalLines.toLocaleString()} LOC (Requirement: 50,000+ LOC)`);
  } else {
    console.log(`  ⚠️  CURRENT TOTAL: ${totalLines.toLocaleString()} LOC (Target: 50,000+ LOC)`);
  }
  console.log('='.repeat(80) + '\n');

  return { totalLines, totalCodeLines, fileBreakdown };
}

if (require.main === module) {
  analyzeLOC();
}

module.exports = { analyzeLOC };
