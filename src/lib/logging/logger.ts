import { LogLevel, Logger } from '@sapphire/framework';
import { appendFile, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { inspect } from 'node:util';
import { env } from '../env.js';

const LEVELS: Record<string, LogLevel> = {
    trace: LogLevel.Trace,
    debug: LogLevel.Debug,
    info: LogLevel.Info,
    warn: LogLevel.Warn,
    error: LogLevel.Error,
    fatal: LogLevel.Fatal
};

const LABELS: Partial<Record<LogLevel, { name: string; color: string }>> = {
    [LogLevel.Trace]: { name: 'TRACE', color: '\u001b[90m' },
    [LogLevel.Debug]: { name: 'DEBUG', color: '\u001b[36m' },
    [LogLevel.Info]: { name: 'INFO', color: '\u001b[32m' },
    [LogLevel.Warn]: { name: 'WARN', color: '\u001b[33m' },
    [LogLevel.Error]: { name: 'ERROR', color: '\u001b[31m' },
    [LogLevel.Fatal]: { name: 'FATAL', color: '\u001b[35m' },
};

const RESET = '\u001b[0m';

function stringify(value: unknown): string {
    if (typeof value === 'string') return value;

    if (value instanceof Error) return value.stack ?? `${value.name}: ${value.message}`;

    return inspect(value, { depth: 4, breakLength: 120 });
}

class FileLogger extends Logger {
    private readonly directory: string;

    public constructor(level: LogLevel, directory: string) {
        super(level);

        this.directory = directory;

        try {
            mkdirSync(directory, { recursive: true });
        } catch {

        }
    }

    public override write(level: LogLevel, ...values: readonly unknown[]): void {
        if (level < this.level) return;

        const label = LABELS[level];

        if (!label) return;

        const timestamp = new Date().toISOString();
        const text = values.map(stringify).join(' ');
        const line = `${timestamp} ${label.name.padEnd(5)} ${text}`;

        const print = level >= LogLevel.Error ? console.error : level === LogLevel.Warn ? console.warn : console.log;

        print(`${label.color}${line}${RESET}`);

        appendFile(join(this.directory, `fu-${timestamp.slice(0, 10)}.log`), `${line}\n`, () => undefined);
    }
}

export const logger = new FileLogger(LEVELS[env.logLevel] ?? LogLevel.Info, env.logDir);