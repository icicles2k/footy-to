import { randomInt } from 'node:crypto';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType, EmbedBuilder, type Message } from 'discord.js';
import { userError } from './errors/userError.js';

export const noop = (): undefined => undefined;

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function randomDigits(length: number): string {
    let digits = String(randomInt(1, 10));

    for (let i = 1; i < length; i++) digits += randomInt(10);

    return digits;
}

export function randomCode(length: number): string {
    let code = '';

    for (let i = 0; i < length; i++) code += ALPHABET[randomInt(ALPHABET.length)];

    return code;
}

export function truncate(text: string, max: number): string {
    return text.length > max ? `${text.slice(0, max - 1)}...` : text;
}

export function plural(count: number, word: string, pluralWord = `${word}s`): string {
    return `${count} ${count === 1 ? word : pluralWord}`;
}

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const UNIT_MS: Record<string, number> = {
    s: SECOND,
    m: MINUTE,
    h: HOUR,
    d: DAY,
    w: 7 * DAY
};

export function parseDuration(input: string): number | null {
    const text = input.trim().toLowerCase();

    if (!/^(\d+[smhdw])+$/.test(text)) return null;

    let total = 0;

    for (const match of text.matchAll(/(\d+)([smhdw])/g)) {
        total += Number(match[1]) * UNIT_MS[match[2]];
    }

    return total > 0 && Number.isSafeInteger(total) ? total : null;
}

const FORMAT_UNITS: { name: string; ms: number; min?: number }[] = [
  { name: 'month', ms: 30 * DAY, min: 2 },
  { name: 'week', ms: 7 * DAY },
  { name: 'day', ms: DAY },
  { name: 'hour', ms: HOUR },
  { name: 'minute', ms: MINUTE },
  { name: 'second', ms: SECOND }
];

export function formatDuration(ms: number): string {
    let remaining = Math.max(0, Math.round(ms / SECOND) * SECOND);

    for (let i = 0; i < FORMAT_UNITS.length; i++) {
        const unit = FORMAT_UNITS[i];
        const value = Math.floor(remaining / unit.ms);

        if (value < (unit.min ?? 1)) continue;

        let result = `${value} ${unit.name}${value === 1 ? '' : 's'}`;

        remaining %= unit.ms;

        const next = FORMAT_UNITS[i + 1];

        if (next) {
            const nextValue = Math.floor(remaining / next.ms);

            if (nextValue > 0) result += ` ${nextValue} ${next.name}${nextValue === 1 ? '' : 's'}`;
        }

        return result;
    }

    return 'less than a second';
}

export async function sendTemp(message: Message, content: string, delay = 3000): Promise<void> {
    if (!message.channel.isSendable()) return;

    const reply = await message.channel.send({ content, allowedMentions: { parse: [] } }).catch(() => null);

    setTimeout(() => {
        message.delete().catch(noop);
        reply?.delete().catch(noop);
    }, delay);
}

export async function announce(message: Message, description: string): Promise<void> {
  await message.delete().catch(noop);

  if (message.channel.isSendable()) {
    await message.channel.send({ content: `${description}`, allowedMentions: { parse: [] } });
  }
}

const held = new Set<string>();

export async function withLock<T>(key: string, action: string, fn: () => Promise<T>): Promise<T> {
    if (held.has(key)) throw userError(`Whoops! Double ${action} prevented.`);

    held.add(key);

    try {
        return await fn();
    } finally {
        held.delete(key);
    }
}

export async function paginate(message: Message<true>, pages: EmbedBuilder[], timeout = 60_000): Promise<void> {
    if (pages.length === 0) return;

    if (pages.length === 1) {
        await message.channel.send({ embeds: [pages[0]] });

        return;
    }

    let current = 0;

    const withFooter = (index: number) => pages[index].setFooter({ text: `Page ${index + 1} of ${pages.length}` });

    const buttons = () =>
        new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
            .setCustomId('previous')
            .setLabel('<')
            .setStyle(ButtonStyle.Primary)
            .setDisabled(current === 0),
            new ButtonBuilder()
            .setCustomId('next')
            .setLabel('>')
            .setStyle(ButtonStyle.Primary)
            .setDisabled(current === pages.length - 1)
        );

    const reply = await message.channel.send({ embeds: [withFooter(current)], components: [buttons()] });
    const collector = reply.createMessageComponentCollector({ componentType: ComponentType.Button, time: timeout });

    collector.on('collect', async (interaction) => {
        if (interaction.user.id !== message.author.id) {
            await interaction.reply({ content: 'This is not your component.', ephemeral: true }).catch(noop);

            return;
        }

        current += interaction.customId === 'next' ? 1 : -1;
        current = Math.min(Math.max(current, 0), pages.length - 1);

        await interaction.update({ embeds: [withFooter(current)], components: [buttons()] }).catch(noop);
    });

    collector.on('end', () => {
        reply.edit({ components: [] }).catch(noop);
    });
}

export function linePages(title: string, lines: string[], color: number, perPage = 10): EmbedBuilder[] {
    const pages: string[][] = [];

    let current: string[] = [];
    let size = 0;

    for (const line of lines) {
        if (current.length > 0 && (current.length >= perPage || size + line.length > 3500)) {
            pages.push(current);

            current = [];
            size = 0;
        }

        current.push(line);

        size += line.length + 1;
    }

    if (current.length > 0) pages.push(current);

    return pages.map((page) => new EmbedBuilder().setColor(color).setTitle(title).setDescription(page.join('\n')));
}

function toText(prompt: EmbedBuilder | string): string {
    if (typeof prompt === 'string') return prompt;

    const { title, description } = prompt.data;

    return [title ? `**${title}**` : '', description ?? ''].filter(Boolean).join('\n');
}

export async function confirmPrompt(message: Message<true>, question: EmbedBuilder | string, timeout = 30_000): Promise<boolean> {
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setCustomId('confirm').setLabel('Confirm').setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId('cancel').setLabel('Cancel').setStyle(ButtonStyle.Secondary)
    );

    const prompt = await message.channel.send({ content: toText(question), components: [row], allowedMentions: { parse: [] } });

    try {
        const click = await prompt.awaitMessageComponent({
            componentType: ComponentType.Button,
            time: timeout,
            filter: (interaction) => {
                if (interaction.user.id === message.author.id) return true;

                interaction.reply({ content: 'This is not your prompt.', ephemeral: true }).catch(noop);

                return false;
            }
        });

        await click.deferUpdate();
        await prompt.delete().catch(noop);

        return click.customId === 'confirm';
    } catch {
        await prompt.delete().catch(noop);

        return false;
    }
}