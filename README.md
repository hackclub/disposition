# Disposition
![logo](app/assets/misc/wordmark.png)

Disposition is a YSWS platform for an upcoming event (called disposition xd)!!
You ship projects and we ship physical media (cds, vinyls and cassetes).

I think the edgier aesthetic of this website is pretty cool if you ask me :)

Also, even though i can't say that anyone would WANT to self host it, here are some instructions:

## Setup

1. install dependencies
```bash
bun i
```
2. [setup PostgreSQL](https://wiki.archlinux.org/title/PostgreSQL) and create a database for the project
3. edit the .env file according to ``.env.example``, then apply the schema
```bash
bun drizzle-kit migrate
```
4. start dev server
```bash
bun dev
```
5. enjoy!

## Production

1. build
```bash
bun run build
```
2. preview production build
```bash
bun run preview
```