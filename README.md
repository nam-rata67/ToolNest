# ToolNest Studio — Full MERN (Client + Server)

A ready-to-edit full-stack MERN project. The existing polished React app contains **17 working browser-based tools**: PDF merge/extract/images/text to PDF, image resize/compress/convert, QR maker, password generator, JSON formatter, word counter, percentage/CGPA/attendance/EMI calculators, invoice generator, and color palette generator.

The new **Express + MongoDB API** adds account registration/login, optional favorites sync, recent tool activity, personal dashboard and feedback submission. Core tools **work without sign-in** and file contents stay on the user's device. There is **no paid AI integration**; do not market this as AI-powered until one is added.

## Folder structure

```
ToolNest_Full_MERN/
  client/           React 19 + Vite frontend
    src/main.jsx    All 17 tool implementations and app UI
    src/style.css   Existing responsive design
    src/AccountPanel.jsx  Account and dashboard UI
    src/account.css
    .env.example
  server/           Express + MongoDB backend
    src/index.js    Auth, favorites, activity, feedback APIs
    .env.example
  package.json      Root convenience scripts
```

## Run on Windows / VS Code

1. Install **Node.js 20+** and run a local MongoDB server, or create a free MongoDB Atlas database.
2. Open the `ToolNest_Full_MERN` folder in VS Code.
3. Open terminal and run `npm run install:all`.
4. Copy `server/.env.example` to `server/.env`, set your MongoDB connection string, and **replace JWT_SECRET with a long random value**.
5. Copy `client/.env.example` to `client/.env` (the default URL works locally).
6. In **terminal 1** run `npm run server`.
7. In **terminal 2** run `npm run client`.
8. Open `http://localhost:5173`.

**Important:** Backend requires MongoDB. If MongoDB isn't running, the client tools still work but sign-in and account features won't work. Do not put passwords or connection strings into the client `.env` (all `VITE_` variables are public).

## Deploy

- **Client:** Vercel or Cloudflare Pages. Root directory `client`, build `npm run build`, output `dist`, environment `VITE_API_URL=https://YOUR-API-DOMAIN`.
- **Server:** Node hosting (e.g. Render web service). Root directory `server`, build `npm install`, start `npm start`. Set `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL=https://YOUR-FRONTEND-DOMAIN` and `PORT` if your host requires it.
- **Database:** MongoDB Atlas. Set its allowed network access and credentials securely.
- Free backend hosting may sleep. Static tools remain available even when the API is asleep.

## API endpoints

- `GET /api/health`
- `POST /api/auth/register` — `{name,email,password}`
- `POST /api/auth/login` — `{email,password}`
- `GET /api/auth/me` — Bearer token
- `PUT /api/me/favorites` — Bearer token, `{favorites:["merge-pdf",...]}`
- `POST /api/me/events` — Bearer token, `{tool:"merge-pdf",action:"opened"}`
- `GET /api/me/dashboard` — Bearer token
- `POST /api/me/feedback` — Bearer token, `{message:"..."}`

## Security and limitations

- Passwords hashed using bcrypt, short-lived JWTs, input validation, basic API rate limiting, Helmet, CORS allowlist. JWT is stored in localStorage for simplicity; production-grade deployments should consider httpOnly secure cookies, email verification, password reset, CSRF protections, stronger monitoring, and account deletion controls.
- This app does not upload user files; browser tools handle them locally. User name, email, favorites, usage events, and feedback are stored in MongoDB after sign-in.
- PDF operations may not handle encrypted PDFs. Text-to-PDF has limited non-Latin font support. Invoice is a simple non-tax template. The CGPA calculator is not credit weighted.
- This ZIP includes source code, not `node_modules`. `npm install` is required. The server and database must be configured to run account features.
