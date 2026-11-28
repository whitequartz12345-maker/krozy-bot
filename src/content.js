export const BRAND = 'Krozy';
export const ROLE_NAME = 'Krozy Staff';
export const ROLE_COLOUR = 0x9b5cff;

export const INFO_CATEGORY_NAME = 'Krozy Info';
export const TICKET_CATEGORY_NAME = 'Krozy Tickets';
export const TICKET_LOG_NAME = 'krozy-ticket-logs';
export const UPDATE_CHANNEL_NAME = 'krozy-updates';
export const RULES_CHANNEL_NAME = 'krozy-rules';
export const WELCOME_CHANNEL_NAME = 'krozy-welcome';

export const TICKET_TYPES = [
  {
    id: 'sales',
    label: 'Sales',
    emoji: '\u{1F6D2}',
    style: 'primary',
    colour: 0x57f287,
    blurb: 'Ask about plans, payment and delivery.',
    questions: ['What are you looking for?', 'Preferred payment method?'],
  },
  {
    id: 'support',
    label: 'Support',
    emoji: '\u{1F3AB}',
    style: 'secondary',
    colour: 0x5865f2,
    blurb: 'Install help, setup, account or access problems.',
    questions: ['What is broken?', 'Any error text or screenshot?'],
  },
  {
    id: 'bug',
    label: 'Bug report',
    emoji: '\u{1F41B}',
    style: 'secondary',
    colour: 0xfaa61a,
    blurb: 'Report a bug in the client or service.',
    questions: ['What happened?', 'What did you expect to happen?'],
  },
  {
    id: 'partner',
    label: 'Partner',
    emoji: '\u{1F91D}',
    style: 'secondary',
    colour: 0xeb459e,
    blurb: 'Collabs, promotions and business requests.',
    questions: ['Who are you and what do you want to do?'],
  },
  {
    id: 'other',
    label: 'Other',
    emoji: '\u{1F4AC}',
    style: 'secondary',
    colour: 0x95a5a6,
    blurb: 'Anything that does not fit the buttons above.',
    questions: ['What do you need?'],
  },
];

export function ticketPanelData() {
  return {
    title: `${BRAND} Support`,
    body: [
      'Pick the button that matches what you need.',
      '',
      'A private channel opens for you and staff.',
      '',
      '**Sales** - plans, payment, delivery.',
      '**Support** - setup, access, install help.',
      '**Bug report** - something is broken.',
      '**Partner** - collabs and business.',
      '**Other** - anything else.',
      '',
      'One ticket at a time. Close it with the button inside when you are done.',
    ].join('\n'),
    caption: 'One ticket at a time. Never paste private keys or passwords in public.',
  };
}

export function rulesPanelData() {
  return {
    title: `${BRAND} Rules`,
    body: [
      '**1. Be decent.**',
      'No harassment, slurs, hate, or targeted abuse.',
      '',
      '**2. Keep it on topic.**',
      'Use the right channel. Keep spam, flooding and random pings out.',
      '',
      '**3. No scams or fake giveaways.**',
      'Do not impersonate staff, clients or sellers. Do not DM members with fake offers.',
      '',
      '**4. Protect your accounts.**',
      'Never post tokens, passwords, recovery codes, keys or private screenshots.',
      '',
      '**5. Staff decides.**',
      'Moderation actions are final. Use a ticket to appeal calmly.',
      '',
      'Breaking these rules can get you muted, kicked or banned.',
    ].join('\n'),
    caption: 'Read once, stay safe, keep the server clean.',
  };
}

export function welcomePanelData(rulesChannelId, updateChannelId) {
  const rules = rulesChannelId ? `<#${rulesChannelId}>` : 'the rules channel';
  const updates = updateChannelId ? `<#${updateChannelId}>` : 'the updates channel';
  return {
    title: `Welcome to ${BRAND}`,
    body: [
      `You are in the ${BRAND} server.`,
      '',
      'Start here:',
      `- Read ${rules}.`,
      '- Use **/ticket** or the ticket panel for private help.',
      `- Updates land in ${updates}.`,
      '',
      'Keep public chat clean. Put personal issues in a ticket where staff can see them.',
    ].join('\n'),
    caption: 'Be respectful. Use tickets for private help. Never post secrets in public.',
  };
}

export function setupPanelData(lines) {
  return {
    title: `${BRAND} Setup`,
    body: lines.join('\n'),
    caption: 'Ids are saved in data/state.json. Values pinned in .env still win.',
  };
}
