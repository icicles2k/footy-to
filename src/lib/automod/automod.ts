import { EmbedBuilder, type Message, type GuildMember } from 'discord.js';
import { DAY, HOUR, MINUTE, noop, plural } from '../utils.js';
import { reportError } from '../errors/reporter.js';
import { logger } from '../logging/logger.js';
import { Ban, Mute, Warn, type Actor } from '../moderation/actions.js';
import { countActiveWarns, countAutomodTimeouts, countRecentWarns } from '../moderation/infractions.js';
import { isStaff } from '../permissions.js';
import { Colors } from '../constants.js';
import { sendToModLog } from '../moderation/modlog.js';
import { automodSettings } from './automodSettings.js';
import { linkService, normalizeDomain } from './links.js';
import { wordFilter } from './wordFilter.js';


const config = {
  duplicateThreshold: 3,
  duplicateWindowMs: MINUTE,

  spamMessages: 5,
  spamWindowMs: 5_000,

  maxMentions: 5,

  capsMinLetters: 12,
  capsRatio: 0.7,

  maxCombiningRun: 4,
  maxInvisibleChars: 5,

  scamPhrases: [
    /free\s+(?:discord\s+)?nitro/i,
    /(?:nitro|steam)[^\n]{0,40}(?:gift|giveaway|airdrop)/i,
    /(?:gift|giveaway|airdrop)[^\n]{0,40}(?:nitro|steam)/i,
    /claim\s+(?:your|the|a)\s+(?:gift|reward|prize|nitro|airdrop)/i,
    /you(?:'|\u2019)?ve\s+been\s+(?:gifted|selected|chosen)/i,
    /(?:wallet|seed\s+phrase)[^\n]{0,30}(?:verify|connect|validate)/i
  ] as RegExp[],
  scamDomains: [
    /\b(?:dlscord|disc0rd|discorcl|discrod|dicsord|d1scord|dscord|discorb)\.[a-z]{2,}/i,
    /discord[-.]?(?:gifts?|nitro|promo|airdrop|app)\.(?!com\b|gg\b|net\b|media\b)[a-z]{2,}/i,
    /st[e3]amcomm?un(?:l|nn|it[yi])[a-z]*\.[a-z]{2,}/i,
    /steam(?:gift|nitro|powered)[a-z]*\.[a-z]{2,}/i
  ] as RegExp[],

  maxEmojis: 7,
  maxLines: 6,
  maxCharacters: 2000,

  warnExpiresInDays: 1,

  escalation: {
    recentWarnWindowMs: 5 * MINUTE,
    recentWarnLimit: 2,
    recentWarnMuteMs: 4 * HOUR,
    activeWarnLimit: 3,
    activeWarnMuteMs: 6 * HOUR,
    severeWordMuteMs: 6 * HOUR,
    scamMuteMs: 6 * HOUR,
    monthlyMuteLimit: 5,
    monthWindowMs: 30 * DAY
  }
};


type ViolationKind =
  | 'duplicate'
  | 'spam'
  | 'mentions'
  | 'caps'
  | 'invisible'
  | 'scam'
  | 'links'
  | 'invite'
  | 'emoji'
  | 'walltext'
  | 'severe'
  | 'filtered';

interface Violation {
  kind: ViolationKind;
  reason: string;
  notice: string;
  links?: { url: string; domain: string }[];
}

const NOTICES: Record<ViolationKind, string> = {
  spam: 'slow down, you are sending messages too fast. Continuing will result in a mute.',
  mentions: 'you are not allowed to mention that many people at once. Continuing will result in a mute.',
  caps: 'please do not shout with excessive capital letters. Continuing will result in a mute.',
  invisible: 'you are not allowed to send zalgo or invisible characters. Continuing will result in a mute.',
  scam: 'your message looks like a scam, so you have been muted. If your account was hacked, change your password now.',
  duplicate: 'you are not allowed to send duplicate messages. Continuing will result in a mute.',
  links: 'your link was removed and sent to staff for review. You can post it again once it has been approved.',
  invite: 'you are not allowed to advertise other servers. Continuing will result in a mute.',
  emoji: 'you are not allowed to send excessive emojis. Continuing will result in a mute.',
  walltext: 'you are not allowed to send walls of text. Continuing will result in a mute.',
  severe: 'you are not allowed to send prohibited words. Continuing will result in a mute.',
  filtered: 'you are not allowed to send prohibited words. Continuing will result in a mute.'
};

const LINK_REGEX = /(?:https?:\/\/[^\s<>]+|(?:discord(?:app)?\.com\/invite|discord\.gg)\/[^\s<>]+)/gi;
const INVISIBLE_REGEX = /[\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD\u180E]/gu;
const EMOJI_REGEX = /<a?:\w+:\d+>|\p{Extended_Pictographic}/gu;

export class Automod {
  private readonly recent = new Map<string, { content: string; at: number }[]>();
  private readonly bursts = new Map<string, number[]>();
  private readonly busy = new Set<string>();

  public async handle(message: Message): Promise<void> {
    try {
      if (!message.inGuild() || message.author.bot || message.webhookId || message.system) return;

      const member = message.member ?? (await message.guild.members.fetch(message.author.id).catch(() => null));

      if (!member || isStaff(member)) return;

      const violation = this.detect(message);

      if (!violation) return;

      await this.punish(message as Message<true>, member, violation);
    } catch (error) {
      await reportError(error, { source: 'automod', message });
    }
  }

  public prune(): void {
    const cutoff = Date.now() - config.duplicateWindowMs;

    for (const [userId, entries] of this.recent) {
      const fresh = entries.filter((entry) => entry.at >= cutoff);

      if (fresh.length === 0) this.recent.delete(userId);

      else this.recent.set(userId, fresh);
    }

    const burstCutoff = Date.now() - config.spamWindowMs;
    for (const [userId, times] of this.bursts) {
      const fresh = times.filter((time) => time >= burstCutoff);

      if (fresh.length === 0) this.bursts.delete(userId);

      else this.bursts.set(userId, fresh);
    }
  }

  private detect(message: Message): Violation | null {
    const { content } = message;

    const guildId = message.guildId as string;

    const enabled = (module: Parameters<typeof automodSettings.isEnabled>[1]) => automodSettings.isEnabled(guildId, module);

    if (enabled('scam') && this.looksLikeScam(message)) {
      return { kind: 'scam', reason: '[Automod] Sending a scam message.', notice: NOTICES.scam };
    }

    const burst = this.trackBurst(message.author.id);

    if (burst && enabled('spam')) {
      return { kind: 'spam', reason: '[Automod] Sending messages too fast.', notice: NOTICES.spam };
    }

    const duplicate = this.trackDuplicate(message.author.id, content);

    if (duplicate && enabled('duplicate')) {
      return { kind: 'duplicate', reason: '[Automod] Sending duplicate messages.', notice: NOTICES.duplicate };
    }

    if (enabled('links')) {
      const blocked = this.blockedLinks(content);

      if (blocked.some((link) => link.invite)) {
        return { kind: 'invite', reason: '[Automod] Sending invite links.', notice: NOTICES.invite };
      }

      if (blocked.length > 0) {
        return { kind: 'links', reason: '[Automod] Sending links.', notice: NOTICES.links, links: blocked };
      }
    }

    if (enabled('mentions') && message.mentions.users.size + message.mentions.roles.size > config.maxMentions) {
      return { kind: 'mentions', reason: '[Automod] Mention spam.', notice: NOTICES.mentions };
    }

    if (enabled('invisible') && this.hasInvisibleText(content)) {
      return { kind: 'invisible', reason: '[Automod] Sending zalgo or invisible characters.', notice: NOTICES.invisible };
    }

    if (enabled('caps') && this.isShouting(content)) {
      return { kind: 'caps', reason: '[Automod] Excessive capital letters.', notice: NOTICES.caps };
    }

    if (enabled('emoji') && (content.match(EMOJI_REGEX) ?? []).length > config.maxEmojis) {
      return { kind: 'emoji', reason: '[Automod] Excessive emojis.', notice: NOTICES.emoji };
    }

    if (enabled('walltext') && (content.split('\n').length > config.maxLines || content.length > config.maxCharacters)) {
      return {
        kind: 'walltext',
        reason: '[Automod] Sending "walls" of spam or chaining messages.',
        notice: NOTICES.walltext
      };
    }

    if (enabled('words')) {
      const severity = wordFilter.match(content);

      if (severity === 'SEVERE') {
        return { kind: 'severe', reason: '[Automod] Use of racist and or homophobic terms.', notice: NOTICES.severe };
      }

      if (severity) return { kind: 'filtered', reason: '[Automod] Use of prohibited words.', notice: NOTICES.filtered };
    }

    return null;
  }

  private trackBurst(userId: string): boolean {
    const now = Date.now();

    const times = (this.bursts.get(userId) ?? []).filter((time) => now - time <= config.spamWindowMs);

    times.push(now);

    if (times.length >= config.spamMessages) {
      this.bursts.delete(userId);

      return true;
    }

    this.bursts.set(userId, times);

    return false;
  }

  private isShouting(content: string): boolean {
    const text = content.replace(/https?:\/\/\S+|<[@#:][^>]+>|:\w+:/g, '');

    const letters = text.replace(/[^\p{L}]/gu, '');

    if (letters.length < config.capsMinLetters) return false;

    const upper = letters.replace(/[^\p{Lu}]/gu, '').length;

    return upper / letters.length >= config.capsRatio;
  }

  private hasInvisibleText(content: string): boolean {
    if (new RegExp(`\\p{M}{${config.maxCombiningRun},}`, 'u').test(content)) return true;

    return (content.match(INVISIBLE_REGEX) ?? []).length >= config.maxInvisibleChars;
  }

  private looksLikeScam(message: Message): boolean {
    const text = message.content.normalize('NFKC');

    if (config.scamDomains.some((pattern) => pattern.test(text))) return true;

    const hasLink = /https?:\/\/|\b[a-z0-9-]+\.(?:com|net|org|gg|gift|xyz|ru|click|link|app|co|io)\b/i.test(text);
    const pingsEveryone = message.mentions.everyone;
    return (hasLink || pingsEveryone) && config.scamPhrases.some((pattern) => pattern.test(text));
  }

  private trackDuplicate(userId: string, content: string): boolean {
    if (!content.trim()) return false;

    const now = Date.now();
    const entries = (this.recent.get(userId) ?? []).filter((entry) => now - entry.at <= config.duplicateWindowMs);
    const duplicates = entries.filter((entry) => entry.content === content).length;

    entries.push({ content, at: now });
    this.recent.set(userId, entries);

    return duplicates >= config.duplicateThreshold;
  }

  private blockedLinks(content: string): { url: string; domain: string; invite: boolean }[] {
    const found: { url: string; domain: string; invite: boolean }[] = [];
    for (const url of content.match(LINK_REGEX) ?? []) {
      const host = url.replace(/^https?:\/\//i, '').split(/[/?#]/)[0].toLowerCase();
      if (linkService.isAllowed(host)) continue;

      const invite = /^(?:https?:\/\/)?(?:discord\.gg|(?:www\.)?discord(?:app)?\.com\/invite)\//i.test(url);
      const domain = normalizeDomain(host);
      if (!domain && !invite) continue;
      found.push({ url, domain: invite ? 'discord.gg' : (domain as string), invite });
    }
    return found;
  }

  private async punish(message: Message<true>, member: GuildMember, violation: Violation): Promise<void> {
    await message.delete().catch(noop);

    // While one violation is being processed, extra messages are only deleted.
    if (this.busy.has(member.id)) return;
    this.busy.add(member.id);

    try {
      const actor: Actor = { id: message.client.user.id, name: message.client.user.username };

      await this.notify(message, violation.notice);

      // Normal links are not a punishable offence: they wait in a queue for staff to approve or deny.
      if (violation.kind === 'links') {
        await this.queueLinks(message, violation.links ?? []);
        return;
      }

      if (violation.kind === 'severe' || violation.kind === 'scam') {
        const duration = violation.kind === 'scam' ? config.escalation.scamMuteMs : config.escalation.severeWordMuteMs;
        await this.mute(member, actor, duration, violation.reason, message.content);
        return;
      }

      await Warn({
        guild: message.guild,
        member,
        actor,
        reason: violation.reason,
        source: 'AUTOMOD',
        content: message.content,
        expiresInDays: config.warnExpiresInDays
      });

      await this.escalate(member, actor, message.content);
      
    } finally {
      this.busy.delete(member.id);
    }
  }

  private async queueLinks(message: Message<true>, links: { url: string; domain: string }[]): Promise<void> {
    const seen = new Set<string>();
    for (const link of links) {
      if (seen.has(link.domain) || seen.size >= 3) continue;
      seen.add(link.domain);

      const { entry, created } = await linkService.submit({
        guild_id: message.guild.id,
        url: link.url,
        domain: link.domain,
        user_id: message.author.id,
        channel_id: message.channelId
      });

      if (!created) continue;

      await sendToModLog(
        message.guild,
        new EmbedBuilder()
        .setColor(Colors.Info)
        .addFields(
            { name: 'Action', value: 'Link Pending' },
            { name: 'User', value: `<@${entry.user_id} (${entry.user_id})`, inline: true },
            { name: 'Channel', value: `<#${entry.channel_id}> (${entry.channel_id})`, inline: true },
            { name: 'Domain', value: entry.domain },
            { name: 'Link', value: `<${entry.url}>` }
        )
      )
    }
  }

  private async notify(message: Message<true>, notice: string): Promise<void> {
    if (!message.channel.isSendable()) return;
    const sent = await message.channel
      .send({ content: `<@${message.author.id}>, ${notice}`, allowedMentions: { users: [message.author.id] } })
      .catch(() => null);
    if (sent) setTimeout(() => sent.delete().catch(noop), 5000);
  }

  private async escalate(member: GuildMember, actor: Actor, content: string): Promise<void> {
    const { escalation } = config;
    const guildId = member.guild.id;

    const recentWarns = await countRecentWarns(guildId, member.id, escalation.recentWarnWindowMs);
    if (recentWarns >= escalation.recentWarnLimit) {
      await this.mute(member, actor, escalation.recentWarnMuteMs, `[Automod] Exceeding ${plural(escalation.recentWarnLimit, 'warn')} within 5 minutes.`, content);
      return;
    }

    const activeWarns = await countActiveWarns(guildId, member.id);
    if (activeWarns >= escalation.activeWarnLimit) {
      await this.mute(member, actor, escalation.activeWarnMuteMs, `[Automod] Exceeding ${escalation.activeWarnLimit} warnings.`, content);
      return;
    }

    const mutes = await countAutomodTimeouts(guildId, member.id, escalation.monthWindowMs);
    if (mutes >= escalation.monthlyMuteLimit) await this.ban(member, actor);
  }

  private async mute(member: GuildMember, actor: Actor, durationMs: number, reason: string, content: string): Promise<void> {
    const { escalation } = config;

    if (!member.moderatable) {
      logger.warn(`Automod could not mute ${member.user.username} (${member.id}): my role is not high enough.`);
      return;
    }

    const previousMutes = await countAutomodTimeouts(member.guild.id, member.id, escalation.monthWindowMs);
    const mutesLeft = escalation.monthlyMuteLimit - (previousMutes + 1);

    await Mute({
      guild: member.guild,
      member,
      actor,
      reason,
      source: 'AUTOMOD',
      content,
      durationMs,
      dmFields: [
        {
          name: 'Additional Information',
          value:
            mutesLeft > 0
              ? `You have ${plural(mutesLeft, 'more automute')} left this month before you get banned.`
              : 'This was your last automute this month. Your next violation will get you banned.'
        }
      ]
    });

    if (mutesLeft <= 0) await this.ban(member, actor);
  }

  private async ban(member: GuildMember, actor: Actor): Promise<void> {
    if (!member.bannable) {
      logger.warn(`Automod could not ban ${member.user.username} (${member.id}): my role is not high enough.`);
      return;
    }

    await Ban({
      guild: member.guild,
      user: member.user,
      inGuild: true,
      actor,
      reason: `[Automod] Exceeding ${config.escalation.monthlyMuteLimit} automod mutes within a month.`,
      source: 'AUTOMOD'
    });
  }
}

export const automod = new Automod();