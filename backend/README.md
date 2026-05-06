# IncidentIQ Backend (Express + Supabase)

This folder contains a simple **Node/Express backend API** that you can run separately from the React frontend.

The backend talks to Supabase using a **service role key**, so that all database access happens on the server instead of directly from the browser.

## Setup

1. Install backend dependencies:

```bash
cd backend
npm install
```

2. Create a `.env` file in this folder (or reuse the root `.env`) with at least:

```env
SUPABASE_URL=your-supabase-project-url
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
PORT=3000
```

> Never expose the `SUPABASE_SERVICE_ROLE_KEY` to the frontend. It must **only** live on the backend.

3. Run the backend:

```bash
npm run dev
```

The API will be available at `http://localhost:3000`.

## Available endpoints

- `GET /api/health` — simple health-check endpoint.
- `GET /api/incidents` — example endpoint that reads all incidents from Supabase.

You can add more routes here (auth, user-specific incidents, admin actions, etc.) and update the React app to call these routes instead of talking to Supabase directly.

