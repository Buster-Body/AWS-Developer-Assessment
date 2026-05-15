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
| `Authorizer` | `AWS::ApiGatewayV2::Authorizer` | Validates Cognito JWT on every request |
| `ApiStage` | `AWS::ApiGatewayV2::Stage` | Default deployment stage with auto-deploy |
| `LambdaExecutionRole` | `AWS::IAM::Role` | Execution role shared by both Lambda functions |
| `WeatherFunction` | `AWS::Lambda::Function` | TypeScript — calls OpenWeatherMap API |
| `CountryFunction` | `AWS::Lambda::Function` | Python — calls REST Countries API |
| `WeatherIntegration` | `AWS::ApiGatewayV2::Integration` | Connects `/weather` route to WeatherFunction |
| `CountryIntegration` | `AWS::ApiGatewayV2::Integration` | Connects `/country` route to CountryFunction |
| `WeatherRoute` | `AWS::ApiGatewayV2::Route` | `GET /weather` endpoint with Cognito authorizer |
| `CountryRoute` | `AWS::ApiGatewayV2::Route` | `GET /country` endpoint with Cognito authorizer |

---

## External Services

### Lambda 1 — OpenWeatherMap (TypeScript)
- **URL:** https://openweathermap.org/api
- **Auth:** API key stored in AWS Secrets Manager
- **Endpoint used:** `GET /data/2.5/weather?q={city}&appid={apiKey}`
- **Free tier:** Yes

### Lambda 2 — REST Countries (Python)
- **URL:** https://restcountries.com
- **Auth:** None required
- **Endpoint used:** `GET /v3.1/alpha/{code}`
- **Free tier:** Yes (public API)

---

## Prerequisites

- AWS CLI installed and configured (`aws configure`)
- Node.js 20.x
- Python 3.12
- An OpenWeatherMap API key — free tier at https://openweathermap.org/api
- An S3 bucket in your target region to store Lambda deployment packages

---

## Deployment

### 1. Store your OpenWeatherMap API key in Secrets Manager

Replace `YOUR_STACK_NAME` with whatever you plan to name your CloudFormation stack, and `YOUR_REGION` with your target region (e.g. `us-east-2`).

```bash
aws secretsmanager create-secret \
  --region YOUR_REGION \
  --name "YOUR_STACK_NAME/openweathermap" \
  --secret-string '{"apiKey":"YOUR_API_KEY_HERE"}'
```

### 2. Create an S3 bucket for Lambda packages

```bash
aws s3 mb s3://YOUR_BUCKET_NAME --region YOUR_REGION
```

### 3. Build and package the TypeScript Lambda

```bash
cd Lambdas/Typescript
npm install
npm run build
zip -r weather-lambda.zip dist/ node_modules/ package.json
```

### 4. Package the Python Lambda

```bash
cd Lambdas/Python
mkdir -p /tmp/country-lambda
cp lambda_function.py /tmp/country-lambda/
pip install -r requirements.txt -t /tmp/country-lambda/
cd /tmp/country-lambda && zip -r ~/path/to/repo/Lambdas/Python/country-lambda.zip .
```

### 5. Upload both zips to S3

```bash
aws s3 cp Lambdas/Typescript/weather-lambda.zip s3://YOUR_BUCKET_NAME/
aws s3 cp Lambdas/Python/country-lambda.zip s3://YOUR_BUCKET_NAME/
```

### 6. Deploy the CloudFormation stack

```bash
aws cloudformation deploy \
  --region YOUR_REGION \
  --template-file CloudFormation/main.yaml \
  --stack-name YOUR_STACK_NAME \
  --capabilities CAPABILITY_NAMED_IAM \
  --parameter-overrides LambdaCodeBucket=YOUR_BUCKET_NAME
```

### 7. Get the stack outputs

```bash
aws cloudformation describe-stacks \
  --region YOUR_REGION \
  --stack-name YOUR_STACK_NAME \
  --query "Stacks[0].Outputs"
```

Note the `ApiUrl`, `UserPoolId`, and `UserPoolClientId` — you'll need these to create users and test the API.

---

## Creating a Test User

```bash
# Create the user
aws cognito-idp admin-create-user \
  --region YOUR_REGION \
  --user-pool-id YOUR_USER_POOL_ID \
  --username test@example.com \
  --temporary-password Temp1234!

# Set a permanent password
aws cognito-idp admin-set-user-password \
  --region YOUR_REGION \
  --user-pool-id YOUR_USER_POOL_ID \
  --username test@example.com \
  --password Test1234! \
  --permanent
```

---

## Testing the API

### Get a JWT token

```bash
aws cognito-idp initiate-auth \
  --region YOUR_REGION \
  --auth-flow USER_PASSWORD_AUTH \
  --client-id YOUR_CLIENT_ID \
  --auth-parameters USERNAME=test@example.com,PASSWORD=Test1234!
```

Copy the `IdToken` from the response. Tokens are valid for 1 hour.

### Option A — curl

```bash
# Weather endpoint
curl -H "Authorization: YOUR_ID_TOKEN" \
  "https://YOUR_API_URL/weather?city=Greenville,SC,US"

# Country endpoint
curl -H "Authorization: YOUR_ID_TOKEN" \
  "https://YOUR_API_URL/country?code=US"
```

### Option B — REST Client (VS Code)

Install the **REST Client** extension (`humao.rest-client`) from the Extensions panel. Open `test.http` at the root of the repo, fill in `@baseUrl` and `@token` at the top of the file, then click **Send Request** above any request block.

### Expected responses

**GET /weather?city=Greenville,SC,US**
```json
{
  "city": "Greenville",
  "temperature": 22.4,
  "feels_like": 21.8,
  "description": "clear sky",
  "humidity": 55,
  "wind_speed": 3.1
}
```

**GET /country?code=US**
```json
{
  "name": "United States",
  "capital": "Washington, D.C.",
  "region": "Americas",
  "subregion": "North America",
  "population": 329484123,
  "area": 9372610,
  "currencies": ["United States dollar"],
  "languages": ["English"],
  "flag": "🇺🇸"
}
```

**Unauthenticated request (expect 401)**
```bash
curl "https://YOUR_API_URL/weather?city=London"
# {"message":"Unauthorized"}
```

---

## Repository Structure

```
/
├── README.md
├── test.http                        # REST Client test file (requires VS Code extension)
├── CloudFormation/
│   └── main.yaml                    # All AWS infrastructure
└── Lambdas/
    ├── Typescript/
    │   ├── OpenWeatherApi.ts        # Lambda 1 — OpenWeatherMap
    │   ├── package.json
    │   └── tsconfig.json
    └── Python/
        ├── lambda_function.py       # Lambda 2 — REST Countries
        └── requirements.txt
```

---

## Assumptions and Limitations

- The Cognito User Pool is configured for admin-only user creation — there is no self-service signup. Users must be created via the AWS CLI or console.
- The OpenWeatherMap API key must be stored in Secrets Manager manually before deploying the stack. The secret name must follow the pattern `{stackName}/openweathermap`.
- Lambda deployment packages must be uploaded to S3 before deploying the CloudFormation stack. Updating the Lambda code after initial deployment requires re-uploading the zip and running `aws lambda update-function-code`.
- The REST Countries API is a public third-party service with no SLA guarantee.


## Assumptions & Limitations

- The OpenWeatherMap free tier allows 60 calls/minute — sufficient for assessment purposes
- Users are managed manually by an admin; there is no self-registration flow by design
- Lambda functions are deployed as inline ZIP uploads; a CI/CD pipeline would use S3 for production
- The API does not implement rate limiting at the Gateway level; this would be added via a Usage Plan in a full production deployment
