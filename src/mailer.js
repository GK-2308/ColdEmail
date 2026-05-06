const path = require('path');
const nodemailer = require('nodemailer');

function buildFromAddress(config) {
  if (config.fromName) {
    return `"${config.fromName}" <${config.fromEmail}>`;
  }

  return config.fromEmail;
}

function createTransporter(config, runtime) {
  if (runtime.dryRun) {
    return null;
  }

  return nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure,
    auth: {
      user: config.smtpUser,
      pass: config.smtpPass,
    },
  });
}

async function verifyTransporter(transporter) {
  if (!transporter) {
    return;
  }

  await transporter.verify();
}

async function sendEmail({ transporter, config, email, contact, runtime }) {
  const deliveredTo = config.testRecipientEmail || contact.email;

  if (runtime.dryRun) {
    return {
      messageId: `dry-run-${Date.now()}`,
      deliveredTo,
    };
  }

  const mailOptions = {
    from: buildFromAddress(config),
    to: deliveredTo,
    subject: email.subject,
    text: email.text,
    html: email.html,
    attachments: [
      {
        filename: path.basename(config.resumePath),
        path: config.resumePath,
      },
    ],
  };

  if (config.replyTo) {
    mailOptions.replyTo = config.replyTo;
  }

  const sendResult = await transporter.sendMail(mailOptions);

  return {
    ...sendResult,
    deliveredTo,
  };
}

module.exports = {
  createTransporter,
  sendEmail,
  verifyTransporter,
};
