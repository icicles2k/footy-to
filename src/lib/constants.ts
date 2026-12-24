import { ActivityType, type ActivitiesOptions } from 'discord.js';

export const Colors = {
    Orange: 0xc58954,
    Black: 0x3b3b41,
    Info: 0xa4bf8d,
    Success: 0x10b77f,
    Error: 0x5393c8,
    Warning: 0xfcd44f,
    Danger: 0xeb4034
} as const;

export const max_timeout_ms = 28 * 24 * 60 * 60 * 1000;
export const max_reason_length = 500;
export const presence_interval_ms = 30_000;

const customStatus = (state: string): ActivitiesOptions => ({ name: 'Custom Status', type: ActivityType.Custom, state });

export const presence_activities: ActivitiesOptions[] = [
    customStatus('Playing Minecraft'),
    customStatus('Playing Roblox'),
    customStatus('Playing FM26'),
    customStatus('Watching over the server'),
    customStatus('Watching YouTube'),
    customStatus('Watching Netflix'),
    customStatus('Watching The Middle'),
    customStatus('Listening to commands'),
    customStatus('Listening to Spotify'),
    customStatus('Listening to Playboi Carti'),
    customStatus('Listening to ewosi\'s new music')
];