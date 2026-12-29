import express from 'express';
import { createHash } from 'node:crypto';
import WeatherHistory from './models/WeatherHistory.js';
import cors from 'cors';
import axios from 'axios';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import User from './models/User.js';
import History from './models/History.js';
import { getMeteoWeather } from './weather-meteo.js';

dotenv.config({ quiet: true });

const app = express();
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

// Reuse the connection across requests in long-running and serverless processes.
let connectionPromise;
async function requireDatabase(req, res, next) {
  if (!process.env.MONGO_URI) {
    return res.status(503).json({ error: 'Database is not configured.' });
  }
  try {
    if (mongoose.connection.readyState !== 1) {
      connectionPromise ??= mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 })
        .finally(() => { connectionPromise = undefined; });
      await connectionPromise;
    }
    next();
  } catch {
    res.status(503).json({ error: 'Database is unavailable. Please try again.' });
  }
}

// === Middleware ===
const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean)
  : null;

app.use(
  cors({
    origin: allowedOrigins ?? true
  })
);
app.use(express.json({ limit: '1mb' }));

// === Gemini Chat Route ===


app.post('/api/chat', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required.' });
  }
  if (prompt.length > 8000) {
    return res.status(400).json({ error: 'Prompt is too long (max 8000 characters).' });
  }

  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'Gemini is not configured on the server.' });
    }
    const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    let result;
    try {
      result = await genAI.models.generateContent({ model: GEMINI_MODEL, contents: prompt });
    } catch (error) {
      // Retry transient service failures once with a lighter text model.
      const status = Number(error?.status || error?.code);
      const fallbackModel = process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
      if (status !== 503 || fallbackModel === GEMINI_MODEL) throw error;
      await new Promise(resolve => setTimeout(resolve, 500 + Math.random() * 500));
      result = await genAI.models.generateContent({ model: fallbackModel, contents: prompt });
    }
    const text = result.text?.trim();
    if (!text) {
      return res.status(502).json({ error: 'Gemini returned an empty response.' });
    }
    res.json({ response: text });
  } catch (error) {
    const message = error?.message || String(error);
    console.error('Gemini request failed', { status: error?.status || error?.code || 'unknown' });

    if (/leaked|API key|API_KEY_INVALID|PERMISSION_DENIED|UNAUTHENTICATED/i.test(message)) {
      return res.status(500).json({
        error:
          'Gemini API key is invalid or was reported as leaked. Create a new key at https://aistudio.google.com/apikey and update GEMINI_API_KEY in chatbot-backend/.env.'
      });
    }
    if (/not found|NOT_FOUND|no longer available/i.test(message)) {
      return res.status(500).json({
        error: `Gemini model "${GEMINI_MODEL}" is not available for this API key. Update GEMINI_MODEL in chatbot-backend/.env to a model available to your API key.`
      });
    }

    if (Number(error?.status || error?.code) === 503) {
      return res.status(503).json({ error: 'Gemini is temporarily unavailable. Please try again shortly.' });
    }
    if (error?.status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(message)) {
      return res.status(429).json({ error: 'Gemini quota exceeded. Check your API quota or try again later.' });
    }
    res.status(502).json({ error: 'Gemini AI failed to respond. Please try again.' });
  }
});

// === Weather Route ===
app.get('/api/weather', async (req, res) => {
  const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
  if (!city || city.length > 80) {
    return res.status(400).json({ error: 'Enter a city name of up to 80 characters.' });
  }

  if (process.env.WEATHER_API_KEY) {
    try {
      const { data } = await axios.get('https://api.openweathermap.org/data/2.5/weather', {
        params: { q: city, appid: process.env.WEATHER_API_KEY, units: 'metric' },
        timeout: 4000
      });
      return res.json({
        city: data.name,
        country: data.sys?.country ?? '',
        temperature: data.main.temp,
        feelsLike: data.main.feels_like,
        humidity: data.main.humidity,
        windSpeed: data.wind?.speed ?? null,
        weather: data.weather?.[0]?.description ?? '',
        icon: data.weather?.[0]?.icon ?? '',
        source: 'OpenWeather'
      });
    } catch (error) {
      // Invalid keys, unavailable service and unmatched cities can use the fallback.
      console.warn('OpenWeather unavailable', { status: error.response?.status ?? 'network' });
    }
  }

  try {
    const weather = await getMeteoWeather(city);
    if (!weather) return res.status(404).json({ error: `City "${city}" not found.` });
    return res.json(weather);
  } catch {
    console.error('Open-Meteo request failed');
    return res.status(502).json({ error: 'Weather is temporarily unavailable. Please try again.' });
  }
});

// Weather history belongs to a browser possessing its random private token.
// Store only a hash of the token in MongoDB.
function weatherOwner(req, res, next) {
  res.set('Cache-Control', 'no-store');
  const token = req.get('X-Weather-Client') || '';
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return res.status(400).json({ error: 'Invalid history token.' });
  }
  req.weatherOwnerHash = createHash('sha256').update(token).digest('hex');
  next();
}

app.get('/api/weather-history', weatherOwner, requireDatabase, async (req, res) => {
  try {
    const entries = await WeatherHistory.find({ ownerHash: req.weatherOwnerHash })
      .sort({ createdAt: -1 }).limit(30).select('eventId city createdAt -_id').lean();
    res.set('Cache-Control', 'no-store').json(entries);
  } catch {
    res.status(503).json({ error: 'Could not load weather history.' });
  }
});

app.post('/api/weather-history', weatherOwner, requireDatabase, async (req, res) => {
  const city = typeof req.body?.city === 'string' ? req.body.city.trim() : '';
  const eventId = typeof req.body?.eventId === 'string' ? req.body.eventId : '';
  if (!city || city.length > 80 || !/^[a-f0-9]{32}$/.test(eventId)) {
    return res.status(400).json({ error: 'Invalid history entry.' });
  }
  try {
    const entry = await WeatherHistory.findOneAndUpdate(
      { ownerHash: req.weatherOwnerHash, eventId },
      { $setOnInsert: { city, eventId, ownerHash: req.weatherOwnerHash } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    ).select('eventId city createdAt -_id').lean();
    res.set('Cache-Control', 'no-store').json(entry);
  } catch {
    res.status(503).json({ error: 'Could not save weather history.' });
  }
});

// === Database-backed routes ===
app.use(['/api/users', '/api/history'], requireDatabase);
app.use('/api/history', weatherOwner);

// === User Routes ===
app.post('/api/users', async (req, res) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    if (!name || !email) {
      return res.status(400).json({ error: 'Name and email are required.' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    // Demo sign-in: create the profile on first visit, otherwise return the existing one.
    const user = await User.findOneAndUpdate(
      { email },
      { $setOnInsert: { name, email } },
      { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true }
    );

    res.json({ message: 'User signed in successfully', user });
  } catch (err) {
    console.error('❌ User error:', err.message);
    res.status(500).json({ error: 'Could not save user.' });
  }
});

// Profiles are never listed publicly.
app.get('/api/users', (req, res) => res.status(403).json({ error: 'User listing is unavailable.' }));

// === History Routes ===
app.post('/api/history', async (req, res) => {
  try {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message) {
      return res.status(400).json({ error: 'Message is required.' });
    }
    const newHistory = new History({ message, ownerHash: req.weatherOwnerHash });
    await newHistory.save();
    res.status(201).json({ message: 'History saved', history: newHistory });
  } catch (err) {
    console.error('❌ History save error:', err.message);
    res.status(500).json({ error: 'Could not save history.' });
  }
});

app.get('/api/history', async (req, res) => {
  try {
    const history = await History.find({ ownerHash: req.weatherOwnerHash }).sort({ createdAt: -1 }).limit(100);
    res.json(history);
  } catch (err) {
    console.error('❌ History load error:', err.message);
    res.status(500).json({ error: 'Could not load history.' });
  }
});

app.delete('/api/history/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid history id.' });
    }
    const deleted = await History.findOneAndDelete({ _id: id, ownerHash: req.weatherOwnerHash });
    if (!deleted) {
      return res.status(404).json({ error: 'History item not found.' });
    }
    res.json({ message: 'History item deleted' });
  } catch (err) {
    console.error('❌ History delete error:', err.message);
    res.status(500).json({ error: 'Could not delete history item.' });
  }
});

app.delete('/api/history', async (req, res) => {
  try {
    await History.deleteMany({ ownerHash: req.weatherOwnerHash });
    res.json({ message: 'History cleared' });
  } catch (err) {
    console.error('❌ History clear error:', err.message);
    res.status(500).json({ error: 'Could not clear history.' });
  }
});

// === Misc Routes ===
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected'
  });
});

app.get('/', (req, res) => {
  res.send('Backend API is running');
});

// === 404 + Error Handlers ===
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found.' });
});

app.use((err, req, res, next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body.' });
  }
  console.error('❌ Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

export default app;
