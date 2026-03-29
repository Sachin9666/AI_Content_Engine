# AI Content Generator

A complete React + Vite + Tailwind project for generating podcast, Twitter, LinkedIn, and summary content from a single topic.

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Notes

- The webhook request is sent as `text/plain`.
- For a real app, use the production n8n URL format: `/webhook/...`.
- A `webhook-test` URL only works right after clicking `Execute workflow` in n8n, and usually only for a single test call.
- The payload format is exactly:

```text
topic line
Podcast,Linkedin post,summary
```

- Tone is present in the UI only and is not included in the request body.
