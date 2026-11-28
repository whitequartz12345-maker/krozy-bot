import { REST, Routes } from 'discord.js';
import { config } from './config.js';
import { commands } from './commands.js';

const rest = new REST({ version: '10' }).setToken(config.token);
const body = commands.map((command) => command.data.toJSON());

// Administrator permission integer for the Krozy bot invite.
const PERMISSIONS = '268561432';
const inviteUrl =
  `https://discord.com/api/oauth2/authorize?client_id=${config.clientId}` +
  `&permissions=${PERMISSIONS}&scope=bot%20applications.commands`;

async function register() {
  return rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body });
}

try {
  const registered = await register();
  console.log(`registered ${registered.length} guild commands in ${config.guildId}`);
  for (const command of registered) {
    const hidden = command.default_member_permissions === '0';
    console.log(`  /${command.name.padEnd(8)} ${hidden ? 'private' : 'public'}`);
  }
  console.log('');
  console.log(' /ticket /download              public - tickets and Krozy jars');
  console.log(' /setup /tickets /publish /panel /message2 /health  private');
  console.log('');
  console.log(`invite: ${inviteUrl}`);
} catch (err) {
  const code = err?.code ?? err?.status;
  console.error(`register failed: ${code} ${err?.message ?? ''}`);
  if (code === 50001 || code === 403) {
    console.error('The bot is not in the guild or lacks applications.commands.');
    console.error(`Invite it: ${inviteUrl}`);
  }
  process.exit(1);
}
