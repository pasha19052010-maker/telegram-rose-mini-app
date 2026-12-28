const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET;
const SETUP_KEY = process.env.TELEGRAM_SETUP_KEY;
const WEBHOOK_BASE_URL = process.env.TELEGRAM_WEBHOOK_BASE_URL || "https://telegram-rose-mini-app.vercel.app";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).send("Method not allowed");
  if (!BOT_TOKEN || !WEBHOOK_SECRET || !SETUP_KEY) {
    return res.status(500).send("Set TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET and TELEGRAM_SETUP_KEY in Vercel.");
  }
  if (req.query.key !== SETUP_KEY) return res.status(401).send("Unauthorized");

  const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      url: WEBHOOK_BASE_URL.replace(/\/$/, "") + "/api/telegram",
      secret_token: WEBHOOK_SECRET,
      allowed_updates: ["message"]
    })
  });
  const result = await response.json();
  return res.status(response.ok ? 200 : 502).json(result);
}
