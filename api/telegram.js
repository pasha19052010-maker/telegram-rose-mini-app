const BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
const WEBHOOK_SECRET = (process.env.TELEGRAM_WEBHOOK_SECRET || "").trim();
const ROSE_URL = (process.env.ROSE_APP_URL || "https://cute-rose.vercel.app").trim();

async function sendMessage(chatId, text, parseMode, replyMarkup) {
  const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      ...(parseMode ? { parse_mode: parseMode } : {}),
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
      disable_web_page_preview: true
    })
  });
  if (!response.ok) {
    const details = await response.text();
    throw new Error(`Telegram sendMessage failed: ${details}`);
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).send("Method not allowed");
  if (!BOT_TOKEN || !WEBHOOK_SECRET) return res.status(500).send("Bot is not configured");

  const suppliedSecret = req.headers["x-telegram-bot-api-secret-token"];
  if (suppliedSecret !== WEBHOOK_SECRET) return res.status(401).send("Unauthorized");

  const message = req.body && req.body.message;
  if (!message || !message.chat || !message.chat.id || typeof message.text !== "string") {
    return res.status(200).send("OK");
  }

  const command = message.text.trim().split(/\\s+/)[0].split("@")[0].toLowerCase();

  try {
    if (command === "/start" || command === "/help") {
      await sendMessage(
        message.chat.id,
        "Привет! 🌹\\n\\nОтправь /share, и я пришлю кнопку, которая откроет розу прямо внутри Telegram."
      );
    } else if (command === "/share") {
      await sendMessage(
        message.chat.id,
        "🌹 Это для тебя",
        undefined,
        {
          inline_keyboard: [[
            {
              text: "🌹 Это для тебя",
              web_app: { url: ROSE_URL }
            }
          ]]
        }
      );
    }
    return res.status(200).send("OK");
  } catch (error) {
    console.error(error);
    return res.status(200).send("OK");
  }
}
