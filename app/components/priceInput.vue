<script setup lang="ts">
// a price field that takes coins, dollars or hours and always hands back whole coins
const props = defineProps<{ id?: string }>();
const coins = defineModel<number | undefined>();

const unit = ref<PriceUnit>("coins");
const amount = ref<number | undefined>(coins.value);

// typing in any unit writes the converted coin price back
watch(amount, (value) => {
    coins.value = typeof value === "number" && !Number.isNaN(value) ? toCoins(value, unit.value) : undefined;
});

// switching units keeps the price and shows it in the new unit
watch(unit, (next) => {
    if (coins.value != null) amount.value = fromCoins(coins.value, next);
});

// the price changed from outside (the form was reset or prefilled)
watch(coins, (value) => {
    const typed = typeof amount.value === "number" ? toCoins(amount.value, unit.value) : undefined;
    if (value !== typed) amount.value = value == null ? undefined : fromCoins(value, unit.value);
});

const summary = computed(() => {
    const c = coins.value ?? 0;
    return `${c} coins · $${fromCoins(c, "usd").toFixed(2)} · ${fromCoins(c, "hours")} hours`;
});
</script>

<template>
    <div class="price-input">
        <div class="row">
            <input type="number" :id="props.id" :min="0" :step="unit === 'coins' ? 1 : 'any'"
                v-model.number="amount" :placeholder="unit === 'usd' ? 'Price in $' : 'Price'" />
            <select v-model="unit" aria-label="Price unit">
                <option value="coins">coins</option>
                <option value="usd">USD</option>
                <option value="hours">hours</option>
            </select>
        </div>
        <footer>{{ summary }}</footer>
    </div>
</template>

<style scoped>
.price-input {
    display: flex;
    flex-direction: column;
    gap: 3px;
}

.row {
    display: flex;
    gap: 3px;

    input {
        flex: 1;
        min-width: 0;
    }
}

footer {
    font-size: 12px;
    color: var(--color-gray-dark);
}
</style>
