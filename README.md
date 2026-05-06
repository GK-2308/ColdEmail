# Outreach Mailer

Simple Node.js cold outreach project that:

- reads HR contacts from an Excel sheet
- fills `{{name}}` and `{{company_name}}` dynamically in your email template
- injects your LinkedIn URL from `.env`
- sends one email at a time with a configurable delay between sends
- attaches your resume
- writes every attempt into a separate Excel log file
- updates the contact sheet so already-sent rows are not mailed again

## Working Structure

```text
outreach/
  src/
    config.js        # env parsing and runtime validation
    workbook.js      # shared Excel read/write helpers
    contacts.js      # contacts workbook loading and status updates
    template.js      # placeholder rendering
    mailer.js        # nodemailer transport + send logic
    tracker.js       # separate send-log workbook writer
    delay.js         # wait between emails
    index.js         # CLI entry point
  data/
    contacts.xlsx    # created automatically on init
    send-log.xlsx    # created automatically on init
  templates/
    cold-email.txt   # editable email body template
  attachments/
    resume.pdf       # you need to add this file
  .env
  .env.example
  package.json
  README.md
```

## How It Works

1. The script creates `data/contacts.xlsx` and `data/send-log.xlsx` if they do not exist.
2. You fill `contacts.xlsx` with HR contact rows.
3. The script reads the template from `templates/cold-email.txt`.
4. It replaces `{{name}}` and `{{company_name}}` for each row.
5. It sends emails one by one using Nodemailer.
6. It waits `SEND_DELAY_MS` between emails. Default is `30000` milliseconds.
7. Each attempt is written to `data/send-log.xlsx`.
8. Successful contacts are marked as `sent` in `data/contacts.xlsx`.

## Contacts Sheet Format

The contacts workbook uses a sheet named `contacts` with these columns:

```text
email | hr_name | company_name | status | last_attempt_at | last_sent_at | notes
```

The loader is flexible enough to handle common variants too, for example:

- `Company Name` or `Company_Name`
- `Email`
- optional `HR Name`
- optional `Location`
- leading blank rows before the header row

Rules:

- keep one contact per row
- `email` is required
- rows with `status=sent` are skipped
- rows with `status=skipped` are skipped
- blank or `failed` rows are picked up in the next run

## Log Sheet Format

The log workbook uses a sheet named `mail_log` with these columns:

```text
run_id | email | hr_name | company_name | subject | status | attempted_at | message_id | error
```

This gives you a separate spreadsheet of everything the script tried to send.

## Setup

Install dependencies are already present in this folder. The remaining setup is:

1. Put your resume at the path set in `RESUME_PATH`
2. Update `.env` with your SMTP details
3. Set `LINKEDIN_URL` in `.env` or use `Linkedin` if you already have that key
4. Initialize the workbook files

The current `.env` can point to any PDF filename inside `attachments/`.

Run:

```bash
npm run init
```

## SMTP Example

For Gmail, use an app password instead of your normal account password.

Example `.env` values:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
FROM_NAME=Geetansh Khurana
FROM_EMAIL=your-email@gmail.com
REPLY_TO=your-email@gmail.com
TEST_RECIPIENT_EMAIL=
LINKEDIN_URL=https://www.linkedin.com/in/your-profile
EMAIL_SUBJECT=Exploring opportunities at {{company_name}}
SEND_DELAY_MS=30000
BATCH_LIMIT=5
DRY_RUN=true
```

## Commands

Initialize workbook files:

```bash
npm run init
```

Preview a run without sending real emails:

```bash
npm run dry-run
```

Run using the current `DRY_RUN` value from `.env`:

```bash
npm start
```

Run live and override `DRY_RUN` from the command:

```bash
npm run live
```

Limit a run to the first 3 pending contacts:

```bash
node src/index.js send --live --limit=3
```

## Recommended Usage Flow

1. Run `npm run init`
2. Open `data/contacts.xlsx` and add a few test rows with your own email addresses
3. Keep `DRY_RUN=true` and run `npm run dry-run`
4. Check the generated log workbook
5. Add your resume at the configured `RESUME_PATH`
6. Set real SMTP credentials in `.env`
7. Change `DRY_RUN=false`
8. Start with a small batch such as `node src/index.js send --live --limit=3`
9. Review `data/send-log.xlsx` and the updated contact statuses

## Testing With Your Current Workbook

Your current workbook already works with the updated loader:

- file: `data/contacts.xlsx`
- sheet: `3000+ HRs with Profiles - Weekl`
- detected headers: `Company Name`, `Location`, `Email`

Because there is no HR name column in that sheet, the template will use `Hiring Team` in the greeting.

Safe test steps:

1. Keep `DRY_RUN=true` in `.env`
2. Run `node src/index.js send --dry-run --limit=3`
3. Confirm the console says `Using sheet: 3000+ HRs with Profiles - Weekl`
4. Open `data/send-log.xlsx` and verify three new rows with `status=dry_run`
5. If that looks correct, test live with `node src/index.js send --live --limit=1`

If you set `TEST_RECIPIENT_EMAIL`, every email is delivered to that address instead of the contact row email. This is the safest way to verify live sending before you remove the override.

Emails now send both plain text and HTML. In the HTML version, the word `Linkedin` is a clickable hyperlink that points to your configured LinkedIn URL.

## Important Notes

- the script sends both plain-text and HTML versions of the same email
- Excel files are rewritten by the script, so keep the column headers unchanged
- do not send large bulk campaigns from a personal mailbox
- keep sending volume low and targeted to stay within provider limits
- if a row fails, its `status` becomes `failed`; fix the issue and run again
