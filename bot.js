const token =
  process.env.TELEGRAM_BOT_TOKEN ||
  "9186856881:AAGucTDTga-mlWl3wfEmRhZYmDqIfzODiBU";
const proxyEndpoint =
  process.env.COPYTEXT_PROXY_URL || "https://copytext.app/proxy.php";
const sessionCookie = process.env.COPYTEXT_COOKIE;

if (!token) {
  console.error(
    "Missing TELEGRAM_BOT_TOKEN. Create a bot with @BotFather and set this environment variable.",
  );
  process.exit(1);
}

const telegramApi = `https://api.telegram.org/bot${token}`;
let nextUpdateOffset = 0;

async function telegram(method, payload = {}) {
  const response = await fetch(`${telegramApi}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(65_000),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) {
    throw new Error(
      result.description || `Telegram API returned HTTP ${response.status}`,
    );
  }
  return result.result;
}

function findVideoUrl(text) {
  const match = text.match(/https?:\/\/[^\s<>]+/i);
  if (!match) return null;
  return match[0].replace(/[),.!?;]+$/, "");
}

function captionFrom(value, depth = 0) {
  if (depth > 5 || value == null) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
      return captionFrom(JSON.parse(trimmed), depth + 1);
    } catch {
      return trimmed;
    }
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const caption = captionFrom(item, depth + 1);
      if (caption) return caption;
    }
    return null;
  }
  if (typeof value === "object") {
    for (const key of [
      "caption",
      "description",
      "text",
      "transcription",
      "result",
      "data",
    ]) {
      if (Object.hasOwn(value, key)) {
        const caption = captionFrom(value[key], depth + 1);
        if (caption) return caption;
      }
    }
  }
  return null;
}

async function fetchCaption(videoUrl) {
  const endpoint = new URL(proxyEndpoint);
  endpoint.searchParams.set("url", videoUrl);
  endpoint.searchParams.set("lang", "en");

  const headers = { accept: "*/*", referer: "https://copytext.app/" };
  if (sessionCookie) headers.cookie = sessionCookie;

  const response = await fetch(endpoint, {
    headers,
    signal: AbortSignal.timeout(45_000),
  });
  const body = await response.text();
  if (!response.ok)
    throw new Error(`Caption service returned HTTP ${response.status}`);

  const caption = captionFrom(body);
  if (!caption)
    throw new Error("The caption service did not return caption text.");
  return caption;
}

async function sendLongText(chatId, text) {
  const payload = { chat_id: chatId, text };
  // Telegram's copy_text button has a hard 256-character limit.
  if (Array.from(text).length <= 256) {
    payload.reply_markup = {
      inline_keyboard: [[{ text: "Copy", copy_text: { text } }]],
    };
  }
  await telegram("sendMessage", payload);
}

async function handleMessage(message) {
  const chatId = message.chat.id;
  const text = message.text?.trim() || "";
  if (!text) {
    await telegram("sendMessage", {
      chat_id: chatId,
      text: "Send a public video link and I’ll try to get its caption.",
    });
    return;
  }
  if (
    /^\/start(?:@\w+)?(?:\s|$)/i.test(text) ||
    /^\/help(?:@\w+)?(?:\s|$)/i.test(text)
  ) {
    await telegram("sendMessage", {
      chat_id: chatId,
      text: "Send me a video link (for example, an Instagram Reel URL) and I’ll return the caption text.",
    });
    return;
  }

  const videoUrl = findVideoUrl(text);
  if (!videoUrl) {
    await telegram("sendMessage", {
      chat_id: chatId,
      text: "I couldn’t find a URL. Send a video link to get its caption.",
    });
    return;
  }

  await telegram("sendChatAction", { chat_id: chatId, action: "typing" });
  try {
    const caption = await fetchCaption(videoUrl);
    await sendLongText(chatId, caption);
  } catch (error) {
    console.error("Caption lookup failed:", error.message);
    await telegram("sendMessage", {
      chat_id: chatId,
      text: `I couldn’t retrieve a caption for that link. ${error.message}`,
    });
  }
}

async function poll() {
  console.log("Telegram caption bot is running.");
  while (true) {
    try {
      const updates = await telegram("getUpdates", {
        offset: nextUpdateOffset,
        timeout: 50,
        allowed_updates: ["message"],
      });
      for (const update of updates) {
        nextUpdateOffset = update.update_id + 1;
        if (update.message) await handleMessage(update.message);
      }
    } catch (error) {
      console.error("Polling error:", error.message);
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
  }
}

poll();
