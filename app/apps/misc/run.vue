<script setup lang="ts">
import { onMounted, nextTick } from "vue";
import Window from "~/components/window.vue"
import { APPS } from "~/utils/apps";
import type { WindowInstance } from "~/types/window";

const manager = useWindowManager();
const props = withDefaults(defineProps<{
    instance: WindowInstance
}>(), {
})
const launch = pastLaunch();
const { loggedIn, user } = useUserSession();
const admin = !!user.value?.permissions?.length; // any permission at all

function open(appId: string): boolean {
    if (!Object.keys(APPS).includes(appId)) return false;
    const app = APPS[appId];
    if (!admin) {
        if (app?.hiddenAfterLaunch && launch) return false;
        if (app?.hiddenUntilLaunch && !launch) return false;
        if (app?.hiddenUntilSignedIn && !loggedIn.value) return false;
    }

    manager.open(appId);
    return true;
}

function submit() {
    if (!query.value.trim()) return;
    if (open(query.value.trim())) {
        manager.close(props.instance.id);
    } else {
        manager.messageBox("Error!", "Couldn't open this app!", { error: true })
    }
}

const textbox = useTemplateRef<HTMLInputElement>('run-' + props.instance.id);
const query = ref("");
onMounted(async () => {
    await nextTick();
    textbox.value?.focus();
});
</script>

<template>
    <div class="content run-app">
        <div class="header">
            <div class="striped-bg">
                <img src="~/assets/logos/run.png" alt="Run Logo" class="logo" />
                <span>
                    <h2>DispoRun</h2>
                    <p>Type in the ID of any app and Disposition will open it for you.</p>
                </span>
            </div>

            <div class="spacer"></div>
        </div>

        <div class="main">
            <input type="text" :ref="'run-' + instance.id" placeholder="welcome" aria-label="App ID"
                autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go"
                @keydown.enter="submit" v-model="query" />
            <div class="buttons">
                <button @click="submit">OK</button>
                <button @click="manager.close(instance.id)">Cancel</button>
            </div>
        </div>
    </div>
</template>

<style scoped>
.main {
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.buttons {
    display: flex;
    flex-direction: row;
    gap: 5px;

    button {
        width: 100px;
    }
}

.logo {
    width: 83px;
    height: 46px;

    filter: drop-shadow(0 0 0.2rem var(--color-black));
}

.header {
    display: flex;
    flex-direction: column;

    font-family: 'Joan', serif;
    user-select: none;
}

.striped-bg {
    span {
        display: flex;
        justify-content: center;
        align-items: start;
        flex-direction: column;

        h2 {
            margin: 0;
            font-weight: normal;
            filter: drop-shadow(1px 1px 5px var(--color-black));
        }

        p {
            margin: 0;
            filter: drop-shadow(1px 1px 5px var(--color-black));
        }
    }

    width: 100%;

    background: repeating-linear-gradient(0deg,
        var(--color-gray-light) 0px,
        var(--color-gray-light) 6px,
        var(--color-gray-medium) 6px,
        var(--color-gray-medium) 7px);
    height: 80px;

    display: flex;
    flex-direction: row;
    justify-content: start;
    align-items: center;
    padding-left: 7px;
    gap: 2px;
}


.spacer {
    width: 100%;
    height: 12px;
    border: 1px solid var(--color-border-light);
    background-color: var(--color-panel-bg);
}

.content {
    display: flex;
    flex-direction: column;
}

.mobile-shell .mobile-app .run-app .main {
    flex: 1;
    justify-content: center;
    padding: 20px;
}

.mobile-shell .mobile-app .run-app .main input {
    width: 100%;
    min-height: 48px;
}

.mobile-shell .mobile-app .run-app .buttons {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
}

.mobile-shell .mobile-app .run-app .buttons button {
    width: auto;
    min-height: 44px;
}
</style>