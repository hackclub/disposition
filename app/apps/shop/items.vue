<script lang="ts" setup>
import type { WindowInstance } from '~/types/window';
import type { Item } from '~/types/database';
import ItemCard from '~/components/cards/item.vue';

const { read } = useConfiguration("shop");

const REGIONS = [
    { label: "All regions", code: undefined },
    { label: "Europe", code: "eu" },
    { label: "North America", code: "na" },
    { label: "South America", code: "sa" },
    { label: "Asia", code: "as" },
    { label: "Africa", code: "af" },
    { label: "Oceania", code: "oc" },
] as const;

const savedRegion = read("region");
const selectedRegion = ref<string | undefined>(REGIONS.find(r => r.label === savedRegion)?.code);
const price = ref<"ascending" | "descending">("ascending");

const props = defineProps<{ instance: WindowInstance }>();
const { data } = await useFetch<Item[]>(`/api/shop/items`, { key: "shop-items" });

const visibleItems = computed(() => {
    const region = selectedRegion.value;

    return (data.value ?? [])
        .filter(item => !region || item.region.includes(region))
        .sort((a, b) =>
            price.value === "ascending" ? a.price - b.price : b.price - a.price
        );
});
</script>

<template>
    <div class="content" v-if="data">
        <h1>All items</h1>
        <div class="divider"></div>

        <div class="filters">
            <label>Region
                <select v-model="selectedRegion">
                    <option v-for="r in REGIONS" :key="r.label" :value="r.code">{{ r.label }}</option>
                </select>
            </label>

            <label>Sort by
                <select v-model="price">
                    <option value="ascending">Ascending</option>
                    <option value="descending">Descending</option>
                </select>
            </label>
        </div>

        <p v-if="visibleItems.length === 0">No shop items found.</p>
        <div class="items" v-else>
            <ItemCard v-for="item in visibleItems" :key="item.id" :item="item" />
        </div>
    </div>
    <div class="content" v-else>
        <p>Error fetching shop data :(</p>
    </div>
</template>

<style scoped>
.content {
    display: flex;
    flex-direction: column;
    gap: 5px;
    align-items: start;

    height: 100%;
    min-height: 0;
    box-sizing: border-box;
    overflow-y: auto;

    padding: 10px;

    h1 {
        margin: 0;
    }
}

.filters {
    display: flex;
    flex-direction: row;
    gap: 5px;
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