import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const botRoot = path.resolve(here, '..');

function required(name) {
  const value = process.env[name];
  if (!value || value.startsWith('replace_with_')) {
    throw new Error(`krozy: set ${name} in bot/.env (copy .env.example first)`);
  }
  return value;
}

const id = (value) => (/^\d{5,25}$/.test(String(value || '')) ? String(value) : null);

function bool(name, fallback = false) {
  const value = process.env[name];
  if (value === undefined || value === '') return fallback;
  return value === '1' || value.toLowerCase() === 'true';
}

const ownerIds = (process.env.OWNER_IDS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const config = {
  brand: 'Krozy',
  token: required('DISCORD_TOKEN'),
  clientId: required('CLIENT_ID'),

  // Default is the Krozy server Olivia gave. An env value still wins so the bot
  // can be moved to another guild without touching code.
  guildId: id(process.env.GUILD_ID) || '1572970825127166063',

  staffRoleId: id(process.env.STAFF_ROLE_ID),
  ticketCategoryId: id(process.env.TICKET_CATEGORY_ID),
  ticketLogChannelId: id(process.env.TICKET_LOG_CHANNEL_ID),
  ticketPanelChannelId: id(process.env.TICKET_PANEL_CHANNEL_ID),
  updateChannelId: id(process.env.UPDATE_CHANNEL_ID),
  rulesChannelId: id(process.env.RULES_CHANNEL_ID),
  welcomeChannelId: id(process.env.WELCOME_CHANNEL_ID),
  downloadChannelId: id(process.env.DOWNLOAD_CHANNEL_ID),
  downloadFilesEnabled: bool('DOWNLOAD_FILES_ENABLED', true),

  ownerIds,
  panelImageUrl: process.env.PANEL_IMAGE_URL || null,
  panelReactions: process.env.PANEL_REACTIONS || '',

  port: Number(process.env.PORT || 10000),
  bindHost: process.env.RENDER === 'true' ? '0.0.0.0' : '127.0.0.1',

  assetsDir: path.resolve(botRoot, process.env.ASSETS_DIR || 'assets'),
  downloadsDir: path.resolve(botRoot, process.env.DOWNLOAD_DIR || 'downloads'),
};
