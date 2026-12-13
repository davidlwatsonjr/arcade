# Arcade API

The Arcade backend lives in this directory. It runs on Node.js 22 and provides authenticated cloud saves and guest or authenticated multiplayer. It uses Firebase Admin token verification and Firestore transactions.

Run its checks from the repository root.

```sh
npm --prefix server install
npm --prefix server run check
```

Tests use local fixtures. To run the real server, set FIREBASE_PROJECT_ID to the intended Firebase project and provide Application Default Credentials. For a database-independent local multiplayer API, run `node server/src/pilot/local.mjs` with Node.js 22.

## Deploy the dedicated API

The [API workflow](../.github/workflows/deploy-api.yml) checks server changes and deploys the server directory to Cloud Run in us-east1 in the davidlwatsonjr-arcade project. Configure these variables in the arcade-api-production GitHub environment or the Arcade repository.

- GCP_WORKLOAD_IDENTITY_PROVIDER
- GCP_DEPLOY_SERVICE_ACCOUNT
- GCP_RUNTIME_SERVICE_ACCOUNT

Grant federation to the Arcade repository identity and configure Cloud Run source-deploy permissions, its build identity, and runtime Firestore access in the destination project. Configure the destination default Firestore database before the first deploy. The default API smoke check is `bash server/scripts/smoke-test.sh https://SERVICE_URL`. Follow it with a guest match creation, join, move, and reload against the destination before switching the frontend.

Run the API workflow from main for the initial deployment. Set the **repository** variable ARCADE_API_DEPLOY_ENABLED to true to deploy backend changes automatically on pushes to main after setup. The Pages workflow publishes the frontend dist directory separately.

The historical arcade-api repo continues serving the live API in the original project during cutover. Keep its deployment available until the new API and frontend are verified.
