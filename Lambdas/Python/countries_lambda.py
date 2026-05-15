import json
import requests

COUNTRIES_BASE_URL = 'https://restcountries.com/v3.1/alpha'

# Handler
def handler(event: dict, context: object) -> dict:
    code = ((event.get('queryStringParameters') or {}).get('code') or '').strip().upper()

    if not code:
        return json_response(400, {'error': 'Missing required query parameter: code'})

    try:
        data = fetch_country(code)
        return json_response(200, to_country_response(data))
    except requests.exceptions.HTTPError as e:
        if e.response.status_code == 404:
            return json_response(404, {'error': f'Country not found: {code}'})
        print(f'REST Countries API error: {e}')
        return json_response(502, {'error': 'Failed to fetch country data'})
    
    except Exception as e:
        print(f'Unexpected error: {e}')
        return json_response(502, {'error': 'Failed to fetch country data'})

# Helpers
def json_response(status_code: int, body: dict) -> dict:
    return {
        'statusCode': status_code,
        'headers': {'Content-Type': 'application/json'},
        'body': json.dumps(body),
    }

def fetch_country(code: str) -> dict:
    response = requests.get(f'{COUNTRIES_BASE_URL}/{code}')
    response.raise_for_status()
    return response.json()[0]

def to_country_response(data: dict) -> dict:
    return {
        'name':       data.get('name', {}).get('common', ''),
        'capital':    (data.get('capital') or [''])[0],
        'region':     data.get('region', ''),
        'subregion':  data.get('subregion', ''),
        'population': data.get('population', 0),
        'area':       data.get('area', 0),
        'currencies': [v.get('name', '') for v in data.get('currencies', {}).values()],
        'languages':  list(data.get('languages', {}).values()),
        'flag':       data.get('flag', ''),
    }
