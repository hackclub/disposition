<script lang="ts" setup>
import type { WindowInstance } from '~/types/window';
import type { Item } from '~/types/database';
import ItemCard from '~/components/cards/item.vue';

const props = defineProps<{ instance: WindowInstance, artist: string }>();
const { data } = await useFetch<Item[]>("/api/shop/artist", { query: { name: props.artist } });

const byMedia = computed(() => (data.value ?? []).reduce<Record<string, Item[]>>((groups, item) => {
    (groups[item.media] ??= []).push(item);
    return groups;
}, {}));
</script>

<template>
    <div class="content" v-if="data">
        <h1>{{ props.artist }}</h1>
        <div class="divider"></div>

        <p v-if="data.length === 0">No shop items found.</p>

        <template v-for="(items, media) in byMedia" :key="media">
            <h2>{{ media }}</h2>
            <div class="items">
                <ItemCard v-for="item in items" :key="item.id" :item="item"></ItemCard>
            </div>
        </template>
    </div>
</template>

<style scoped>
.content {
    display: flex;
    flex-direction: column;
    gap: 5px;
    align-items: start;

    padding: 10px;
    min-height: 0;
    max-height: 100%;
    overflow-y: auto;

    h1, h2 {
        margin: 0;
    }

    h2 {
        text-transform: capitalize;
    }
}

.divider {
    width: 100%;
    height: 2px;
    background-color: var(--color-border-dark);
}

.items {
    display: flex;
    flex-direction: row;
    flex-wrap: wrap;
    gap: 5px;
}
</style>
