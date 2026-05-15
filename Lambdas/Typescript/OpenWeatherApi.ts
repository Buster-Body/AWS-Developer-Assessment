import { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';


type OpenWeatherResponse = {
  name: string;
  sys: { country: string };
  main: { 
    temp: number; 
    feels_like: number; 
    humidity: number 
  };
  weather: Array<{ description: string }>;
  wind: { speed: number };
}

type WeatherResponse = {
  city: string;
  country: string;
  temperature: number;
  feelsLike: number;
  humidity: number;
  description: string;
  windSpeed: number;
}

const OPENWEATHER_BASE_URL = 'https://api.openweathermap.org/data/2.5/weather';
const secretsClient = new SecretsManagerClient({});
const apiKey: string = await loadApiKey();

//Lambda Handler
export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  
  const city = event.queryStringParameters?.['city']?.trim();

  if (!city)
    return jsonResponse(400, { error: 'Missing required query parameter: city' });

  try {
    const response = await fetchWeather(city, apiKey);

    if (response.status === 404) 
      return jsonResponse(404, { error: `City not found: ${city}` });

    if (!response.ok) 
      return jsonResponse(502, { error: 'Failed to fetch weather data' });

    const data = await response.json() as OpenWeatherResponse;

    return jsonResponse(200, toWeatherResponse(data));
    
  } catch (err) {
    console.error('OpenWeatherMap API error:', err);
    return jsonResponse(502, { error: 'Failed to fetch weather data' });
  }
};

//Helpers
function jsonResponse(statusCode: number, body: unknown): APIGatewayProxyResultV2 {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

async function loadApiKey(): Promise<string> {
  const secretName = process.env['SECRET_NAME'];

  if (!secretName) 
    throw new Error('SECRET_NAME environment variable is not set');

  const { SecretString } = await secretsClient.send(
    new GetSecretValueCommand({ SecretId: secretName })
  );
  if (!SecretString) 
    throw new Error('Secret value is empty');

  return (JSON.parse(SecretString) as { apiKey: string }).apiKey;
}

async function fetchWeather(city: string, apiKey: string): Promise<Response> {
  const url = new URL(OPENWEATHER_BASE_URL);
  url.searchParams.set('q', city);
  url.searchParams.set('appid', apiKey);
  url.searchParams.set('units', 'metric');

  return fetch(url);
}

function toWeatherResponse(data: OpenWeatherResponse): WeatherResponse {
  return {
    city: data.name,
    country: data.sys.country,
    temperature: data.main.temp,
    feelsLike: data.main.feels_like,
    humidity: data.main.humidity,
    description: data.weather[0]?.description ?? 'unknown',
    windSpeed: data.wind.speed,
  };
}