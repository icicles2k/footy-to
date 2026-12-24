import { UserError } from '@sapphire/framework';

const USER_ERROR_IDENTIFIER = 'fu_user';

export function userError(message: string): UserError {
    return new UserError({ identifier: USER_ERROR_IDENTIFIER, message });
}