const BOT_TOKEN = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
const WEBHOOK_SECRET = (process.env.TELEGRAM_WEBHOOK_SECRET || "").trim();
const MINI_APP_LINK = (process.env.TELEGRAM_MINI_APP_LINK || "https://t.me/RosivaBot?startapp").trim();

async function sendMessage(chatId, text, replyMarkup) {
  const response = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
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
        "Привет! 🌹\\n\\nОтправь /share, и я пришлю кнопку, которую можно переслать другому человеку. Она откроет розу внутри Telegram."
      );
    } else if (command === "/share") {
      await sendMessage(
        message.chat.id,
        "🌹 Это для тебя",
        {
          inline_keyboard: [[
            {
              text: "🌹 Это для тебя",
              url: MINI_APP_LINK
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
