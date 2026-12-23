// same list as the enum in db/schema.ts
export type Permission = (typeof import("~~/db/schema").permissions.enumValues)[number];

declare module '#auth-utils' {
    interface User {
        id: string,
        firstName: string,
        lastName: string,
        username: string,
        email: string,
        slackId: string,
        yswsEligible: boolean,
        verificationStatus: string,

        permissions?: Permission[] // filled in by server/plugins/sessionPermissions.ts
    }

    interface UserSession {
        // Add your own fields
    }

    interface SecureSessionData {
        hcRefreshToken: string
    }
}

export { }