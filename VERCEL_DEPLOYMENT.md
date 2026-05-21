# Vercel Deployment Guide

## Recommended Setup

Deploy the React client on Vercel and deploy the Express backend on an always-on Node host such as Render, Railway, Fly.io, or a VPS.

This project backend uses:

- Express long-running server
- Socket.IO realtime events
- Local file uploads in `server/uploads`
- Optional RFID serial-port bridge

Those are not a good fit for Vercel Serverless Functions. Vercel can host the frontend cleanly, but the backend should run as a normal Node server if you want realtime chat/attendance events, uploads, and RFID support to keep working.

## 1. Deploy Backend First

Host `Employee-management-system/server` on a Node server.

### Option A: Render Blueprint

This repo includes `render.yaml` for a Render web service.

1. Push this repository to GitHub.
2. In Render, choose **New +** then **Blueprint**.
3. Select the repository.
4. Render will detect `render.yaml`.
5. Fill the synced secret values:
   - `MONGO_URI`
   - `CLIENT_URL`
   - `WEBAUTHN_RP_ID`
   - `WEBAUTHN_ORIGIN`
6. Deploy.

Render will run:

- Root directory: `server`
- Build command: `npm ci --omit=dev`
- Start command: `npm start`
- Health check: `/api/health`

### Option B: Manual Node Web Service

Build/start settings:

- Root directory: `server`
- Install command: `npm install`
- Start command: `npm start`

Required environment variables:

```env
NODE_ENV=production
PORT=5000
MONGO_URI=your-mongodb-atlas-uri
CLIENT_URL=https://your-vercel-app.vercel.app
JWT_SECRET=use-a-long-random-secret
JWT_REFRESH_SECRET=use-a-different-long-random-secret
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
REFRESH_COOKIE_MAX_AGE_MS=604800000
WEBAUTHN_RP_NAME=Employee Management System
WEBAUTHN_RP_ID=your-vercel-app.vercel.app
WEBAUTHN_ORIGIN=https://your-vercel-app.vercel.app
FACE_MATCH_THRESHOLD=0.86
OFFICE_START_HOUR=10
ATTENDANCE_DUPLICATE_INTERVAL_MS=300000
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX=300
AUTH_RATE_LIMIT_WINDOW_MS=900000
AUTH_RATE_LIMIT_MAX=20
API_BASE_URL=https://your-backend-domain.com/api
```

Leave RFID variables empty unless the backend is running on a machine connected to the RFID reader.

## 2. Deploy Client To Vercel

In Vercel, import the GitHub repository and set:

- Root directory: `Employee-management-system/client`
- Framework preset: `Vite`
- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm install`

Client environment variables:

```env
VITE_API_URL=https://your-backend-domain.com/api
VITE_SOCKET_URL=https://your-backend-domain.com
```

The `client/vercel.json` file handles React Router page refreshes by rewriting routes like `/dashboard`, `/login`, and `/employees` back to `index.html`.

## 3. Update Backend CORS

After Vercel gives you a production URL, set the backend `CLIENT_URL` to that URL.

Example:

```env
CLIENT_URL=https://employee-management-system.vercel.app
WEBAUTHN_RP_ID=employee-management-system.vercel.app
WEBAUTHN_ORIGIN=https://employee-management-system.vercel.app
```

Restart/redeploy the backend after changing these values.

## Important Security Note

Do not commit real `.env` secrets. The current local `server/.env` contains live credentials. Rotate those secrets before production deployment and store them only in the hosting provider environment variable dashboard.
