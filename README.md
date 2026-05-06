# IncidentIQ — Incident Report Management System

A full-stack web application for submitting and managing incident reports, built with React + Vite, Tailwind CSS, and Supabase.

![Tech Stack](https://img.shields.io/badge/React-18-blue) ![Supabase](https://img.shields.io/badge/Supabase-Auth%20%2B%20DB-green) ![Tailwind](https://img.shields.io/badge/Tailwind-CSS-cyan)

---

## 🗂️ Project Structure

```
incident-report-system/
├── backend/                            # Separate backend API (Express)
│   ├── server.mjs                      # Express server + Supabase client
│   ├── package.json                    # Backend dependencies/scripts
│   └── README.md                       # Backend usage docs
├── public/
├── src/                                # React frontend (Vite)
│   ├── components/
│   │   ├── auth/
│   │   │   └── ProtectedRoute.jsx      # Role-based route guard
│   │   ├── incidents/
│   │   │   ├── IncidentCard.jsx        # Reusable incident card
│   │   │   └── IncidentForm.jsx        # Shared submit/edit form
│   │   ├── layout/
│   │   │   └── Layout.jsx              # Sidebar + main layout
│   │   └── ui/
│   │       ├── Badges.jsx              # Status/Priority/Type badges
│   │       └── StatCard.jsx            # Dashboard stat cards
│   ├── context/
│   │   └── AuthContext.jsx             # Auth state + Supabase auth
│   ├── hooks/
│   │   └── useIncidents.js             # Data fetching hooks
│   ├── lib/
│   │   └── supabase.js                 # Supabase client init
│   ├── pages/
│   │   ├── auth/
│   │   │   ├── LoginPage.jsx
│   │   │   └── RegisterPage.jsx
│   │   ├── user/
│   │   │   ├── UserDashboard.jsx       # User home with stats
│   │   │   ├── SubmitIncident.jsx      # New report form
│   │   │   ├── MyIncidents.jsx         # Reports list + filter
│   │   │   └── EditIncident.jsx        # Edit pending report
│   │   └── admin/
│   │       ├── AdminDashboard.jsx      # Admin overview
│   │       ├── AdminIncidents.jsx      # All reports + search/filter
│   │       └── AdminIncidentDetail.jsx # Manage single report
│   ├── App.jsx                         # Routes definition
│   ├── main.jsx                        # React entry point
│   └── index.css                       # Tailwind + global styles
├── .env.example
├── supabase-schema.sql                 # Database schema + RLS
├── index.html
├── vite.config.js
├── tailwind.config.js
└── package.json
```

---

## ⚙️ Setup Instructions

### 1. Create a Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a new project
2. Wait for the project to be provisioned (1-2 minutes)
3. Go to **Settings → API** and copy:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon/public key** → `VITE_SUPABASE_ANON_KEY`

### 2. Run the Database Schema

1. In your Supabase dashboard, go to **SQL Editor**
2. Click **New Query**
3. Copy and paste the entire contents of `supabase-schema.sql`
4. Click **Run**

This creates:
- `users` table with role-based access
- `incidents` table with all fields
- `incident_updates` table for admin logs
- Row Level Security policies
- Storage bucket for file uploads
- Performance indexes

### 3. Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env`:
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```

### 4. Install Dependencies & Run

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173)

---

## 👥 User Roles

### Reporter (user)
- Register/Login
- Submit incident reports with file attachments
- View own reports and their status
- Edit or delete reports while status is **Pending**

### Administrator (admin)
- View **all** incident reports
- Search and filter by status, priority, type, keyword
- Update status (Pending → In Review → Resolved)
- Assign priority (Low / Medium / High / Critical)
- Add admin comments
- Log update notes with history
- Delete any report

---

## 🧩 Features

| Feature | Description |
|---|---|
| **Authentication** | Supabase Auth (email/password) |
| **Role Selection** | Choose Admin or Reporter on register |
| **Protected Routes** | Redirect based on role |
| **File Uploads** | Images/PDFs stored in Supabase Storage |
| **Search & Filter** | Multi-filter admin panel |
| **Status Tracking** | Pending → In Review → Resolved |
| **Priority Levels** | Low / Medium / High / Critical |
| **Admin Comments** | Notes visible to reporters |
| **Update Log** | Timestamped audit trail |
| **Responsive Design** | Mobile + desktop sidebar |
| **Loading States** | Skeleton loaders + spinners |

---

## 🔒 Security

- **RLS (Row Level Security)** enabled on all tables
- Users can only read/edit/delete **their own** incidents
- Admin policies checked server-side via Supabase
- File uploads scoped to authenticated users
- Environment variables for all sensitive config

---

## 🎨 Tech Stack

- **React 18** + **Vite** — fast development and HMR
- **React Router v6** — client-side routing
- **Tailwind CSS 3** — utility-first styling
- **Supabase JS v2** — auth, database, storage
- **date-fns** — date formatting

---

## 📝 Environment Variables

| Variable | Description |
|---|---|
| `VITE_SUPABASE_URL` | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase anonymous/public key |

---

## 🚀 Build for Production

```bash
npm run build
npm run preview
```

Output is in the `dist/` folder — deploy to Vercel, Netlify, or any static host.
For Vercel: set the two environment variables in your project settings.
