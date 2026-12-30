<script setup lang="ts">
import type { WindowInstance } from '~/types/window';
import { useForm } from "vee-validate";
import { toTypedSchema } from '@vee-validate/zod'
import type { Item } from '~/types/database';
import * as z from "zod";

const manager = useWindowManager();
const props = defineProps<{ instance: WindowInstance, id: number }>()
const admin = hasPermissions(["items"]);
if (!admin) manager.close(props.instance.id);

const { data: item } = await useFetch<Item>(`/api/shop/items/${props.id}`, { key: `admin-shop-item-${props.id}` });
const { defineField, errors, handleSubmit, setFieldValue, values, isSubmitting } = useForm({
    validationSchema: toTypedSchema(z.object({
        image: z.instanceof(File, { message: "Please choose an image" }).optional(),
        artist: z.string().trim().optional().nullish(),
        album: z.string().trim().min(1, "Album is required").optional(),
        genre: z.string().trim().optional().nullish(),
        media: z.enum(ITEM_MEDIA).optional(),
        price: z.number({ error: "Price is required" }).min(1, "Price must be at least 1").optional(),
        maxQuantity: z.number({ error: "Max quantity is required" }).int().min(1, "Max quantity must be at least 1").optional(),
        description: z.string().optional(),
        staffPick: z.boolean().optional(),
        region: z.array(z.string()).min(1, "Pick at least one region").optional(),
        urls: z.array(z.url({ error: "Invalid URL" }).or(z.literal(""))).optional(),
        harmonic: z.boolean().optional(),
    })),
    initialValues: {
        image: undefined,
        artist: item.value?.artist,
        album: item.value?.album,
        genre: item.value?.genre,
        media: item.value?.media,
        price: item.value?.price,
        maxQuantity: item.value?.maxQuantity,
        description: item.value?.description,
        staffPick: item.value?.staffPickAt ? true : false,
        urls: item.value?.urls?.length ? item.value.urls : [""],
        region: item.value?.region,
        harmonic: item.value?.harmonic
    },
});

const [artist] = defineField("artist");
const [album] = defineField("album");
const [genre] = defineField("genre");
const [media] = defineField("media");
const [price] = defineField("price");
const [maxQuantity] = defineField("maxQuantity");
const [description] = defineField("description");
const [staffPick] = defineField("staffPick");
const [region] = defineField("region");
const [urls] = defineField("urls");
const [harmonic] = defineField("harmonic");

const hasChanges = computed(() => {
    const current = item.value;
    if (!current) return false;

    if (values.image) return true; // new image picked

    const cleaned = (urls.value ?? []).map(u => u.trim()).filter(Boolean);
    const original = (current.urls ?? []).map(u => u.trim()).filter(Boolean);

    return (
        artist.value !== current.artist ||
        album.value !== current.album ||
        genre.value !== current.genre ||
        media.value !== current.media ||
        price.value !== current.price ||
        maxQuantity.value !== current.maxQuantity ||
        description.value !== current.description ||
        staffPick.value !== (current.staffPickAt != null) ||
        [...region.value ?? []].sort().join() !== [...current.region].sort().join() ||
        harmonic.value !== (current.harmonic) ||
        JSON.stringify(cleaned) !== JSON.stringify(original)
    );
});

const canSubmit = computed(() => {
    if (media.value !== "other") {
        if (!artist.value?.trim()) return false;
        if (!genre.value?.trim()) return false;
    }
    return true;
});

// genre dropdown bullshit
const genres = ref<string[]>([]);
if (admin) genres.value = await $fetch<string[]>("/api/shop/genres");

function addUrl() {
    urls.value = [...(urls.value ?? []), ""];
}

function removeUrl(i: number) {
    urls.value = (urls.value ?? []).filter((_, idx) => idx !== i);
}

// only runs if validation passes
const onSubmit = handleSubmit(async (values) => {
    if (!admin) return;

    const body = new FormData();
    const current = item.value!;

    if (values.image) body.append("image", values.image);
    if (values.artist && values.artist !== undefined && values.artist !== current.artist) body.append("artist", values.artist);
    if (values.album !== undefined && values.album !== current.album) body.append("album", values.album);
    if (values.genre && values.genre !== undefined && values.genre !== current.genre) body.append("genre", values.genre);
    if (values.media !== undefined && values.media !== current.media) body.append("media", values.media);
    if (values.price !== undefined && values.price !== current.price) body.append("price", String(values.price));
    if (values.maxQuantity !== undefined && values.maxQuantity !== current.maxQuantity) body.append("maxQuantity", String(values.maxQuantity));
    if (values.description !== undefined && values.description !== current.description) body.append("description", values.description);
    if (values.staffPick !== undefined && values.staffPick !== (current.staffPickAt != null)) body.append("staffPick", String(values.staffPick));
    if (values.region && [...values.region].sort().join() !== [...current.region].sort().join()) body.append("region", values.region.join(","));
    if (values.harmonic !== undefined && values.harmonic !== current.harmonic) body.append("harmonic", String(values.harmonic))

    if (values.urls) {
        const cleaned = values.urls.map(u => u.trim()).filter(Boolean);
        const original = (current.urls ?? []).map(u => u.trim()).filter(Boolean);
        if (JSON.stringify(cleaned) !== JSON.stringify(original)) body.append("urls", JSON.stringify(cleaned));
    }
    try {
        const response = await $fetch(`/api/shop/items/${props.id}`, { method: "PATCH", body });
        await refreshNuxtData(["admin-shop-items", `admin-shop-item-${props.id}`, "shop-shelves", "shop-items", `item-${props.id}`]);
        manager.messageBox("Success!", `Item id ${response.id} edited successfully!`, { info: true });
        manager.close(props.instance.id);
    } catch (e: any) {
        manager.messageBox("Error!", e.data?.message ?? "Edit failed", { error: true });
    }
});
</script>

<template>
    <form class="content" v-if="admin" @submit.prevent="onSubmit">
        <div class="horizontal top">
            <ImageUpload :window-id="instance.id" :src="`/images/${item?.image}`" :error="errors.image"
                @image="(file) => setFieldValue('image', file)" />
            <div class="vertical fields">
                <template v-if="media != 'other'">
                    <label for="artist">Artist</label>
                    <input type="text" id="artist" v-model="artist" placeholder="Artist" />
                    <span class="error" v-if="errors.artist">{{ errors.artist }}</span>
                </template>

                <template v-if="media == 'other'">
                    <label for="album">Item name</label>
                    <input type="text" id="album" v-model="album" placeholder="Item name" />
                    <span class="error" v-if="errors.album">{{ errors.album }}</span>
                </template>
                <template v-else>
                    <label for="album">Album</label>
                    <input type="text" id="album" v-model="album" placeholder="Album" />
                    <span class="error" v-if="errors.album">{{ errors.album }}</span>
                </template>

                <template v-if="media != 'other'">
                    <label for="genre">Genre</label>
                    <input type="text" id="genre" v-model="genre" placeholder="Genre" list="genre-list" />
                    <datalist id="genre-list">
                        <option v-for="g in genres" :key="g" :value="g" />
                    </datalist>
                    <span class="error" v-if="errors.genre">{{ errors.genre }}</span>
                </template>

                <label for="media">Media</label>
                <select name="media" id="media" v-model="media">
                    <option value="cd">CD</option>
                    <option value="vinyl">Vinyl</option>
                    <option value="cassette">Cassette</option>
                    <option value="other">Other</option>
                </select>

                <label for="price">Price</label>
                <PriceInput id="price" v-model="price" />
                <span class="error" v-if="errors.price">{{ errors.price }}</span>

                <template v-if="media == 'other'">
                    <label for="maxQuantity">Max quantity per order</label>
                    <input type="number" min="1" id="maxQuantity" v-model.number="maxQuantity" />
                    <span class="error" v-if="errors.maxQuantity">{{ errors.maxQuantity }}</span>
                </template>

                <label>Regions</label>
                <MultiSelect v-model="region" :options="[
                    { value: 'eu', label: 'Europe' },
                    { value: 'na', label: 'North America' },
                    { value: 'sa', label: 'South America' },
                    { value: 'as', label: 'Asia' },
                    { value: 'af', label: 'Africa' },
                    { value: 'oc', label: 'Oceania' },
                ]" placeholder="No regions" />
                <span class="error" v-if="errors.region">{{ errors.region }}</span>

                <div class="horizontal">
                    <label class="checkbox">
                        <input type="checkbox" id="staffPick" name="staffPick" v-model="staffPick" />
                        Staff pick
                    </label>

                    <label class="checkbox">
                        <input type="checkbox" id="harmonic" name="harmonic" v-model="harmonic" />
                        Harmonic
                    </label>
                </div>
            </div>
        </div>
        <div class="vertical">
            <label for="description">Description</label>
            <textarea id="description" class="description" v-model="description" placeholder="Description"
                maxlength="2048"></textarea>

            <label>URLs</label>
            <template v-for="(_, i) in urls" :key="i">
                <div class="horizontal url-row">
                    <input v-model="urls![i]" type="text" inputmode="url" placeholder="https://..." />
                    <button type="button" v-if="i === urls!.length - 1" @click="addUrl"
                        title="Add another URL">+</button>
                    <button type="button" v-else @click="removeUrl(i)" title="Remove this URL">-</button>
                </div>
                <span class="error" v-if="errors[`urls[${i}]`]">{{ errors[`urls[${i}]`] }}</span>
            </template>
        </div>

        <!-- sticks to the bottom of the window, so the button is there without scrolling down to it -->
        <div class="submit-bar">
            <span class="hint" v-if="!canSubmit">Artist and genre are required</span>
            <span class="hint" v-else-if="!hasChanges">Nothing changed yet</span>
            <button type="submit"
                :disabled="isSubmitting || !hasChanges || !canSubmit">{{ isSubmitting ? "Saving..." : "Save" }}</button>
        </div>
    </form>
    <div v-else style="text-align: center;">
        <p>sorry, not admin :(</p>
    </div>
</template>

<style scoped>
.submit-bar {
    position: sticky;
    /* sticky counts from inside the window's 10px padding, this pulls it flush with the edge */
    bottom: -10px;
    margin: 0 -10px -10px -10px;
    padding: 8px 10px;

    display: flex;
    justify-content: end;
    align-items: center;
    gap: 8px;

    border-top: 2px solid var(--color-border-dark);
    background-color: var(--color-bg-light);

    .hint {
        flex: 1;
        font-size: 12px;
        color: var(--color-gray-dark);
    }
}

/* the image and the fields sit side by side, and stack once the window is too narrow for both */
.top {
    flex-wrap: wrap;
    gap: 10px !important;

    .fields {
        flex: 1 1 220px;
        min-width: 0;
    }
}

.url-row input {
    flex: 1;
    min-width: 0;
}

.description {
    min-height: 100px;
    max-height: 100px;

    width: 100%;
    min-width: 100%;
    max-width: 100%;
}

.fields {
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
}

.content {
    padding: 10px;
    gap: 5px;

    display: flex;
    flex-direction: column;

    height: 100%;
    overflow-y: auto;
}

.error {
    color: var(--color-accent-red, #c33);
    font-size: 0.85em;
}
</style>