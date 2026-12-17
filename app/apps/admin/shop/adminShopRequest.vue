<script lang="ts" setup>
import type { WindowInstance } from '~/types/window';
import type { RequestStatus, Request } from "~/types/database";
import AdminShopAddItem from './adminShopAddItem.vue';
const manager = useWindowManager();
const props = defineProps<{ instance: WindowInstance, id: number }>()
const admin = await isAdmin();
if (!admin) manager.close(props.instance.id);

const { data: request } = await useFetch<Request>(`/api/shop/requests/${props.id}`, { key: `admin-shop-request-${props.id}`, immediate: admin });

// form bullshit
const form = reactive({
    status: request.value?.status as RequestStatus
})

async function save() {
    if (!admin) return;

    const data = new FormData();
    data.append("status", form.status);

    const response = await $fetch(`/api/shop/requests/${props.id}`, {
        method: "PATCH",
        body: data
    })

    await refreshNuxtData(["admin-shop-requests", `admin-shop-request-${props.id}`, "requests"]);
    if (response.id) manager.close(props.instance.id);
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
                <legend>Data to look up</legend>
                <template v-if="request.media != 'other'">
                    <b>Artist</b>
                    <p>{{ request.artist }}</p>
                </template>

                <b>{{ request.media == 'other' ? 'Item Name' : 'Album' }}</b>
                <p>{{ request.album }}</p>

                <b>Media</b>
                <p>{{ request.media }}</p>

                <b>Requested</b>
                <p>{{ new Date(request.timestamp).toLocaleDateString() }}</p>

                <b>User</b>
                <p><a @click="manager.open('profile', { id: request.user })">@{{ request.username ?? request.user }}</a></p>

                <b>Email</b>
                <p class="streamer-sensitive">{{ request.email }}</p>

                <template v-if="request.message">
                    <b>User Message</b>
                    <p>{{ request.message }}</p>
                </template>
            </fieldset>
            <div class="vertical">
                <button @click="manager.open('profile', { id: request.user })">Open Profile</button>

                <b>Status</b>
                <select name="status" v-model="form.status">
                    <option value="idle">Idle</option>
                    <option value="claimed">Claimed</option>
                    <option value="accepted">Accepted</option>
                    <option value="rejected">Rejected</option>
                </select>

                <button @click="save">Save</button>
            </div>
        </div>

        <AdminShopAddItem :instance="instance"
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
    justify-content: space-between;
    gap: 10px;

    padding: 10px 10px 0 10px;
}

.vertical {
    display: flex;
    flex-direction: column;
    gap: 5px;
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
    column-gap: 10px;
    row-gap: 3px;
    flex: 1;
    margin: 0;
}
</style>
