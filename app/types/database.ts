export type Media = "cd" | "cassette" | "vinyl" | "other";
export type OrderStatus = "idle" | "claimed" | "fulfilled" | "cancelled";
export type RequestStatus = "idle" | "claimed" | "accepted" | "rejected";

export type Order = {
    id: number,
    user: number,
    item: number,
    quantity: number,
    status: OrderStatus,
    message: string,
    adminMessage?: string,
    timestamp: Date
    tracking?: string,
    address: Address
}

/* what shop/orders/[id].get.ts returns. the orders permission adds internalMessage, pii adds the user's private fields (email, names, ...) and the address */
export type ServerOrder = {
    id: number,
    user: ServerUser,
    item: Item,
    quantity: number,
    status: OrderStatus,
    message: string,
    internalMessage?: string | null,
    timestamp: Date
    tracking?: string | null,
    shippingAddress: Address
}

export type Item = {
    id: number,
    album: string,
    artist: string,
    genre: string,
    image: string,
    description: string,
    media: Media,
    urls?: string[],
    added: Date,
    price: number,
    maxQuantity: number,
    staffPickAt: Date,
    region: string[]
}

/* basically this is just the item that you get from shop/item/[id].get.ts. it includes extra data from last.fm & musicbrainz */
export type ServerItem = {
    id: number,
    album: string,
    artist: string,
    genre: string,
    image: string,
    description: string,
    media: Media,
    urls?: string[],
    added: Date,
    price: number,
    maxQuantity: number,
    staffPickAt: Date,

    tracks: number,
    length: number,
    releaseDate: string,
    tags: string[],
}

/* what you get from GET /api/users */
export type PrivateUser = {
    hcaId: string,
    email: string,
    slackId: string,
    firstName: string,
    lastName: string,
    username: string,
    created: Date,

    yswsEligible: boolean,
    verificationStatus: string,

    banner: string,
    bio: string,
    onboardedAt: Date | undefined,

    // sensitive info !!!! :scream:
    birthday?: Date,
    legalFirstName?: string,
    legalLastName?: string,
    phoneNumber?: string,
    addresses?: {
        id: string,
        firstName: string,
        lastName: string,
        line1: string,
        line2?: string,
        city: string,
        state: string,
        postalCode: string,
        country: string,
        phoneNumber: string,
        primary: boolean
    }[]
}

export type User = {
    hcaId: string,
    slackId: string,
    email: string,
    name: string,
    created: Date,
    yswsEligible: boolean,
    verificationStatus: string
}

export type Address = {
    id: string,
    firstName: string,
    lastName: string,
    line1: string,
    line2: string,
    city: string,
    state: string,
    postalCode: string,
    country: string,
    phoneNumber: string,
    primary: boolean
}

export type Request = {
    id: number,
    user: string,
    timestamp: Date,
    album: string,
    artist: string,
    media: Media,
    status: RequestStatus,
    message?: string,
    username: string | null,
    email: string | null
}

/* mirrors the project_badge enum in db/schema.ts */
export type ProjectBadge = "platinum" | "harmonic"

/* what GET /api/projects/:id returns. GET /api/projects and GET /api/user/:id/projects return a list of these.
   hackatimeSeconds is -1 if it couldn't be fetched */
export type ServerProject = {
    id: number,
    author: {
        hcaId: string,
        slackId: string,
        username: string
    },

    title: string,
    description: string,
    type: "software" | "hardware",
    devlogs: Devlog[],
    ships: Ship[],

    hackatimeSeconds: number,
    banner: string | null,
    icon: string | null,
    repository: string | null,
    demo: string | null,

    timestamp: Date,
    badges: ProjectBadge[] | null,

    // owner
    hackatimeProjects?: string[],
}

export type Devlog = {
    id: number,
    project: number,
    linkedShip: number | null,
    author: string,

    title: string,
    description: string,
    attachments: string[],

    timestamp: Date,
}

/* fields marked "owner" only show up for the ship's owner (or admins) */
export type Ship = {
    id: number,
    user: string,
    project: number,
    description: string,
    attachments: string[],
    hackatimeSeconds: number,
    status: ShipStatus,
    changesRequested: boolean,
    timestamp: Date,

    // owner
    hackatimeProjects?: string[],
    statusMessage?: string | null,
    reviewerNote?: string | null,
    ai?: boolean,
    aiDeclaration?: string | null,
    update?: boolean,
    updateDeclaration?: string | null,
    reviewedAt?: Date | null,

    // admin
    overrideSeconds?: number | null,
    overrideReason?: string | null,
    internalMessage?: string | null,
    withdrawnAt?: Date | null,
    review?: {
        audit_note?: string,
        justification?: { technical_features?: string, lapse_links?: string, deflation_reason?: string },
        reviewer?: { email?: string, slack_id: string | null }, // email needs pii
    } | null,
    airtableRecordId?: string | null,
    airtableSyncedAt?: Date | null,
    airtableError?: string | null,
}

export type VerificationStatus = "needs_submission" | "pending" | "verified" | "ineligible";
export type ShipStatus = "idle" | "claimed" | "accepted" | "rejected";

/* what GET /api/user/:id returns. fields marked "owner" only show up on your own profile (or for admins) */
export type ServerUser = {
    hcaId: string,
    slackId: string,
    username: string,
    created: Date,

    banner: string | null,
    bio: string | null,

    // owner
    onboardedAt?: Date | null,
    email?: string,
    firstName?: string,
    lastName?: string,
    yswsEligible?: boolean,
    verificationStatus?: VerificationStatus,
    birthday?: string | null,
    legalFirstName?: string | null,
    legalLastName?: string | null,
    phoneNumber?: string | null,

    // admin
    hackatimeToken?: string | null,
    system?: boolean,
}

export type FeedProject = {
    id: number,
    title: string,
    icon: string | null,
}

export type FeedAuthor = {
    hcaId: string,
    username: string,
}

/* a ship/devlog with its project + author filled in. this is what the ship/devlog cards take */
export type FeedShip = Omit<Ship, "project"> & { type: "ship", project: FeedProject, author: FeedAuthor }
export type FeedDevlog = Omit<Devlog, "project" | "author"> & { type: "devlog", project: FeedProject, author: FeedAuthor }
export type FeedItem = FeedShip | FeedDevlog

/* what GET /api/user/:id/feed returns, newest first. narrow on `type` */
export type ServerFeed = FeedItem[]

/* what GET /api/projects/feed returns, newest first. narrow items on `type`.
   pass nextCursor back as ?before= for the next page; null means there's nothing older */
export type ServerProjectFeed = {
    items: FeedItem[],
    nextCursor: Date | null,
}

/* admin lists: GET /api/projects?user=all, GET /api/ships, GET /api/devlogs */
export type AdminProjectRow = {
    id: number,
    author: { hcaId: string, slackId: string, username: string },
    title: string,
    description: string,
    type: "software" | "hardware",
    hackatimeProjects: string[],
    icon: string | null,
    banner: string | null,
    repository: string | null,
    demo: string | null,
    deletedAt: Date | null,
    timestamp: Date,
    badges: ProjectBadge[] | null,
}

export type AdminShipRow = {
    id: number,
    status: ShipStatus,
    changesRequested: boolean,
    hackatimeSeconds: number,
    overrideSeconds: number | null,
    update: boolean,
    withdrawnAt: Date | null,
    timestamp: Date,
    project: { id: number, title: string },
    user: { hcaId: string, username: string },
}

export type AdminDevlogRow = {
    id: number,
    title: string,
    linkedShip: number | null,
    timestamp: Date,
    project: { id: number, title: string },
    user: { hcaId: string, username: string },
}

/* what GET /api/projects/:id/ships/:shipId returns */
export type ServerShip = Omit<Ship, "project"> & {
    project: { id: number, title: string, author: string, deletedAt: Date | null },
    user: { hcaId: string, username: string, slackId: string },
    devlogs: { id: number, title: string, timestamp: Date }[],
}

/* what GET /api/projects/:id/devlogs/:devlogId returns */
export type ServerDevlog = Omit<Devlog, "project"> & {
    project: FeedProject,
    user: { hcaId: string, slackId: string, username: string },
}

/* what GET /api/projects/:id/devlogs/:devlogId/comments returns, newest first */
export type DevlogComment = {
    id: number,
    content: string,
    timestamp: Date,
    user: { hcaId: string, slackId: string, username: string },
}
