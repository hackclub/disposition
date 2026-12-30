
<script setup lang="ts">
import type { WindowInstance } from '~/types/window';
import type { Item, ServerOrder, Request } from "~/types/database";

const manager = useWindowManager();
const props = defineProps<{ instance: WindowInstance }>()
const can = { orders: hasPermissions(["orders"]), requests: hasPermissions(["requests"]), items: hasPermissions(["items"]) };
const pii = hasPermissions(["pii"]);
const admin = can.orders || can.requests || can.items;
if (!admin) manager.close(props.instance.id);

type Tab = "items" | "orders" | "requests";
const currentTab = ref<Tab>(can.orders ? "orders" : can.requests ? "requests" : "items");
const search = ref("");

const orderStatus = ref("");
const requestStatus = ref("");

const [{ data: items, status: itemsLoading }, { data: orders, status: ordersLoading }, { data: requests, status: requestsLoading }] = await Promise.all([
    useFetch<Item[]>("/api/shop/items/", { key: "admin-shop-items", default: () => [], immediate: can.items }),
    useFetch<ServerOrder[]>("/api/shop/orders", {
        key: "admin-shop-orders",
        query: computed(() => ({ user: "all", status: orderStatus.value || undefined })),
        default: () => [],
        immediate: can.orders
    }),
    useFetch<Request[]>("/api/shop/requests", {
        key: "admin-shop-requests",
        query: computed(() => ({ user: "all", status: requestStatus.value || undefined })),
        default: () => [],
        immediate: can.requests
    }),
]);

const loading = computed(() => ({ items: itemsLoading, orders: ordersLoading, requests: requestsLoading })[currentTab.value].value === "pending");

// one box searches whatever columns the current tab shows
const query = computed(() => search.value.trim().toLowerCase());
function matches(...fields: unknown[]) {
    return !query.value || fields.some(f => f != null && String(f).toLowerCase().includes(query.value));
}

const shownItems = computed(() => items.value.filter(i => matches(i.id, i.album, i.artist, i.genre, i.media)));
const shownOrders = computed(() => orders.value.filter(o =>
    matches(o.id, o.item.album, o.item.artist, o.user.username, o.user.email, o.status, o.tracking)));
const shownRequests = computed(() => requests.value.filter(r =>
    matches(r.id, r.album, r.artist, r.media, r.username, r.user, r.email, r.status)));

function itemName(item: { album: string, artist?: string | null, media: string }) {
    return item.media == "other" || !item.artist ? item.album : `${item.album} - ${item.artist}`;
}

function refresh() {
    refreshNuxtData((["items", "orders", "requests"] as const).filter(tab => can[tab]).map(tab => `admin-shop-${tab}`));
}

function deleteItem(id: number) {
    manager.dialogBox("Delete item?", `Do you want to delete item ${id}? This cannot be undone.`, async (result: boolean) => {
        if(!result) return;
        await $fetch(`/api/shop/items/${id}`, { method: "DELETE" });
        await refreshNuxtData(["admin-shop-items", "shop-shelves", "shop-items", `item-${id}`]);
        await manager.messageBox("Item deleted successfully!", `Item ${id} deleted successfully!`, { info: true })
    }, { question: true });
}
</script>

<template>
    <div class="content">
        <div class="header">
            <div class="striped-bg">
                <img src="~/assets/logos/shop.png" alt="DispoAdminShopThing Logo" class="logo" />
                <span>
                    <h2>DispoAdminShopThing</h2>
                    <p>super secret admin app for super secret people 🙏</p>
                </span>
            </div>

            <div class="tabs">
                <button v-if="can.orders" :class="{ active: currentTab === 'orders' }" @click="currentTab = 'orders'">Orders ({{ orders.length }})</button>
                <button v-if="can.requests" :class="{ active: currentTab === 'requests' }" @click="currentTab = 'requests'">Requests ({{ requests.length }})</button>
                <button v-if="can.items" :class="{ active: currentTab === 'items' }" @click="currentTab = 'items'">Items ({{ items.length }})</button>
            </div>
            <div class="spacer"></div>
        </div>

        <template v-if="admin">
            <div class="toolbar">
                <input type="text" class="search" v-model="search"
                    :placeholder="currentTab === 'items' ? 'Search album, artist, genre...' : `Search id, item, user${pii ? ', email' : ''}...`"
                    @keydown.esc="search = ''" />

                <template v-if="currentTab === 'orders'">
                    <label for="order-status">Status</label>
                    <select id="order-status" v-model="orderStatus">
                        <option value="">All</option>
                        <option value="idle">Idle</option>
                        <option value="claimed">Claimed</option>
                        <option value="fulfilled">Fulfilled</option>
                        <option value="cancelled">Cancelled</option>
                    </select>
                </template>
                <template v-if="currentTab === 'requests'">
                    <label for="request-status">Status</label>
                    <select id="request-status" v-model="requestStatus">
                        <option value="">All</option>
                        <option value="idle">Idle</option>
                        <option value="claimed">Claimed</option>
                        <option value="accepted">Accepted</option>
                        <option value="rejected">Rejected</option>
                    </select>
                </template>

                <div class="grow"></div>
                <button v-if="currentTab === 'items'" @click="manager.open('admin_shop_add_item')">Add item</button>
                <button @click="refresh" :disabled="loading">{{ loading ? "Loading..." : "Refresh" }}</button>
            </div>

            <div class="main">
                <table v-if="currentTab === 'orders'" class="admin-table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Item</th>
                            <th>Qty</th>
                            <th>User</th>
                            <th>Status</th>
                            <th>Tracking</th>
                            <th>Ordered</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="order in shownOrders" :key="order.id" class="clickable"
                            title="Open order" @click="manager.openOrFocus('admin_shop_view_order', { id: order.id })">
                            <td>{{ order.id }}</td>
                            <td>
                                {{ itemName(order.item) }}
                                <span v-if="order.item.media != 'other'" class="muted">({{ order.item.media }})</span>
                            </td>
                            <td>{{ order.quantity }}</td>
                            <td>
                                <a @click.stop="manager.open('profile', { id: order.user.hcaId })">@{{ order.user.username }}</a>
                                <div v-if="pii" class="muted streamer-sensitive">{{ order.user.email }}</div>
                            </td>
                            <td><span class="badge" :class="order.status">{{ order.status }}</span></td>
                            <td>
                                <a v-if="order.tracking" :href="order.tracking" target="_blank" rel="noopener"
                                    :title="order.tracking" @click.stop>{{ isHcbLink(order.tracking) ? "HCB grant" : "Track" }} ↗</a>
                                <span v-else-if="order.status === 'fulfilled'" class="missing">missing</span>
                                <span v-else class="muted">-</span>
                            </td>
                            <td>{{ formatTimestamp(order.timestamp) }}</td>
                        </tr>
                    </tbody>
                </table>

                <table v-if="currentTab === 'requests'" class="admin-table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Requested item</th>
                            <th>Media</th>
                            <th>User</th>
                            <th>Status</th>
                            <th>Requested</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="request in shownRequests" :key="request.id" class="clickable"
                            title="Open request" @click="manager.openOrFocus('admin_shop_view_request', { id: request.id })">
                            <td>{{ request.id }}</td>
                            <td>{{ itemName(request) }}</td>
                            <td>{{ request.media }}</td>
                            <td>
                                <a @click.stop="manager.open('profile', { id: request.user })">@{{ request.username ?? request.user }}</a>
                                <div v-if="pii" class="muted streamer-sensitive">{{ request.email }}</div>
                            </td>
                            <td><span class="badge" :class="request.status">{{ request.status }}</span></td>
                            <td>{{ formatTimestamp(request.timestamp) }}</td>
                        </tr>
                    </tbody>
                </table>

                <table v-if="currentTab === 'items'" class="admin-table">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th></th>
                            <th>Item</th>
                            <th>Genre</th>
                            <th>Media</th>
                            <th>Harmonic</th>
                            <th>Price</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="item in shownItems" :key="item.id" class="clickable"
                            title="Edit item" @click="manager.openOrFocus('admin_shop_edit_item', { id: item.id })">
                            <td>{{ item.id }}</td>
                            <td class="thumb-cell"><img class="thumb" :src="`/images/${item.image}`" alt="" loading="lazy" /></td>
                            <td><a @click.stop="manager.open('item', { id: item.id })">{{ itemName(item) }}</a></td>
                            <td>{{ item.genre }}</td>
                            <td>{{ item.media }}</td>
                            <td>{{ item.harmonic ? "✅" : "" }}</td>
                            <td>{{ item.price }}</td>
                            <td>
                                <div class="actions">
                                    <button @click.stop="manager.openOrFocus('admin_shop_edit_item', { id: item.id })">Edit</button>
                                    <button @click.stop="deleteItem(item.id)">Delete</button>
                                </div>
                            </td>
                        </tr>
                    </tbody>
                </table>

                <p v-if="currentTab === 'orders' && !shownOrders.length" class="empty">{{ query ? "nothing matches that search" : "no orders here :(" }}</p>
                <p v-if="currentTab === 'requests' && !shownRequests.length" class="empty">{{ query ? "nothing matches that search" : "no requests here :(" }}</p>
                <p v-if="currentTab === 'items' && !shownItems.length" class="empty">{{ query ? "nothing matches that search" : "no items yet :(" }}</p>
            </div>
        </template>

        <div v-else class="main center">
            sorry, not admin :(
        </div>
    </div>
</template>

<style scoped>
a {
    color: blue;
    text-decoration: underline;
}

a:hover {
    cursor: pointer;
}

.center {
    display: flex;
    justify-content: center;
    align-items: center;
}

/* fills whatever the header and toolbar leave, and scrolls on its own: no more stretching the window to reach the last rows */
.main {
    flex: 1 1 0;
    min-height: 0;
    overflow: auto;
    padding: 0 10px 10px 10px;
}

.toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;

    .search {
        flex: 1 1 200px;
        max-width: 320px;
        height: 26px;
        padding: 0 6px;
    }

    .grow {
        flex: 1;
    }
}

.admin-table {
    /* the header row stays put while the rows scroll under it */
    thead th {
        position: sticky;
        top: 0;
        z-index: 1;
        box-shadow: inset 0 -1px 0 var(--color-border-light);
    }

    tr.clickable {
        cursor: pointer;

        &:hover {
            background-color: var(--color-gray-light);
        }
    }

    td {
        vertical-align: middle;
    }

    .actions {
        display: flex;
        gap: 4px;
    }

    .thumb-cell {
        width: 40px;
        padding: 2px 4px;
    }
}

.thumb {
    display: block;
    width: 32px;
    height: 32px;
    object-fit: cover;
}

.muted {
    color: var(--color-gray-dark);
    font-size: 12px;
}

.missing {
    color: #b00;
    font-weight: bold;
    font-size: 12px;
}

.badge {
    display: inline-block;
    padding: 1px 6px;
    border: 1px solid var(--color-border-dark);
    border-radius: 3px;
    font-size: 12px;
    background-color: var(--color-bg-light);
    white-space: nowrap;

    &.claimed {
        background-color: #fff3c4;
    }

    &.fulfilled,
    &.accepted {
        background-color: #d6f5d6;
    }

    &.cancelled,
    &.rejected {
        background-color: #f5d6d6;
        color: var(--color-gray-800);
    }
}

.empty {
    text-align: center;
    color: var(--color-gray-dark);
}

.tabs {
	display: flex;
	flex-direction: row;
	gap: 5px;
	padding-left: 5px;

	button {
		height: 26px;
		padding: 0 12px;
		font-size: 13px;
		background-color: var(--color-bg-light);
		border: 1px solid var(--color-border-light);
		border-bottom: none;
		border-radius: 0;
		border-top-left-radius: 5px;
		border-top-right-radius: 5px;

		user-select: none;
		cursor: pointer;

		&.active {
			border-color: var(--color-border-dark);
			font-weight: 700;
		}
	}
}

.logo {
    width: 44px;
    height: 44px;

    filter: drop-shadow(0 0 0.2rem var(--color-black));
}

.header {
    flex-shrink: 0;
    background: repeating-linear-gradient(0deg,
            var(--color-gray-light) 0px,
            var(--color-gray-light) 6px,
            var(--color-gray-medium) 6px,
            var(--color-gray-medium) 7px);

    display: flex;
    flex-direction: column;

    h2 {
        font-weight: normal;
    }

    font-family: 'Joan',
    serif;
    user-select: none;
}

.striped-bg {
    width: 100%;
    height: 60px;

    display: flex;
    flex-direction: row;
    justify-content: start;
    align-items: center;
    padding-left: 7px;
    gap: 6px;

    span {
        display: flex;
        justify-content: center;
        align-items: start;
        flex-direction: column;

        p {
            margin: 0;
            font-size: 13px;
            filter: drop-shadow(1px 1px 5px var(--color-black));
        }

        h2 {
            margin: 0;
            font-weight: normal;
            filter: drop-shadow(1px 1px 5px var(--color-black));
        }
    }
}

.spacer {
    width: 100%;
    height: 12px;
    border: 1px solid var(--color-border-light);
    background-color: var(--color-panel-bg);
}

.content {
    display: flex;
    flex-direction: column;

    height: 100%;
}
</style>
