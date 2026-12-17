<script setup lang="ts">
import type { WindowInstance } from '~/types/window';
import type { ServerOrder, OrderStatus } from "~/types/database";
const manager = useWindowManager();
const props = defineProps<{ instance: WindowInstance, id: number }>()
const admin = await isAdmin();
if (!admin) manager.close(props.instance.id);

const { data: order } = await useFetch<ServerOrder>(`/api/shop/orders/${props.id}`, { key: `admin-shop-order-${props.id}`, immediate: admin });

// form bullshit
const form = reactive({
    status: order.value?.status as OrderStatus,
    internalMessage: order.value?.internalMessage ?? "",
    tracking: order.value?.tracking ?? ""
})
const submitting = ref(false);

async function save() {
    if (!admin) return;

    // only what changed gets sent, so a window that's been open for a while can't wipe another admin's notes. "" clears the field
    const data = new FormData();
    data.append("status", form.status);
    if (form.internalMessage !== (order.value?.internalMessage ?? "")) data.append("internalMessage", form.internalMessage);
    if (form.tracking !== (order.value?.tracking ?? "")) data.append("tracking", form.tracking);

    submitting.value = true;
    try {
        await $fetch(`/api/shop/orders/${props.id}`, {
            method: "PATCH",
            body: data
        })

        await refreshNuxtData(["admin-shop-orders", `admin-shop-order-${props.id}`, "orders", `order-${props.id}`]);
        manager.close(props.instance.id);
    } catch (e: any) {
        manager.messageBox("Error!", e.data?.message ?? "Couldn't save the order", { error: true });
    } finally {
        submitting.value = false;
    }
}
</script>

<template>
    <div class="content" v-if="admin && order">
        <div class="horizontal">
            <img class="image" :src="`/images/${order.item.image}`" alt="Item image" />
            <fieldset class="fields">
                <legend>Order #{{ order.id }}</legend>

                <b>{{ order.item.media == 'other' ? 'Item' : 'Album' }}</b>
                <p><a @click="manager.open('item', { id: order.item.id })">{{ order.item.album }}</a></p>

                <template v-if="order.item.media != 'other'">
                    <b>Artist</b>
                    <p>{{ order.item.artist }}</p>

                    <b>Genre</b>
                    <p>{{ order.item.genre }}</p>
                </template>

                <b>Media</b>
                <p>{{ order.item.media }}</p>

                <b>Quantity</b>
                <p>{{ order.quantity }}</p>

                <b>Price</b>
                <p>{{ order.item.price }}</p>

                <b>Ordered</b>
                <p>{{ formatTimestamp(order.timestamp) }}</p>

                <b>Item URLs</b>
                <p v-if="!order.item.urls?.length">none</p>
                <div v-else class="vertical">
                    <a v-for="url in order.item.urls" :key="url" :href="url" target="_blank">{{ url }}</a>
                </div>
            </fieldset>
        </div>

        <div class="horizontal">
            <fieldset class="fields">
                <legend>Ordered by</legend>

                <b>User</b>
                <p><a @click="manager.open('profile', { id: order.user.hcaId })">@{{ order.user.username }}</a></p>

                <b>Name</b>
                <p class="streamer-sensitive">{{ order.user.firstName }} {{ order.user.lastName }}</p>

                <template v-if="order.user.legalFirstName || order.user.legalLastName">
                    <b>Legal name</b>
                    <p class="streamer-sensitive">{{ order.user.legalFirstName }} {{ order.user.legalLastName }}</p>
                </template>

                <b>Email</b>
                <p class="streamer-sensitive"><a :href="`mailto:${order.user.email}`">{{ order.user.email }}</a></p>

                <b>Slack ID</b>
                <p>{{ order.user.slackId }}</p>

                <b>HCA ID</b>
                <p>{{ order.user.hcaId }}</p>

                <b>Verification</b>
                <p>{{ order.user.verificationStatus }}</p>
            </fieldset>

            <fieldset class="fields">
                <legend>Ship to</legend>

                <b>Name</b>
                <p class="streamer-sensitive">{{ order.shippingAddress.firstName }} {{ order.shippingAddress.lastName }}</p>

                <b>Line 1</b>
                <p class="streamer-sensitive">{{ order.shippingAddress.line1 }}</p>

                <template v-if="order.shippingAddress.line2">
                    <b>Line 2</b>
                    <p class="streamer-sensitive">{{ order.shippingAddress.line2 }}</p>
                </template>

                <b>City</b>
                <p class="streamer-sensitive">{{ order.shippingAddress.city }}</p>

                <b>State</b>
                <p class="streamer-sensitive">{{ order.shippingAddress.state }}</p>

                <b>Postal code</b>
                <p class="streamer-sensitive">{{ order.shippingAddress.postalCode }}</p>

                <b>Country</b>
                <p class="streamer-sensitive">{{ order.shippingAddress.country }}</p>

                <b>Phone</b>
                <p class="streamer-sensitive">{{ order.shippingAddress.phoneNumber }}</p>
            </fieldset>
        </div>

        <div class="vertical">
            <label v-if="order.message">User message</label>
            <p v-if="order.message" class="message">{{ order.message }}</p>

            <label for="status">Status</label>
            <select name="status" v-model="form.status">
                <option value="idle">Idle</option>
                <option value="claimed">Claimed</option>
                <option value="fulfilled">Fulfilled</option>
                <option value="cancelled">Cancelled</option>
            </select>
            <footer>The user gets notified when the status changes or tracking is set. Cancelling refunds their coins, un-cancelling charges them again.</footer>

            <label for="tracking">Tracking</label>
            <input type="text" name="tracking" v-model="form.tracking" />

            <label for="internalMessage">Internal notes</label>
            <textarea class="description" v-model="form.internalMessage" name="internalMessage"></textarea>

            <div class="upload-div">
                <button :disabled="submitting" @click="save">{{ submitting ? "Saving..." : "Save" }}</button>
            </div>
        </div>
    </div>
    <div v-else style="text-align: center;">
        <p>sorry, not admin :(</p>
    </div>
</template>

<style scoped>
a {
    color: blue;
    text-decoration: underline;
    cursor: pointer;
}

.image {
    width: 200px;
    height: 200px;
    object-fit: cover;
}

.upload-div {
    display: flex;
    justify-content: end;
    align-items: end;
    width: 100%;
}

.description {
    min-height: 100px;
    max-height: 100px;

    width: 100%;
    min-width: 100%;
    max-width: 100%;
}

.message {
    white-space: pre-wrap;
}

.fields {
    b {
        margin: 0;
    }

    p {
        margin: 0;
        user-select: text;
    }

    display: grid;
    grid-template-columns: auto 1fr;
    align-content: start;
    column-gap: 10px;
    row-gap: 3px;
    flex: 1 1 200px;
    min-width: 0;
    margin: 0;

    overflow-wrap: anywhere;
}

.horizontal {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    gap: 5px;
}

.vertical {
    display: flex;
    flex-direction: column;

    gap: 3px;

    label {
        margin: 0;
        font-weight: bold;
    }

    p {
        margin: 0;
    }

    footer {
        font-size: 12px;
        color: var(--color-gray-dark);
    }
}

.content {
    padding: 10px;
    gap: 5px;

    display: flex;
    flex-direction: column;

    height: 100%;
    overflow-y: auto;
}
</style>
