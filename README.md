# Employee Management System

Production-oriented MERN employee management platform with role-based access, attendance, leave, payroll, documents, reports, AI workspace, face attendance, RFID attendance, hardware biometric attendance, and WebAuthn passwordless login foundation.

## Current Architecture

- `client/`: React 19, Vite, Tailwind CSS, Redux Toolkit, React Router, Framer Motion, Recharts, Lucide icons.
- `server/`: Node.js, Express 5, MongoDB/Mongoose, Socket.IO.
- `server/models/`: User, Attendance, Leave, Payroll, Projects, Tasks, Reports, Notifications, RFID cards, biometric devices, and more.
- `server/routes/`: REST modules grouped by feature under `/api/*`.
- `server/services/attendanceService.js`: shared check-in/check-out logic for manual, face, voice, RFID, and biometric attendance.

## Install

```bash
cd server
npm install
copy .env.example .env

cd ../client
npm install
copy .env.example .env
```

## Development

```bash
cd server
npm run dev

cd ../client
npm run dev
```

## Production Build

```bash
cd client
npm run build

cd ../server
npm start
```

## Deployment

### Vercel Frontend

- Root directory: `client`
- Build command: `npm run build`
- Output directory: `dist`
- Environment: `VITE_API_URL=https://your-render-api.onrender.com/api`

### Render Backend

- Root directory: `server`
- Build command: `npm install`
- Start command: `npm start`
- Environment: copy values from `server/.env.example`
- Set `CLIENT_URL` to the deployed Vercel origin.
- For WebAuthn in production:
  - `WEBAUTHN_RP_ID=your-vercel-domain.com`
  - `WEBAUTHN_ORIGIN=https://your-vercel-domain.com`

### Docker

```bash
docker compose up --build
```

## Security Notes

- JWT access tokens expire quickly.
- Refresh token is issued as an HTTP-only cookie while keeping compatibility with the existing client flow.
- Helmet, CORS allow-listing, rate limiting, HTTP parameter pollution protection, and Mongo query sanitization are enabled.
- Passwords are hashed with bcrypt.
- WebAuthn supports Windows Hello, platform fingerprint, and platform face unlock where available.

## Migration Notes

1. Back up MongoDB before deploying.
2. Add new environment variables from `server/.env.example`.
3. Existing users keep working; new fields are additive.
4. Users must register WebAuthn from Profile -> Security before biometric login.
5. RFID attendance now consistently records and filters `rfid_scan`.
