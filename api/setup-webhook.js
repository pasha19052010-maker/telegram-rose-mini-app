const BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || "").replace(/\\s+/g, "");
const WEBHOOK_SECRET = (process.env.TELEGRAM_WEBHOOK_SECRET || "").trim();
const SETUP_KEY = (process.env.TELEGRAM_SETUP_KEY || "").trim();
const WEBHOOK_BASE_URL = (
  process.env.TELEGRAM_WEBHOOK_BASE_URL || "https://telegram-rose-mini-app.vercel.app"
).trim();

async function telegramRequest(method, body) {
  const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("Telegram returned an unreadable response.");
  }

  return { httpOk: response.ok, result };
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).send("Method not allowed");

  if (!BOT_TOKEN || !WEBHOOK_SECRET || !SETUP_KEY) {
    return res.status(500).json({
      ok: false,
      stage: "configuration",
      message: "Vercel must contain TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and TELEGRAM_SETUP_KEY."
    });
  }

  if (req.query.key !== SETUP_KEY) {
    return res.status(401).json({ ok: false, message: "Unauthorized setup key." });
  }

  let baseUrl;
  try {
    baseUrl = new URL(WEBHOOK_BASE_URL);
  } catch {
    return res.status(500).json({
      ok: false,
      stage: "configuration",
      message: "TELEGRAM_WEBHOOK_BASE_URL is not a valid URL."
    });
  }

  if (baseUrl.protocol !== "https:") {
    return res.status(500).json({
      ok: false,
      stage: "configuration",
      message: "TELEGRAM_WEBHOOK_BASE_URL must use HTTPS."
    });
  }

  try {
    const me = await telegramRequest("getMe");
    if (!me.httpOk || !me.result.ok) {
      return res.status(502).json({
        ok: false,
        stage: "token_validation",
        message: "Telegram rejected TELEGRAM_BOT_TOKEN. Replace its Value with the current token from BotFather, without spaces, then redeploy.",
        telegram_error_code: me.result.error_code || null
      });
    }

    const webhookUrl = baseUrl.toString().replace(/\/$/, "") + "/api/telegram";
    const webhook = await telegramRequest("setWebhook", {
      url: webhookUrl,
      secret_token: WEBHOOK_SECRET,
      allowed_updates: ["message"]
    });

    if (!webhook.httpOk || !webhook.result.ok) {
      return res.status(502).json({
        ok: false,
        stage: "webhook_registration",
        bot_username: me.result.result.username,
        webhook_url: webhookUrl,
        telegram_error_code: webhook.result.error_code || null,
        message: webhook.result.description || "Telegram could not register the webhook."
      });
    }

    return res.status(200).json({
      ok: true,
      bot_username: me.result.result.username,
      webhook_url: webhookUrl,
      message: "Telegram webhook successfully registered."
    });
  } catch (error) {
    console.error("Telegram webhook setup failed:", error.message);
    return res.status(502).json({
      ok: false,
      stage: "network",
      message: "Could not contact Telegram. Try again."
    });
  }
}
