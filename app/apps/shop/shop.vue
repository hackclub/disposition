<script setup lang="ts">
import type { Item } from '~/types/database';
import ItemCard from '~/components/cards/item.vue';

const manager = useWindowManager();
const config = useRuntimeConfig();
const launch = computed(() => Date.now() >= config.public.startDate * 1000)
const { read } = useConfiguration("shop");

const REGIONS = [
	{ label: "All regions", code: undefined },
	{ label: "Europe", code: "eu" },
	{ label: "North America", code: "na" },
	{ label: "South America", code: "sa" },
	{ label: "Asia", code: "as" },
	{ label: "Africa", code: "af" },
	{ label: "Oceania", code: "oc" },
] as const;

const savedRegion = read("region");
const selectedRegion = ref<string | undefined>(REGIONS.find(r => r.label === savedRegion)?.code);
const searchBar = ref<string>("");

const { data } = await useFetch<Record<string, Record<string, Item[]>>>("/api/shop/items/shelves", {
	key: "shop-shelves",
	query: { region: selectedRegion },
});

const { data: allItems, status: allItemsStatus, execute: loadAllItems } = useFetch<Item[]>("/api/shop/items", {
	key: "shop-items",
	immediate: false
})

const hasItems = computed(() =>
	Object.values(data.value ?? {}).some(section => Object.values(section).some(items => items.length > 0))
);

watch(searchBar, (value) => {
	if (value.trim() && ["idle", "error"].includes(allItemsStatus.value)) loadAllItems();
});

const searchItems = computed(() => searchShopItems(allItems.value ?? [], searchBar.value, selectedRegion.value));
</script>

<template>
	<AuthState v-slot="{ loggedIn, user }">
		<div class="content">
			<div class="header">
				<div class="striped-bg">
					<div class="app-logo">
						<img src="~/assets/logos/shop.png" alt="DispoShop Logo" class="logo" />
						<span>
							<h2>DispoShop</h2>
							<p>a physical-media based shop</p>
						</span>
					</div>

					<div class="app-buttons">
						<button v-if="loggedIn && launch" @click="manager.open('orders')">My orders</button>
						<button v-if="loggedIn && launch" @click="manager.open('requests')">My requests</button>
						<button @click="manager.open('items')">All items</button>
					</div>
				</div>

				<div class="spacer"></div>
			</div>

			<div class="main" v-if="data">
				<div class="bar">
					<input type="text" class="search" placeholder="Search..." v-model="searchBar" />

					<div class="filters">
						<label>Region
							<select v-model="selectedRegion">
								<option v-for="r in REGIONS" :key="r.label" :value="r.code">{{ r.label }}</option>
							</select>
						</label>
					</div>
				</div>

				<template v-if="searchBar.trim() == ''">
					<p v-if="!hasItems" class="empty">No shop items found.</p>
					<template v-else>
						<template v-for="(categories, section) in data" :key="section">
							<div class="browse-section">
								<h1>{{ section }}</h1>
								<div class="divider"></div>

								<template v-for="(items, name) in categories" :key="name">
									<section class="browse-category" v-if="items.length > 0">
										<h2 v-if="section == 'By Genre'"
											@click="manager.open('category', { category: name })" class="a">{{ name }}↗
										</h2>
										<h2 v-else>{{ name }}</h2>
										<div class="items">
											<ItemCard v-for="item in items" :key="item.id" :item="item"></ItemCard>
										</div>
									</section>
								</template>
							</div>
						</template>
					</template>
				</template>
				<div class="search-results" v-else>
					<h1>Search results</h1>
					<div class="divider"></div>
					<p v-if="allItemsStatus === 'error'">Error fetching shop data :(</p>
					<p v-else-if="!allItems">Loading...</p>
					<p v-else-if="searchItems.length === 0">No items found that match your query :( (you can request items
						tho)</p>
					<div class="items-grid">
						<ItemCard v-for="item in searchItems" :key="item.id" :item="item" />
					</div>
				</div>
			</div>
			<div class="flex-center" v-else>
				<p>Error fetching shop data :(</p>
			</div>
		</div>
	</AuthState>
</template>

<style scoped>
.search-results {
	text-align: center;
	display: flex;
	flex-direction: column;
	justify-content: center;
	align-items: center;
	width: 100%;
	gap: 5px;

	.items-grid {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		gap: 5px;
		width: 100%;
		align-items: start;
		justify-content: start;
	}

	h1 {
		margin: 0;
	}
}

.bar {
	display: flex;
	flex-direction: row;
	width: 100%;
	justify-content: space-between;

	padding-bottom: 10px;
	border-bottom: 1px solid var(--color-gray-medium);
}

.filters {
	display: flex;
	justify-content: end;
	user-select: none;
}

.empty {
	text-align: center;
	color: var(--color-text-hint);
}

.a:hover {
	cursor: pointer;
	text-decoration: underline;
}

.divider {
	width: 100%;
	height: 2px;
	background-color: var(--color-border-dark);
}

.browse-section {
	text-align: center;
	display: flex;
	flex-direction: column;
	justify-content: center;
	align-items: center;

	gap: 5px;

	h1 {
		margin: 0;
	}
}

.browse-category {
	width: 100%;
	display: flex;
	flex-direction: column;

	align-items: start;
	justify-content: center;

	gap: 10px;

	h2 {
		margin: 0;
	}

	/* each shelf scrolls on its own instead of stretching the whole shop sideways */
	.items {
		display: flex;
		flex-direction: row;
		gap: 5px;

		width: 100%;
		overflow-x: auto;
		padding-bottom: 5px;

		>* {
			flex-shrink: 0;
		}
	}
}

.main {
	padding: 10px;
	overflow-y: auto;
	overflow-x: hidden;

	display: flex;
	flex-direction: column;
	gap: 10px;
	width: 100%;
}

.content {
	width: 100%;
	height: 100%;
	display: flex;
	flex-direction: column;
}

/* i love css */
.striped-bg {
	width: 100%;
	height: 80px;
	display: flex;
	flex-direction: row;
	justify-content: space-around;
	align-items: center;
	padding-left: 7px;
	gap: 2px;
	background: repeating-linear-gradient(0deg,
			var(--color-gray-light) 0px,
			var(--color-gray-light) 6px,
			var(--color-gray-medium) 6px,
			var(--color-gray-medium) 7px);

	.app-buttons {
		display: flex;
		flex-direction: column;
		justify-content: start;
		justify-items: end;
		width: 30%;
		padding-right: 10px;
		gap: 5px;
	}

	.app-logo {
		display: flex;
		flex-direction: row;
		justify-content: start;
		width: 100%;

		span {
			display: flex;
			justify-content: center;
			align-items: start;
			flex-direction: column;

			h2 {
				margin: 0;
				font-weight: normal;
				filter: drop-shadow(1px 1px 5px var(--color-black));
			}

			p {
				margin: 0;
				filter: drop-shadow(1px 1px 5px var(--color-black));
			}
		}
	}
}

.logo {
	width: 60px;
	height: 60px;
	filter: drop-shadow(0 0 0.2rem var(--color-black));
}

.spacer {
	width: 100%;
	height: 12px;
	border: 1px solid var(--color-border-light);
	background-color: var(--color-panel-bg);
}

.header {
	display: flex;
	flex-direction: column;

	font-family: 'Joan', serif;
	user-select: none;
}
</style>