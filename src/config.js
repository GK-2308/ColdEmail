const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env'), quiet: true });

const projectRoot = path.resolve(__dirname, '..');

function parseBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  return ['1', 'true', 'yes', 'y', 'on'].includes(String(value).trim().toLowerCase());
}

function parseInteger(value, fallback = 0) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function resolveProjectPath(inputPath, fallbackSegments) {
  if (!inputPath) {
    return path.join(projectRoot, ...fallbackSegments);
  }

  return path.isAbsolute(inputPath) ? inputPath : path.join(projectRoot, inputPath);
}

const smtpPort = parseInteger(process.env.SMTP_PORT, 587);

const config = {
  projectRoot,
  contactsFile: resolveProjectPath(process.env.CONTACTS_FILE, ['data', 'contacts.xlsx']),
  contactsSheetName: process.env.CONTACTS_SHEET_NAME || 'contacts',
  logFile: resolveProjectPath(process.env.LOG_FILE, ['data', 'send-log.xlsx']),
  logSheetName: process.env.LOG_SHEET_NAME || 'mail_log',
  templateFile: resolveProjectPath(process.env.TEMPLATE_FILE, ['templates', 'cold-email.txt']),
  resumePath: resolveProjectPath(process.env.RESUME_PATH, ['attachments', 'resume.pdf']),
  emailSubject: process.env.EMAIL_SUBJECT || 'Exploring opportunities at {{company_name}}',
  sendDelayMs: parseInteger(process.env.SEND_DELAY_MS, 30000),
  batchLimit: parseInteger(process.env.BATCH_LIMIT, 0),
  dryRun: parseBoolean(process.env.DRY_RUN, false),
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort,
  smtpSecure: process.env.SMTP_SECURE
    ? parseBoolean(process.env.SMTP_SECURE, false)
    : smtpPort === 465,
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  fromName: process.env.FROM_NAME || '',
  fromEmail: process.env.FROM_EMAIL || process.env.SMTP_USER || '',
  replyTo: process.env.REPLY_TO || '',
  testRecipientEmail: process.env.TEST_RECIPIENT_EMAIL || '',
  linkedinUrl: process.env.LINKEDIN_URL || process.env.Linkedin || process.env.LINKEDIN || '',
};

function validateRuntimeConfig(runtime) {
  const errors = [];

  if (!fs.existsSync(config.templateFile)) {
    errors.push(`Template file not found: ${config.templateFile}`);
  }

  if (!runtime.dryRun) {
    if (!config.smtpHost) {
      errors.push('SMTP_HOST is required for live sending.');
    }

    if (!config.smtpUser) {
      errors.push('SMTP_USER is required for live sending.');
    }

    if (!config.smtpPass) {
      errors.push('SMTP_PASS is required for live sending.');
    }

    if (!config.fromEmail) {
      errors.push('FROM_EMAIL is required for live sending.');
    }

    if (!fs.existsSync(config.resumePath)) {
      errors.push(`Resume file not found: ${config.resumePath}`);
    }
  }

  return errors;
}

module.exports = {
  config,
  parseBoolean,
  parseInteger,
  validateRuntimeConfig,
};
