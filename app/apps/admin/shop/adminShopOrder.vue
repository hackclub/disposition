<script setup lang="ts">
import type { WindowInstance } from '~/types/window';
import type { ServerOrder, OrderStatus } from "~/types/database";
const manager = useWindowManager();
const props = defineProps<{ instance: WindowInstance, id: number }>()
const admin = hasPermissions(["orders"]);
const pii = hasPermissions(["pii"]);
if (!admin) manager.close(props.instance.id);

const { data: order } = await useFetch<ServerOrder>(`/api/shop/orders/${props.id}`, { key: `admin-shop-order-${props.id}`, immediate: admin });

// form bullshit
const form = reactive({
    status: order.value?.status as OrderStatus,
    internalMessage: order.value?.internalMessage ?? "",
    tracking: order.value?.tracking ?? ""
})
const submitting = ref(false);

// same rules the server checks, shown before saving instead of after
const trackingError = computed(() => {
    const tracking = form.tracking.trim();
    if (tracking && !isTrackingLink(tracking)) return "Tracking has to be a link (https://...): the carrier's tracking page, or the HCB grant";
    if (needsTracking(form.status, tracking)) return "Add a tracking link (or the HCB grant link) before marking the order fulfilled";
    return null;
});
const trackingIsHcb = computed(() => isHcbLink(form.tracking.trim()));

const changed = computed(() => !!order.value && (
    form.status !== order.value.status ||
    form.internalMessage !== (order.value.internalMessage ?? "") ||
    form.tracking.trim() !== (order.value.tracking ?? "")
));

const address = computed(() => {
    const a = order.value?.shippingAddress;
    if (!a) return "";
    return [
        `${a.firstName} ${a.lastName}`,
        a.line1,
        a.line2,
        [a.city, a.state, a.postalCode].filter(Boolean).join(", "),
        a.country,
        a.phoneNumber,
    ].filter(Boolean).join("\n");
});

function hostOf(url: string) {
    try { return new URL(url).hostname; } catch { return url; }
}

const copied = ref("");
async function copy(label: string, text: string) {
    await navigator.clipboard.writeText(text);
    copied.value = label;
    setTimeout(() => { if (copied.value === label) copied.value = ""; }, 1500);
}

async function save() {
    if (!admin || trackingError.value || !changed.value) return;

    // only what changed gets sent, so a window that's been open for a while can't wipe another admin's notes. "" clears the field
    const data = new FormData();
    data.append("status", form.status);
    if (form.internalMessage !== (order.value?.internalMessage ?? "")) data.append("internalMessage", form.internalMessage);
    if (form.tracking.trim() !== (order.value?.tracking ?? "")) data.append("tracking", form.tracking);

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
        <div class="details">
            <div class="summary">
                <img class="image" :src="`/images/${order.item.image}`" alt="Item image" />
                <div class="summary-text">
                    <h3>
                        <a @click="manager.open('item', { id: order.item.id })">{{ order.item.album }}</a>
                        <template v-if="order.item.media != 'other'"> - {{ order.item.artist }}</template>
                    </h3>
                    <p>
                        <span class="badge" :class="order.status">{{ order.status }}</span>
                        Order #{{ order.id }} · {{ formatTimestamp(order.timestamp) }}
                    </p>
                    <p>
                        <b>{{ order.quantity }}×</b> {{ order.item.media }}
                        <template v-if="order.item.media != 'other' && order.item.genre"> · {{ order.item.genre }}</template>
                        · {{ order.item.price }} coins each
                    </p>
                    <p v-if="order.item.urls?.length" class="urls">
                        <a v-for="url in order.item.urls" :key="url" :href="url" target="_blank" rel="noopener" :title="url">{{ hostOf(url) }} ↗</a>
                    </p>
                </div>
            </div>

            <div v-if="order.message" class="user-message">
                <b>Message from the user</b>
                <p>{{ order.message }}</p>
            </div>

            <div class="horizontal">
                <fieldset v-if="pii" class="fields">
                    <legend>Ship to</legend>

                    <p class="address streamer-sensitive">{{ address }}</p>
                    <div class="row">
                        <button type="button" @click="copy('address', address)">{{ copied === 'address' ? "Copied!" : "Copy address" }}</button>
                    </div>
                </fieldset>

                <fieldset class="fields grid">
                    <legend>Ordered by</legend>

                    <b>User</b>
                    <p><a @click="manager.open('profile', { id: order.user.hcaId })">@{{ order.user.username }}</a></p>

                    <template v-if="pii">
                        <b>Name</b>
                        <p class="streamer-sensitive">{{ order.user.firstName }} {{ order.user.lastName }}</p>

                        <template v-if="order.user.legalFirstName || order.user.legalLastName">
                            <b>Legal name</b>
                            <p class="streamer-sensitive">{{ order.user.legalFirstName }} {{ order.user.legalLastName }}</p>
                        </template>

                        <b>Email</b>
                        <p class="streamer-sensitive"><a :href="`mailto:${order.user.email}`">{{ order.user.email }}</a></p>

                        <b>Verified</b>
                        <p>{{ order.user.verificationStatus }}</p>
                    </template>

                    <b>Slack ID</b>
                    <p>{{ order.user.slackId }}</p>

                    <b>HCA ID</b>
                    <p>{{ order.user.hcaId }}</p>
                </fieldset>
            </div>
        </div>

        <!-- stays at the bottom of the window however small it gets, so save is always in reach -->
        <form class="actions" @submit.prevent="save">
            <div class="action-row">
                <div class="field status-field">
                    <label for="status">Status</label>
                    <select id="status" name="status" v-model="form.status">
                        <option value="idle">Idle</option>
                        <option value="claimed">Claimed</option>
                        <option value="fulfilled">Fulfilled</option>
                        <option value="cancelled">Cancelled</option>
                    </select>
                </div>

                <div class="field tracking-field">
                    <label for="tracking">
                        Tracking link
                        <span v-if="form.status === 'fulfilled'" class="required">required</span>
                    </label>
                    <div class="row">
                        <input type="text" inputmode="url" id="tracking" name="tracking" v-model="form.tracking"
                            :class="{ invalid: trackingError }" placeholder="carrier tracking page, or the HCB grant link"
                            autocomplete="off" spellcheck="false" />
                        <a v-if="form.tracking.trim() && isTrackingLink(form.tracking.trim())" class="open-link" :href="form.tracking.trim()"
                            target="_blank" rel="noopener" title="Open link">↗</a>
                    </div>
                </div>
            </div>
            <span v-if="trackingError" class="error">{{ trackingError }}</span>
            <span v-else-if="trackingIsHcb" class="hint">HCB grant: the user gets told their order was sent as a grant.</span>

            <div class="field">
                <label for="internalMessage">Internal notes <span class="hint">(admins only)</span></label>
                <textarea id="internalMessage" class="notes" v-model="form.internalMessage" name="internalMessage" rows="2"></textarea>
            </div>

            <div class="save-row">
                <span class="hint">The user is notified when the status or tracking changes. Cancelling refunds their coins, un-cancelling charges them again.</span>
                <button type="button" @click="manager.close(instance.id)">Close</button>
                <button type="submit" :disabled="submitting || !!trackingError || !changed">{{ submitting ? "Saving..." : "Save" }}</button>
            </div>
        </form>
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

.content {
    display: flex;
    flex-direction: column;
    height: 100%;
}

/* everything about the order scrolls, the actions below don't */
.details {
    flex: 1 1 0;
    min-height: 0;
    overflow-y: auto;

    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px;
}

.summary {
    display: flex;
    gap: 10px;
    align-items: start;

    h3 {
        margin: 0 0 4px 0;
        font-weight: normal;
        overflow-wrap: anywhere;
    }

    p {
        margin: 0 0 3px 0;
        user-select: text;
    }
}

.summary-text {
    min-width: 0;
}

.image {
    flex-shrink: 0;
    width: 110px;
    height: 110px;
    object-fit: cover;
    border: 1px solid var(--color-border-light);
}

.urls {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    font-size: 13px;
}

.user-message {
    padding: 6px 8px;
    border: 1px solid var(--color-border-dark);
    background-color: #fffbe6;

    p {
        margin: 3px 0 0 0;
        white-space: pre-wrap;
        user-select: text;
    }
}

.horizontal {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    gap: 8px;
}

.fields {
    flex: 1 1 220px;
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;

    p {
        margin: 0;
        user-select: text;
    }

    &.grid {
        display: grid;
        grid-template-columns: auto 1fr;
        align-content: start;
        column-gap: 10px;
        row-gap: 3px;
    }
}

.address {
    white-space: pre-line;
    margin-bottom: 6px !important;
}

.badge {
    display: inline-block;
    padding: 1px 6px;
    margin-right: 4px;
    border: 1px solid var(--color-border-dark);
    border-radius: 3px;
    font-size: 12px;
    background-color: var(--color-bg-light);

    &.claimed {
        background-color: #fff3c4;
    }

    &.fulfilled {
        background-color: #d6f5d6;
    }

    &.cancelled {
        background-color: #f5d6d6;
    }
}

.actions {
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 8px 10px 10px 10px;

    border-top: 2px solid var(--color-border-dark);
    background-color: var(--color-bg-light);

    label {
        font-weight: bold;
    }
}

.action-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}

.field {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
}

.tracking-field {
    flex: 1 1 260px;
}

.row {
    display: flex;
    gap: 4px;
    align-items: center;

    input {
        flex: 1;
        min-width: 0;
        height: 26px;
        padding: 0 6px;
    }
}

input.invalid {
    border-color: #b00;
}

.open-link {
    text-decoration: none;
    padding: 0 6px;
    font-size: 16px;
}

.required {
    font-weight: normal;
    font-size: 11px;
    padding: 0 4px;
    border: 1px solid #b00;
    border-radius: 3px;
    color: #b00;
}

.notes {
    width: 100%;
    min-height: 40px;
    max-height: 120px;
    resize: vertical;
    font-family: 'Fira Sans', sans-serif;
}

.save-row {
    display: flex;
    align-items: center;
    gap: 6px;

    .hint {
        flex: 1;
    }
}

.hint {
    font-size: 12px;
    font-weight: normal;
    color: var(--color-gray-dark);
}

.error {
    font-size: 12px;
    color: #b00;
}
</style>
