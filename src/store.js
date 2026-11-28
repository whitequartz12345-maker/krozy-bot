import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(process.env.STATE_DIR || path.resolve(here, '..', 'data'));
const file = path.join(dataDir, 'state.json');

const EMPTY = {
  guildId: null,
  staffRoleId: null,
  infoCategoryId: null,
  ticketCategoryId: null,
  ticketLogChannelId: null,
  ticketPanelChannelId: null,
  updateChannelId: null,
  rulesChannelId: null,
  welcomeChannelId: null,
  rulesMessageId: null,
  welcomeMessageId: null,
  ticketPanelMessageId: null,
  ticketCounter: 0,
};

function load() {
  try {
    return { ...EMPTY, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  } catch {
    return { ...EMPTY };
  }
}

let state = load();

function flush() {
  fs.mkdirSync(dataDir, { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, file);
}

export function get(key) {
  return state[key] ?? null;
}

export function set(patch) {
  state = { ...state, ...patch };
  flush();
  return state;
}

export function nextTicketNumber() {
  state.ticketCounter = (state.ticketCounter || 0) + 1;
  flush();
  return state.ticketCounter;
}

export const storeFile = file;
