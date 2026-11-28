import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  FileBuilder,
  ModalBuilder,
  PermissionFlagsBits,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { config } from './config.js';
import { BRAND, ROLE_COLOUR, TICKET_TYPES, ticketPanelData } from './content.js';
import { v2Notice, v2PanelPayload, mentionsFrom } from './panels.js';
import { get as storeGet, nextTicketNumber } from './store.js';

const typeById = new Map(TICKET_TYPES.map((type) => [type.id, type]));

const STYLE = {
  primary: ButtonStyle.Primary,
  secondary: ButtonStyle.Secondary,
  success: ButtonStyle.Success,
  danger: ButtonStyle.Danger,
};

export function panelRow() {
  return new ActionRowBuilder().addComponents(
    TICKET_TYPES.map((type) =>
      new ButtonBuilder()
        .setCustomId(`tkt:open:${type.id}`)
        .setLabel(type.label)
        .setEmoji(type.emoji)
        .setStyle(STYLE[type.style] ?? ButtonStyle.Secondary),
    ),
  );
}

export function ticketPanelPayload(interaction) {
  return v2PanelPayload(interaction, ticketPanelData(), { rows: [panelRow()] });
}

function closeRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('tkt:close')
      .setLabel('Close ticket')
      .setEmoji('\u{1F512}')
      .setStyle(ButtonStyle.Danger),
  );
}

export async function openModal(interaction, typeId) {
  const type = typeById.get(typeId);
  if (!type) return;

  const modal = new ModalBuilder()
    .setCustomId(`tkt:modal:${type.id}`)
    .setTitle(`${type.label} - ${BRAND}`)
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId('body')
          .setLabel(type.questions[0].replace(/`/g, '').slice(0, 45))
          .setStyle(TextInputStyle.Paragraph)
          .setMinLength(4)
          .setMaxLength(1200)
          .setRequired(true)
          .setPlaceholder(type.blurb.slice(0, 100)),
      ),
    );

  if (type.questions[1]) {
    modal.addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId('extra')
          .setLabel(type.questions[1].replace(/`/g, '').slice(0, 45))
          .setStyle(TextInputStyle.Short)
          .setMaxLength(200)
          .setRequired(false),
      ),
    );
  }

  await interaction.showModal(modal);
}

async function existingTicket(guild, userId) {
  const categoryId = config.ticketCategoryId || storeGet('ticketCategoryId');
  if (!categoryId) return null;

  const fetched = await guild.channels.fetch().catch(() => null);
  if (!fetched) return null;
  return (
    fetched.find((channel) => channel?.parentId === categoryId && channel.topic?.endsWith(`|${userId}`)) ||
    null
  );
}

export async function createTicket(interaction, typeId) {
  const type = typeById.get(typeId);
  if (!type) return;

  await interaction.deferReply({ ephemeral: true });

  const guild = interaction.guild;
  if (!guild) {
    return interaction.editReply(v2Notice(interaction, 'Wrong place', 'Open a ticket inside the server.'));
  }

  const already = await existingTicket(guild, interaction.user.id);
  if (already) {
    return interaction.editReply(
      v2Notice(interaction, 'Ticket already open', `You already have <#${already.id}>. Close it before opening another.`),
    );
  }

  const categoryId = config.ticketCategoryId || storeGet('ticketCategoryId');
  const category = categoryId ? await guild.channels.fetch(categoryId).catch(() => null) : null;
  if (!category) {
    return interaction.editReply(
      v2Notice(interaction, 'No ticket category', 'Run `/setup` once.'),
    );
  }

  const number = nextTicketNumber();
  const slug = interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'user';
  const staffRoleId = config.staffRoleId || storeGet('staffRoleId');

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: interaction.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    },
    {
      id: interaction.client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.AttachFiles,
      ],
    },
  ];

  if (staffRoleId) {
    overwrites.push({
      id: staffRoleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    });
  }

  let channel;
  try {
    channel = await guild.channels.create({
      name: `ticket-${String(number).padStart(4, '0')}-${slug}`,
      type: ChannelType.GuildText,
      parent: category.id,
      topic: `${type.id}|${interaction.user.id}`,
      permissionOverwrites: overwrites,
    });
  } catch (err) {
    return interaction.editReply(
      v2Notice(interaction, 'Channel failed', `${err.message}. The bot needs Manage Channels.`),
    );
  }

  const mentionText = staffRoleId ? `<@&${staffRoleId}>` : '';
  await channel.send(
    v2PanelPayload(
      interaction,
      {
        title: `${type.emoji} ${type.label}`,
        body: [
          `${interaction.user} opened a ticket. Staff have been notified.`,
          '',
          `**${type.blurb}**`,
          '',
          ...type.questions.map((question, index) => `**${index + 1}.** ${question}`),
        ].join('\n'),
        caption: 'Press Close ticket when resolved. A transcript is kept.',
        footer: `${BRAND} ticket #${String(number).padStart(4, '0')}`,
      },
      { mentionText, rows: [closeRow()] },
    ),
  );

  const body = interaction.fields.getTextInputValue('body');
  let extra = null;
  try {
    extra = interaction.fields.getTextInputValue('extra');
  } catch {
    extra = null;
  }

  await channel.send(
    v2PanelPayload(interaction, {
      title: `From ${interaction.user.tag}`,
      body,
      caption: extra ? `Also: ${extra}` : '',
      footer: `Opened by ${interaction.user.id}`,
    }),
  );

  return interaction.editReply(
    v2Notice(interaction, 'Ticket opened', `Your ticket is live: <#${channel.id}>`),
  );
}

function canClose(interaction) {
  const opener = String(interaction.channel?.topic || '').split('|')[1];
  if (opener && opener === interaction.user.id) return true;

  const staffRoleId = config.staffRoleId || storeGet('staffRoleId');
  if (staffRoleId && interaction.member?.roles?.cache?.has(staffRoleId)) return true;
  return Boolean(interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels));
}

async function transcript(channel, limit = 1000) {
  const collected = [];
  let before;

  while (collected.length < limit) {
    const batch = await channel.messages.fetch({ limit: 100, before }).catch(() => null);
    if (!batch || batch.size === 0) break;
    collected.push(...batch.values());
    before = batch.last().id;
  }

  collected.sort((a, b) => a.createdTimestamp - b.createdTimestamp);
  const lines = collected.map((message) => {
    const when = new Date(message.createdTimestamp).toISOString().replace('T', ' ').slice(0, 19);
    const body = message.content?.replace(/\n/g, '\n    ') || '';
    const bits = [];
    if (message.embeds.length) bits.push(`${message.embeds.length} embed(s)`);
    if (message.components.length) bits.push(`${message.components.length} component(s)`);
    if (message.attachments.size) bits.push(`files: ${[...message.attachments.values()].map((a) => a.name).join(', ')}`);
    return `[${when}] ${message.author.tag} (${message.author.id}): ${body}${bits.length ? ` [${bits.join('; ')}]` : ''}`;
  });
  return lines.join('\n') || '(no messages)';
}

export async function closeTicket(interaction) {
  if (!canClose(interaction)) {
    return interaction.reply({
      ...v2Notice(interaction, 'Unavailable', 'This ticket cannot be closed here.'),
      ephemeral: true,
    });
  }

  await interaction.deferReply({ ephemeral: true });
  const channel = interaction.channel;
  const text = await transcript(channel);
  const logChannelId = config.ticketLogChannelId || storeGet('ticketLogChannelId');

  if (logChannelId) {
    const log = await interaction.client.channels.fetch(logChannelId).catch(() => null);
    if (log?.isTextBased()) {
      const fileName = `${channel.name}.txt`;
      await log
        .send(
          v2PanelPayload(interaction, {
            title: 'Ticket closed',
            body: [
              `**${channel.name}**`,
              '',
              `Closed by ${interaction.user.tag}`,
              `Opened by <@${(channel.topic || '').split('|')[1] || 'unknown'}>`,
            ].join('\n'),
            caption: 'Transcript attached.',
          }, {
            files: [new AttachmentBuilder(Buffer.from(text, 'utf8'), { name: fileName })],
            fileComponents: [new FileBuilder({ file: { url: `attachment://${fileName}` } })],
          }),
        )
        .catch(() => {});
    }
  }

  await interaction.editReply(
    v2Notice(interaction, 'Ticket closed', 'This channel deletes in 5 seconds.'),
  );
  setTimeout(() => channel.delete().catch(() => {}), 5000);
}

export function isTicketInteraction(interaction) {
  if (interaction.isButton()) return interaction.customId.startsWith('tkt:');
  if (interaction.isModalSubmit()) return interaction.customId.startsWith('tkt:modal:');
  return false;
}

export async function handleTicketInteraction(interaction) {
  if (interaction.isModalSubmit()) {
    return createTicket(interaction, interaction.customId.split(':')[2]);
  }

  const [, action, typeId] = interaction.customId.split(':');
  if (action === 'open') return openModal(interaction, typeId);
  if (action === 'close') return closeTicket(interaction);
}
