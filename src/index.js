const { config, parseInteger, validateRuntimeConfig } = require('./config');
const {
  ensureContactsWorkbook,
  filterPendingContacts,
  loadContacts,
  saveContacts,
  updateContactResult,
} = require('./contacts');
const { sleep } = require('./delay');
const { createTransporter, sendEmail, verifyTransporter } = require('./mailer');
const { loadTemplate, renderEmail } = require('./template');
const { appendLogEntry, ensureLogWorkbook } = require('./tracker');

function parseArgs(argv) {
  const options = {
    command: 'send',
    dryRun: undefined,
    limit: undefined,
  };

  const tokens = [...argv];

  if (tokens[0] && !tokens[0].startsWith('--')) {
    options.command = tokens.shift();
  }

  for (const token of tokens) {
    if (token === '--dry-run') {
      options.dryRun = true;
      continue;
    }

    if (token === '--live') {
      options.dryRun = false;
      continue;
    }

    if (token.startsWith('--limit=')) {
      options.limit = parseInteger(token.split('=')[1], 0);
      continue;
    }

    throw new Error(`Unknown argument: ${token}`);
  }

  return options;
}

function buildRuntime(options) {
  return {
    dryRun: options.dryRun ?? config.dryRun,
    limit: options.limit ?? config.batchLimit,
    sendDelayMs: config.sendDelayMs,
  };
}

function initializeWorkspace() {
  ensureContactsWorkbook(config);
  ensureLogWorkbook(config);
}

function selectContacts(contacts, limit) {
  if (limit > 0) {
    return contacts.slice(0, limit);
  }

  return contacts;
}

function printInitSummary() {
  console.log('Initialization complete.');
  console.log(`Contacts workbook: ${config.contactsFile}`);
  console.log(`Log workbook: ${config.logFile}`);
  console.log(`Template file: ${config.templateFile}`);
  console.log(`Resume path: ${config.resumePath}`);
}

async function runSend(runtime) {
  const errors = validateRuntimeConfig(runtime);

  if (errors.length > 0) {
    for (const error of errors) {
      console.error(`Config error: ${error}`);
    }

    process.exitCode = 1;
    return;
  }

  initializeWorkspace();

  const contactStore = loadContacts(config);
  const pendingContacts = filterPendingContacts(contactStore.contacts);
  const queue = selectContacts(pendingContacts, runtime.limit);
  const skippedMissingEmail = contactStore.contacts.filter((contact) => !contact.email).length;

  if (skippedMissingEmail > 0) {
    console.log(`Skipped ${skippedMissingEmail} row(s) without an email address.`);
  }

  console.log(`Using sheet: ${contactStore.sheetName}`);
  if (config.testRecipientEmail) {
    console.log(`Recipient override active: all emails will be sent to ${config.testRecipientEmail}`);
  }

  if (queue.length === 0) {
    console.log('No pending contacts found. Add rows to the contacts workbook and try again.');
    return;
  }

  const bodyTemplate = loadTemplate(config.templateFile);
  const transporter = createTransporter(config, runtime);

  if (!runtime.dryRun) {
    console.log('Verifying SMTP connection...');
    await verifyTransporter(transporter);
  }

  const runId = `run-${new Date().toISOString().replace(/[:.]/g, '-')}`;

  console.log(`${runtime.dryRun ? 'Dry run' : 'Live run'} started for ${queue.length} contact(s).`);

  for (let index = 0; index < queue.length; index += 1) {
    const contact = queue[index];
    const attemptedAt = new Date().toISOString();
    const email = renderEmail({
      bodyTemplate,
      subjectTemplate: config.emailSubject,
      contact,
      config,
    });

    try {
      const result = await sendEmail({
        transporter,
        config,
        email,
        contact,
        runtime,
      });

      appendLogEntry(config, {
        run_id: runId,
        email: contact.email,
        delivered_to: result.deliveredTo || contact.email,
        hr_name: contact.hrName,
        company_name: contact.companyName,
        subject: email.subject,
        status: runtime.dryRun ? 'dry_run' : 'sent',
        attempted_at: attemptedAt,
        message_id: result.messageId || '',
        error: '',
      });

      if (!runtime.dryRun) {
        updateContactResult(contactStore, contact, {
          status: 'sent',
          lastAttemptAt: attemptedAt,
          lastSentAt: attemptedAt,
          notes: '',
        });
        saveContacts(config, contactStore);
      }

      console.log(
        `[${index + 1}/${queue.length}] ${runtime.dryRun ? 'Previewed' : 'Sent'} ${contact.email} -> ${result.deliveredTo || contact.email} (${contact.companyName || 'Unknown Company'})`
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      appendLogEntry(config, {
        run_id: runId,
        email: contact.email,
        delivered_to: config.testRecipientEmail || contact.email,
        hr_name: contact.hrName,
        company_name: contact.companyName,
        subject: email.subject,
        status: 'failed',
        attempted_at: attemptedAt,
        message_id: '',
        error: message,
      });

      if (!runtime.dryRun) {
        updateContactResult(contactStore, contact, {
          status: 'failed',
          lastAttemptAt: attemptedAt,
          lastSentAt: contact.lastSentAt,
          notes: message,
        });
        saveContacts(config, contactStore);
      }

      console.error(`[${index + 1}/${queue.length}] Failed ${contact.email}: ${message}`);
    }

    if (index < queue.length - 1) {
      console.log(`Waiting ${Math.round(runtime.sendDelayMs / 1000)} second(s) before the next email...`);
      await sleep(runtime.sendDelayMs);
    }
  }

  console.log(`Run finished. Check the log workbook at ${config.logFile}`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const runtime = buildRuntime(options);

  if (options.command === 'init') {
    initializeWorkspace();
    printInitSummary();
    return;
  }

  if (options.command !== 'send') {
    throw new Error(`Unknown command: ${options.command}`);
  }

  await runSend(runtime);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
