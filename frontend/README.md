# Frontend — React + TypeScript + Vite

Tailyze web interface: Tailscale network monitoring dashboard with device visualization, network metrics, log viewer, and alert management.

> For deployment instructions and environment variable configuration, see the [root README](../README.md).

---

## Technologies

| Library | Version | Use |
|---|---|---|
| React | 19 | UI framework |
| TypeScript | 5.9 | Static typing |
| Vite | 7 | Bundler and development server |
| Tailwind CSS | 4 | Utility styles |
| shadcn/ui + Radix UI | — | Accessible components |
| Axios | 1.13 | HTTP client with interceptors |
| react-router-dom | 7 | Routing |
| i18next | 25 | Internationalization (i18n) |
| react-markdown | 10 | Documentation rendering |
| lucide-react | 0.577 | Iconography |
| sonner | 2 | Toast notifications |

---

## Directory Structure

```
frontend/
├── Dockerfile
├── index.html
├── vite.config.ts              # @/ → src/ alias, reads .env from project root
├── package.json
├── tsconfig.app.json
├── components.json             # shadcn/ui configuration
│
└── src/
    ├── main.tsx                # Entry point: mounts App with Router and AuthProvider
    ├── App.tsx                 # Section routing, session logic and theme
    ├── i18n.ts                 # i18next configuration (automatic language detection)
    │
    ├── api/
    │   └── axios.ts            # Axios instance, token interceptor and silent refresh
    │
    ├── config/
    │   └── api.ts              # API_BASE_URL, endpoint constants, buildApiUrl()
    │
    ├── context/
    │   └── AuthContext.tsx     # Global session state (JWT token, user, isLoading)
    │
    ├── pages/
    │   ├── LoginPage.tsx       # Login screen (Google OAuth flow)
    │   └── LoginErrorPage.tsx  # Authentication error screen with reason code
    │
    ├── components/
    │   │
    │   ├── TopNav.tsx              # Top navigation bar with sections and user menu
    │   │
    │   │   ── Main sections ──
    │   ├── DeviceList.tsx          # Tailscale device table with search and sorting
    │   ├── MetricsDashboard.tsx    # Network traffic charts (bytes and packets per path)
    │   ├── NodeHealth.tsx          # Node health status with warning counts
    │   ├── LogsViewer.tsx          # Paginated log viewer with filters and export
    │   │
    │   │   ── Modals ──
    │   ├── NodeAlertsModal.tsx     # Per-node alert configuration (thresholds, ntfy topic)
    │   │
    │   │   ── Settings ──
    │   ├── SettingsLayout.tsx      # Settings section container with sub-navigation
    │   ├── AppearanceSettings.tsx  # Theme selector (light / dark / system)
    │   ├── LanguageSettings.tsx    # Language selector (ES / EN / PT)
    │   ├── VectorClientSettings.tsx # Vector configuration generator per node and OS
    │   ├── WhitelistSettings.tsx   # Allowed user management (owner only)
    │   ├── AddUserDialog.tsx       # Dialog to add a user to the whitelist
    │   ├── EditUserDialog.tsx      # Dialog to modify a user's role
    │   └── DocumentationSettings.tsx # Integrated Markdown documentation viewer
    │   │
    │   │   ── Loading / error states ──
    │   ├── AuthLoading.tsx         # Spinner while initial session resolves
    │   └── AuthError.tsx           # Error screen with retry button (Zero Trust flow)
    │
    ├── components/ui/          # shadcn/ui base components (do not modify directly)
    │   ├── avatar.tsx, badge.tsx, button.tsx, card.tsx
    │   ├── dialog.tsx, dropdown-menu.tsx, input.tsx
    │   ├── select.tsx, separator.tsx, skeleton.tsx
    │   ├── sonner.tsx, switch.tsx, table.tsx, tooltip.tsx
    │
    ├── lib/
    │   └── utils.ts            # cn() — Tailwind class helper (clsx + tailwind-merge)
    │
    ├── locales/                # i18n translations
    │   ├── es.json             # Spanish (default language)
    │   ├── en.json             # English
    │   └── pt.json             # Portuguese
    │
    └── docs/                   # Documentation rendered in the Settings tab
        ├── configure-vector-linux.md
        └── google-oauth-setup.md
```

---

## Authentication Flow

`AuthContext` manages the entire session. On app mount:

1. Checks if the URL contains `?token=` (redirect after backend login) — persists it in `localStorage` and clears the URL.
2. If not, looks for a valid (non-expired) token in `localStorage`.
3. If there is no session, renders the login screen according to the configured flow:
   - **Zero Trust** (default): button that redirects to `/api/auth/login`; the backend identifies the user by their Tailscale IP.
   - **Google OAuth**: login screen with Google button (requires `ENABLE_GOOGLE_OAUTH=true` in the backend).

The Axios client (`api/axios.ts`) injects the token into every request and performs an automatic **silent refresh**: if a response returns 401, it requests a new access token using the HttpOnly cookie refresh token before retrying the original request. Concurrent requests that fail with 401 are queued and resolved with the same renewed token.

---

## Application Sections

| Section | Component | Description |
|---|---|---|
| **Devices** | `DeviceList` | Table of all Tailnet nodes. Search by name/IP, column sorting, copy address to clipboard and link to Tailscale panel. |
| **Network** | `MetricsDashboard` | Real-time traffic charts: inbound/outbound bytes and packets, dropped packets. Filter by node and time interval. |
| **Health** | `NodeHealth` | Per-node cards with the number of active Prometheus warnings. ntfy alert configuration button per node (modal). |
| **Logs** | `LogsViewer` | Paginated Tailscale log table. Filters by node, text, syslog priority and date range. Export to CSV or NDJSON. |
| **Settings** | `SettingsLayout` | Settings panel with sub-sections: appearance, language, Vector configuration, user whitelist, and documentation. |

---

## Internationalization

The interface is fully translated into **Spanish**, **English**, and **Portuguese**. The language is automatically detected from the browser and persisted in `localStorage`. The user can change it manually in **Settings → Language**.

To add a new language, create `src/locales/<code>.json` following the structure of `es.json` and register it in `src/i18n.ts`.

---

## Environment Variables

`VITE_*` variables are read from the project root `.env` (configured in `vite.config.ts` with `envDir: ".."`).

| Variable | Description | Example |
|---|---|---|
| `VITE_API_BASE_URL` | Backend API base URL | `http://100.x.x.x` |

---

## Local Development

```bash
cd frontend
npm install
npm run dev       # Server at http://localhost:5173 with HMR
```

```bash
npm run build     # Production build (tsc + vite build)
npm run lint      # ESLint on all TypeScript files
npm run preview   # Production build preview
```

The `@/` alias points to `src/`, so any import can be written as `@/components/TopNav` instead of relative paths.
