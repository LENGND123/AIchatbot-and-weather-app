import { useEffect, useState } from 'react';
import { readWeatherHistory, rememberWeatherSearch, syncWeatherHistory } from '../lib/weatherHistory.js';
import { apiFetch } from '../lib/api.js';
import { loadSettings } from '../lib/storage.js';

const QUICK_CITIES = ['London', 'New Delhi', 'New York', 'Tokyo'];

function formatNumber(value, digits = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toFixed(digits) : '–';
}

function weatherEmoji(icon) {
  const code = String(icon || '').slice(0, 2);
  switch (code) {
    case '01':
      return String(icon).endsWith('n') ? '🌙' : '☀️';
    case '02':
      return '⛅';
    case '03':
    case '04':
      return '☁️';
    case '09':
    case '10':
      return '🌧️';
    case '11':
      return '⛈️';
    case '13':
      return '❄️';
    case '50':
      return '🌫️';
    default:
      return '🌤️';
  }
}

const Weatherr = () => {
  const [city, setCity] = useState(() => loadSettings().defaultCity || '');
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState(readWeatherHistory);

  useEffect(() => {
    let active = true;
    syncWeatherHistory().then(entries => { if (active) setHistory(entries); });
    return () => { active = false; };
  }, []);

  const fetchWeather = async (cityName) => {
    const query = String(cityName ?? city).trim();
    if (!query) {
      setError('Please enter a city name.');
      return;
    }
    if (loading) return;

    setLoading(true);
    setError('');

    try {
      const data = await apiFetch(`/api/weather?city=${encodeURIComponent(query)}`);
      setWeather(data);
      setHistory(rememberWeatherSearch(query));
      syncWeatherHistory().then(setHistory);
    } catch (err) {
      setError(err.message || 'Failed to fetch weather data. Please try again.');
      setWeather(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    fetchWeather();
  };

  return (
    <section className="card weather-card" aria-label="Weather">
      <div>
        <h2 className="panel-title">Weather</h2>
        <p className="muted small">Current conditions for any city</p>
      </div>

      <form className="weather-form" onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="weather-city">
          City
        </label>
        <input
          id="weather-city"
          className="field"
          type="text"
          placeholder="Enter city name"
          value={city}
          onChange={(event) => setCity(event.target.value)}
          maxLength={80}
          autoComplete="off"
        />
        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? 'Searching…' : 'Search'}
        </button>
      </form>

      <div className="quick-cities">
        {QUICK_CITIES.map((name) => (
          <button
            key={name}
            type="button"
            className="chip chip-sm"
            disabled={loading}
            onClick={() => {
              setCity(name);
              fetchWeather(name);
            }}
          >
            {name}
          </button>
        ))}
      </div>

      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
        </div>
      )}

      {loading && (
        <div className="weather-empty" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <p className="muted">Fetching weather data…</p>
        </div>
      )}

      {!loading && !weather && !error && (
        <div className="weather-empty">
          <div className="weather-empty-icon" aria-hidden="true">
            🌤️
          </div>
          <p className="muted">Search for a city to see its current weather.</p>
        </div>
      )}

      {!loading && weather && (
        <div className="weather-result" aria-live="polite">
          <div className="weather-main">
            <div className="weather-emoji" aria-hidden="true">
              {weatherEmoji(weather.icon)}
            </div>
            <div className="weather-place">
              <h3 className="weather-city">
                {weather.city}
                {weather.country ? `, ${weather.country}` : ''}
              </h3>
              <p className="weather-desc">
                {weather.weather}
                {weather.source === 'Open-Meteo' && (
                  <> · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></>
                )}
              </p>
            </div>
            <div className="weather-temp">
              {formatNumber(weather.temperature)}
              <span>°C</span>
            </div>
          </div>

          <div className="weather-stats">
            <div className="weather-stat">
              <span className="stat-label">Feels like</span>
              <span className="stat-value">{formatNumber(weather.feelsLike)}°C</span>
            </div>
            <div className="weather-stat">
              <span className="stat-label">Humidity</span>
              <span className="stat-value">{formatNumber(weather.humidity)}%</span>
            </div>
            <div className="weather-stat">
              <span className="stat-label">Wind</span>
              <span className="stat-value">{formatNumber(weather.windSpeed, 1)} m/s</span>
            </div>
          </div>
        </div>
      )}
      <div className="weather-history">
        <h3 className="panel-title">Weather history</h3>
        {history.length === 0 ? (
          <p className="muted small">Your searched cities will appear here.</p>
        ) : (
          <ul className="history-list">
            {history.map(entry => (
              <li key={entry.eventId} className="history-item">
                <button type="button" className="history-text" disabled={loading} onClick={() => {
                  setCity(entry.city);
                  fetchWeather(entry.city);
                }}>{entry.city}</button>
                {entry.pending && <span className="muted small">Local</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

export default Weatherr;
