<!-- Developer Note: Update this knowledge base whenever a Dev-Collab feature ships or changes. -->

# Dev-Collab Platform Knowledge Base

Dev-Collab is a web platform where developers share **Idea**, **In progress**, **Abandoned**, or **Completed** projects, find collaborators, and browse projects to collaborate on or acquire.

## Currently Built Features

1. **Accounts & Authentication** (`/register`, `/login`, `/settings`):
   - Register with full name, unique lowercase username, email, and strong password (min 8 chars with uppercase, lowercase, and number).
   - Sign in with optional "Remember me" session persistence using secure `httpOnly` JWT cookies.
   - Change password or permanently delete your account (requires typing your username to confirm) on `/settings`.

2. **Developer Profiles** (`/u/:username`, `/profile/edit`):
   - Public profile page showing avatar (or initials fallback), headline, availability badge (`Open to collab` or `Busy`), location, bio, skills chips (up to 15), experience timeline, and social links (GitHub, LinkedIn, Portfolio).
   - Profile Editor (`/profile/edit`) with independent section saves, profile completeness progress bar, skills autocomplete, experience CRUD, and **avatar upload** (JPG, PNG, or WebP, max **1 MB**).

3. **Creating & Managing Projects** (`/projects/new`, `/projects/:id/edit`, `/projects/mine`):
   - **4-step Project Wizard**: Basics (title, summary, category, status: `idea`, `in-progress`, `abandoned`, `completed`), Details (Markdown editor with live preview, tech stack up to 20, tags up to 15, repository URL), Media & Files, and Sale & Collaboration settings.
   - **Draft autosave** (`isDraft: true`) keeps work safe across refreshes.
   - **File Upload Limits**:
     - Project Images (public gallery): JPG, PNG, or WebP, max **1 MB** per image (up to 10 images).
     - Project Files (private, downloadable by owner/admin): ZIP, PDF, Markdown (`.md`), or Text (`.txt`), max **10 MB** per file (up to 10 files).
   - **My Projects** (`/projects/mine`): Grid/Table toggle, status & Drafts filters, pagination, Edit, Duplicate (creates a new draft without copying files), and Soft Delete with a **10-second Undo** restore toast.

4. **Browsing, Discovery & Search** (`/`, `/projects`, `/projects/:id`):
   - Home page features live search with keyboard autocomplete (`/` shortcut focuses search), category chips, **Projects you might like** (signed-in users), **Trending (Last 30 Days)**, **Open to Collaborate**, and **Projects For Sale**.
   - Browse (`/projects`) supports URL-synced filters (category, status, tech stack, price range, Open to collaborate, For sale), sorting (Newest, Most Popular, Price), Grid/List views, pagination, and recent searches.
   - Project Details (`/projects/:id` or `/projects/:slug`) renders image gallery, sanitized Markdown, tech stack, owner card, and downloadable files for owners.

5. **Collaboration Requests**:
   - **Send a request** (`POST /api/collab-requests`): Signed-in developers can send a collaboration request with a message (10–500 chars) and optional `roleWanted` (up to 60 chars) on published, non-deleted projects with `isOpenToCollab` enabled (not your own project, not if already a collaborator, no duplicate pending request, and max 10 pending requests per user).
   - **Track requests** (`GET /api/collab-requests/sent`, `GET /api/collab-requests/received`, `GET /api/collab-requests/received/pending-count`): View paginated sent and received requests, filter by status (`pending`, `accepted`, `rejected`, `cancelled`), and check pending received counts.
   - **Respond** (`PATCH /api/collab-requests/:id/respond`): Project owners can **accept** (which adds the requester to the project's collaborators) or **reject** pending requests.
   - **Cancel & delete** (`PATCH /api/collab-requests/:id/cancel`, `DELETE /api/collab-requests/:id`): Requesters can cancel their own pending requests. Requesters or owners can delete non-pending requests.
   - **Manage collaborators**: Project owners can **remove** a collaborator (`DELETE /api/projects/:projectId/collaborators/:userId`), collaborators can **leave** a project (`POST /api/projects/:projectId/leave`), and users can check their collaboration status (`GET /api/projects/:projectId/my-collab-status`).

6. **AI Features**:
   - **AI Project Coach** (Step 2 of Project Wizard): Turns rough notes (20–3000 chars) into editable title, summary, Markdown description, tags, tech stack, and optional price range (only if already listed for sale). Requires explicit **Accept** per field.
   - **Suggested Collaborators** (owner-only on Project Details) & **Projects you might like** (Home page): Matches skills, tech stack, and availability with a 6-hour cache and automatic deterministic fallback ("Based on skills") if AI is unavailable.
   - **AI Revival Plan** (Project Details for `idea`, `in-progress`, `abandoned` projects): Generates an assessment (what's done & missing), 5–10 ordered steps with hour estimates, quick wins, and risks. Owners can check off, edit, reorder, or delete steps, toggle Public/Private visibility, regenerate, or delete the plan.

## Coming Soon (Not Available Yet)
If a user asks to perform or access any of the following, state clearly that it is **coming soon** and not available yet:
- **Buying & Selling Checkout / Payments** (Buy buttons are disabled placeholders)
- **Direct Messaging / Real-time Chat** between developers (Message buttons are disabled placeholders)
- **Reporting** projects or users (Report buttons are disabled placeholders)
- **Email Password Reset** and **Admin Dashboard** pages
