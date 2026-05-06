const XLSX = require('xlsx');
const { ensureWorkbook } = require('./workbook');

const DEFAULT_CONTACT_HEADERS = [
  'email',
  'hr_name',
  'company_name',
  'status',
  'last_attempt_at',
  'last_sent_at',
  'notes',
];

const HEADER_ALIASES = {
  email: ['email', 'emailid', 'emailaddress', 'mail', 'mailid'],
  hrName: ['hrname', 'hr_name', 'hr', 'name', 'contactname', 'personname'],
  companyName: ['companyname', 'company_name', 'company'],
  location: ['location', 'city'],
  status: ['status'],
  lastAttemptAt: ['lastattemptat'],
  lastSentAt: ['lastsentat'],
  notes: ['notes', 'remark', 'remarks'],
};

const TRACKING_COLUMNS = [
  ['status', 'status'],
  ['lastAttemptAt', 'last_attempt_at'],
  ['lastSentAt', 'last_sent_at'],
  ['notes', 'notes'],
];

function normalizeText(value) {
  return String(value ?? '').trim();
}

function normalizeStatus(value) {
  return normalizeText(value).toLowerCase();
}

function normalizeHeader(value) {
  return normalizeText(value).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function hasData(row) {
  return row.some((cell) => normalizeText(cell) !== '');
}

function ensureContactsWorkbook(config) {
  ensureWorkbook(config.contactsFile, config.contactsSheetName || 'contacts', DEFAULT_CONTACT_HEADERS);
}

function resolveSheetName(workbook, configuredSheetName) {
  if (configuredSheetName && workbook.SheetNames.includes(configuredSheetName)) {
    return configuredSheetName;
  }

  if (configuredSheetName) {
    const normalizedTarget = normalizeHeader(configuredSheetName);
    const matched = workbook.SheetNames.find((sheetName) => normalizeHeader(sheetName) === normalizedTarget);

    if (matched) {
      return matched;
    }
  }

  if (workbook.SheetNames.length === 1) {
    return workbook.SheetNames[0];
  }

  throw new Error(
    `Sheet "${configuredSheetName}" was not found in ${workbook.SheetNames.join(', ')}`
  );
}

function isAliasMatch(field, value) {
  return HEADER_ALIASES[field].includes(normalizeHeader(value));
}

function detectHeaderRow(rows) {
  const maxRowsToScan = Math.min(rows.length, 25);

  for (let index = 0; index < maxRowsToScan; index += 1) {
    const row = rows[index] || [];

    if (!hasData(row)) {
      continue;
    }

    const hasEmail = row.some((value) => isAliasMatch('email', value));
    const hasCompanyName = row.some((value) => isAliasMatch('companyName', value));

    if (hasEmail && hasCompanyName) {
      return index;
    }
  }

  throw new Error('Could not detect a header row with company and email columns.');
}

function buildColumnMap(headerRow) {
  const columnMap = {};

  for (let index = 0; index < headerRow.length; index += 1) {
    const value = headerRow[index];

    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(normalizeHeader(value)) && columnMap[field] === undefined) {
        columnMap[field] = index;
      }
    }
  }

  return columnMap;
}

function ensureRowLength(row, length) {
  while (row.length < length) {
    row.push('');
  }
}

function ensureTrackingColumns(rows, headerRowIndex, columnMap) {
  const headerRow = rows[headerRowIndex] || [];
  rows[headerRowIndex] = headerRow;

  for (const [field, headerLabel] of TRACKING_COLUMNS) {
    if (columnMap[field] === undefined) {
      columnMap[field] = headerRow.length;
      headerRow.push(headerLabel);
    }
  }

  const targetLength = headerRow.length;

  for (let index = headerRowIndex + 1; index < rows.length; index += 1) {
    const row = rows[index] || [];
    rows[index] = row;
    ensureRowLength(row, targetLength);
  }
}

function readCell(row, columnIndex) {
  if (columnIndex === undefined) {
    return '';
  }

  return normalizeText(row[columnIndex]);
}

function loadContacts(config) {
  ensureContactsWorkbook(config);

  const workbook = XLSX.readFile(config.contactsFile);
  const sheetName = resolveSheetName(workbook, config.contactsSheetName);
  const worksheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
  const headerRowIndex = detectHeaderRow(rows);
  const columnMap = buildColumnMap(rows[headerRowIndex] || []);

  if (columnMap.email === undefined) {
    throw new Error('Could not find an email column in the selected sheet.');
  }

  if (columnMap.companyName === undefined) {
    throw new Error('Could not find a company name column in the selected sheet.');
  }

  ensureTrackingColumns(rows, headerRowIndex, columnMap);

  const contacts = [];

  for (let rowIndex = headerRowIndex + 1; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] || [];

    if (!hasData(row)) {
      continue;
    }

    ensureRowLength(row, rows[headerRowIndex].length);

    contacts.push({
      id: rowIndex - headerRowIndex,
      rowIndex,
      rowArray: row,
      email: readCell(row, columnMap.email),
      hrName: readCell(row, columnMap.hrName),
      companyName: readCell(row, columnMap.companyName),
      location: readCell(row, columnMap.location),
      status: normalizeStatus(readCell(row, columnMap.status)),
      lastAttemptAt: readCell(row, columnMap.lastAttemptAt),
      lastSentAt: readCell(row, columnMap.lastSentAt),
      notes: readCell(row, columnMap.notes),
    });
  }

  return {
    workbook,
    sheetName,
    rows,
    headerRowIndex,
    columnMap,
    contacts,
  };
}

function filterPendingContacts(contacts) {
  return contacts.filter((contact) => Boolean(contact.email) && !['sent', 'skipped'].includes(contact.status));
}

function updateContactResult(store, contact, result) {
  const row = store.rows[contact.rowIndex];
  const status = normalizeStatus(result.status);
  const notes = normalizeText(result.notes);
  const lastAttemptAt = normalizeText(result.lastAttemptAt);
  const lastSentAt = normalizeText(result.lastSentAt);

  row[store.columnMap.status] = status;
  row[store.columnMap.lastAttemptAt] = lastAttemptAt;
  row[store.columnMap.lastSentAt] = lastSentAt;
  row[store.columnMap.notes] = notes;

  contact.status = status;
  contact.lastAttemptAt = lastAttemptAt;
  contact.lastSentAt = lastSentAt;
  contact.notes = notes;
}

function saveContacts(config, store) {
  const worksheet = XLSX.utils.aoa_to_sheet(store.rows);
  store.workbook.Sheets[store.sheetName] = worksheet;
  XLSX.writeFile(store.workbook, config.contactsFile);
}

module.exports = {
  DEFAULT_CONTACT_HEADERS,
  ensureContactsWorkbook,
  filterPendingContacts,
  loadContacts,
  saveContacts,
  updateContactResult,
};
