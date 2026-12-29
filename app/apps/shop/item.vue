<script setup lang="ts">
import type { WindowInstance } from '~/types/window';
import type { ServerItem, Address, PrivateUser } from '~/types/database';
import coin from "~/assets/icons/coin.png"

const manager = useWindowManager();
const props = defineProps<{ instance: WindowInstance, id: number }>()
const admin = hasPermissions(["items"]);
const session = await useUserSession();
const launch = computed(() => pastLaunch());

const balance = ref<number>();
const user = ref<PrivateUser>();
if (session.loggedIn.value) {
    const { data: balanceData } = await useFetch<number>("/api/user/balance", { key: "balance" });
    const { data: userData } = await useFetch<PrivateUser>("/api/user");
    balance.value = balanceData.value;
    user.value = userData.value;
}
const { data: item } = await useFetch<ServerItem>(`/api/shop/items/${props.id}`, { key: `item-${props.id}` });

// records are always one per order, the server rejects more
const maxQuantity = computed(() => item.value?.media === "other" ? item.value.maxQuantity : 1);
const quantity = ref(1);
const total = computed(() => (item.value?.price ?? 0) * quantity.value);

const address = ref<string>();
if (session.loggedIn.value && user.value && user.value.addresses) {
    address.value = user.value.addresses.find((address) => address.primary)?.id;
}

async function callback(result: boolean) {
    if (!session.loggedIn.value) return; // this would be weird
    if (!result) return;
    if (!address.value) return;
    const data = new FormData();
    data.append("item", String(props.id));
    data.append("quantity", String(quantity.value));
    data.append("message", "");
    data.append("address", String(address.value));

    let response;
    try {
        response = await $fetch(`/api/shop/orders`, {
            method: "POST", body: data
        });
    } catch (e: any) {
        manager.messageBox("Error!", e.data?.message ?? "There was an error placing your order", { error: true });
        return;
    }
    if (!response) {
        await manager.messageBox("Error!", `There was an error placing your order,\nplease check the browser console and report this to @sl4shed!`, { error: true });
        return;
    }

    await manager.messageBox("Success!", `Order ID ${response.id} placed successfully!`, { info: true });
    await refreshNuxtData(["balance", "notifications", "orders", "admin-shop-orders"]);
}
</script>

<template>
    <AuthState v-slot="{ loggedIn }">
        <div class="content" v-if="item && (user || !loggedIn)">
            <div class="horizontal">
                <div class="vertical">
                    <div :class="{ 'cover-wrap': true, harmonic: item.harmonic }">
                        <img class="image" :src="`/images/${item.image}`" alt="Item image" />
                    </div>
                </div>
                <div class="vertical fields">
                    <p class="price">
                        <b>Price: </b>
                        <template>
                            {{ item.price }}
                            <img :src="coin" />
                        </template>
                    </p>
                    <p v-if="item.genre">
                        <b>Genre: </b>{{ item.genre }}
                    </p>

                    <p v-if="item.tracks && item.length">
                        <b>Length: </b>{{ item.tracks }} tracks, {{ formatDuration(item.length) }}
                    </p>
                    <p v-if="item.releaseDate">
                        <b>Release date: </b>{{ item.releaseDate }}
                    </p>


                    <!-- add some concrete way of counting tags so if no tags the tags: text doesnt show up -->
                    <!-- todo: add some tags here like staff pick, trending, most bought item, etc -->
                    <b v-if="item.tags && item.tags.length > 0">Tags:</b>
                    <div class="tags">
                        <p v-if="item.staffPickAt">Staff pick</p>
                        <p v-for="tag in item.tags">{{ tag }}</p>
                    </div>

                    <p class="footer" v-if="item.harmonic">This is a harmonic item! This means only people with a
                        harmonic project can buy it.</p>
                </div>
            </div>

            <div class="horizontal2">
                <div class="vertical">
                    <h2 v-if="item.media == 'other'">{{ item.album }}</h2>
                    <h2 v-else>{{ item.album }} - <a
                            @click="manager.open('artist', { artist: item.artist })">{{ item.artist }}</a>
                        ({{ item.media }})</h2>

                    <p>{{ item.description }}</p>

                    <div class="vertical" v-if="admin && item.urls && item.urls.length > 0">
                        <b>URLs</b>
                        <ul v-for="url in item.urls">
                            <li><a :href="url">{{ url }}</a></li>
                        </ul>
                    </div>
                    <!-- <div class="vertical">
                        <h2>Links</h2>

                        <a>last.fm</a>
                        <a>spotify</a>
                    </div> -->
                </div>

                <div class="vertical order"
                    v-if="loggedIn && balance && user && launch && (!item.harmonic || session.user.value?.hasHarmonicProject)">
                    <h2>Finish your order</h2>

                    <b>Shipping address</b>
                    <select v-if="user.addresses" v-model="address" class="streamer-sensitive">
                        <template v-for="address in user.addresses">
                            <option :value="address.id">{{ address.line1 }}, {{ address.city }}, {{ address.state }}, {{
                                address.country }}, {{ address.postalCode }}</option>
                        </template>
                    </select>
                    <button v-else @click="navigateTo('/oauth-sensitive', { external: true })">Get addresses from Hack
                        Club Auth</button>

                    <template v-if="maxQuantity > 1">
                        <b>Quantity</b>
                        <select v-model.number="quantity">
                            <option v-for="n in maxQuantity" :key="n" :value="n">{{ n }}</option>
                        </select>
                    </template>

                    <b>Order summary</b>
                    <div class="summary">
                        <p><b>Item price: </b>{{ item.price }}</p>
                        <p v-if="maxQuantity > 1"><b>Quantity: </b>× {{ quantity }}</p>
                        <p><b>Current balance: </b>{{ balance }}</p>

                        <hr />

                        <p><b>Balance after purchase: {{ balance - total }}</b></p>
                    </div>

                    <button v-if="!user.addresses || !address" disabled>You need to provide a shipping address</button>
                    <button v-else-if="total > balance" disabled>You need {{ total - balance }} more
                        coins!</button>
                    <button v-else @click="manager.dialogBox(
                        'Confirm order',
                        `Are you sure you want to buy ${quantity > 1 ? `${quantity}× ` : ''}${item.album} for ${total}C?`,
                        callback,
                        {
                            question: true
                        })">Buy {{ item.album
                        }}</button>
                </div>
            </div>
        </div>
        <div v-else class="content">
            <p>Sorry, app went boom boom trying to load this item :(</p>
        </div>
    </AuthState>
</template>

<style scoped>
.cover-wrap {
    position: relative; /* anchors the overlay */
    width: 200px;
    aspect-ratio: 1;
}

.image {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
    padding: 3px;
    border: 2px solid var(--color-border-light);
    background-color: var(--color-panel-bg);
    box-sizing: border-box;
}

.harmonic {
    position: relative;
    isolation: isolate;
}

.harmonic::after {
    content: "";
    position: absolute;
    inset: 0;
    z-index: 1;

    background-image: url("~/assets/misc/holographic.png");
    background-size: cover;
    background-position: center;

    mix-blend-mode: overlay;
    opacity: 0.6;
    pointer-events: none;
}

.footer {
    color: var(--color-gray-800);
    font-size: 12px;
}

.order {
    justify-content: flex-start;
    min-width: 280px;
    flex: 0 1 320px;

    background-color: var(--color-panel-bg);
    border: 2px solid var(--color-border-light);
    padding: 10px;

    h2 {
        margin: 0;
    }

    select,
    button {
        width: 100%;
    }
}

.summary {
    padding: 10px;
    border: 1px solid var(--color-border-light);
    background-color: var(--color-white);

    p {
        display: flex;
        justify-content: space-between;
        gap: 10px;
    }
}

h3 {
    margin: 0;
}

p {
    margin: 2px;
}

.tags {
    display: flex;
    flex-direction: row;
    gap: 5px;

    p {
        margin: 0;
        padding: 3px 6px;
        border: 1px solid var(--color-border-light);
        background-color: var(--color-bg-light);
        box-shadow: inset 0 0 0 1px var(--color-white);
    }
}

.description {
    min-height: 100px;
    max-height: 100px;

    width: 100%;
    min-width: 100%;
    max-width: 100%;
}

.horizontal2 {
    display: flex;
    flex-direction: row;
    align-items: flex-start;
    gap: 10px;

    >.vertical:first-child {
        flex: 1 1 0;
        min-width: 0;
        padding: 10px;
        border: 1px solid var(--color-border-light);
        background-color: var(--color-white);

        h2 {
            margin: 0;
            line-height: 1.15;

            a {
                cursor: pointer;

                &:hover {
                    text-decoration: underline;
                }
            }
        }

        p {
            line-height: 1.4;
        }
    }
}

.horizontal {
    display: flex;
    flex-direction: row;
    align-items: flex-start;
    gap: 12px;
}

.vertical {
    display: flex;
    flex-direction: column;

    gap: 3px;
}

.fields {
    flex: 1;
    min-width: 0;
    padding: 10px;
    border: 1px solid var(--color-border-light);
    background-color: var(--color-panel-bg);

    p {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        border-bottom: 1px solid var(--color-border-light);
        padding-bottom: 3px;
    }

    .price {
        template {
            display: flex;
            flex-direction: row;
            justify-content: center;
            align-items: center;

            img {
                user-select: none;
                width: 20px;
                height: 20px;
            }
        }
    }
}

.content {
    padding: 10px;
    gap: 12px;

    display: flex;
    flex-direction: column;

    min-height: 0;
    max-height: 100%;
    overflow-y: auto;
}

@media (max-width: 600px) {

    .horizontal,
    .horizontal2 {
        flex-direction: column;
    }

    .image {
        align-self: center;
        width: min(200px, 100%);
        height: auto;
        aspect-ratio: 1;
    }

    .fields,
    .order {
        width: 100%;
    }
}
</style>