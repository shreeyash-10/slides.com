/* eslint-disable @next/next/no-img-element */
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  type DepthLevel,
  type LlmProvider,
  estimateCredits,
} from "@/lib/credits";
import type { DeckConfig } from "@/lib/deckStore";
import styles from "./upload.module.css";

type UploadResponse = {
  deckId: string;
  slideCount: number;
  name?: string;
  config?: DeckConfig;
};

export default function UploadPage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [slideCount, setSlideCount] = useState(5);
  const [totalMinutes, setTotalMinutes] = useState(12);
  const [usePerSlideMinutes, setUsePerSlideMinutes] = useState(false);
  const [perSlideMinutes, setPerSlideMinutes] = useState(3);
  const [depth, setDepth] = useState<DepthLevel>("standard");
  const [language, setLanguage] = useState("en-US");
  const [llmProvider, setLlmProvider] = useState<LlmProvider>("groq");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<UploadResponse | null>(null);

  const effectiveTotalMinutes = useMemo(() => {
    if (usePerSlideMinutes) {
      return Math.max(1, Math.round(perSlideMinutes * slideCount));
    }
    return Math.max(1, totalMinutes);
  }, [perSlideMinutes, slideCount, totalMinutes, usePerSlideMinutes]);

  const creditEstimate = useMemo(
    () => estimateCredits(effectiveTotalMinutes, depth),
    [depth, effectiveTotalMinutes]
  );

  const previewName = useMemo(
    () => file?.name ?? uploaded?.name ?? "deck.pdf",
    [file, uploaded]
  );

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file) {
      setError("Select a PDF to upload");
      return;
    }

    setLoading(true);
    setError(null);

    const body = new FormData();
    body.append("file", file);
    body.append("slideCount", String(slideCount));
    body.append("totalMinutes", String(effectiveTotalMinutes));
    body.append(
      "perSlideMinutes",
      usePerSlideMinutes ? String(perSlideMinutes) : ""
    );
    body.append("depth", depth);
    body.append("language", language);
    body.append("llmProvider", llmProvider);

    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body,
      });

      if (!res.ok) {
        throw new Error("Upload failed");
      }

      const json = (await res.json()) as UploadResponse;
      setUploaded(json);
      router.push(`/present/${json.deckId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className={styles.shell}>
      <div className={styles.left}>
        <div className={styles.crumbs}>
          <Link href="/">Home</Link>
          <span aria-hidden="true">/</span>
          <span>Upload</span>
        </div>
        <h1>Upload a deck</h1>
        <p className={styles.lede}>
          Drag in a PDF or PPTX and we&apos;ll create a LiveKit-ready session. The
          API
          currently seeds placeholder slides; swap in Textract/Deepgram once the
          backend agent is live.
        </p>

        <form className={styles.form} onSubmit={onSubmit}>
          <label className={styles.field}>
            <span>Deck file (PDF or PPTX)</span>
            <input
              type="file"
              accept="application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>

          <label className={styles.field}>
            <span>Slide count (placeholder)</span>
            <input
              type="number"
              min={1}
              value={slideCount}
              onChange={(e) => setSlideCount(Number(e.target.value))}
            />
          </label>

          <div className={styles.fieldGroup}>
            <label className={styles.field}>
              <span>Total presentation time (minutes)</span>
              <input
                type="number"
                min={1}
                value={totalMinutes}
                onChange={(e) => setTotalMinutes(Number(e.target.value))}
              />
            </label>

            <label className={styles.checkbox}>
              <input
                type="checkbox"
                checked={usePerSlideMinutes}
                onChange={(e) => setUsePerSlideMinutes(e.target.checked)}
              />
              <span>Set a specific minutes-per-slide target</span>
            </label>

            {usePerSlideMinutes && (
              <label className={styles.field}>
                <span>Minutes per slide</span>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={perSlideMinutes}
                  onChange={(e) => setPerSlideMinutes(Number(e.target.value))}
                />
              </label>
            )}
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.field}>
              <span>Depth of explanation</span>
              <select
                value={depth}
                onChange={(e) => setDepth(e.target.value as DepthLevel)}
              >
                <option value="brief">Brief (headlines)</option>
                <option value="standard">Standard (balanced)</option>
                <option value="deep">Deep (detailed)</option>
              </select>
            </label>

            <label className={styles.field}>
              <span>Presentation language</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
              >
                <option value="en-US">English (US)</option>
                <option value="es-ES">Spanish (ES)</option>
                <option value="fr-FR">French (FR)</option>
                <option value="de-DE">German (DE)</option>
                <option value="hi-IN">Hindi (IN)</option>
                <option value="ja-JP">Japanese (JP)</option>
              </select>
            </label>
          </div>

          <div className={styles.fieldGroup}>
            <label className={styles.field}>
              <span>LLM provider</span>
              <select
                value={llmProvider}
                onChange={(e) => setLlmProvider(e.target.value as LlmProvider)}
              >
                <option value="groq">Groq (default)</option>
                <option value="bedrock">AWS Bedrock</option>
              </select>
            </label>
          </div>

          <div className={styles.creditRow}>
            <div>
              <strong>Estimated credits</strong>
              <p>
                {creditEstimate} credits for ~{effectiveTotalMinutes} minutes (
                {depth} depth)
              </p>
            </div>
            <div className={styles.creditBadge}>{creditEstimate}</div>
          </div>

          <button className={styles.submit} type="submit" disabled={loading}>
            {loading ? "Uploading..." : "Upload & start presenting"}
          </button>
          {error && <p className={styles.error}>{error}</p>}
          {uploaded && (
            <p className={styles.success}>
              Deck ready. Redirecting to presenter for <strong>{previewName}</strong>{" "}
              (slides: {uploaded.slideCount})
            </p>
          )}
        </form>

        <div className={styles.callout}>
          <h3>Pipeline phases</h3>
          <ul>
            <li>Phase 1: upload, placeholder slide images, Groq slide explain</li>
            <li>Phase 2: LiveKit room + token mint, mic publish</li>
            <li>Phase 3: Agent joins, turn detection + Deepgram → Groq → Murf</li>
            <li>Phase 4: Listening window + auto-advance/interrupt logic</li>
          </ul>
        </div>
      </div>

      <div className={styles.right}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <span className={styles.badge}>Preview</span>
            <span className={styles.filename}>{previewName}</span>
          </div>
          <div className={styles.previewBox}>
            <img
              alt="Slide preview placeholder"
              src="https://placehold.co/640x360/0f1728/eff2ff?text=Slide+preview"
            />
          </div>
          <div className={styles.hint}>
            You will land on <code>/present/&lt;deckId&gt;</code> immediately after
            upload. LiveKit tokens are minted per room in the presenter screen.
          </div>
        </div>

        <div className={styles.helper}>
          No PDF?{" "}
          <Link href="/present/demo-deck">
            Use the seeded demo deck (3 slides)
          </Link>
        </div>
      </div>
    </main>
  );
}
