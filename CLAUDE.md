# Project Notes

This repository contains a private, single-user chatbot built with Next.js.

## Purpose
- Google OAuth login with allowlisted email only.
- Streamed responses from OpenAI with Google Keep retrieval (vector store).
- No database or multi-user features.

## Key Files
- `auth.js`: NextAuth configuration and allowlist checks.
- `app/api/auth/[...nextauth]/route.js`: Auth route handler.
- `app/api/chat/route.js`: Protected streaming chat endpoint with file_search.
- `components/ChatClient.js`: Client chat UI + streaming handling.

## Environment Variables
- `AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `ALLOWED_EMAIL`, `OPENAI_API_KEY`, `OPENAI_MODEL`, `VECTOR_STORE_ID`

## Local Development
- `npm install`
- Create `.env.local` from `.env.example`
- `npm run dev`
