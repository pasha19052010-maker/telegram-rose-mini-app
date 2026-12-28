# Telegram Rose Mini App

A small Telegram Mini App that draws a rose-shaped bloom using repeated Russian text: **«для тебя»**.

## Run locally

Open `index.html` in a browser, or serve this folder with any static file server.

## Deploy

Deploy the repository as a static site on Vercel (or another static host). No build command is required; the output directory is the repository root.

## Connect to Telegram

1. Create a bot with **@BotFather** and keep its token private.
2. Deploy this project and copy the public HTTPS URL.
3. In BotFather, configure the bot's Mini App / web app button to use that URL.
4. Open the bot in Telegram and launch the app.

The bot token is not needed by this frontend and must never be committed to this repository.

## Telegram bot: send a hidden clickable rose message

The Vercel API routes let `@RosivaBot` send a message whose visible text is **🌹 Это для тебя** and whose text itself opens the rose page. In the bot chat, send `/share`, then forward the bot's message to the person you want.

Configure these Environment Variables in Vercel (Project → Settings → Environment Variables):

- `TELEGRAM_BOT_TOKEN` — token from @BotFather (keep it secret).
- `TELEGRAM_WEBHOOK_SECRET` — a random secret string (1–256 characters; use letters and numbers).
- `TELEGRAM_SETUP_KEY` — a different random secret used only once to configure the webhook.
- `ROSE_APP_URL` — optional; defaults to `https://cute-rose.vercel.app`. This is the destination opened by the clickable message.
- `TELEGRAM_WEBHOOK_BASE_URL` — optional; defaults to `https://telegram-rose-mini-app.vercel.app`. This must be the public Vercel domain that hosts `/api/telegram`.

After adding the variables, redeploy the project. Then open this URL once, replacing `YOUR_SETUP_KEY` with the value you set:

```
https://telegram-rose-mini-app.vercel.app/api/setup-webhook?key=YOUR_SETUP_KEY
```

A successful response contains `"ok": true`. Then open @RosivaBot and send `/start`, followed by `/share`.

**Important:** Vercel Deployment Protection must allow Telegram to reach `/api/telegram` without a Vercel login page. Do not put the bot token in GitHub or share it in chat. Anyone who receives the bot's `/share` message can forward it; the bot cannot initiate a private conversation with people who have never opened it.
