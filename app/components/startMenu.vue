<script setup lang="ts">
import { APPS } from '~/utils/apps';
import { ICONS } from '~/registry/icons';
const { loggedIn, user } = await useUserSession()
const manager = useWindowManager();

const info = loggedIn.value && user.value?.slackId ? await getUserInfo(user.value.slackId) : undefined;
const launch = computed(() => pastLaunch());

function limit(source: string, max: number) {
	return source.length > max ? source.slice(0, max).trimEnd() + '...' : source
}
</script>

<template>

    <div class="startMenu">
        <AuthState v-slot="{ loggedIn, clear }">
            <div class="left">
                <div class="header">
                    <img src="~/assets/logos/disposition.png" alt="Disposition logo" />
                    <span>
                        <h1>Disposition</h1>
                        <p>a physical-media based ysws</p>
                    </span>
                </div>

                <div class="apps">
                    <template v-for="app in APPS">
                        <div v-if="!app.tool && !app.hidden && !(app.hiddenUntilLaunch && !launch) && !(app.hiddenAfterLaunch && launch) && !(app.hiddenUntilSignedIn && !loggedIn) && !(app.hiddenUnlessPermissions && !app.hiddenUnlessPermissions.some(perm => hasPermissions([perm])))" class="app" @click="manager.open(app.appId)">
                            <img :src="ICONS[app.appId]" />
                            <p>{{ app.title }}</p>
                        </div>
                    </template>
                </div>
            </div>

            <div class="right">
                <!-- here we can put some tool apps like dispover. not all of the tool apps tho -->
                <div v-if="loggedIn" class="menu-item" @click="manager.open('rigby')">Secret...</div>

                <div class="menu-item" @click="manager.open('run')">DispoRun</div>
                <div class="menu-item" @click="manager.open('winver')">DispoVer</div>

                <div v-if="loggedIn" class="menu-item" @click="clear">Log out</div>
                <div v-else class="menu-item" @click="manager.open('auth')">Log In</div>

                <div class="menu-profile">
                    <span v-if="loggedIn && info">
                        <b>{{ limit(user?.username!, 8) }}</b>
                        <img class="profile-pic" :src="info.imageUrl"></img>
                    </span>
                    <span v-else>
                        <b>Guest</b>
                        <img class="profile-pic" src="~/assets/misc/pfp.png"></img>
                    </span>
                </div>
            </div>
        </AuthState>
    </div>
</template>

<style scoped>
.profile-pic {
    height: 25px;
    width: 25px;
    object-fit: fill;
}

.startMenu {
    background: linear-gradient(0deg, var(--color-menu-gradient-top) 0%, var(--color-menu-gradient-bottom) 100%);
    border-top-left-radius: 5px;
    border-top-right-radius: 5px;
    border: 2px solid var(--color-border-dark);

    width: 350px;
    height: 450px;

    display: flex;
    flex-direction: row;
}

.left {
    height: 100%;
    width: 70%;

    padding: 2px;

    color: var(--color-white);

    display: flex;
    flex-direction: column;
}

.header {
    display: flex;
    flex-direction: row;
    gap: 5px;

    span {
        h1 {
            margin: 0;
            font-size: 26px;
        }

        p {
            margin: 0;
            font-size: 12px;
        }
    }

    img {
        height: 80px;
        width: 80px;
    }
}

.right {
    height: 100%;
    width: 35%;

    color: var(--color-white);

    display: flex;
    flex-direction: column;
    gap: 3px;
    align-items: center;
    justify-content: end;
    padding-bottom: 10px;
}

.menu-profile {
    display: flex;
    flex-direction: column;
    justify-items: center;
    align-items: center;
    padding: 2px;
    width: 90%;

    user-select: none;

    span {
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: center;
        width: 100%;
        gap: 6px;
    }
}

.menu-item {
    padding: 2px;
    width: 100%;
    text-align: center;
    transition: 0.2s;

    user-select: none;

    &:hover {
        /*font-size: larger;*/
        font-weight: bold;
        cursor: pointer;
    }
}

.apps {
    border: 2px solid var(--color-border-dark);
    background-color: var(--color-white);
    color: var(--color-black);
    display: flex;
    flex-direction: column;

    width: 95%;
    height: 80%;

    user-select: none;
    overflow-y: auto;
}

.app {
    display: flex;
    flex-direction: row;
    gap: 15px;

    margin: 0;
    font-size: 20px;

    padding: 5px;
    padding-left: 10px;
    justify-content: start;
    align-items: center;
    transition: 0.2s;

    user-select: none;

    p {
        margin: 0;
    }

    img {
        width: 30px;
        height: 30px;
    }

    &:hover {
        background-color: var(--color-gray-900);
        font-weight: bold;
        color: var(--color-white);
        cursor: pointer;
    }
}
</style>