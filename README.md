# Scansource Developer Assessment

A secure serverless REST API built on AWS, using API Gateway, Cognito authentication, and two Lambda functions that each call an external service.

---

## Architecture

```
Client
  │
  ▼
API Gateway (HTTP API)
  │
  ├── JWT Authorizer (validates Cognito token on every request)
  │
  ├── GET /weather  ──► Lambda 1 (TypeScript) ──► OpenWeatherMap API (API key required)
  │
  └── GET /country  ──► Lambda 2 (Python)     ──► REST Countries API (no auth required)
```

All requests require a valid Cognito JWT token in the `Authorization` header. Unauthenticated requests are rejected at the API Gateway level before reaching any Lambda.

---

## AWS Resources

| Resource | Type | Purpose |
|---|---|---|
| `CognitoUserPool` | `AWS::Cognito::UserPool` | Manages user identities and issues JWT tokens |
| `CognitoUserPoolClient` | `AWS::Cognito::UserPoolClient` | App client used to authenticate and retrieve tokens |
| `ApiGateway` | `AWS::ApiGatewayV2::Api` | HTTP API — the public entry point |
| `ApiAuthorizer` | `AWS::ApiGatewayV2::Authorizer` | Validates Cognito JWT on every request |
| `ApiStage` | `AWS::ApiGatewayV2::Stage` | Default deployment stage with auto-deploy |
| `LambdaExecutionRole` | `AWS::IAM::Role` | Execution role shared by both Lambda functions |
| `WeatherFunction` | `AWS::Lambda::Function` | TypeScript — calls OpenWeatherMap API |
| `CountryFunction` | `AWS::Lambda::Function` | Python — calls REST Countries API |
| `WeatherIntegration` | `AWS::ApiGatewayV2::Integration` | Connects `/weather` route to WeatherFunction |
| `CountryIntegration` | `AWS::ApiGatewayV2::Integration` | Connects `/country` route to CountryFunction |
| `WeatherRoute` | `AWS::ApiGatewayV2::Route` | `GET /weather` endpoint with Cognito authorizer |
| `CountryRoute` | `AWS::ApiGatewayV2::Route` | `GET /country` endpoint with Cognito authorizer |
| `WeatherApiKeySecret` | `AWS::SecretsManager::Secret` | Stores the OpenWeatherMap API key securely |

---

## External Services

### Lambda 1 — OpenWeatherMap (TypeScript)
- **URL:** https://openweathermap.org/api
- **Auth:** API key (stored in AWS Secrets Manager)
- **Endpoint used:** `GET /data/2.5/weather?q={city}&appid={apiKey}`
- **Free tier:** Yes

### Lambda 2 — REST Countries (Python)
- **URL:** https://restcountries.com
- **Auth:** None required
- **Endpoint used:** `GET /v3.1/name/{country}`
- **Free tier:** Yes (public API)

---

## Prerequisites

- AWS CLI installed and configured (`aws configure`)
- AWS SAM CLI or CloudFormation CLI
- Node.js 20.x (for TypeScript Lambda build)
- Python 3.12 (for Python Lambda)
- An OpenWeatherMap API key (free at https://openweathermap.org/api)

---

## Deployment

### 1. Store your OpenWeatherMap API key

```bash
aws secretsmanager create-secret \
  --name openweathermap-api-key \
  --secret-string '{"apiKey":"YOUR_API_KEY_HERE"}'
```

### 2. Build the TypeScript Lambda

```bash
cd Lambdas/lambda1
npm install
npm run build
```

### 3. Deploy the CloudFormation stack

```bash
aws cloudformation deploy \
  --template-file CloudFormation/main.yaml \
  --stack-name scansource-dev-assessment \
  --capabilities CAPABILITY_IAM
```

### 4. Get the stack outputs

```bash
aws cloudformation describe-stacks \
  --stack-name scansource-dev-assessment \
  --query "Stacks[0].Outputs"
```

---

## Creating a Test User

```bash
# Get the User Pool ID and Client ID from stack outputs, then:

# Create a user
aws cognito-idp admin-create-user \
  --user-pool-id <UserPoolId> \
  --username test@example.com \
  --temporary-password Temp1234!

# Set a permanent password
aws cognito-idp admin-set-user-password \
  --user-pool-id <UserPoolId> \
  --username test@example.com \
  --password Test1234! \
  --permanent
```

---

## Testing the API

### Get a JWT token

```bash
aws cognito-idp initiate-auth \
  --auth-flow USER_PASSWORD_AUTH \
  --client-id <ClientId> \
  --auth-parameters USERNAME=test@example.com,PASSWORD=Test1234!
```

Copy the `IdToken` from the response.

### Call the endpoints

```bash
# Weather endpoint
curl -H "Authorization: <IdToken>" \
  "https://<ApiUrl>/weather?city=London"

# Country endpoint
curl -H "Authorization: <IdToken>" \
  "https://<ApiUrl>/country?name=Canada"
```

### Expected responses

**GET /weather?city=London**
```json
{
  "city": "London",
  "temperature": 15.2,
  "description": "partly cloudy",
  "humidity": 72
}
```

**GET /country?name=Canada**
```json
{
  "name": "Canada",
  "capital": "Ottawa",
  "population": 38005238,
  "region": "Americas"
}
```

### Unauthenticated request (expected 401)
```bash
curl "https://<ApiUrl>/weather?city=London"
# Returns: 401 Unauthorized
```

---

## Repository Structure

```
/
├── README.md
├── CloudFormation/
│   └── main.yaml           # All AWS infrastructure
└── Lambdas/
    ├── lambda1/
    │   └── index.ts        # TypeScript — OpenWeatherMap
    └── lambda2/
        └── lambda_function.py  # Python — REST Countries
```

---

## Assumptions & Limitations

- The OpenWeatherMap free tier allows 60 calls/minute — sufficient for assessment purposes
- Users are managed manually by an admin; there is no self-registration flow by design
- Lambda functions are deployed as inline ZIP uploads; a CI/CD pipeline would use S3 for production
- The API does not implement rate limiting at the Gateway level; this would be added via a Usage Plan in a full production deployment
