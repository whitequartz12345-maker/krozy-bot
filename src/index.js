import http from 'node:http';
import { ActivityType, Client, Events, GatewayIntentBits } from 'discord.js';
import { config } from './config.js';
import { BRAND } from './content.js';
import { commands } from './commands.js';
import { handleTicketInteraction, isTicketInteraction } from './tickets.js';
import { storeFile } from './store.js';
import { v2Notice } from './panels.js';

const byName = new Map(commands.map((command) => [command.data.name, command]));
const startedAt = Date.now();

const client = new Client({
  intents: [GatewayIntentBits.Guilds],
  allowedMentions: { parse: ['users', 'roles'], repliedUser: false },
});

function healthPayload() {
  return {
    ok: client.isReady(),
    ready: client.isReady(),
    bot: client.user?.tag ?? null,
    guilds: client.guilds.cache.size,
    ping: client.ws.ping,
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    guildId: config.guildId,
    memoryMb: Number((process.memoryUsage().rss / 1048576).toFixed(1)),
  };
}

function startHealthServer() {
  const server = http.createServer((req, res) => {
    const path = (req.url || '').split('?')[0];

    if (req.method === 'GET' && path === '/health') {
      const payload = healthPayload();
      res.writeHead(payload.ready ? 200 : 503, { 'content-type': 'application/json' });
      res.end(JSON.stringify(payload));
      return;
    }

    if (req.method === 'GET' && path === '/') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ service: BRAND, health: '/health' }));
      return;
    }

    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'not_found' }));
  });

  server.on('error', (err) => console.error(`[health] ${err.message}`));
  server.listen(config.port, config.bindHost, () => {
    console.log(`health: http://${config.bindHost}:${config.port}/health`);
  });
  return server;
}

client.once(Events.ClientReady, (ready) => {
  console.log(`${BRAND} online as ${ready.user.tag}`);
  console.log(`  guild : ${config.guildId}`);
  console.log(`  state : ${storeFile}`);
  console.log(`  cmds  : ${[...byName.keys()].map((name) => `/${name}`).join(' ')}`);

  try {
    ready.user.setPresence({
      activities: [{ name: `${BRAND} support`, type: ActivityType.Watching }],
      status: 'online',
    });
  } catch (err) {
    console.warn(`[presence] ${err.message}`);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!isTicketInteraction(interaction)) return;
  try {
    await handleTicketInteraction(interaction);
  } catch (err) {
    console.error('[ticket]', err);
    const payload = v2Notice(interaction, 'Ticket failed', String(err.message).slice(0, 500));
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply(payload).catch(() => {});
    } else {
      await interaction.reply({ ...payload, ephemeral: true }).catch(() => {});
    }
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const command = byName.get(interaction.commandName);
  if (!command) return;

  try {
    await command.run(interaction);
  } catch (err) {
    console.error(`[${interaction.commandName}]`, err);
    const payload = v2Notice(interaction, 'Command failed', String(err.message).slice(0, 500));
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply(payload).catch(() => {});
    } else {
      await interaction.reply({ ...payload, ephemeral: true }).catch(() => {});
    }
  }
});

client.on(Events.Error, (err) => console.error('[gateway]', err));

const healthServer = startHealthServer();

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[shutdown] ${signal}`);
  healthServer.close();
  client.destroy();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

await client.login(config.token);
