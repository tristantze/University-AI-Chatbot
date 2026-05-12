# UTS AI Chatbot

This project is a university chatbot for the University of Technology Sarawak (UTS). It provides a student-facing web chat interface backed by a lightweight Node.js server, a curated UTS knowledge base, and optional AI responses through Gemini or OpenAI.

## What it does

- Answers common UTS questions from a built-in university knowledge base
- Supports a Gemini-backed response mode when `GEMINI_API_KEY` is configured
- Also supports OpenAI as an optional secondary provider
- Includes a responsive student-facing chat UI with UTS-inspired styling
- Ships without external npm dependencies so it can run immediately

## Project structure

```text
.
|-- data/
|   `-- university.json
|-- public/
|   |-- app.js
|   |-- index.html
|   `-- styles.css
|-- .env.example
|-- package.json
|-- README.md
`-- server.js
```

## Run it

1. Start the app:

```bash
node server.js
```

2. Open `http://127.0.0.1:3000`

3. Optional: create a `.env` file based on `.env.example` to enable AI responses.

## Environment variables

- `GEMINI_API_KEY`: enables Gemini AI replies
- `GEMINI_MODEL`: defaults to `gemini-2.5-flash`
- `OPENAI_API_KEY`: optional fallback/alternative provider
- `OPENAI_MODEL`: defaults to `gpt-4.1-mini`
- `PORT`: defaults to `3000`

## Customizing the university data

Edit `data/university.json` if you want to expand or refine the UTS data:

- contact information
- knowledge-base topics, keywords, and answers
- programme-specific fee details
- admissions and student support FAQs

## Notes

- Without an API key, the chatbot still works in fallback mode using local university answers.
- If both keys are present, the app currently prefers Gemini.
- The Gemini integration uses Google's `generateContent` endpoint with grounded context from the knowledge base.
