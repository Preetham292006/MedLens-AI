# MedLens AI

AI-powered clinical record intelligence platform and autonomous medical education assistant powered by Google Gemini Flash, deterministic clinical verification, and grounded RAG.

[![Next.js 15](https://img.shields.io/badge/Next.js-15.5.25-006C78.svg)](https://nextjs.org/)
[![Google Gemini Flash](https://img.shields.io/badge/Gemini%20Flash-2.5%20%2F%202.0-indigo.svg)](https://aistudio.google.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue.svg)](https://www.typescriptlang.org/)
[![Vitest](https://img.shields.io/badge/Tests-210%20Passing%20(22%20Suites)-emerald.svg)](https://vitest.dev/)

## Live Links

- **Live Demo (Web App):** https://hackathon-rho-jet.vercel.app
- **Autonomous AI Assistant:** https://hackathon-rho-jet.vercel.app/assistant
- **API Health Check:** https://hackathon-rho-jet.vercel.app/api/health

> Works out of the box on Vercel even without an API key via **Interactive Demo / Fallback Mode** (using deterministic medical report parsers, curated clinical literature RAG, and a clear status indicator). Add `GEMINI_API_KEY` locally or in Vercel environment settings to enable live Gemini Flash inference.

---

## Key Features

- **Multimodal Medical Report Parsing (`/api/extract`):** Extracts structured laboratory panels (CBC, CMP, LFT, KFT, Lipid, Thyroid, Urinalysis), 12-lead ECG intervals, and radiology findings from PDFs, images, and raw clinical text using Google Gemini Flash with fault-tolerant multi-document batching.
- **Deterministic Reference-Range Engine:** Evaluates `LOW`, `NORMAL`, `HIGH`, and critical panic thresholds (`CAP/CLIA`) strictly from bounds present in the source document—marking absent intervals as `NOT_PROVIDED` rather than hallucinating ranges.
- **12-Lead ECG Waveform & Electrophysiology Dashboard:** Parses ventricular heart rate, PR, QRS, QT/QTc, P/QRS/T axes, and calibration markers with interactive Lead II visualization.
- **5-Tier Clinical Provenance & Clinician Verification:** Tracks origin metadata (`PATIENT_PROVIDED`, `REPORT_EXTRACTED`, `DERIVED_FROM_SOURCE`, `AI_GENERATED`, `USER_VERIFIED`) with side-by-side inspection and editable clinician sign-off.
- **Autonomous Grounded RAG Medical Assistant (`/assistant`):** Independent conversational health educator grounded in curated WHO, CDC, NIH MedlinePlus, NHS, and ICMR guidance with cosine similarity + lexical boosting, inline `[n]` citations, and zero-latency emergency symptom triage (`112` / `911` / `999`).
- **Multilingual Clinical Summaries & Text-to-Speech (`/api/summarize`, `/api/translate`):** Generates Patient-Friendly and Detailed Medical summaries translated into 5+ Indian languages with numeric-preservation validation and Web Speech API audio narration.

---

## Tech Stack & Architecture

- **Frontend & Full-Stack Framework:** Next.js 15 (App Router), React 19, TypeScript (Strict), Tailwind CSS
- **AI & Embeddings:** `@google/genai` (`gemini-2.5-flash` with `gemini-2.0-flash` / `gemini-1.5-flash` failover, `gemini-embedding-001`)
- **Backend / Serverless API:** Next.js Route Handlers (`src/app/api/*`) with Zod validation, rate limiting, and CORS headers
- **Vector Storage:** Dual-mode engine — PostgreSQL + `pgvector` when `DATABASE_URL` is configured, or Zero-Setup In-Memory Cosine Vector Index automatically
- **Testing:** Vitest + React Testing Library (22 suites, 210 automated tests)

### Folder Structure

```text
├── public/samples/         # Sample CBC, CMP, Urinalysis, Radiology, and 12-lead ECG reports
├── scripts/                # PostgreSQL + pgvector schema and knowledge seeding scripts
├── src/
│   ├── app/
│   │   ├── api/            # Serverless endpoints (/health, /extract, /summarize, /translate, /chat, /knowledge)
│   │   ├── assistant/      # Autonomous Grounded RAG AI Medical Assistant UI
│   │   └── page.tsx        # Main MedLens Clinical Workspace & Dashboard
│   ├── components/         # Uploader, Results Matrix, ECG Viewer, Summary Card, Chat UI, Provenance Drawer
│   └── lib/                # Gemini client, deterministic range/ECG/radiology engines, safety filters, RAG pipeline
├── tests/                  # 22 Vitest suites covering RAG, extraction, safety, translation, and API routes
├── .env.example            # Environment variable template
└── vercel.json             # Vercel Next.js serverless configuration
```

---

## Local Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and configure your Gemini Flash API key:

```bash
cp .env.example .env.local
```

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
NEXT_PUBLIC_API_URL=
DATABASE_URL=
RAG_EMBEDDING_MODEL=gemini-embedding-001
ADMIN_INGEST_KEY=your_admin_ingest_key_here
```

> Note: Leave `DATABASE_URL` blank to run in Zero-Setup In-Memory Vector Mode. Leave `GEMINI_API_KEY` blank to explore the full workflow in Interactive Demo Mode.

### 3. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the Clinical Workspace and [http://localhost:3000/assistant](http://localhost:3000/assistant) for the AI Medical Assistant.

### 4. Verification & Production Build

```bash
# TypeScript strict check
npm run lint

# Run all 22 test suites (210 tests)
npm test

# Build for production
npm run build
```

---

## Medical Disclaimer

For educational and demonstration purposes only; not intended for clinical diagnosis.
