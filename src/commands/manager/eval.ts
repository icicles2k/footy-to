import type { Args, Command } from '@sapphire/framework';
import type { Message } from 'discord.js';
import { inspect } from 'node:util';
import { env } from '../../lib/env.js';
import { prisma } from '../../lib/database/prisma.js';
import { userError } from '../../lib/errors/userError.js';
import { FUCommands } from '../../lib/structures/FUCore.js';

const AsyncFunction = Object.getPrototypeOf(async () => undefined).constructor as new (...args: string[]) => (...values: unknown[]) => Promise<unknown>;
const MAX_OUTPUT = 1800;

function redact(text: string): string {
  let clean = text;
  for (const secret of [env.token, env.databaseUrl]) {
    if (secret) clean = clean.split(secret).join('[redacted]');
  }
  return clean;
}

export class EvalCommand extends FUCommands {
  public constructor(context: Command.LoaderContext) {
    super(context, {
      name: 'eval',
      description: 'Evaluates JavaScript.',
      category: 'manager',
      ownerOnly: true,
      flags: ['async'],
      usage: 'eval [code]',
      examples: ['eval client.guilds.cache.size', 'eval await prisma.infraction.count()', 'eval --async const n = await prisma.faq.count(); return n * 2;']
    });
  }

  public override async messageRun(message: Message<true>, args: Args) {
    const statements = args.getFlags('async');
    const input = await args.restResult('string');
    if (input.isErr()) throw userError('You must provide some code to run.');

    const code = input.unwrap().replace(/^```(?:js|javascript|ts)?\n?/i, '').replace(/```$/, '').trim();
    if (!code) throw userError('You must provide some code to run.');

    const started = performance.now();

    let output: string;

    let failed = false;

    try {
      const body = statements ? code : `return (${code});`;
      const run = new AsyncFunction('message', 'client', 'guild', 'channel', 'author', 'prisma', 'container', body);
      const result = await run(message, message.client, message.guild, message.channel, message.author, prisma, this.container);
      output = typeof result === 'string' ? result : inspect(result, { depth: 1, maxArrayLength: 20 });
    } catch (error) {
      failed = true;
      output = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    }

    const took = `${(performance.now() - started).toFixed(1)}ms`;
    const clean = redact(output).replace(/```/g, '`\u200b``');
    const shown = clean.length > MAX_OUTPUT ? `${clean.slice(0, MAX_OUTPUT)}\n... (${clean.length - MAX_OUTPUT} more characters)` : clean;

    await message.channel.send({
      content: `${failed ? '**Error**' : '**Result**'} (${took})\n\`\`\`js\n${shown || 'undefined'}\n\`\`\``,
      allowedMentions: { parse: [] }
    });
  }
}