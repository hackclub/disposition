<script setup lang="ts">
import type { WindowInstance } from '~/types/window';
import type { ServerOrder } from "~/types/database";
const manager = useWindowManager();
const props = defineProps<{ instance: WindowInstance, id: number }>()

const { data: order } = await useFetch<ServerOrder>(`/api/shop/orders/${props.id}`, { key: `order-${props.id}` });

// form bullshit
const form = reactive({
    message: order.value!.message
})
const submitting = ref(false);

async function save() {
    const data = new FormData();
    if (form.message) data.append("message", form.message);

    const response = await $fetch(`/api/shop/orders/${props.id}`, {
        method: "PATCH",
        body: data
    })

    await refreshNuxtData([`order-${props.id}`, "orders", `admin-shop-order-${props.id}`, "admin-shop-orders"]);
    if (response.id) manager.close(props.instance.id);
}
</script>

<template>
    <div class="content" v-if="order">
        <div class="horizontal">
            <div class="vertical">
                <img class="image" :src="`/images/${order.item.image}`" alt="Item image" />
            </div>
            <div class="vertical fields">
                <p><b>Price: </b>{{ order.item.price }}</p>
                <p v-if="order.quantity > 1"><b>Quantity: </b>{{ order.quantity }}</p>
                <p class="streamer-sensitive"><b>Shipping address: </b>{{ order.shippingAddress.line1 }}, {{ order.shippingAddress.line2 ? order.shippingAddress.line2 + "," : "" }} {{
                    order.shippingAddress.city }}, {{ order.shippingAddress.state }}, {{ order.shippingAddress.country }}, {{
                        order.shippingAddress.postalCode }}</p>
                <p><b>Ordered on: </b>{{ new Date(order.timestamp).getDate() }}/{{ new Date(order.timestamp).getMonth() + 1
                    }}/{{ new Date(order.timestamp).getFullYear() }}</p>
                <p v-if="order.tracking && isHcbLink(order.tracking)"><b>Sent as an HCB grant: </b><a :href="order.tracking" target="_blank" rel="noopener">view grant ↗</a></p>
                <p v-else-if="order.tracking && isTrackingLink(order.tracking)"><b>Tracking: </b><a :href="order.tracking" target="_blank" rel="noopener">track package ↗</a></p>
                <p v-else-if="order.tracking"><b>Tracking: </b>{{ order.tracking }}</p>
                <p><b>Status: </b>{{ order.status }}</p>

                <button @click="manager.open('item', { id: order.item.id })">View item in shop</button>
            </div>
        </div>
        <div class="vertical">
            <label>Message to fulfillers</label>
            <textarea v-model="form.message"></textarea>

            <div class="horizontal">
                <div class="upload-div">
                    <button :disabled="submitting" @click="save">Save</button>
                </div>
            </div>
        </div>
    </div>
</template>

<style scoped>
.image {
    width: 200px;
    height: 200px;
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

.fields {
    width: 100%;
    gap: 6px !important;
    /* best css oat */
}

.horizontal {
    display: flex;
    flex-direction: row;
    gap: 3px;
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
}

.content {
    padding: 10px;
    gap: 5px;

    display: flex;
    flex-direction: column;
}
</style>