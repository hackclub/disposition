<script setup lang="ts">
import type { WindowInstance } from '~/types/window';
import type { Item, ServerOrder, Request } from "~/types/database";

const manager = useWindowManager();
const props = defineProps<{ instance: WindowInstance }>()
const admin = await isAdmin();
if (!admin) manager.close(props.instance.id);
let currentTab = ref<string>("items");

const orderStatus = ref("");
const requestStatus = ref("");

const [{ data: items }, { data: orders }, { data: requests }] = await Promise.all([
    useFetch<Item[]>("/api/shop/items/", { key: "admin-shop-items", default: () => [], immediate: admin }),
    useFetch<ServerOrder[]>("/api/shop/orders", {
        key: "admin-shop-orders",
        query: computed(() => ({ user: "all", status: orderStatus.value || undefined })),
        default: () => [],
        immediate: admin
    }),
    useFetch<Request[]>("/api/shop/requests", {
        key: "admin-shop-requests",
        query: computed(() => ({ user: "all", status: requestStatus.value || undefined })),
        default: () => [],
        immediate: admin
    }),
]);

function deleteItem(id: number) {
    manager.dialogBox("Delete item?", `Do you want to delete item ${id}? This cannot be undone.`, async (result: boolean) => {
        if(!result) return;
        await $fetch(`/api/shop/items/${id}`, { method: "DELETE" });
        await refreshNuxtData(["admin-shop-items", "shop-shelves", `item-${id}`]);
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
                <button :class="{ active: currentTab === 'items' }" @click="currentTab = 'items'">Items</button>
                <button :class="{ active: currentTab === 'orders' }" @click="currentTab = 'orders'">Orders</button>
                <button :class="{ active: currentTab === 'requests' }" @click="currentTab = 'requests'">Requests</button>
            </div>
            <div class="spacer"></div>
        </div>

        <div class="main">
            <AuthState v-slot="{ loggedIn, user }">
                <div v-if="loggedIn && user && user.slackId && $config.public.adminIds.includes(user.slackId)" class="flex">
                    <div v-if="currentTab === 'items'">
                        <table class="admin-table">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Album</th>
                                    <th>Artist</th>
                                    <th>Genre</th>
                                    <th>Media</th>
                                    <th>Price</th>
                                    <th>
                                        <button @click="manager.open('admin_shop_add_item')">Add</button>
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="item in items" :key="item.id">
                                    <td><a @click="manager.open('item', { id: item.id })">{{ item.id }}</a></td>
                                    <td>{{ item.album }}</td>
                                    <td>{{ item.artist }}</td>
                                    <td>{{ item.genre }}</td>
                                    <td>{{ item.media }}</td>
                                    <td>{{ item.price }}</td>
                                    <td>
                                        <button
                                            @click="manager.open('admin_shop_edit_item', { id: item.id })">Edit</button>
                                        <button @click="deleteItem(item.id)">Delete</button>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                        <p v-if="!items.length" class="empty">no items yet :(</p>
                    </div>
                    <div v-if="currentTab === 'orders'">
                        <div class="filter-bar">
                            <label for="order-status">Status</label>
                            <select id="order-status" v-model="orderStatus">
                                <option value="">All statuses</option>
                                <option value="idle">Idle</option>
                                <option value="claimed">Claimed</option>
                                <option value="fulfilled">Fulfilled</option>
                                <option value="cancelled">Cancelled</option>
                            </select>
                        </div>
                        <table class="admin-table">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Item</th>
                                    <th>Qty</th>
                                    <th>User</th>
                                    <th>Email</th>
                                    <th>Status</th>
                                    <th>Tracking</th>
                                    <th>Timestamp</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="order in orders" :key="order.id">
                                    <td>{{ order.id }}</td>
                                    <td>
                                        <a @click="manager.open('item', { id: order.item.id })">
                                            <template v-if="order.item.media == 'other'">{{ order.item.album }}</template>
                                            <template v-else>{{ order.item.album }} - {{ order.item.artist }} ({{ order.item.media }})</template>
                                        </a>
                                    </td>
                                    <td>{{ order.quantity }}</td>
                                    <td><a @click="manager.open('profile', { id: order.user.hcaId })">@{{ order.user.username }}</a></td>
                                    <td><span class="streamer-sensitive">{{ order.user.email }}</span></td>
                                    <td>{{ order.status }}</td>
                                    <td>{{ order.tracking }}</td>
                                    <td>{{ formatTimestamp(order.timestamp) }}</td>
                                    <td>
                                        <button
                                            @click="manager.open('admin_shop_view_order', { id: order.id })">View</button>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                        <p v-if="!orders.length" class="empty">no orders here :(</p>
                    </div>
                    <div v-if="currentTab === 'requests'">
                        <div class="filter-bar">
                            <label for="request-status">Status</label>
                            <select id="request-status" v-model="requestStatus">
                                <option value="">All statuses</option>
                                <option value="idle">Idle</option>
                                <option value="claimed">Claimed</option>
                                <option value="accepted">Accepted</option>
                                <option value="rejected">Rejected</option>
                            </select>
                        </div>
                        <table class="admin-table">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>User</th>
                                    <th>Email</th>
                                    <th>Album</th>
                                    <th>Artist</th>
                                    <th>Media</th>
                                    <th>Status</th>
                                    <th>Timestamp</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="request in requests" :key="request.id">
                                    <td>{{ request.id }}</td>
                                    <td><a @click="manager.open('profile', { id: request.user })">@{{ request.username ?? request.user }}</a></td>
                                    <td><span class="streamer-sensitive">{{ request.email }}</span></td>
                                    <td>{{ request.album }}</td>
                                    <td>{{ request.artist }}</td>
                                    <td>{{ request.media }}</td>
                                    <td>{{ request.status }}</td>
                                    <td>{{ formatTimestamp(request.timestamp) }}</td>
                                    <td>
                                        <button
                                            @click="manager.open('admin_shop_view_request', { id: request.id })">View</button>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                        <p v-if="!requests.length" class="empty">no requests here :(</p>
                    </div>
                </div>

                <div v-else class="center">
                    sorry, not admin :(
                </div>
            </AuthState>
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

.main {
    padding: 10px;

    min-height: 0;
    max-height: 100%;
    overflow-y: auto;
}

.flex {
    display: flex;
    flex-direction: column;
    width: 100%;

    span h1 {
        margin: 0;
    }
}

.filter-bar {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 5px 0;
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
    width: 60px;
    height: 60px;

    filter: drop-shadow(0 0 0.2rem var(--color-black));
}

.header {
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
    height: 80px;

    display: flex;
    flex-direction: row;
    justify-content: start;
    align-items: center;
    padding-left: 7px;
    gap: 2px;

    span {
        display: flex;
        justify-content: center;
        align-items: start;
        flex-direction: column;

        p {
            margin: 0;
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