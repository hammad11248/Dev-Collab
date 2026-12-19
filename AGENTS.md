# Dev-Collab Engineering Guidelines

## Tech Stack (Do Not Change)
- **Client (`/client`)**: React 18 + Vite, React Router, React-Bootstrap + Bootstrap 5 with custom CSS variables (`src/styles/tokens.css`, `src/styles/global.css`), Axios (`services/api.js`), React Hook Form + Zod, `marked` + `DOMPurify`.
- **Server (`/server`)**: Node.js + Express (ES modules, `async/await`), MongoDB + Mongoose, `bcrypt`, `jsonwebtoken` in `httpOnly` cookies, MongoDB GridFS (`avatars`, `project-images`, `project-files`) via `multer` memory storage, Zod validation, `@google/genai` (server-side only).
- **Structure**: `/client/src/{components, pages, hooks, context, services, styles, validators}` and `/server/{config, controllers, middleware, models, routes, services, tests, validators}`.

## Engineering & UX Rules
- Consistent API response shape: `{ success, data, message }` via `sendSuccess` and central `errorHandler` (never leak stack traces or secrets).
- Secrets belong only in `.env`; keep `.env.example` updated (`GEMINI_MODEL` left empty in `.env.example`, never hard-coded).
- Enforce server-side authorization (owner or admin) on every write and private read, and pagination on list endpoints.
- Never expose private fields (`email`, `password`, `isBanned`) or private GridFS `fileId`s in public responses.
- Reuse existing design system components, `fileUrl()`, `ToastContext`, `ConfirmModal`, and `protect`/`validate` middleware rather than recreating them.
- Maintain WCAG AA contrast (light & dark themes), 44px minimum touch targets, visible focus rings, `aria-live` status updates, `prefers-reduced-motion`, and loading/empty/error/success states.

## Agent Workflow Rules
- Do not run `git status` or re-read files unnecessarily.
- Only cite observed file paths, symbol names, and post-edit command results.

## Verification Commands
- **Server tests**: `cd server && npm test`
- **Client build**: `cd client && npm run build`
- **Dev servers**: `cd server && npm run dev` and `cd client && npm run dev`
