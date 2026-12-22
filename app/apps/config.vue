<script setup lang="ts">
const currentTab = ref('general');

const { read, write } = useConfiguration("settings");

function save(key: string, value: any) {
    write(key, value);
}

const manager = useWindowManager();
const { loggedIn } = useUserSession();

const showBuddies = ref(read("showBuddies"));
const streamerMode = ref(read("streamerMode"));
const showSnow = ref(read("showSnow"));

function resetOnboarding() {
    manager.dialogBox("Redo onboarding?", "Do you want to go through onboarding again? Your account, profile and projects stay as they are.", async (result: boolean) => {
        if (!result) return;
        const body = new FormData();
        body.append("onboardedAt", "");

        try {
            await $fetch("/api/user", { method: "PATCH", body });
            manager.open("onboarding");
        } catch (error: any) {
            console.error(error);
            await manager.messageBox(
                "Error!",
                `There was an error resetting your onboarding:\n${error?.data?.message ?? error?.message ?? "unknown error"}`,
                { error: true }
            );
        }
    }, { question: true });
}

// wallpaper stuff //
const fileInput = ref<HTMLInputElement | null>(null);
const isDragging = ref(false);

function onFileSelected(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (file) handleImageFile(file);
}

function onDrop(e: DragEvent) {
    isDragging.value = false;
    const file = e.dataTransfer?.files?.[0];
    if (file) handleImageFile(file);
}

function handleImageFile(file: File) {
    if (!file.type.startsWith("image/")) {
        alert("Not an image file :(");
        return;
    }

    const reader = new FileReader();
    reader.onload = () => {
        save("wallpaperSource", reader.result as string); // this IS the base64 data URL
    };
    reader.readAsDataURL(file);
}
</script>

<template>
    <div class="content">
        <div class="header">
            <div class="striped-bg">
                <img src="~/assets/logos/config.png" alt="DispoConfig Logo" class="logo" />
                <span>
                    <h2>DispoConfig</h2>
                    <p>Push all the buttons you want!</p>
                </span>
            </div>

            <div class="tabs">
                <button :class="{ active: currentTab === 'general' }" @click="currentTab = 'general'">General</button>
                <button :class="{ active: currentTab === 'appearance' }"
                    @click="currentTab = 'appearance'">Appearance</button>
            </div>
            <div class="spacer"></div>
        </div>

        <div class="main">
            <div v-if="currentTab == 'general'">
                <label>
                    <input type="checkbox" v-model="showBuddies" @change="save('showBuddies', showBuddies)" />
                    Show desktop buddies
                </label>

                <label>
                    <input type="checkbox" v-model="streamerMode" @change="save('streamerMode', streamerMode)" />
                    Streamer mode
                </label>

                <div class="general-actions">
                    <button @click="manager.open('cutscene')">Watch the intro cutscene again</button>
                    <button v-if="loggedIn && pastLaunch()" @click="resetOnboarding">Redo onboarding</button>
                    <button v-if="loggedIn" @click="navigateTo('/oauth', { external: true })">Reauthenticate with Hack
                        Club Auth</button>
                    <button v-if="loggedIn" @click="navigateTo('/oauth-hackatime', { external: true })">Reauthenticate
                        with Hackatime</button>
                </div>
            </div>

            <div v-if="currentTab == 'appearance'" class="appearance">
                <span class="wallpaper">
                    <h2>Wallpaper</h2>
                    <p>Add a little spark to your desktop when browsing through Disposition :)</p>

                    <button v-if="read('wallpaperSource') != '/wallpaper/default.png'"
                        @click="write('wallpaperSource', '/wallpaper/default.png')">Restore default wallpaper</button>

                    <button @click="fileInput!.click()">Upload from files</button>
                    <input ref="fileInput" type="file" accept="image/*" style="display: none"
                        @change="onFileSelected" />

                    <div class="drag-and-drop" :class="{ dragging: isDragging }" @dragover.prevent="isDragging = true"
                        @dragleave.prevent="isDragging = false" @drop.prevent="onDrop">
                        <p>Or drag and drop your image in here</p>
                    </div>
                </span>

                <div class="divider"></div>

                <label>
                    <input type="checkbox" v-model="showSnow" @change="save('showSnow', showSnow)" />
                    Show snow effect
                </label>
            </div>
        </div>
    </div>
</template>

<style scoped>
.appearance {
    display: flex;
    flex-direction: column;
    gap: 5px;
}

.divider {
    width: 100%;
    height: 1px;
    background-color: var(--color-gray-medium);
}

.main {
    padding: 10px;
}

.general-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 7px;
    margin-top: 10px;
}

.wallpaper {
    display: flex;
    flex-direction: column;
    gap: 7px;

    h2 {
        margin: 0;
    }

    p {
        margin: 0;
    }
}

.drag-and-drop {
    background-color: var(--color-bg-light);
    border: 1px solid var(--color-border-dark);

    display: flex;
    justify-content: center;
    align-items: center;

    height: 100px;

    p {
        color: var(--color-text-hint);
    }

    user-select: none;
}

.tabs {
    display: flex;
    flex-direction: row;
    gap: 5px;
    padding-left: 5px;

    button {
        height: 26px;
        padding: 0 12px;
        font-size: 13px;
        background-color: var(--color-bg-light);
        border: 1px solid var(--color-border-light);
        border-bottom: none;
        border-radius: 0;
        border-top-left-radius: 5px;
        border-top-right-radius: 5px;

        user-select: none;
        cursor: pointer;

        &.active {
            border-color: var(--color-border-dark);
            font-weight: 700;
        }
    }
}

.logo {
    width: 25px;
    height: 60px;

    filter: drop-shadow(0 0 0.2rem var(--color-black));
}

.header {
    background: repeating-linear-gradient(0deg,
            var(--color-gray-light) 0px,
            var(--color-gray-light) 6px,
            var(--color-gray-medium) 6px,
            var(--color-gray-medium) 7px);

    display: flex;
    flex-direction: column;

    h2 {
        font-weight: normal;
    }

    font-family: 'Joan',
    serif;
    user-select: none;
}

.striped-bg {
    width: 100%;
    height: 80px;

    display: flex;
    flex-direction: row;
    justify-content: start;
    align-items: center;
    padding-left: 7px;
    gap: 2px;

    span {
        display: flex;
        justify-content: center;
        align-items: start;
        flex-direction: column;

        p {
            margin: 0;
            filter: drop-shadow(1px 1px 5px var(--color-black));
        }

        h2 {
            margin: 0;
            font-weight: normal;
            filter: drop-shadow(1px 1px 5px var(--color-black));
        }
    }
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
</style>