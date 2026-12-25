import { pgTable, numeric, integer, varchar, text, boolean, jsonb, timestamp, index, unique, primaryKey, pgEnum, foreignKey, type AnyPgColumn } from "drizzle-orm/pg-core"
import { ITEM_MEDIA, ITEM_REGIONS } from "../shared/utils/shop"

export const verificationStatus = pgEnum("verification_status", [
	"needs_submission",
	"pending",
	"verified",
	"ineligible"
])

export const projectBadge = pgEnum("project_badge", [
	"platinum",
	"harmonic"
])

export const permissions = pgEnum("permissions", [
	"rsvps",

	"projects",
	"ships",
	"devlogs",

	"items",
	"requests",
	"orders",
	
	"notifications",
	"announcements",
	
	"pii",
]);

export const users = pgTable("users", {
	hcaId: varchar("hca_id", { length: 16 }).primaryKey(),
	email: varchar({ length: 255 }).notNull(),
	slackId: varchar("slack_id", { length: 16 }).notNull(),
	firstName: text("first_name").notNull(),
	lastName: text("last_name").notNull(),
	username: text().notNull(),
	created: timestamp({ withTimezone: true, mode: 'date' }).defaultNow().notNull(),

	yswsEligible: boolean("ysws_eligible").notNull().default(false),
	verificationStatus: verificationStatus("verification_status").notNull().default("needs_submission"),

	banner: text(),
	bio: text(),
	onboardedAt: timestamp("onboarded_at", { mode: 'date', withTimezone: true }),

	// sensitive info !!!! :scream:
	birthday: timestamp({ mode: 'string' }),
	legalFirstName: text("legal_first_name"),
	legalLastName: text("legal_last_name"),
	phoneNumber: text("phone_number"),
	hackatimeId: integer("hackatime_id"),

	// really sensitive info that should only stay on the server
	hackatimeToken: text("hackatime_token"),
	system: boolean().notNull().default(false),
	permissions: permissions().array().notNull().default([]),
},
	(table) => [
		unique("users_slack_id_unique").on(table.slackId),
		unique("users_username_unique").on(table.username)
	]);

export const projectType = pgEnum("project_type", [
	"software",
	"hardware"
])

export const shipStatus = pgEnum("ship_status", [
	"idle",
	"claimed",
	"accepted",
	"rejected"
])

export const projects = pgTable("projects", {
	id: integer().primaryKey().generatedByDefaultAsIdentity(),
	author: varchar({ length: 16 }).notNull().references(() => users.hcaId),
	title: text().notNull(),
	description: text().notNull(),
	type: projectType().notNull().default("software"),
	badges: projectBadge().array().default([]),

	hackatimeProjects: text("hackatime_projects").array().notNull().default([]),

	icon: text(), // we got an icon now
	banner: text(),
	repository: text(),
	demo: text(),

	deletedAt: timestamp("deleted_at", { mode: 'date', withTimezone: true }),
	timestamp: timestamp("created_at", { mode: 'date', withTimezone: true }).defaultNow().notNull(),
}, (table) => [
	index("fk_projects_users1_idx").on(table.author)
]);

export const ships = pgTable("ships", {
	id: integer().primaryKey().generatedByDefaultAsIdentity(),
	user: varchar({ length: 16 }).notNull().references(() => users.hcaId),
	project: integer().notNull().references(() => projects.id),

	description: text().notNull(),
	attachments: text().array().notNull().default([]),

	hackatimeProjects: text("hackatime_projects").array().notNull(),
	hackatimeSeconds: integer("hackatime_seconds").notNull().default(0), // fetched when shipping

	status: shipStatus().notNull().default("idle"),
	statusMessage: text("status_message"), // from reviewer to user
	changesRequested: boolean("changes_requested").notNull().default(false), // rejected via ari's review.changes, lowers the next ship's minimum
	reviewerNote: text("reviewer_note"), // from user to reviewers

	overrideSeconds: integer("override_seconds"),
	overrideReason: text("override_reason"),

	internalMessage: text("internal_message"),

	ai: boolean().notNull().default(false),
	aiDeclaration: text("ai_declaration"),

	update: boolean().notNull().default(false),
	updateDeclaration: text("update_declaration"),

	review: jsonb().$type<{
		approved_seconds?: number,
		note_to_maker?: string,
		audit_note?: string,
		justification?: {
			hackatime_projects?: string,
			hackatime_user_id?: string,
			lapse_links?: string,
			technical_features?: string,
			deflation_reason?: string,
		},
		reviewer?: { email: string, slack_id: string | null },
		[key: string]: unknown,
	}>(),
	reviewedAt: timestamp("reviewed_at", { mode: 'date', withTimezone: true }),

	airtableRecordId: varchar("airtable_record_id", { length: 17 }),
	airtableSyncedAt: timestamp("airtable_synced_at", { mode: 'date', withTimezone: true }),
	airtableError: text("airtable_error"),

	withdrawnAt: timestamp("withdrawn_at", { mode: 'date', withTimezone: true }),
	timestamp: timestamp({ mode: 'date', withTimezone: true }).defaultNow().notNull()
}, (table) => [
	index("fk_ships_users1_idx").on(table.user),
	index("fk_ships_projects1_idx").on(table.project),
	unique("ships_id_project_unique").on(table.id, table.project),
]);

export const devlogs = pgTable("devlogs", {
	id: integer().primaryKey().generatedByDefaultAsIdentity(),

	project: integer().notNull().references(() => projects.id),
	linkedShip: integer("linked_ship").references(() => ships.id),
	author: varchar({ length: 16 }).notNull().references(() => users.hcaId),

	title: text().notNull(),
	description: text().notNull(),
	attachments: text().array().notNull().default([]),

	timestamp: timestamp({ mode: 'date', withTimezone: true }).notNull().defaultNow()
}, (table) => [
	index("fk_devlogs_projects1_idx").on(table.project),
	index("fk_devlogs_ships1_idx").on(table.linkedShip),
	index("fk_devlogs_users1_idx").on(table.author),
	foreignKey({
		columns: [table.linkedShip, table.project],
		foreignColumns: [ships.id, ships.project],
		name: "devlogs_linked_ship_project_fk"
	}),
])

export const devlogComments = pgTable("devlog_comments", {
	id: integer().primaryKey().generatedByDefaultAsIdentity(),

	devlog: integer().notNull().references(() => devlogs.id),
	author: varchar({ length: 16 }).notNull().references(() => users.hcaId),

	content: text().notNull(),
	timestamp: timestamp({ mode: 'date', withTimezone: true }).notNull().defaultNow(),
}, (table) => [
	index("fk_devlog_comments_users1_idx").on(table.author),
	index("fk_devlog_comments_devlogs1_idx").on(table.devlog),
])

export const addresses = pgTable("addresses", {
	id: varchar({ length: 11 }).notNull().primaryKey(),
	user: varchar({ length: 16 }).notNull().references(() => users.hcaId),
	firstName: text("first_name").notNull(),
	lastName: text("last_name").notNull(),
	line1: text("line_1").notNull(),
	line2: text("line2").default(""),
	city: text().notNull(),
	state: text().notNull(),
	postalCode: text("postal_code").notNull(),
	country: varchar({ length: 2 }).notNull(),
	phoneNumber: text("phone_number").notNull(),
	primary: boolean().notNull().default(false),
},
	(table) => [
		index("fk_addresses_users1_idx").on(table.user),
	]);

export const rsvps = pgTable("rsvps", {
	hcaId: varchar("hca_id", { length: 16 }).primaryKey(),
	email: varchar({ length: 255 }).notNull(),
	slackId: varchar("slack_id", { length: 16 }).notNull(),
	name: varchar({ length: 255 }).notNull(),
	timestamp: timestamp({ withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	yswsEligible: boolean("ysws_eligible").notNull().default(false),
	verificationStatus: varchar("verification_status", { length: 16 }).notNull().default("needs_submission"),
});

export const announcements = pgTable("announcements", {
	id: integer().primaryKey().generatedByDefaultAsIdentity(),
	author: varchar({ length: 16 }).references(() => users.hcaId),
	title: varchar({ length: 255 }).notNull(),
	description: text().notNull(),
	timestamp: timestamp({ withTimezone: true, mode: 'date' }).defaultNow().notNull(),
},
	(table) => [
		index("fk_announcements_users1_idx").on(table.author),
	]);

export const announcementReads = pgTable("announcement_reads", {
	user: varchar({ length: 16 }).notNull().references(() => users.hcaId),
	announcement: integer().notNull().references(() => announcements.id),
	seenAt: timestamp("seen_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
},
	(table) => [
		primaryKey({ columns: [table.user, table.announcement] }),
		index("fk_announcement_reads_announcements1_idx").on(table.announcement),
	]);

export const balanceEvents = pgTable("balance_events", {
	id: integer().primaryKey().generatedByDefaultAsIdentity(),
	user: varchar({ length: 16 }).notNull().references(() => users.hcaId),
	value: integer().notNull(),
	description: varchar({ length: 255 }).notNull(),
	author: varchar({ length: 16 }).notNull().references(() => users.hcaId),
	timestamp: timestamp({ withTimezone: true, mode: 'date' }).defaultNow().notNull(),
},
	(table) => [
		index("fk_balance_events_users1_idx").on(table.user),
		index("fk_balance_events_users2_idx").on(table.author),
	]);

export const notifications = pgTable("notifications", {
	id: integer().primaryKey().generatedByDefaultAsIdentity(),
	user: varchar({ length: 16 }).notNull().references(() => users.hcaId),
	title: varchar({ length: 255 }).notNull(),
	description: text().notNull(),
	read: boolean().default(false).notNull(),
	timestamp: timestamp({ withTimezone: true, mode: 'date' }).defaultNow().notNull(),
},
	(table) => [
		index("fk_notifications_users1_idx").on(table.user),
	]);

/////////////////////////////////////////////////////////////////
//															   //
//                    SHOP STUFF                               //
//															   //
/////////////////////////////////////////////////////////////////

export const shopItemMedia = pgEnum("shop_item_media", ITEM_MEDIA)

export const shopOrderStatus = pgEnum("shop_order_status", [
	"idle",
	"claimed",
	"fulfilled",
	"cancelled"
])

export const shopRequestStatus = pgEnum("shop_request_status", [
	"accepted",
	"rejected",
	"claimed",
	"idle"
])

export const shopItems = pgTable("shop_items", {
	id: integer().primaryKey().generatedByDefaultAsIdentity(),

	album: varchar({ length: 255 }).notNull(),
	artist: varchar({ length: 255 }),
	genre: varchar({ length: 255 }),
	image: text().notNull(),
	description: text().notNull(),
	media: shopItemMedia().notNull(),

	maxQuantity: integer("max_quantity").default(1).notNull(),
	region: varchar({ length: 2 }).array().notNull().default([...ITEM_REGIONS]), // all regions by default
	urls: text().array().notNull(),
	price: integer().notNull(),

	added: timestamp({ withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	staffPickAt: timestamp("staff_pick_at", { withTimezone: true, mode: 'date' }),

	harmonic: boolean().notNull().default(false),
});

export const shopOrders = pgTable("shop_orders", {
	id: integer().primaryKey().generatedByDefaultAsIdentity(),
	user: varchar({ length: 16 }).notNull().references(() => users.hcaId),
	item: integer().notNull().references(() => shopItems.id),
	quantity: integer().notNull().default(1),
	status: shopOrderStatus().default('idle').notNull(),
	message: text(),

	internalMessage: text("internal_message"),
	tracking: text(),
	shippingAddress: varchar({ length: 11 }).notNull().references(() => addresses.id),
	timestamp: timestamp({ withTimezone: true, mode: 'date' }).defaultNow().notNull(),
},
	(table) => [
		index("fk_shop_orders_users1_idx").on(table.user),
		index("fk_shop_orders_shop_items1_idx").on(table.item),
		index("fk_shop_orders_addresses1_idx").on(table.shippingAddress),
	]);

export const shopRequests = pgTable("shop_requests", {
	id: integer().primaryKey().generatedByDefaultAsIdentity(),
	user: varchar({ length: 16 }).notNull().references(() => users.hcaId),
	timestamp: timestamp({ withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	album: varchar({ length: 255 }).notNull(),
	artist: varchar({ length: 255 }),

	media: shopItemMedia().notNull(),
	status: shopRequestStatus().default('idle').notNull(),
	message: text(),
},
	(table) => [
		index("fk_shop_requests_users_idx").on(table.user),
	]);
