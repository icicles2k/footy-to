import type { AutomodWord, PendingWord, Category } from '../../generated/prisma/client.js';
import { prisma } from '../database/prisma.js';
import { logger } from '../logging/logger.js';
import { randomCode } from '../utils.js';

const severeWords: string[] = ['negro'];

const filteredWords: string[] = [
  'cracker',
  'cunt',
  'hoe',
  'whore',
  'crackhead',
  'meth',
  'weed',
  'heroin',
  'cum',
  'edging',
  'goon',
  'gooning',
  'thot',
  'bussy',
  'pussy',
  'fap',
  'lewd',
  'sloot',
  'slut',
  'horny',
  'dick',
  'cock',
  'prick',
  'penis',
  'vagina',
  'faggot'
];

const SWAPS: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's'
};

function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[̀-ͯ​-‏⁠﻿]/g, '')
    .replace(/[013457@$]/g, (char) => SWAPS[char] ?? char);
}

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface WordPattern {
  word: string;
  regex: RegExp;
}

function createWordMatcher(words: string[]): WordPattern[] {
  return words.map((word) => ({
    word,
    regex: new RegExp(`(?<![a-z])${escapeRegex(word)}(?:s|es|z|ing|ed|er|ers)?(?![a-z])`)
  }));
}

export function normalizeWord(input: string): string {
  return normalize(input).replace(/\s+/g, ' ').trim();
}

export function validateWord(word: string): string | null {
  if (word.length < 2 || word.length > 40) return 'A word must be between 2 and 40 characters long.';
  if (!/^[a-z0-9 ]+$/.test(word)) return 'Words may only contain letters, numbers and spaces.';
  return null;
}

class WordFilter {
  private severe: WordPattern[] = [];
  private filtered: WordPattern[] = [];

  public async load(): Promise<void> {
    if ((await prisma.automodWord.count()) === 0) {
      await prisma.automodWord.createMany({
        data: [
          ...severeWords.map((word) => ({ word: normalizeWord(word), category: 'SEVERE' as const, added_by: 'default' })),
          ...filteredWords.map((word) => ({ word: normalizeWord(word), category: 'FILTERED' as const, added_by: 'default' }))
        ],
        skipDuplicates: true
      });
      logger.info('Stored the default automod word lists in the database.');
    }
    await this.reload();
  }

  public async reload(): Promise<void> {
    const words = await prisma.automodWord.findMany();
    this.severe = createWordMatcher(words.filter((entry) => entry.category === 'SEVERE').map((entry) => entry.word));
    this.filtered = createWordMatcher(words.filter((entry) => entry.category === 'FILTERED').map((entry) => entry.word));
  }

  public match(text: string): Category | null {
    const normalized = normalize(text).replace(/\s+/g, ' ');
    if (this.severe.some(({ regex }) => regex.test(normalized))) return 'SEVERE';
    if (this.filtered.some(({ regex }) => regex.test(normalized))) return 'FILTERED';
    return null;
  }

  public list(): Promise<AutomodWord[]> {
    return prisma.automodWord.findMany({ orderBy: { word: 'asc' } });
  }

  public async has(word: string): Promise<boolean> {
    return (await prisma.automodWord.count({ where: { word } })) > 0;
  }

  public async add(
    word: string,
    category: Category,
    added_by: string
  ): Promise<{ status: 'added' } | { status: 'exists'; severity: Category }> {
    const existing = await prisma.automodWord.findUnique({ where: { word } });
    if (existing) return { status: 'exists', severity: existing.category };

    await prisma.automodWord.create({ data: { word, category, added_by } });
    await this.reload();
    return { status: 'added' };
  }

  public async remove(word: string): Promise<boolean> {
    const result = await prisma.automodWord.deleteMany({ where: { word } });
    if (result.count > 0) await this.reload();
    return result.count > 0;
  }
}

export const wordFilter = new WordFilter();

export async function suggestWord(input: {
  guild_id: string;
  word: string;
  severity: Category;
  user_id: string;
}): Promise<{ status: 'queued'; entry: PendingWord } | { status: 'duplicate' }> {
  const existing = await prisma.pendingWord.findFirst({ where: { guild_id: input.guild_id, word: input.word } });
  if (existing) return { status: 'duplicate' };

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const entry = await prisma.pendingWord.create({ data: { id: randomCode(8), ...input } });
      return { status: 'queued', entry };
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002' || attempt === 4) throw error;
    }
  }
  throw new Error('Could not generate a unique word ID.');
}

export function pendingWords(guild_id: string): Promise<PendingWord[]> {
  return prisma.pendingWord.findMany({ where: { guild_id }, orderBy: { created_at: 'asc' } });
}

export function findPendingWord(guildId: string, id: string): Promise<PendingWord | null> {
  return prisma.pendingWord.findFirst({ where: { guildId, id: id.trim().toUpperCase() } });
}

export async function approveWord(entry: PendingWord, approvedBy: string): Promise<'added' | 'exists'> {
  const result = await wordFilter.add(entry.word, entry.category, approvedBy);
  await prisma.pendingWord.deleteMany({ where: { id: entry.id } });
  return result.status === 'added' ? 'added' : 'exists';
}

export async function denyWord(entry: PendingWord): Promise<void> {
  await prisma.pendingWord.deleteMany({ where: { id: entry.id } });
}

export async function approveAllWords(guild_id: string, approvedBy: string): Promise<number> {
  const entries = await pendingWords(guild_id);
  if (entries.length === 0) return 0;

  const [created] = await prisma.$transaction([
    prisma.automodWord.createMany({
      data: entries.map(({ word, category }) => ({ word, category, added_by: approvedBy })),
      skipDuplicates: true
    }),
    prisma.pendingWord.deleteMany({ where: { guild_id } })
  ]);

  await wordFilter.reload();
  return created.count;
}

export async function denyAllWords(guild_id: string): Promise<number> {
  return (await prisma.pendingWord.deleteMany({ where: { guild_id } })).count;
}