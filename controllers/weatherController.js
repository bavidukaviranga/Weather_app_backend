import axios from 'axios';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// In-memory cache
const cache = {
  weather: new Map(),
  comfortIndex: null,
  lastUpdated: null
};

const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

/**
 * Custom Comfort Index Algorithm
 * 
 * Formula: Comfort Index = (T_score * 0.4) + (H_score * 0.3) + (W_score * 0.2) + (C_score * 0.1)
 * 
 * Where:
 * - T_score: Temperature Score (0-100)
 *   Optimal: 20-25°C (68-77°F) = 100 points
 *   Decreases linearly outside this range
 * 
 * - H_score: Humidity Score (0-100)
 *   Optimal: 40-60% = 100 points
 *   Uncomfortable at extremes (<30% or >70%)
 * 
 * - W_score: Wind Speed Score (0-100)
 *   Optimal: 0-15 km/h = 100 points
 *   Strong winds reduce comfort
 * 
 * - C_score: Cloudiness Score (0-100)
 *   Partial clouds (30-70%) = 100 points
 *   Too clear or too cloudy is less ideal
 * 
 * Reasoning:
 * Temperature is weighted highest (40%) as it's the most impactful on comfort.
 * Humidity is second (30%) as it affects how temperature feels.
 * Wind speed (20%) impacts perceived temperature and general comfort.
 * Cloudiness (10%) has minimal impact but affects mood and UV exposure.
 */

// Calculate individual component scores
function calculateTemperatureScore(tempCelsius) {
  const optimal = 22.5; // midpoint of 20-25°C
  const range = 5;
  
  if (tempCelsius >= 20 && tempCelsius <= 25) {
    return 100;
  }
  
  const distance = Math.abs(tempCelsius - optimal);
  const score = Math.max(0, 100 - (distance * 5)); // Decrease by 5 points per degree away from optimal
  return score;
}

function calculateHumidityScore(humidity) {
  if (humidity >= 40 && humidity <= 60) {
    return 100;
  }
  
  if (humidity < 40) {
    return Math.max(0, 100 - ((40 - humidity) * 2));
  }
  
  if (humidity > 60) {
    return Math.max(0, 100 - ((humidity - 60) * 2));
  }
  
  return 50;
}

function calculateWindScore(windSpeedMs) {
  const windSpeedKmh = windSpeedMs * 3.6;
  
  if (windSpeedKmh <= 15) {
    return 100;
  }
  
  return Math.max(0, 100 - ((windSpeedKmh - 15) * 2));
}

function calculateCloudinessScore(cloudiness) {
  if (cloudiness >= 30 && cloudiness <= 70) {
    return 100;
  }
  
  if (cloudiness < 30) {
    return 70 + cloudiness;
  }
  
  if (cloudiness > 70) {
    return Math.max(0, 170 - cloudiness);
  }
  
  return 50;
}

function calculateComfortIndex(weatherData) {
  const tempCelsius = weatherData.main.temp - 273.15; // Convert from Kelvin
  const humidity = weatherData.main.humidity;
  const windSpeed = weatherData.wind.speed;
  const cloudiness = weatherData.clouds.all;
  
  const tempScore = calculateTemperatureScore(tempCelsius);
  const humidityScore = calculateHumidityScore(humidity);
  const windScore = calculateWindScore(windSpeed);
  const cloudinessScore = calculateCloudinessScore(cloudiness);
  
  const comfortIndex = (
    tempScore * 0.4 +
    humidityScore * 0.3 +
    windScore * 0.2 +
    cloudinessScore * 0.1
  );
  
  return {
    comfortIndex: Math.round(comfortIndex * 10) / 10, // Round to 1 decimal
    breakdown: {
      temperature: Math.round(tempScore),
      humidity: Math.round(humidityScore),
      windSpeed: Math.round(windScore),
      cloudiness: Math.round(cloudinessScore)
    }
  };
}

// Fetch weather data for a single city
async function fetchCityWeather(cityCode, apiKey) {
  const cacheKey = `city_${cityCode}`;
  const cached = cache.weather.get(cacheKey);
  
  if (cached && (Date.now() - cached.timestamp < CACHE_DURATION)) {
    cached.cacheStatus = 'HIT';
    return cached;
  }
  
  const url = `https://api.openweathermap.org/data/2.5/weather?id=${cityCode}&appid=${apiKey}`;
  
  try {
    const response = await axios.get(url);
    const data = {
      raw: response.data,
      timestamp: Date.now(),
      cacheStatus: 'MISS'
    };
    
    cache.weather.set(cacheKey, data);
    return data;
  } catch (error) {
    console.error(`Error fetching weather for city ${cityCode}:`, error.message);
    throw error;
  }
}

// Main controller to get all weather data with comfort index
export async function getWeatherComfortIndex(req, res) {
  try {
    const apiKey = process.env.OPENWEATHER_API_KEY;
    console.log('OpenWeather API Key:', apiKey ? `${apiKey.substring(0, 5)}...${apiKey.substring(apiKey.length - 5)}` : 'NOT SET');
    
    if (!apiKey) {
      return res.status(500).json({
        message: 'OpenWeatherMap API key not configured'
      });
    }
    
    // Check if we have a valid cached result
    if (cache.comfortIndex && cache.lastUpdated && 
        (Date.now() - cache.lastUpdated < CACHE_DURATION)) {
      return res.json({
        ...cache.comfortIndex,
        cacheStatus: 'HIT',
        cachedAt: new Date(cache.lastUpdated).toISOString()
      });
    }
    
    // Read cities from JSON file
    const citiesPath = path.join(__dirname, '../data/cities.json');
    const citiesData = await fs.readFile(citiesPath, 'utf8');
    const cities = JSON.parse(citiesData);
    
    // Fetch weather data for all cities
    const weatherPromises = cities.map(city => 
      fetchCityWeather(city.CityCode, apiKey)
        .then(data => ({
          city: city.CityName,
          country: city.Country,
          cityCode: city.CityCode,
          weather: data.raw,
          cacheStatus: data.cacheStatus
        }))
        .catch(error => null)
    );
    
    const weatherResults = await Promise.all(weatherPromises);
    const validResults = weatherResults.filter(r => r !== null);
    
    // Calculate comfort index for each city
    const citiesWithComfort = validResults.map(result => {
      const comfort = calculateComfortIndex(result.weather);
      const tempCelsius = result.weather.main.temp - 273.15;
      
      return {
        city: result.city,
        country: result.country,
        cityCode: result.cityCode,
        weather: {
          description: result.weather.weather[0].description,
          main: result.weather.weather[0].main,
          icon: result.weather.weather[0].icon,
          temperature: {
            celsius: Math.round(tempCelsius * 10) / 10,
            fahrenheit: Math.round((tempCelsius * 9/5 + 32) * 10) / 10,
            kelvin: result.weather.main.temp
          },
          feelsLike: {
            celsius: Math.round((result.weather.main.feels_like - 273.15) * 10) / 10,
            fahrenheit: Math.round(((result.weather.main.feels_like - 273.15) * 9/5 + 32) * 10) / 10
          },
          humidity: result.weather.main.humidity,
          pressure: result.weather.main.pressure,
          windSpeed: {
            ms: result.weather.wind.speed,
            kmh: Math.round(result.weather.wind.speed * 3.6 * 10) / 10
          },
          cloudiness: result.weather.clouds.all,
          visibility: result.weather.visibility
        },
        comfortIndex: comfort.comfortIndex,
        comfortBreakdown: comfort.breakdown,
        cacheStatus: result.cacheStatus
      };
    });
    
    // Sort by comfort index (highest to lowest)
    citiesWithComfort.sort((a, b) => b.comfortIndex - a.comfortIndex);
    
    // Add ranking
    const rankedCities = citiesWithComfort.map((city, index) => ({
      ...city,
      rank: index + 1
    }));
    
    const result = {
      totalCities: rankedCities.length,
      cities: rankedCities,
      cacheStatus: 'MISS',
      timestamp: new Date().toISOString(),
      algorithm: {
        name: 'Custom Comfort Index',
        version: '1.0',
        weights: {
          temperature: '40%',
          humidity: '30%',
          windSpeed: '20%',
          cloudiness: '10%'
        }
      }
    };
    
    // Cache the processed result
    cache.comfortIndex = result;
    cache.lastUpdated = Date.now();
    
    res.json(result);
    
  } catch (error) {
    console.error('Error in getWeatherComfortIndex:', error);
    res.status(500).json({
      message: 'Error fetching weather data',
      error: error.message
    });
  }
}

// Get single city weather data
export async function getCityWeather(req, res) {
  try {
    const { cityCode } = req.params;
    const apiKey = process.env.OPENWEATHER_API_KEY;
    
    if (!apiKey) {
      return res.status(500).json({
        message: 'OpenWeatherMap API key not configured'
      });
    }
    
    const weatherData = await fetchCityWeather(parseInt(cityCode), apiKey);
    const comfort = calculateComfortIndex(weatherData.raw);
    const tempCelsius = weatherData.raw.main.temp - 273.15;
    
    res.json({
      city: weatherData.raw.name,
      country: weatherData.raw.sys.country,
      weather: {
        description: weatherData.raw.weather[0].description,
        main: weatherData.raw.weather[0].main,
        temperature: {
          celsius: Math.round(tempCelsius * 10) / 10,
          fahrenheit: Math.round((tempCelsius * 9/5 + 32) * 10) / 10
        },
        humidity: weatherData.raw.main.humidity,
        windSpeed: {
          ms: weatherData.raw.wind.speed,
          kmh: Math.round(weatherData.raw.wind.speed * 3.6 * 10) / 10
        },
        cloudiness: weatherData.raw.clouds.all
      },
      comfortIndex: comfort.comfortIndex,
      comfortBreakdown: comfort.breakdown,
      cacheStatus: weatherData.cacheStatus,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('Error in getCityWeather:', error);
    res.status(500).json({
      message: 'Error fetching city weather',
      error: error.message
    });
  }
}

// Debug endpoint to check cache status
export function getCacheStatus(req, res) {
  const weatherCacheEntries = Array.from(cache.weather.entries()).map(([key, value]) => ({
    key,
    age: Date.now() - value.timestamp,
    expired: (Date.now() - value.timestamp) > CACHE_DURATION
  }));
  
  res.json({
    weatherCache: {
      entries: weatherCacheEntries.length,
      details: weatherCacheEntries
    },
    comfortIndexCache: {
      exists: cache.comfortIndex !== null,
      age: cache.lastUpdated ? Date.now() - cache.lastUpdated : null,
      expired: cache.lastUpdated ? (Date.now() - cache.lastUpdated) > CACHE_DURATION : true,
      lastUpdated: cache.lastUpdated ? new Date(cache.lastUpdated).toISOString() : null
    },
    cacheDuration: `${CACHE_DURATION / 1000} seconds`,
    currentTime: new Date().toISOString()
  });
}

// Clear cache endpoint
export function clearCache(req, res) {
  cache.weather.clear();
  cache.comfortIndex = null;
  cache.lastUpdated = null;
  
  res.json({
    message: 'Cache cleared successfully',
    timestamp: new Date().toISOString()
  });
}
