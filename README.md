# Private Google Keep Chatbot

This is a private, single-user chatbot that uses Google OAuth for access control and OpenAI retrieval against a Google Keep vector store.

## Local Development

1. Install dependencies:

```bash
npm install
```

2. Create a `.env.local` with the values from `.env.example`.
3. Run the dev server:

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000) and sign in with the allowlisted Google account.

## Environment Variables

Required:
- `AUTH_SECRET`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `ALLOWED_EMAIL`
- `OPENAI_API_KEY`
- `OPENAI_MODEL`
- `VECTOR_STORE_ID`

Local dev only:
- `AUTH_URL=http://localhost:3000`

## Deployment (Vercel)

1. Push this repo to GitHub.
2. Import into Vercel.
3. Add env vars from `.env.example`.
4. Deploy and test:
   - Non-logged-in users are redirected to Google login.
   - Wrong Google account is blocked.
   - `/api/chat` rejects missing or invalid sessions.

## Notes Indexing (One-Time/Recurring)

1. Export Google Keep via Google Takeout.
2. Convert notes into one text/markdown file per note.
3. Upload notes to OpenAI and create a vector store.
4. Set `VECTOR_STORE_ID` in Vercel.
