// The building process of Calpay. Facts come from docs/architecture.md and docs/tasks.md in its repository.
const docs = 'https://github.com/papabaab/calpay/blob/main/docs';

export const steps = ['Design thinking', 'Architecture', 'Mockups', 'Roadmap', 'Tests', 'Deployment'] as const;

/** The interview that came before any code: the question, my answer, and what it changed in the app. */
export const interview = [
  ['What frustrates you most today?', 'I don’t know where my money went, and writing it down is tedious.', 'The home page answers “Where did the money go?”, and adding an expense comes before everything else.'],
  ['A fingerprint slows down a quick cash expense. What should happen?', 'Let me add it without unlocking.', 'The locked app opens on a keypad. You can add, but you can’t read anything.'],
  ['When AI reads a receipt or a list, what happens before saving?', 'I always review it first.', 'AI only prepares drafts. Nothing is saved until I approve it.'],
  ['What are you comfortable sending to Google?', 'Only what’s needed.', 'The AI gets the text or the photo, the names of my categories, accounts and goals, and the totals a question needs. Never the full history.'],
  ['Losing the phone means losing everything. What protection do you want?', 'An encrypted backup file.', 'A backup locked with a password, which can also go to Google Drive.'],
];

/** In my order: when two of them conflict, the higher one wins. */
export const goals = [
  ['Speed', 'A cash expense should take about 5 seconds, from opening the app to saved.'],
  ['Correct, never lost', 'Balances are right to the franc, even after a crash or an update.'],
  ['Privacy', 'Encrypted on the phone. Only what a feature needs is sent out.'],
  ['Easy to extend', 'Online sync can come later without rewriting the app.'],
];

export const decisions = [
  ['Everything lives on the phone', 'An encrypted SQLite database instead of a server. The app works with no internet.'],
  ['The lock guards the screens', 'It doesn’t block the database, so a new expense can be saved while the app is locked.'],
  ['AI proposes, the app decides', 'AI can’t write to the database, and every total comes from Calpay.'],
];
export const architecture = { label: 'Read the architecture document', href: `${docs}/architecture.md` };

/** Pictures in /assets/work/calpay: <file>-mockup.webp and <file>-app.webp. */
export const screens = [
  ['add', 'Add an expense', 'I added a text field. What I type becomes the title of the expense.'],
  ['cashflow', 'Cashflow', 'I added the eye button. Amounts stay hidden until I touch it.'],
  ['list', 'Check the AI’s list', 'Each line got a pencil, to correct every detail before saving.'],
  ['plan', 'Plan', 'Close to the drawing: what’s coming, then budgets, then savings goals.'],
];

export const phases: [string, string[]][] = [
  ['Foundations', ['Project setup', 'Theme, navigation and languages', 'Encrypted database and its key', 'Backup method trial', 'Money rules and periods']],
  ['First complete slice', ['Accounts, categories and entries in the database', 'Add an expense and see it in Cashflow']],
  ['Daily use', ['Lock, and quick add while locked', 'Accounts and balances', 'Full entry form and entry list', 'Transfers and fees', 'Foreign currency', 'Split an expense', 'Manage categories', 'Complete Cashflow screen', 'Accounts valued by hand', 'Proof that balances are right']],
  ['Safe for real data', ['Google sign-in and first launch', 'Backup and restore', 'Settings, sign-out and erase', 'Release app on my phone']],
  ['Planning', ['Category budgets', 'Recurring entries', 'Reminders', 'Savings goals']],
  ['AI', ['AI gateway, notice and protection', 'Quick list and draft review', 'Receipt photo', 'Offline receipt queue', 'Chat that answers questions', 'Entries from the chat']],
  ['Acceptance', ['Final check of every requirement']],
];
export const roadmap = { label: 'Read the full task list', href: `${docs}/tasks.md` };

export const results = [
  ['300', 'automated tests', 'They all pass.'],
  ['10,000', 'random operations', 'Entries, transfers and edits, run with three different series. Every balance is right to the franc.'],
  ['14', 'crashes on purpose', 'The app was killed while saving, on an emulator. Not one half-saved entry.'],
  ['0.13 s', 'to show a month', 'With 10,000 entries in that month, timed on my phone. It took 0.70 s before I gave the database more memory.'],
  ['22', 'pages checked', 'In two languages, at normal size and with text twice as large: contrast, touch areas and names for screen readers.'],
];

export const releases = [
  ['Signed', 'The release version is signed with a key kept outside the code.'],
  ['Installed', 'It runs on my own phone.'],
  ['Updated', 'Version 16 today. An update installs over the last one and keeps the data.'],
  ['Backed up', 'An encrypted copy goes to Google Drive.'],
];
export const before = ['A paid AI plan with a spending limit', 'Stricter checks on who calls the AI', 'A welcome tour and a privacy policy', 'A way to delete the account'];
