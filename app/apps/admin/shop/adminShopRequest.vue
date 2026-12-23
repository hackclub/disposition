<script lang="ts" setup>
import type { WindowInstance } from '~/types/window';
import type { RequestStatus, Request } from "~/types/database";
import AdminShopAddItem from './adminShopAddItem.vue';
const manager = useWindowManager();
const props = defineProps<{ instance: WindowInstance, id: number }>()
const admin = hasPermissions(["requests"]);
const canAddItems = hasPermissions(["items"]);
const pii = hasPermissions(["pii"]);
if (!admin) manager.close(props.instance.id);

const { data: request } = await useFetch<Request>(`/api/shop/requests/${props.id}`, { key: `admin-shop-request-${props.id}`, immediate: admin });

// form bullshit
const form = reactive({
    status: request.value?.status as RequestStatus
})

const saving = ref(false);

async function save() {
    if (!admin) return;

    const data = new FormData();
    data.append("status", form.status);

    saving.value = true;
    try {
        const response = await $fetch(`/api/shop/requests/${props.id}`, {
            method: "PATCH",
            body: data
        })

        await refreshNuxtData(["admin-shop-requests", `admin-shop-request-${props.id}`, "requests"]);
        if (response.id) manager.close(props.instance.id);
    } catch (e: any) {
        manager.messageBox("Error!", e.data?.message ?? "Couldn't save the request", { error: true });
    } finally {
        saving.value = false;
    }
}

function onUploaded(itemId: number) {
    manager.dialogBox("Accept request?", `Item id ${itemId} uploaded successfully! Do you also want to accept the shop request?`, async (result: boolean) => {
        if (!result) return;
        form.status = "accepted";
        await save();
    }, { question: true });
}
</script>

<template>
    <div class="content" v-if="admin && request">
        <div class="lookup">
            <fieldset class="fields">
                <legend>Request #{{ request.id }}: look this up</legend>
                <template v-if="request.media != 'other'">
                    <b>Artist</b>
                    <p>{{ request.artist }}</p>
                </template>

                <b>{{ request.media == 'other' ? 'Item' : 'Album' }}</b>
                <p>{{ request.album }}</p>

                <b>Media</b>
                <p>{{ request.media }}</p>

                <b>Requested</b>
                <p>{{ formatTimestamp(request.timestamp) }}</p>

                <b>User</b>
                <p>
                    <a @click="manager.open('profile', { id: request.user })">@{{ request.username ?? request.user }}</a>
                    <span v-if="pii" class="streamer-sensitive email">{{ request.email }}</span>
                </p>

                <template v-if="request.message">
                    <b>Message</b>
                    <p class="message">{{ request.message }}</p>
                </template>
            </fieldset>

            <form class="status" @submit.prevent="save">
                <label for="request-status"><b>Status</b></label>
                <select id="request-status" name="status" v-model="form.status">
                    <option value="idle">Idle</option>
                    <option value="claimed">Claimed</option>
                    <option value="accepted">Accepted</option>
                    <option value="rejected">Rejected</option>
                </select>

                <button type="submit" :disabled="saving || form.status === request.status">{{ saving ? "Saving..." : "Save status" }}</button>
            </form>
        </div>

        <h4 v-if="canAddItems" class="add-heading">Add it to the shop</h4>
        <AdminShopAddItem v-if="canAddItems" :instance="instance"
            :prefill="{ artist: request.artist, album: request.album, media: request.media }"
            @uploaded="onUploaded" />
    </div>
    <div v-else>
        Sorry, not admin :(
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
    overflow-y: auto;
}

.lookup {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: start;
    gap: 10px;

    padding: 10px 10px 0 10px;
}

.status {
    display: flex;
    flex-direction: column;
    gap: 5px;
    flex: 0 0 140px;
}

.add-heading {
    margin: 10px 10px 0 10px;
    padding-top: 8px;
    border-top: 1px solid var(--color-border-light);
    font-weight: normal;
}

.email {
    margin-left: 6px;
    font-size: 12px;
    color: var(--color-gray-dark);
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
        overflow-wrap: anywhere;
    }

    display: grid;
    grid-template-columns: auto 1fr;
    column-gap: 10px;
    row-gap: 3px;
    flex: 1 1 260px;
    min-width: 0;
    margin: 0;
}
</style>
