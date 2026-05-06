const { ensureWorkbook, readRows, writeWorkbook } = require('./workbook');

const LOG_HEADERS = [
  'run_id',
  'email',
  'delivered_to',
  'hr_name',
  'company_name',
  'subject',
  'status',
  'attempted_at',
  'message_id',
  'error',
];

function ensureLogWorkbook(config) {
  ensureWorkbook(config.logFile, config.logSheetName, LOG_HEADERS);
}

function appendLogEntry(config, entry) {
  ensureLogWorkbook(config);

  const rows = readRows(config.logFile, config.logSheetName, LOG_HEADERS);
  rows.push({
    run_id: entry.run_id,
    email: entry.email,
    delivered_to: entry.delivered_to,
    hr_name: entry.hr_name,
    company_name: entry.company_name,
    subject: entry.subject,
    status: entry.status,
    attempted_at: entry.attempted_at,
    message_id: entry.message_id,
    error: entry.error,
  });

  writeWorkbook(config.logFile, config.logSheetName, rows, LOG_HEADERS);
}

module.exports = {
  LOG_HEADERS,
  appendLogEntry,
  ensureLogWorkbook,
};
