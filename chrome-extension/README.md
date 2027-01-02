# Hermes Display — Chrome Extension (Quick Ask)

A minimal Manifest V3 Chrome extension that sends silent queries to your Hermes Display server via `POST /api/ask-hermes` — the same endpoint used by the website's **Ask Hermes** button.

## Install (unpacked)

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this `chrome-extension/` folder.

## Configuration

Click the toolbar icon → **⚙ Settings**:

- **Server URL**: your Hermes Display origin (e.g. `https://dash.furr.ai` or `http://localhost:8460`).
- **Username + Password**: a viewer account from `VIEWER_USERS` / `private/viewer_users.json`.
- **Token (optional)**: paste either the MCP bearer token from `private/auth_token` or a session token from `/auth/login`. A token overrides password auth.

Click **Save** to verify the connection, then type a question and press **Enter**. The extension submits an asynchronous job to `/api/ask-hermes` and polls `/api/ask-hermes/jobs/<id>`. Long tasks (media downloads, research) keep running on the server even if you close the popup; the TV dashboard updates through the normal JEV + Display Director pipeline and the final answer appears the next time the popup is open.
