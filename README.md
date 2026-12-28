# Telegram video caption bot

This Node.js bot accepts a video URL in Telegram and asks the CopyText proxy for its English caption.

## Setup

1. Create a bot with Telegram's `@BotFather` and copy its token.
2. Set `TELEGRAM_BOT_TOKEN` in your environment.
3. If CopyText requires the browser session from your request, set `COPYTEXT_COOKIE` to a current cookie value. Keep it private and out of source control. The bot uses no browser-only headers.
4. Start the bot:

```powershell
$env:TELEGRAM_BOT_TOKEN = "your-telegram-bot-token"
# Optional, only if the proxy requires an authenticated CopyText session:
$env:COPYTEXT_COOKIE = "ctsess=your-current-session-value"
npm start
```

The bot uses Telegram long polling and Node.js 18 or newer. It does not need external npm packages.

## Use

Open the bot, press **Start**, then send a public video link. The bot replies with the caption text or a service error. The proxy URL can be overridden with `COPYTEXT_PROXY_URL`.

The `ctsess` value in a copied browser request can expire. Do not publish it or commit it to Git; create a new session cookie if the endpoint requires one.
