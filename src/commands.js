import {
  AttachmentBuilder,
  ChannelType,
  FileBuilder,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import { config } from './config.js';
import {
  BRAND,
  INFO_CATEGORY_NAME,
  ROLE_COLOUR,
  ROLE_NAME,
  RULES_CHANNEL_NAME,
  TICKET_CATEGORY_NAME,
  TICKET_LOG_NAME,
  TICKET_TYPES,
  UPDATE_CHANNEL_NAME,
  WELCOME_CHANNEL_NAME,
  rulesPanelData,
  setupPanelData,
  ticketPanelData,
  welcomePanelData,
} from './content.js';
import { isImageName, loadAsset } from './assets.js';
import { detectReactions, mergeReactions, parseReactions, reactToMessage } from './reactions.js';
import {
  mentionsFrom,
  postCleanPanel,
  postOrEditPanel,
  v2Notice,
  v2PanelPayload,
} from './panels.js';
import { ticketPanelPayload } from './tickets.js';
import { get as storeGet, set as storeSet } from './store.js';
import { getJar, listVersions, normalizeVersion, publishJar } from './downloads.js';

function isOwner(interaction) {
  if (config.ownerIds.includes(interaction.user.id)) return true;
  return interaction.guild?.ownerId === interaction.user.id;
}

async function ownerGate(interaction) {
  if (isOwner(interaction)) return true;
  await interaction.reply({
    ...v2Notice(interaction, 'Unavailable', 'This command is not available here.'),
    ephemeral: true,
  });
  return false;
}

const HIDDEN = 0n;
const PUBLIC = null;
const DEFAULT_REACTIONS = parseReactions(config.panelReactions);

function canDownloadHere(interaction) {
  if (isOwner(interaction)) return true;
  return !config.downloadChannelId || interaction.channelId === config.downloadChannelId;
}

const reactOption = (option) =>
  option
    .setName('react')
    .setDescription('Extra reactions, e.g. ✅,🔥')
    .setRequired(false)
    .setMaxLength(200);

const imageUrlOption = (option) =>
  option.setName('image').setDescription('Direct image URL').setRequired(false).setMaxLength(500);

const localImageOption = (option) =>
  option
    .setName('local')
    .setDescription('Image filename from bot/assets/')
    .setRequired(false)
    .setMaxLength(200);

const captionOption = (option) =>
  option
    .setName('caption')
    .setDescription('Caption directly above the image')
    .setRequired(false)
    .setMaxLength(1000);

const fileOption = (option) =>
  option.setName('file').setDescription('Uploaded image or file').setRequired(false);

function safeImageUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

async function postCustomPanel(interaction, raw) {
  const files = [];
  const fileComponents = [];
  let image = null;

  if (raw.imageUrl && !safeImageUrl(raw.imageUrl)) {
    return interaction.reply({
      ...v2Notice(interaction, 'Invalid image URL', 'Use a direct http or https image URL.'),
      ephemeral: true,
    });
  }

  if (raw.attachment) {
    files.push(raw.attachment);
    if (raw.attachment.contentType?.startsWith('image/') || isImageName(raw.attachment.name)) {
      image = `attachment://${raw.attachment.name}`;
    } else {
      fileComponents.push(new FileBuilder({ file: { url: `attachment://${raw.attachment.name}` } }));
    }
  } else if (raw.local) {
    const asset = await loadAsset(raw.local);
    if (!asset || !isImageName(asset.name)) {
      return interaction.reply({
        ...v2Notice(interaction, 'Invalid image', `No image named \`${raw.local}\` in \`${config.assetsDir}\`.`),
        ephemeral: true,
      });
    }
    files.push(new AttachmentBuilder(asset.data, { name: asset.name }));
    image = `attachment://${asset.name}`;
  } else if (raw.imageUrl) {
    image = safeImageUrl(raw.imageUrl);
  }

  const title = raw.title || BRAND;
  const body = raw.body || '';
  const caption = raw.caption || '';
  const mentionText = mentionsFrom(title, body, caption, raw.mentionable?.toString());
  const payload = v2PanelPayload(
    interaction,
    { title, body, caption, image },
    { files, fileComponents, mentionText },
  );
  const posted = await postCleanPanel(interaction, payload);
  if (!posted) return;

  await reactToMessage(
    posted,
    mergeReactions(
      DEFAULT_REACTIONS,
      parseReactions(raw.reactions),
      detectReactions(title, body, caption),
    ),
  );
}

async function ensureRole(guild, report) {
  const existing = guild.roles.cache.find((role) => role.name.toLowerCase() === ROLE_NAME.toLowerCase());
  if (existing) {
    report.push(`role      **${existing.name}** \`${existing.id}\``);
    return existing;
  }

  const role = await guild.roles
    .create({ name: ROLE_NAME, color: ROLE_COLOUR, reason: `${BRAND} staff role` })
    .catch((err) => {
      report.push(`role      FAILED - ${err.message}`);
      return null;
    });
  if (role) report.push(`role      **${role.name}** \`${role.id}\``);
  return role;
}

async function ensureCategory(guild, name, overwrites, report, label) {
  const existing = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildCategory && channel.name.toLowerCase() === name.toLowerCase(),
  );
  if (existing) {
    report.push(`${label.padEnd(8)} **${existing.name}** \`${existing.id}\``);
    return existing;
  }

  const category = await guild.channels
    .create({ name, type: ChannelType.GuildCategory, permissionOverwrites: overwrites })
    .catch((err) => {
      report.push(`${label.padEnd(8)} FAILED - ${err.message}`);
      return null;
    });
  if (category) report.push(`${label.padEnd(8)} **${category.name}** \`${category.id}\``);
  return category;
}

async function ensureText(guild, name, parentId, overwrites, topic, report, label) {
  const existing = guild.channels.cache.find(
    (channel) => channel.type === ChannelType.GuildText && channel.name.toLowerCase() === name.toLowerCase(),
  );
  if (existing) {
    report.push(`${label.padEnd(8)} <#${existing.id}>`);
    return existing;
  }

  const channel = await guild.channels
    .create({
      name,
      type: ChannelType.GuildText,
      parent: parentId || undefined,
      topic,
      permissionOverwrites: overwrites,
    })
    .catch((err) => {
      report.push(`${label.padEnd(8)} FAILED - ${err.message}`);
      return null;
    });
  if (channel) report.push(`${label.padEnd(8)} <#${channel.id}>`);
  return channel;
}

function readOnlyOverwrites(guild, staffRoleId) {
  const overwrites = [
    {
      id: guild.roles.everyone.id,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
      deny: [PermissionFlagsBits.SendMessages],
    },
    {
      id: guild.client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.EmbedLinks,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.ManageMessages,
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
        PermissionFlagsBits.EmbedLinks,
        PermissionFlagsBits.AttachFiles,
      ],
    });
  }
  return overwrites;
}

function staffOnlyOverwrites(guild, staffRoleId) {
  const overwrites = [
    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
    {
      id: guild.client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles,
      ],
    },
  ];
  if (staffRoleId) {
    overwrites.push({
      id: staffRoleId,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
    });
  }
  return overwrites;
}

async function postManagedPanel(interaction, channel, messageId, payload, label, report) {
  if (!channel?.isTextBased()) {
    report.push(`${label.padEnd(8)} FAILED - channel not writable`);
    return null;
  }
  const posted = await postOrEditPanel(channel, messageId, payload).catch((err) => {
    report.push(`${label.padEnd(8)} FAILED - ${err.message}`);
    return null;
  });
  if (posted) {
    report.push(`${label.padEnd(8)} <#${channel.id}>`);
    await reactToMessage(posted, DEFAULT_REACTIONS);
  }
  return posted;
}

export const commands = [
  {
    data: new SlashCommandBuilder()
      .setName('ticket')
      .setDescription('Open a Krozy support ticket')
      .setDefaultMemberPermissions(PUBLIC)
      .addStringOption((option) =>
        option
          .setName('type')
          .setDescription('What is this about?')
          .setRequired(true)
          .addChoices(...TICKET_TYPES.map((type) => ({ name: type.label, value: type.id }))),
      ),
    async run(interaction) {
      const { openModal } = await import('./tickets.js');
      return openModal(interaction, interaction.options.getString('type', true));
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('download')
      .setDescription('Download a published Krozy client jar')
      .setDefaultMemberPermissions(PUBLIC)
      .addStringOption((option) =>
        option
          .setName('version')
          .setDescription('Version like V1 or V2. Defaults to the newest.')
          .setRequired(false)
          .setMaxLength(32),
      ),
    async run(interaction) {
      if (!config.downloadFilesEnabled) {
        return interaction.reply({
          ...v2Notice(interaction, 'Unavailable', 'Downloads are unavailable.'),
          ephemeral: true,
        });
      }

      if (!canDownloadHere(interaction)) {
        return interaction.reply({
          ...v2Notice(interaction, 'Unavailable here', 'Use the correct channel.'),
          ephemeral: true,
        });
      }

      const versions = await listVersions();
      if (!versions.length) {
        return interaction.reply({
          ...v2Notice(interaction, 'No Krozy jars', 'No Krozy jars have been published yet.'),
          ephemeral: true,
        });
      }

      let version;
      try {
        version = normalizeVersion(interaction.options.getString('version') || versions.at(-1));
      } catch {
        return interaction.reply({
          ...v2Notice(interaction, 'Bad version', `Available versions: ${versions.join(', ')}.`),
          ephemeral: true,
        });
      }

      const file = await getJar(version);
      if (!file) {
        return interaction.reply({
          ...v2Notice(interaction, 'Version empty', `Available versions: ${versions.join(', ')}.`),
          ephemeral: true,
        });
      }

      const attachment = new AttachmentBuilder(file.data, { name: file.name });
      return interaction.reply(
        v2PanelPayload(
          interaction,
          {
            title: `${BRAND} ${file.version}`,
            body: [
              `**${file.name}**`,
              '',
              `Size: ${(file.size / 1048576).toFixed(2)} MB`,
              `SHA256: \`${file.sha256 || 'unavailable'}\``,
              file.note ? `\nNote: ${file.note}` : '',
            ].filter(Boolean).join('\n'),
            caption: 'Krozy client jar.',
          },
          {
            files: [attachment],
            fileComponents: [new FileBuilder({ file: { url: `attachment://${file.name}` } })],
          },
        ),
      );
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('setup')
      .setDescription('Full Krozy server setup - roles, channels, panels')
      .setDefaultMemberPermissions(HIDDEN),
    async run(interaction) {
      if (!(await ownerGate(interaction))) return;
      await interaction.deferReply({ ephemeral: true });

      const guild = interaction.guild;
      if (!guild) {
        return interaction.editReply(v2Notice(interaction, 'Wrong place', 'Run /setup inside the Krozy server.'));
      }

      const report = [];
      const staffRole = await ensureRole(guild, report);
      const staffRoleId = config.staffRoleId || staffRole?.id || storeGet('staffRoleId');

      const infoCategory = await ensureCategory(
        guild,
        INFO_CATEGORY_NAME,
        [],
        report,
        'info cat',
      );
      const ticketCategory = await ensureCategory(
        guild,
        TICKET_CATEGORY_NAME,
        [{ id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] }],
        report,
        'ticket cat',
      );

      const readOnly = readOnlyOverwrites(guild, staffRoleId);
      const staffOnly = staffOnlyOverwrites(guild, staffRoleId);

      const rulesChannel = await ensureText(
        guild,
        RULES_CHANNEL_NAME,
        infoCategory?.id,
        readOnly,
        `${BRAND} server rules`,
        report,
        'rules',
      );
      const welcomeChannel = await ensureText(
        guild,
        WELCOME_CHANNEL_NAME,
        infoCategory?.id,
        readOnly,
        `${BRAND} welcome and start here`,
        report,
        'welcome',
      );
      const updateChannel = await ensureText(
        guild,
        UPDATE_CHANNEL_NAME,
        infoCategory?.id,
        readOnly,
        `${BRAND} announcements and updates`,
        report,
        'updates',
      );
      const logChannel = await ensureText(
        guild,
        TICKET_LOG_NAME,
        infoCategory?.id,
        staffOnly,
        `${BRAND} ticket transcripts`,
        report,
        'logs',
      );

      const targetId = config.ticketPanelChannelId || storeGet('ticketPanelChannelId');
      const panelChannel = targetId
        ? await guild.channels.fetch(targetId).catch(() => null)
        : interaction.channel;

      const rulesMessage = await postManagedPanel(
        interaction,
        rulesChannel,
        storeGet('rulesMessageId'),
        v2PanelPayload(interaction, rulesPanelData()),
        'rules msg',
        report,
      );
      const welcomeMessage = await postManagedPanel(
        interaction,
        welcomeChannel,
        storeGet('welcomeMessageId'),
        v2PanelPayload(interaction, welcomePanelData(rulesChannel?.id, updateChannel?.id)),
        'welcome msg',
        report,
      );
      const panelMessage = await postManagedPanel(
        interaction,
        panelChannel,
        storeGet('ticketPanelMessageId'),
        ticketPanelPayload(interaction),
        'ticket msg',
        report,
      );

      storeSet({
        guildId: guild.id,
        staffRoleId: staffRoleId || null,
        infoCategoryId: infoCategory?.id ?? storeGet('infoCategoryId'),
        ticketCategoryId: ticketCategory?.id ?? storeGet('ticketCategoryId'),
        ticketLogChannelId: logChannel?.id ?? storeGet('ticketLogChannelId'),
        ticketPanelChannelId: panelChannel?.id ?? storeGet('ticketPanelChannelId'),
        updateChannelId: updateChannel?.id ?? storeGet('updateChannelId'),
        rulesChannelId: rulesChannel?.id ?? storeGet('rulesChannelId'),
        welcomeChannelId: welcomeChannel?.id ?? storeGet('welcomeChannelId'),
        rulesMessageId: rulesMessage?.id ?? storeGet('rulesMessageId'),
        welcomeMessageId: welcomeMessage?.id ?? storeGet('welcomeMessageId'),
        ticketPanelMessageId: panelMessage?.id ?? storeGet('ticketPanelMessageId'),
      });

      return interaction.editReply(v2PanelPayload(interaction, setupPanelData(report)));
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('tickets')
      .setDescription('Post or refresh the Krozy ticket panel')
      .setDefaultMemberPermissions(HIDDEN)
      .addChannelOption((option) =>
        option
          .setName('channel')
          .setDescription('Where to post the panel. Defaults to configured panel channel.')
          .setRequired(false)
          .addChannelTypes(ChannelType.GuildText),
      ),
    async run(interaction) {
      if (!(await ownerGate(interaction))) return;
      await interaction.deferReply({ ephemeral: true });

      const channel =
        interaction.options.getChannel('channel') ||
        (config.ticketPanelChannelId || storeGet('ticketPanelChannelId')
          ? await interaction.guild.channels
              .fetch(config.ticketPanelChannelId || storeGet('ticketPanelChannelId'))
              .catch(() => null)
          : interaction.channel);

      if (!channel?.isTextBased()) {
        return interaction.editReply(v2Notice(interaction, 'Bad channel', 'That channel cannot accept panels.'));
      }

      const posted = await postOrEditPanel(
        channel,
        storeGet('ticketPanelMessageId'),
        ticketPanelPayload(interaction),
      ).catch((err) => {
        return interaction.editReply(v2Notice(interaction, 'Panel failed', err.message));
      });
      if (!posted || typeof posted.edit !== 'function') return;

      await reactToMessage(posted, DEFAULT_REACTIONS);
      storeSet({ ticketPanelChannelId: channel.id, ticketPanelMessageId: posted.id });
      return interaction.editReply(
        v2Notice(interaction, 'Panel posted', `Ticket panel is live in <#${channel.id}>.`),
      );
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('publish')
      .setDescription('Publish a Krozy jar to /download')
      .setDefaultMemberPermissions(HIDDEN)
      .addAttachmentOption((option) =>
        option.setName('jar').setDescription('Krozy .jar file').setRequired(true),
      )
      .addStringOption((option) =>
        option
          .setName('version')
          .setDescription('Version like V1 or V2')
          .setRequired(true)
          .setMaxLength(32),
      )
      .addStringOption((option) =>
        option.setName('note').setDescription('Optional release note').setRequired(false).setMaxLength(300),
      ),
    async run(interaction) {
      if (!(await ownerGate(interaction))) return;
      await interaction.deferReply({ ephemeral: true });

      try {
        const result = await publishJar(
          interaction.options.getAttachment('jar', true),
          interaction.options.getString('version', true),
          interaction.user.id,
          interaction.options.getString('note') || '',
        );

        const logId = config.ticketLogChannelId || storeGet('ticketLogChannelId');
        if (logId) {
          const log = await interaction.client.channels.fetch(logId).catch(() => null);
          if (log?.isTextBased()) {
            await log
              .send(
                v2PanelPayload(interaction, {
                  title: `${BRAND} release`,
                  body: [
                    `Version: \`${result.version}\``,
                    `File: \`${result.name}\``,
                    `Publisher: <@${interaction.user.id}>`,
                    `SHA256: \`${result.sha256}\``,
                  ].join('\n'),
                  caption: 'Release recorded.',
                }),
              )
              .catch(() => {});
          }
        }

        return interaction.editReply(
          v2PanelPayload(interaction, {
            title: `${BRAND} published`,
            body: [
              `Version: \`${result.version}\``,
              `File: \`${result.name}\``,
              `Size: ${(result.size / 1048576).toFixed(2)} MB`,
              `SHA256: \`${result.sha256}\``,
            ].join('\n'),
            caption: 'Published for `/download`.',
          }),
        );
      } catch (err) {
        return interaction.editReply(v2Notice(interaction, 'Publish failed', err.message));
      }
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('panel')
      .setDescription('Post a large Krozy Components V2 panel')
      .setDefaultMemberPermissions(HIDDEN)
      .addStringOption((option) =>
        option.setName('title').setDescription('Big title').setRequired(true).setMaxLength(200),
      )
      .addStringOption((option) =>
        option.setName('body').setDescription('Main body text').setRequired(true).setMaxLength(4000),
      )
      .addStringOption(captionOption)
      .addStringOption(imageUrlOption)
      .addStringOption(localImageOption)
      .addAttachmentOption(fileOption)
      .addMentionableOption((option) =>
        option.setName('mention').setDescription('Optional user or role to ping').setRequired(false),
      )
      .addStringOption(reactOption),
    async run(interaction) {
      if (!(await ownerGate(interaction))) return;
      return postCustomPanel(interaction, {
        title: interaction.options.getString('title', true),
        body: interaction.options.getString('body', true),
        caption: interaction.options.getString('caption'),
        imageUrl: interaction.options.getString('image'),
        local: interaction.options.getString('local'),
        attachment: interaction.options.getAttachment('file'),
        mentionable: interaction.options.getMentionable('mention'),
        reactions: interaction.options.getString('react'),
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('message2')
      .setDescription('Post a Krozy Components V2 message')
      .setDefaultMemberPermissions(HIDDEN)
      .addStringOption((option) =>
        option.setName('text').setDescription('Big body text').setRequired(true).setMaxLength(4000),
      )
      .addStringOption((option) =>
        option.setName('description').setDescription('Supporting description').setRequired(false).setMaxLength(4000),
      )
      .addStringOption(captionOption)
      .addStringOption(imageUrlOption)
      .addStringOption(localImageOption)
      .addAttachmentOption(fileOption)
      .addMentionableOption((option) =>
        option.setName('mention').setDescription('Optional user or role to ping').setRequired(false),
      )
      .addStringOption(reactOption),
    async run(interaction) {
      if (!(await ownerGate(interaction))) return;
      return postCustomPanel(interaction, {
        title: interaction.options.getString('text', true),
        body: interaction.options.getString('description') || '',
        caption: interaction.options.getString('caption'),
        imageUrl: interaction.options.getString('image'),
        local: interaction.options.getString('local'),
        attachment: interaction.options.getAttachment('file'),
        mentionable: interaction.options.getMentionable('mention'),
        reactions: interaction.options.getString('react'),
      });
    },
  },

  {
    data: new SlashCommandBuilder()
      .setName('health')
      .setDescription('Show Krozy bot health')
      .setDefaultMemberPermissions(HIDDEN),
    async run(interaction) {
      if (!(await ownerGate(interaction))) return;
      await interaction.deferReply({ ephemeral: true });

      const memory = process.memoryUsage();
      return interaction.editReply(
        v2PanelPayload(interaction, {
          title: `${BRAND} health`,
          body: [
            `Ping: ${interaction.client.ws.ping} ms`,
            `Uptime: ${Math.round(process.uptime())} s`,
            `Guilds: ${interaction.client.guilds.cache.size}`,
            `Home guild: \`${config.guildId}\``,
            `HTTP: \`${config.bindHost}:${config.port}\``,
            `RSS: ${(memory.rss / 1048576).toFixed(1)} MB`,
          ].join('\n'),
          caption: 'If this bot stops answering, the keepalive URL is down or the token is dead.',
        }),
      );
    },
  },
];
