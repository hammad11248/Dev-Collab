# Dev-Collab

A web platform where developers share Idea, In progress, Abandoned, or Completed projects, find collaborators, chat, and buy/sell projects.

## Structure

- `/client` — React 18 + Vite, React Router, React-Bootstrap + Bootstrap 5, custom CSS tokens, Axios, React Hook Form + Zod
- `/server` — Node.js + Express (ES modules), Mongoose, Helmet, CORS, Cookie Parser, Rate Limiting, Vitest + Supertest

## Local Setup

### 1. Server
```bash
cd server
cp .env.example .env
# Add your MongoDB Atlas URI and JWT_SECRET to server/.env
npm install
npm run dev
```

### 2. Client
```bash
cd client
cp .env.example .env
npm install
npm run dev
```

## Verification Commands

- Server tests: `cd server && npm test`
- Client build: `cd client && npm run build`
