import {
  ContainerBuilder,
  FileBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  SeparatorBuilder,
  TextDisplayBuilder,
} from 'discord.js';
import { config } from './config.js';
import { BRAND } from './content.js';

const TEXT_LIMIT = 3800;

function chunks(value) {
  const text = String(value ?? '');
  if (!text) return [];
  const out = [];
  let current = '';

  for (const line of text.split('\n')) {
    if (line.length > TEXT_LIMIT) {
      if (current) out.push(current);
      current = '';
      for (let i = 0; i < line.length; i += TEXT_LIMIT) {
        out.push(line.slice(i, i + TEXT_LIMIT));
      }
      continue;
    }
    const next = current ? `${current}\n${line}` : line;
    if (next.length > TEXT_LIMIT) {
      out.push(current);
      current = line;
    } else {
      current = next;
    }
  }
  if (current) out.push(current);
  return out;
}

function stamp(interaction) {
  const now = new Date();
  const day = now.getDate();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const monthWord = new Intl.DateTimeFormat('en-US', { month: 'long' }).format(now);
  const clock = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(now);
  const shortDay = String(day).padStart(2, '0');
  const shortMonth = String(month).padStart(2, '0');
  return {
    header: `${BRAND.toUpperCase()} // ${shortDay}.${shortMonth}.${year} • ${clock}`,
    footer: `${BRAND} plate • ${monthWord}/${day}/${year} at ${clock}`,
    postedBy: interaction.user?.username || interaction.user?.globalName || 'unknown',
  };
}

/**
 * One Components V2 payload: stamp, title, divider, body, caption, image,
 * optional rows/files, divider, sender footer.
 */
export function v2PanelPayload(interaction, data, options = {}) {
  const meta = stamp(interaction);
  const container = new ContainerBuilder();

  if (options.mentionText) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(options.mentionText));
  }

  container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${meta.header}`));
  for (const text of chunks(`# ${data.title || BRAND}`)) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(text));
  }
  container.addSeparatorComponents(new SeparatorBuilder().setDivider(true));

  for (const text of chunks(data.body)) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(text));
  }
  for (const text of chunks(data.caption)) {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(text));
  }

  const image = data.image || (options.allowGlobalImage ? config.panelImageUrl : null);
  if (image) {
    container.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(image)),
    );
  }

  for (const row of options.rows || []) container.addActionRowComponents(row);
  for (const component of options.fileComponents || []) container.addFileComponents(component);

  container.addSeparatorComponents(new SeparatorBuilder().setDivider(true));
  container.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(
      `-# ${data.footer || `Posted by @${meta.postedBy} • ${meta.footer}`}`,
    ),
  );

  return {
    allowedMentions: { parse: ['users', 'roles', 'everyone'], repliedUser: false },
    components: [container],
    files: options.files || [],
    flags: MessageFlags.IsComponentsV2,
  };
}

export function v2Notice(interaction, title, body) {
  return v2PanelPayload(interaction, { title, body });
}

/**
 * Setup panels are owned by the bot. Edit the stored message when it exists so
 * rerunning /setup never leaves stacked duplicate plates in the channel.
 */
export async function postOrEditPanel(channel, messageId, payload) {
  if (messageId) {
    const existing = await channel.messages.fetch(messageId).catch(() => null);
    if (existing) {
      await existing.edit(payload);
      return existing;
    }
  }
  return channel.send(payload);
}

export function mentionsFrom(...parts) {
  const raw = parts.filter(Boolean).join(' ');
  return [...new Set(raw.match(/(@everyone|@here|<@!?\d+>|<@&\d+>)/g) || [])].join(' ');
}

/**
 * Public posts land as a channel message so Discord never prints "used /panel"
 * above the plate. The slash reply is a vanished ephemeral ack.
 */
export async function postCleanPanel(interaction, payload) {
  if (!interaction.channel?.isTextBased()) {
    return interaction.reply({ ...payload, fetchReply: true });
  }

  await interaction.deferReply({ ephemeral: true });
  try {
    const posted = await interaction.channel.send(payload);
    await interaction.deleteReply().catch(() => {});
    return posted;
  } catch (err) {
    console.error('[panel] post failed:', err);
    await interaction.editReply(v2Notice(interaction, 'Panel failed', err.message));
    return null;
  }
}
