import express from 'express';
import { 
  getWeatherComfortIndex, 
  getCityWeather, 
  getCacheStatus, 
  clearCache 
} from '../controllers/weatherController.js';

const weatherRouter = express.Router();

// Get all cities with comfort index (main endpoint)
weatherRouter.get('/comfort-index', getWeatherComfortIndex);

// Get single city weather
weatherRouter.get('/city/:cityCode', getCityWeather);

// Debug endpoints
weatherRouter.get('/cache/status', getCacheStatus);
weatherRouter.post('/cache/clear', clearCache);

export default weatherRouter;
