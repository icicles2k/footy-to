import { LogLevel, SapphireClient } from '@sapphire/framework';
import { GatewayIntentBits, Partials } from 'discord.js';
import { cooldowns } from './lib/database/cooldowns.js';
import { prisma } from './lib/database/prisma.js';
import { env } from './lib/env.js';
import { reportError } from './lib/errors/reporter.js';
import { logger } from './lib/logging/logger.js';

const client = new SapphireClient({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Channel, Partials.Message],
  defaultPrefix: env.prefix,
  caseInsensitiveCommands: true,
  caseInsensitivePrefixes: true,
  loadMessageCommandListeners: true,
  loadDefaultErrorListeners: false,
  allowedMentions: { parse: ['users'], repliedUser: false },
  logger: { instance: logger, level: LogLevel.Info }
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;

  shuttingDown = true;

  logger.info(`Received ${signal}, shutting down..`);

  try {
    await client.destroy();
    await prisma.$disconnect();
    cooldowns.close();
  } finally {
    process.exit(0);
  }
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  void reportError(reason, { source: 'unhandledRejection' });
});

process.on('uncaughtException', (error) => {
  logger.fatal('Uncaught exception, shutting down:', error);

  process.exit(1);
});

client.on('error', (error) => void reportError(error, { source: 'discord.js client' }));

async function main(): Promise<void> {
  await prisma.$connect();

  logger.info('Connection to the database was successful.');

  await client.login(env.token);
}

main().catch((error) => {
  logger.fatal('Client could not start:', error);
  
  process.exit(1);
});