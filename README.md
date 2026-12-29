# AI Chatbot & Weather App

An AI chatbot with live weather built with **React (Vite)**, **Node.js/Express**, **MongoDB**, **Google Gemini AI** and **OpenWeatherMap**.

## Features

- Chat with Gemini AI (conversation is saved locally so it survives page changes)
- Search history saved in MongoDB — reuse, delete one, or clear all
- Live weather for any city (temperature, feels like, humidity, wind)
- Light / dark theme with a preference that is remembered
- Save the current conversation as a `.txt` file
- Simple demo sign-in (name + email profile stored in MongoDB)
- Responsive layout for desktop, tablet and mobile

## Project structure

```
.
├── chatbot/                 # React + Vite frontend
│   ├── src/
│   │   ├── components/      # Navbar, Home, Chat, Weatherr, Dashboard, Login, ...
│   │   ├── lib/             # api.js (fetch helper), storage.js (localStorage helpers)
│   │   ├── theme/           # ThemeProvider + theme context
│   │   ├── App.jsx          # Routes + app shell
│   │   ├── main.jsx         # Entry point
│   │   └── index.css        # All styles (theme tokens, responsive layout)
│   ├── index.html
│   ├── vite.config.js       # Dev proxy: /api -> http://localhost:3001
│   └── .env.example
└── chatbot-backend/         # Express REST API
    ├── models/User.js       # Mongoose User model
    ├── models/History.js    # Mongoose History model
    ├── server.js            # API routes
    ├── .env.example
    └── package.json
```

## Prerequisites

- Node.js 20+ (tested on Node 22)
- MongoDB running locally (`mongodb://127.0.0.1:27017/myDatabase`) or a MongoDB Atlas connection string
- A **Google AI Studio** API key — https://aistudio.google.com/apikey
- An **OpenWeatherMap** API key — https://openweathermap.org/api

## Setup

### 1. Backend

```bash
cd chatbot-backend
npm install
cp .env.example .env      # Windows: copy .env.example .env
# edit .env and fill in MONGO_URI, GEMINI_API_KEY, WEATHER_API_KEY
npm run dev               # or: npm start
```

The API runs at **http://localhost:3001**.

### 2. Frontend

```bash
cd chatbot
npm install
npm run dev
```

Open **http://localhost:5173**. In development, Vite proxies `/api` requests to `http://localhost:3001`, so no frontend env file is needed.

### 3. Production build

```bash
cd chatbot
# set VITE_API_URL to your deployed backend, e.g. https://your-api.onrender.com
npm run build             # output in dist/
```

## Environment variables

### `chatbot-backend/.env`

| Variable | Required | Description |
| --- | --- | --- |
| `MONGO_URI` | Yes | MongoDB connection string |
| `PORT` | No | API port (default `3001`) |
| `GEMINI_API_KEY` | Yes | Google Gemini API key |
| `GEMINI_MODEL` | No | Gemini model (default `gemini-3.8-flash`) |
| `WEATHER_API_KEY` | Yes | OpenWeatherMap API key |
| `CLIENT_ORIGIN` | No | Comma-separated allowed frontend origins (default: any) |

### `chatbot/.env` (optional)

| Variable | Description |
| --- | --- |
| `VITE_API_URL` | Backend base URL for production builds (empty in dev) |
| `VITE_PROXY_TARGET` | Dev proxy target (default `http://localhost:3001`) |

## API endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server + database status |
| `POST` | `/api/chat` | Body `{ prompt }` → `{ response }` (Gemini) |
| `GET` | `/api/weather?city=London` | Current weather for a city |
| `POST` | `/api/users` | Body `{ name, email }` → create/find demo profile |
| `GET` | `/api/users` | List users |
| `GET` | `/api/history` | List saved prompts (newest first) |
| `POST` | `/api/history` | Body `{ message }` → save a prompt |
| `DELETE` | `/api/history/:id` | Delete one saved prompt |
| `DELETE` | `/api/history` | Clear all saved prompts |

## Important: API keys

The original version of this project had the Gemini and OpenWeatherMap keys **hardcoded in `server.js` and committed to GitHub**, so Google flagged the Gemini key as leaked and it no longer works.

1. Create a **new Gemini API key** at https://aistudio.google.com/apikey.
2. (Recommended) Create a new OpenWeatherMap key too.
3. Put the new keys in `chatbot-backend/.env` — never in source code.
4. Keep `.env` out of git (it is ignored by `.gitignore`).

If you already pushed real keys, revoke the old ones in the respective dashboards.

## Notes

- Gemini 1.5 models (`gemini-1.5-flash`) were shut down in September 2025 — the backend now uses the official `@google/genai` SDK with a current model (`gemini-3.8-flash` by default, configurable via `GEMINI_MODEL`).
- Chat messages are rendered as plain text, not HTML, to prevent XSS.

## Deploy on Vercel

Import this repository into Vercel with the **root directory** set to the repository root. The included vercel.json builds the frontend and routes API requests to the serverless function.

In Project Settings → Environment Variables, set GEMINI_API_KEY and WEATHER_API_KEY on the server. Set MONGO_URI for profile and history storage. Optionally set GEMINI_MODEL to a model available to your key. Keep these values out of Git and redeploy after changing them. Leave VITE_API_URL unset for the single-project deployment. If using a separate backend, set it to that backend's public URL before building.

For local development, copy chatbot-backend/.env.example to chatbot-backend/.env and fill in real values. Install dependencies in each folder, then run npm run dev in each folder. Test the API at /api/health. Chat can run without MongoDB or weather credentials. Those features require their respective settings.

Run npm test from the root to check API validation and missing-configuration responses. Run npm run build to check the frontend after installing both folders' dependencies.
