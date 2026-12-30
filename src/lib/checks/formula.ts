import type { ParsedFile, Cell } from '../parser';
import type { Finding, Severity } from './types';
import { createFinding } from './types';

const ERROR_PATTERNS = [
  { pattern: /#REF!/g, title: '#REF! Error', severity: 'critical' as Severity },
  { pattern: /#DIV\/0!/g, title: '#DIV/0! Error', severity: 'critical' as Severity },
  { pattern: /#VALUE!/g, title: '#VALUE! Error', severity: 'critical' as Severity },
  { pattern: /#NAME\?/g, title: '#NAME? Error', severity: 'high' as Severity },
  { pattern: /#N\/A/g, title: '#N/A Error', severity: 'medium' as Severity },
  { pattern: /#NUM!/g, title: '#NUM! Error', severity: 'high' as Severity },
  { pattern: /#NULL!/g, title: '#NULL! Error', severity: 'high' as Severity },
  { pattern: /#CALC!/g, title: '#CALC! Error', severity: 'high' as Severity },
  { pattern: /#SPILL!/g, title: '#SPILL! Error', severity: 'high' as Severity },
];

// Ignore literal text and external workbooks. Only local A1 references
// belong in a sheet's cycle graph, even if remote cells use the same address.
function inspectReferences(source: string, sheets: Set<string>, sheet = '') {
  const missing = new Set<string>();
  const qualified = /(?:'((?:[^']|'')+)'|(?<![\p{L}\p{N}_.#])((?:\[[^\]]+\])?[\p{L}\p{N}_.]+))!(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?)/giu;
  const formula = source.replace(/"(?:""|[^"])*"/g, ' ').replace(qualified, (_, quoted, plain, address) => {
    const name = quoted?.replaceAll("''", "'") ?? plain;
    if (/[:\[]/.test(name)) return ' ';
    if (!sheets.has(name.toLowerCase())) missing.add(name);
    return name.toLowerCase() === sheet.toLowerCase() ? address : ' ';
  });
  return { formula, missing, broken: missing.size > 0 || formula.includes('#REF!') };
}

function detectCircularReferences(graph: Map<string, Set<string>>, sheet: string): Finding[] {
  const findings: Finding[] = [];

  const visited = new Set<string>();
  const recursionStack = new Set<string>();

  function hasCycle(node: string, path: string[]): boolean {
    if (recursionStack.has(node)) {
      const cycleStart = path.indexOf(node);
      const cycle = path.slice(cycleStart).join(' -> ');
      findings.push(createFinding(
        'critical',
        'formula',
        'Circular Reference Detected',
        `Circular reference found: ${cycle}`,
        sheet,
        { suggestion: 'Remove or restructure the circular formula chain' }
      ));
      return true;
    }
    if (visited.has(node)) return false;

    visited.add(node);
    recursionStack.add(node);
    path.push(node);

    const neighbors = graph.get(node) || new Set();
    for (const neighbor of neighbors) {
      hasCycle(neighbor, [...path]);
    }

    recursionStack.delete(node);
    return false;
  }

  graph.forEach((_, node) => {
    if (!visited.has(node)) {
      hasCycle(node, []);
    }
  });

  return findings;
}

function extractCellReferences(formula: string): { row: number; col: number }[] {
  const refs: { row: number; col: number }[] = [];
  const pattern = /\$?([A-Z]+)\$?(\d+)/g;
  let match;
  
  while ((match = pattern.exec(formula)) !== null) {
    const col = columnToIndex(match[1]);
    const row = parseInt(match[2], 10) - 1;
    refs.push({ row, col });
  }
  
  return refs;
}

function columnToIndex(col: string): number {
  let result = 0;
  for (let i = 0; i < col.length; i++) {
    result = result * 26 + (col.charCodeAt(i) - 64);
  }
  return result - 1;
}

function checkInconsistentFormulas(cells: Cell[], sheet: string): Finding[] {
  const findings: Finding[] = [];
  const formulaCells = cells.filter(c => c.formula);
  
  const rowsWithFormulas = new Map<number, Cell[]>();
  formulaCells.forEach(cell => {
    if (!rowsWithFormulas.has(cell.row)) {
      rowsWithFormulas.set(cell.row, []);
    }
    rowsWithFormulas.get(cell.row)!.push(cell);
  });

  rowsWithFormulas.forEach((rowCells, rowIndex) => {
    if (rowCells.length < 2) return;
    
    const firstFormula = rowCells[0].formula;
    const inconsistent = rowCells.filter(c => c.formula !== firstFormula);
    
    if (inconsistent.length > 0) {
      findings.push(createFinding(
        'medium',
        'formula',
        'Inconsistent Formulas in Row',
        `Row ${rowIndex + 1} has ${inconsistent.length} cells with formulas differing from the first cell`,
        sheet,
        { row: rowIndex, affectedCells: inconsistent.length, suggestion: 'Verify formula consistency across the row' }
      ));
    }
  });

  return findings;
}

export function runFormulaChecks(parsed: ParsedFile): Finding[] {
  const findings: Finding[] = [];
  const sheets = new Set(parsed.sheets.map(sheet => sheet.name.toLowerCase()));
  for (const name of parsed.definedNames ?? []) {
    if (name.Ref && inspectReferences(name.Ref, sheets).broken) {
      findings.push(createFinding('high', 'formula', 'Broken Defined Name',
        'Invalid reference in ' + name.Name, parsed.sheets[name.Sheet ?? -1]?.name ?? 'Workbook',
        { suggestion: 'Check the reference in Excel Name Manager' }));
    }
  }
  
  parsed.sheets.forEach(sheet => {
    const sheetFindings: Finding[] = [];
    const graph = new Map<string, Set<string>>();
    
    sheet.cells.forEach(cell => {
      const formatted = cell.formattedValue || String(cell.value || '');
      
      ERROR_PATTERNS.forEach(({ pattern, title, severity }) => {
        const matches = [...formatted.matchAll(pattern)];
        if (matches.length > 0) {
          sheetFindings.push(createFinding(
            severity,
            'formula',
            title,
            `Cell contains ${matches.length} instance(s) of ${title}`,
            sheet.name,
            { row: cell.row, col: cell.col, suggestion: `Fix the ${title} in this cell` }
          ));
        }
      });

      if (cell.formula) {
        const { formula, missing, broken } = inspectReferences(cell.formula, sheets, sheet.name);
        const refs = extractCellReferences(formula);
        graph.set(cell.row + ':' + cell.col, new Set(refs.map(r => r.row + ':' + r.col)));

        if (broken && !formatted.includes('#REF!')) {
          sheetFindings.push(createFinding('critical', 'formula', '#REF! Error',
            missing.size ? 'Missing sheet ' + [...missing].join(', ') : 'Formula contains a broken reference',
            sheet.name, { row: cell.row, col: cell.col, suggestion: 'Check the formula reference' }));
        }
        
        if (formula.includes('INDIRECT') || formula.includes('OFFSET')) {
          sheetFindings.push(createFinding(
            'medium',
            'formula',
            'Volatile Function Used',
            `Formula uses volatile function (INDIRECT/OFFSET) which recalculates on every change`,
            sheet.name,
            { row: cell.row, col: cell.col, suggestion: 'Consider replacing with non-volatile alternatives' }
          ));
        }

        if (formula.match(/[A-Z]+\d+:[A-Z]+\d+/)) {
          const rangeMatch = formula.match(/([A-Z]+\d+):([A-Z]+\d+)/);
          if (rangeMatch) {
            const start = rangeMatch[1];
            const end = rangeMatch[2];
            const startCol = columnToIndex(start.match(/[A-Z]+/)?.[0] || '');
            const endCol = columnToIndex(end.match(/[A-Z]+/)?.[0] || '');
            const startRow = parseInt(start.match(/\d+/)?.[0] || '1', 10) - 1;
            const endRow = parseInt(end.match(/\d+/)?.[0] || '1', 10) - 1;
            
            const rangeSize = (endRow - startRow + 1) * (endCol - startCol + 1);
            if (rangeSize > 10000) {
              sheetFindings.push(createFinding(
                'low',
                'formula',
                'Large Range Reference',
                `Formula references a large range (${rangeSize} cells) which may impact performance`,
                sheet.name,
                { row: cell.row, col: cell.col, suggestion: 'Consider using more specific ranges or structured references' }
              ));
            }
          }
        }
      }
    });

    sheetFindings.push(...detectCircularReferences(graph, sheet.name));
    sheetFindings.push(...checkInconsistentFormulas(sheet.cells, sheet.name));
    
    findings.push(...sheetFindings);
  });

  return findings;
}
