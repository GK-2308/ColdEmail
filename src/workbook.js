const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

function ensureDirectoryForFile(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function buildHeaderOrder(rows, preferredHeaders = []) {
  const seen = new Set();
  const headers = [];

  for (const header of preferredHeaders) {
    if (header && !seen.has(header)) {
      seen.add(header);
      headers.push(header);
    }
  }

  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (key && !seen.has(key)) {
        seen.add(key);
        headers.push(key);
      }
    }
  }

  return headers;
}

function writeWorkbook(filePath, sheetName, rows, preferredHeaders = []) {
  ensureDirectoryForFile(filePath);

  const workbook = XLSX.utils.book_new();
  const headers = buildHeaderOrder(rows, preferredHeaders);
  const worksheet = rows.length === 0
    ? XLSX.utils.aoa_to_sheet(headers.length ? [headers] : [])
    : XLSX.utils.json_to_sheet(rows, { header: headers });

  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, filePath);
}

function ensureWorkbook(filePath, sheetName, preferredHeaders = []) {
  if (!fs.existsSync(filePath)) {
    writeWorkbook(filePath, sheetName, [], preferredHeaders);
  }
}

function readRows(filePath, sheetName, preferredHeaders = []) {
  ensureWorkbook(filePath, sheetName, preferredHeaders);

  const workbook = XLSX.readFile(filePath);
  const worksheet = workbook.Sheets[sheetName];

  if (!worksheet) {
    writeWorkbook(filePath, sheetName, [], preferredHeaders);
    return [];
  }

  return XLSX.utils.sheet_to_json(worksheet, { defval: '' });
}

module.exports = {
  ensureWorkbook,
  readRows,
  writeWorkbook,
};
