import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from "discord.js";
import fs from "fs";
import path from "path";
import { env } from "../../config/env.js";
import { getWidgetConfig } from "../../config/widgetConfig.js";
import { buildWidgetPayload } from "../../services/WidgetPayloadBuilder.js";
import {
  patchApplicationIdentityProfile,
  refreshOAuthToken,
} from "../../services/DiscordProfileWidgetService.js";
import {
  getUserAccount,
  updateUserAccount,
  deleteUserAccount,
} from "../../storage/JsonStorage.js";

const DISCORD_CLIENT_ID = env.DISCORD_CLIENT_ID || "";
const DISCORD_REDIRECT_URI = env.DISCORD_REDIRECT_URI || "";
const WIDGET_BOT_AVATAR_URL = env.WIDGET_BOT_AVATAR_URL || "";

const OAUTH_LINK = `https://discord.com/oauth2/authorize?client_id=${encodeURIComponent(
  DISCORD_CLIENT_ID
)}&response_type=code&redirect_uri=${encodeURIComponent(
  DISCORD_REDIRECT_URI
)}&scope=openid+sdk.social_layer+connections+identify`;

export const data = new SlashCommandBuilder()
  .setName("widget")
  .setDescription("Manage your custom Discord Profile Widget")
  .addSubcommand((sub) =>
    sub
      .setName("setup")
      .setDescription("Link your Discord account and set up the profile widget")
  )
  .addSubcommand((sub) =>
    sub
      .setName("refresh")
      .setDescription("Refresh your widget with the latest config values")
  )
  .addSubcommand((sub) =>
    sub
      .setName("status")
      .setDescription("Show your widget link status and info")
  )
  .addSubcommand((sub) =>
    sub
      .setName("disconnect")
      .setDescription("Remove your widget link")
  )
  .addSubcommand((sub) =>
    sub
      .setName("image")
      .setDescription("Set a custom image for your profile widget")
      .addStringOption((opt) =>
        opt
          .setName("url")
          .setDescription("Direct URL to a PNG, JPG, or GIF image")
          .setRequired(true)
      )
  )
  .addSubcommand((sub) =>
    sub
      .setName("displayname")
      .setDescription("Set a custom display name for your profile widget")
      .addStringOption((opt) =>
        opt
          .setName("name")
          .setDescription("The custom display name")
          .setRequired(true)
      )
  )
  .addSubcommand((sub) =>
    sub
      .setName("username")
      .setDescription("Set a custom username (sub-text) for your profile widget")
      .addStringOption((opt) =>
        opt
          .setName("name")
          .setDescription("The custom username (e.g. @username)")
          .setRequired(true)
      )
  )
  .addSubcommand((sub) =>
    sub
      .setName("scripts")
      .setDescription("Get the browser console script to add the widget to your profile layout")
  );

async function handleSetup(interaction) {
  const targetUserId = interaction.user.id;
  const state = encodeURIComponent(targetUserId);
  const url = `${OAUTH_LINK}&state=${state}`;

  const embed = new EmbedBuilder()
    .setTitle("🔗 Widget Setup")
    .setDescription(
      "Click the button below to link your Discord account and display your custom stats on your profile card!\n\n" +
      "After linking, run `/widget scripts` to get the installation script, then run `/widget refresh` to update your profile."
    )
    .setColor(0x5865f2)
    .setFooter({ text: "Custom Profile Widget" });

  if (WIDGET_BOT_AVATAR_URL) {
    embed.setThumbnail(WIDGET_BOT_AVATAR_URL);
  }

  const button = new ButtonBuilder()
    .setLabel("Link Account")
    .setStyle(ButtonStyle.Link)
    .setURL(url);

  const row = new ActionRowBuilder().addComponents(button);

  await interaction.editReply({
    embeds: [embed],
    components: [row],
  });
}

async function handleRefresh(interaction, isFromImageUpdate = false) {
  const userId = interaction.user.id;

  const account = await getUserAccount(userId);
  if (!account || !account.discordOAuth) {
    if (!isFromImageUpdate) {
      const embed = new EmbedBuilder()
        .setTitle("No Linked Account")
        .setDescription(
          "You need to link your account first. Run `/widget setup` to get started."
        )
        .setColor(0xff0000);
      await interaction.editReply({ embeds: [embed] });
    }
    return;
  }

  const oauth = account.discordOAuth;

  if (Date.now() >= oauth.expiresAt) {
    try {
      console.log(`[Widget] Refreshing Discord OAuth token for user: ${userId}`);
      const newTokens = await refreshOAuthToken(oauth.refreshToken);
      await updateUserAccount(userId, { discordOAuth: newTokens });
    } catch (refreshErr) {
      console.error(`[Widget] Token refresh failed for ${userId}:`, refreshErr);
      const embed = new EmbedBuilder()
        .setTitle("Re-authentication Required")
        .setDescription(
          "Your Discord authentication has expired and could not be auto-refreshed. Please run `/widget setup` again."
        )
        .setColor(0xffaa00);
      await interaction.editReply({ embeds: [embed] });
      return;
    }
  }

  try {
    const externalAccountId = account.externalAccountId || `EXT-${userId.slice(-8)}`;
    const config = await getWidgetConfig();
    const discordUser = interaction.user;
    config.displayName = account.customDisplayName || discordUser.globalName || discordUser.username;
    config.username = account.customUsername || discordUser.username;
    config.userAvatarUrl = account.customImage || discordUser.displayAvatarURL({ size: 512, forceStatic: true, extension: "png" });

    const payload = buildWidgetPayload(config, externalAccountId, account.customImage);

    const success = await patchApplicationIdentityProfile(
      userId,
      externalAccountId,
      payload
    );

    if (success) {
      await updateUserAccount(userId, {
        lastRefreshAt: new Date().toISOString(),
      });

      if (!isFromImageUpdate) {
        const embed = new EmbedBuilder()
          .setTitle("✅ Profile Card Updated")
          .setDescription(
            "Your custom widget stats have been refreshed on your Discord profile!"
          )
          .setColor(0x00c853)
          .addFields(
            ...config.fields.slice(0, config.fieldCount).map((f, i) => ({
              name: f.label || `Field ${i + 1}`,
              value: f.value || "—",
              inline: true,
            }))
          )
          .setFooter({ text: "Custom Profile Widget" });

        if (WIDGET_BOT_AVATAR_URL) {
          embed.setThumbnail(WIDGET_BOT_AVATAR_URL);
        }

        await interaction.editReply({ embeds: [embed] });
      }
    } else {
      throw new Error("Discord API update returned unsuccessful status.");
    }
  } catch (err) {
    console.error("[Widget] Refresh failed:", err);
    if (!isFromImageUpdate) {
      const embed = new EmbedBuilder()
        .setTitle("Refresh Failed")
        .setDescription(
          `Failed to update your profile widget:\n\`\`\`\n${err?.message || err}\n\`\`\``
        )
        .setColor(0xff0000);
      await interaction.editReply({ embeds: [embed] });
    }
  }
}

async function handleStatus(interaction) {
  const userId = interaction.user.id;
  const account = await getUserAccount(userId);

  if (!account || !account.discordOAuth) {
    const embed = new EmbedBuilder()
      .setTitle("📊 Widget Status")
      .setDescription("You have not linked your account yet.")
      .setColor(0x9e9e9e)
      .addFields(
        { name: "Linked", value: "❌ No", inline: true },
      )
      .setFooter({ text: "Run /widget setup to get started" });

    await interaction.editReply({ embeds: [embed] });
    return;
  }

  const embed = new EmbedBuilder()
    .setTitle("📊 Widget Status")
    .setColor(0x5865f2)
    .addFields(
      { name: "Linked", value: "✅ Yes", inline: true },
      { name: "User ID", value: `\`${userId}\``, inline: true },
      {
        name: "External ID",
        value: `\`${account.externalAccountId || "N/A"}\``,
        inline: true,
      },
      {
        name: "Last Refresh",
        value: account.lastRefreshAt
          ? `<t:${Math.floor(new Date(account.lastRefreshAt).getTime() / 1000)}:R>`
          : "Never",
        inline: true,
      },
      {
        name: "OAuth Expires",
        value: account.discordOAuth.expiresAt
          ? `<t:${Math.floor(account.discordOAuth.expiresAt / 1000)}:R>`
          : "Unknown",
        inline: true,
      }
    )
    .setFooter({ text: "Custom Profile Widget" });

  if (WIDGET_BOT_AVATAR_URL) {
    embed.setThumbnail(WIDGET_BOT_AVATAR_URL);
  }

  await interaction.editReply({ embeds: [embed] });
}

async function handleScript(interaction) {
  let scriptContent = fs.readFileSync(
    path.join(process.cwd(), "src/config/script.js"),
    "utf8"
  );

  scriptContent = scriptContent.replace("__APP_ID__", DISCORD_CLIENT_ID);

  const embed = new EmbedBuilder()
    .setTitle("🛠️ Widget Installation Script")
    .setDescription(
      "Copy the script below and run it in your browser console on the Discord Web app (F12 > Console) to pin the widget to your profile.\n\n" +
      "```javascript\n" + scriptContent + "\n```"
    )
    .setColor(0x5865f2);

  await interaction.editReply({ embeds: [embed] });
}

async function handleSetImage(interaction) {
  const userId = interaction.user.id;
  const account = await getUserAccount(userId);

  if (!account || !account.discordOAuth) {
    const embed = new EmbedBuilder()
      .setTitle("❌ Not Linked")
      .setDescription("You must link your account first using `/widget setup`.")
      .setColor(0xff0000);
    await interaction.editReply({ embeds: [embed] });
    return;
  }

  const url = interaction.options.getString("url", true);

  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    const embed = new EmbedBuilder()
      .setTitle("❌ Invalid URL")
      .setDescription("Please provide a valid image URL starting with http:// or https://")
      .setColor(0xff0000);
    await interaction.editReply({ embeds: [embed] });
    return;
  }

  await updateUserAccount(userId, { customImage: url });

  const embed = new EmbedBuilder()
    .setTitle("✅ Custom Image Set")
    .setDescription("Your profile widget will now use this image. Running `/widget refresh` to update...")
    .setColor(0x00c853)
    .setImage(url);

  await interaction.editReply({ embeds: [embed] });

  await handleRefresh(interaction, true);
}

async function handleSetDisplayName(interaction) {
  const userId = interaction.user.id;
  const account = await getUserAccount(userId);

  if (!account || !account.discordOAuth) {
    const embed = new EmbedBuilder()
      .setTitle("❌ Not Linked")
      .setDescription("You must link your account first using `/widget setup`.")
      .setColor(0xff0000);
    await interaction.editReply({ embeds: [embed] });
    return;
  }

  const name = interaction.options.getString("name", true);

  await updateUserAccount(userId, { customDisplayName: name });

  const embed = new EmbedBuilder()
    .setTitle("✅ Custom Display Name Set")
    .setDescription(`Your profile widget will now use the display name: **${name}**. Running \`/widget refresh\` to update...`)
    .setColor(0x00c853);

  await interaction.editReply({ embeds: [embed] });

  await handleRefresh(interaction, true);
}

async function handleSetUsername(interaction) {
  const userId = interaction.user.id;
  const account = await getUserAccount(userId);

  if (!account || !account.discordOAuth) {
    const embed = new EmbedBuilder()
      .setTitle("❌ Not Linked")
      .setDescription("You must link your account first using `/widget setup`.")
      .setColor(0xff0000);
    await interaction.editReply({ embeds: [embed] });
    return;
  }

  const name = interaction.options.getString("name", true);

  await updateUserAccount(userId, { customUsername: name });

  const embed = new EmbedBuilder()
    .setTitle("✅ Custom Username Set")
    .setDescription(`Your profile widget will now use the username: **${name}**. Running \`/widget refresh\` to update...`)
    .setColor(0x00c853);

  await interaction.editReply({ embeds: [embed] });

  await handleRefresh(interaction, true);
}

async function handleDisconnect(interaction) {
  const userId = interaction.user.id;
  const account = await getUserAccount(userId);

  if (!account) {
    const embed = new EmbedBuilder()
      .setTitle("Not Linked")
      .setDescription("You don't have an active widget link to disconnect.")
      .setColor(0x9e9e9e);
    await interaction.editReply({ embeds: [embed] });
    return;
  }

  const deleted = await deleteUserAccount(userId);

  if (deleted) {
    const embed = new EmbedBuilder()
      .setTitle("🔌 Widget Disconnected")
      .setDescription(
        "Your widget link has been removed. Your Discord profile card will no longer update.\n\nRun `/widget setup` to re-link."
      )
      .setColor(0xffaa00);
    await interaction.editReply({ embeds: [embed] });
  } else {
    const embed = new EmbedBuilder()
      .setTitle("Error")
      .setDescription("Failed to disconnect. Please try again later.")
      .setColor(0xff0000);
    await interaction.editReply({ embeds: [embed] });
  }
}

export async function execute(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const subcommand = interaction.options.getSubcommand();

  switch (subcommand) {
    case "setup":
      await handleSetup(interaction);
      break;
    case "refresh":
      await handleRefresh(interaction);
      break;
    case "status":
      await handleStatus(interaction);
      break;
    case "disconnect":
      await handleDisconnect(interaction);
      break;
    case "image":
      await handleSetImage(interaction);
      break;
    case "displayname":
      await handleSetDisplayName(interaction);
      break;
    case "username":
      await handleSetUsername(interaction);
      break;
    case "scripts":
      await handleScript(interaction);
      break;
    default:
      await interaction.editReply({ content: "Unknown subcommand." });
  }
}
