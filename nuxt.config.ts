// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
	modules: ['@nuxt/content', 'nuxt-auth-utils', '@nuxthub/core', "@nuxt/image"],
	compatibilityDate: '2025-07-15',
	devtools: { enabled: true },

	typescript: {
		strict: true,
		tsConfig: {
			compilerOptions: {
				noUncheckedIndexedAccess: true,
				noImplicitOverride: true,
				noFallthroughCasesInSwitch: true
			}
		}
	},

	hub: {
		blob: true
	},

	app: {
		head: {
			title: 'Disposition',
			htmlAttrs: {
				lang: 'en',
			},
			meta: [
				{ name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
				{ name: 'theme-color', content: '#111318' },
			],
			link: [
				{ rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
			],
		},
	},

	runtimeConfig: {
		hackclub: {
			clientId: process.env.NUXT_HACKCLUB_CLIENT_ID ?? process.env.HCA_CLIENT_ID,
			clientSecret: process.env.NUXT_HACKCLUB_CLIENT_SECRET ?? process.env.HCA_CLIENT_SECRET,
		},

		hackatime: {
			clientId: process.env.HACKATIME_CLIENT_ID,
			clientSecret: process.env.HACKATIME_CLIENT_SECRET,
		},

		lastfm: {
			apiKey: process.env.LASTFM_API_KEY
		},

		slack: {
			token: process.env.SLACK_TOKEN,
			appToken: process.env.SLACK_APP_TOKEN,
			announcementChannel: process.env.SLACK_ANNOUNCEMENT_CHANNEL, // channel id, e.g. C0123456789
			shopChannel: process.env.SLACK_SHOP_CHANNEL
		},

		ari: {
			inboundSecret: process.env.ARI_INBOUND_SECRET,
			outboundSecret: process.env.ARI_OUTBOUND_SECRET,
			programId: process.env.ARI_PROGRAM_ID
		},

		airtable: {
			token: process.env.AIRTABLE_TOKEN, // personal access token
			url: process.env.AIRTABLE_URL // table endpoint, e.g. https://api.airtable.com/v0/appXXXX/tblXXXX
		},

		runway: {
			url: process.env.RUNWAY_URL,
			key: process.env.RUNWAY_KEY
		},

		public: {
			baseUrl: process.env.BASE_URL,
			adminIds: JSON.parse(process.env.ADMIN_IDS ?? '[]'),
			startDate: Number(process.env.START_DATE ?? 0),

			defaultConfig: {
				onboarding: {}, // step doesn't exist => onboarding doesn't auto launch

				welcome: {
					openNext: true,
				},

				settings: {
					showBuddies: true,
					streamerMode: false,

					wallpaperSource: "/wallpaper/default.png",
					configVersion: "1.0.3"
				}
			},

		},

		database: {
			url: process.env.DATABASE_URL
		}
	}
})
