import 'dotenv/config';

const problems: string[] = [];

function optional(name: string): string | undefined {
    const value = process.env[name]?.trim();

    return value ? value : undefined;
}

function required(name: string): string {
    const value = optional(name);

    if (!value) {
        problems.push(`${name} is missing`);

        return '';
    }

    return value;
}

const SNOWFLAKE = /^\d{17,20}$/;

function idList(name: string, { required: isRequired = false } = {}): string[] {
    const values = (process.env[name] ?? '').split(',').map((value) => value.trim()).filter(Boolean);

    if (isRequired && values.length === 0) problems.push(`${name} is missing`);

    for (const value of values) {
        if (!SNOWFLAKE.test(value)) problems.push(`${name} contains "${value}", which is not a valid Discord ID`);
    }

    return values;
}

function singleId(name: string, isRequired: boolean): string | undefined {
    const value = isRequired ? required(name) : optional(name);

    if (value && !SNOWFLAKE.test(value)) problems.push(`${name} ("${value}") is not a valid Discord ID`);

    return value || undefined;
}

function integer(name: string, fallback: number): number {
    const raw = optional(name);

    if (raw === undefined) return fallback;

    const parsed = Number.parseInt(raw, 10);

    if (Number.isNaN(parsed) || parsed < 0) {
        problems.push(`${name} must be a non-negative whole number`);

        return fallback;
    }

    return parsed;
}

export const env = {
    token: required('TOKEN'),
    prefix: optional('PREFIX') ?? '>',
    ownerId: idList('OWNER_ID', { required: true }),
    staffRoleIds: idList('STAFF_ROLE_IDS'),
    seniorStaffRoleIds: idList('SENIOR_STAFF_ROLE_IDS'),
    trialStaffRoleId: idList('TRIAL_STAFF_ROLE_ID'),
    modLogChannelId: singleId('MOD_LOG_CHANNEL_ID', true) as string,
    errorLogChannelId: singleId('ERROR_LOG_CHANNEL_ID', false),
    messageLogChannelId: singleId('MESSAGE_LOG_CHANNEL_ID', false),
    databaseUrl: required('DATABASE_URL'),
    sqliteUrl: optional('SQLITE_URL') ?? 'data/fudb.sqlite',
    logLevel: (optional('LOG_LEVEL') ?? 'info').toLowerCase(),
    logDir: optional('LOG_DIR') ?? 'logs',
    retentionDays: integer('INFRACTION_RETENTION_DAYS', 90)
} as const;

if (problems.length > 0) {
    console.error('Client cannot start because of problems in the .env file:');

    for (const problem of problems) console.error(` - ${problem}`);

    console.error('\nOpen the .env file, fix the lines above and start the client again.');

    process.exit(1);
}