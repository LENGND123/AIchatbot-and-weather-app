import axios from 'axios';

// Open-Meteo provides a keyless non-commercial fallback.
// Weather codes follow the WMO interpretation table.
function condition(code, isDay) {
  const suffix = isDay ? 'd' : 'n';
  if (code === 0) return ['clear sky', '01' + suffix];
  if (code === 1) return ['mainly clear', '02' + suffix];
  if (code === 2) return ['partly cloudy', '02' + suffix];
  if (code === 3) return ['overcast', '04' + suffix];
  if ([45, 48].includes(code)) return ['fog', '50' + suffix];
  if ([51, 53, 55, 56, 57].includes(code)) return ['drizzle', '09' + suffix];
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return ['rain', '10' + suffix];
  if ([71, 73, 75, 77, 85, 86].includes(code)) return ['snow', '13' + suffix];
  if ([95, 96, 99].includes(code)) return ['thunderstorm', '11' + suffix];
  return ['unknown conditions', '03' + suffix];
}

export async function getMeteoWeather(city) {
  const geo = await axios.get('https://geocoding-api.open-meteo.com/v1/search', {
    params: { name: city, count: 1, language: 'en', format: 'json' },
    timeout: 4000
  });
  const place = geo.data.results?.[0];
  if (!place) return null;
  const forecast = await axios.get('https://api.open-meteo.com/v1/forecast', {
    params: {
      latitude: place.latitude,
      longitude: place.longitude,
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m',
      wind_speed_unit: 'ms'
    },
    timeout: 4000
  });
  const current = forecast.data.current;
  if (!current || !Number.isFinite(current.temperature_2m)) throw new Error('Invalid weather response');
  const [weather, icon] = condition(current.weather_code, current.is_day === 1);
  return {
    city: place.name,
    country: place.country_code || '',
    temperature: current.temperature_2m,
    feelsLike: current.apparent_temperature,
    humidity: current.relative_humidity_2m,
    windSpeed: current.wind_speed_10m,
    weather,
    icon,
    source: 'Open-Meteo'
  };
}
