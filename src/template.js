const fs = require('fs');

function loadTemplate(filePath) {
  return fs.readFileSync(filePath, 'utf8');
}

function renderPlaceholders(template, values) {
  return template.replace(/{{\s*([a-zA-Z0-9_]+)\s*}}/g, (_, key) => values[key] ?? '');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineHtml(text, values) {
  let html = escapeHtml(text);

  if (values.linkedin_url) {
    const escapedLinkedinUrl = escapeHtml(values.linkedin_url);
    html = html.replaceAll(
      escapedLinkedinUrl,
      `<a href="${escapedLinkedinUrl}" target="_blank" rel="noopener noreferrer">Linkedin</a>`
    );
  }

  return html;
}

function renderHtmlFromText(text, values) {
  const lines = text.trim().split(/\r?\n/);
  const blocks = [];
  let listItems = [];

  function flushList() {
    if (listItems.length > 0) {
      blocks.push(`<ul>${listItems.join('')}</ul>`);
      listItems = [];
    }
  }

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      flushList();
      continue;
    }

    if (trimmed.startsWith('- ')) {
      listItems.push(`<li>${renderInlineHtml(trimmed.slice(2), values)}</li>`);
      continue;
    }

    flushList();
    blocks.push(`<p>${renderInlineHtml(trimmed, values)}</p>`);
  }

  flushList();

  return [
    '<!doctype html>',
    '<html>',
    '<body style="font-family: Arial, sans-serif; line-height: 1.6; color: #111827;">',
    blocks.join('\n'),
    '</body>',
    '</html>',
  ].join('\n');
}

function buildTemplateValues(contact, config) {
  return {
    name: contact.hrName || 'Hiring Team',
    company_name: contact.companyName || 'your company',
    email: contact.email,
    linkedin_url: config.linkedinUrl || '',
    linkedin: config.linkedinUrl || '',
  };
}

function renderEmail({ bodyTemplate, subjectTemplate, contact, config }) {
  const values = buildTemplateValues(contact, config);
  const text = `${renderPlaceholders(bodyTemplate, values).trim()}\n`;

  return {
    subject: renderPlaceholders(subjectTemplate, values).trim(),
    text,
    html: renderHtmlFromText(text, values),
  };
}

module.exports = {
  loadTemplate,
  renderEmail,
};
