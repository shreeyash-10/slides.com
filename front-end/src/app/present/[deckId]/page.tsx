/* eslint-disable @next/next/no-img-element */
"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Room,
  RoomEvent,
  Track,
  createLocalAudioTrack,
} from "livekit-client";
import styles from "./present.module.css";
import type { DeckConfig } from "@/lib/deckStore";

type PresenterState = "narrating" | "listening" | "answering" | "advance";

type Slide = {
  number: number;
  text: string;
  image?: string;
  script?: string;
  audioUrl?: string;
};

type DeckMeta = {
  deckId: string;
  name?: string;
  slideCount: number;
  config?: DeckConfig;
};

type LivekitStatus = "disconnected" | "connecting" | "connected";

const stateCopy: Record<PresenterState, string> = {
  narrating: "Explaining the slide with Groq + Murf",
  listening: "Listening for a question (turn detection)",
  answering: "Answering via Groq + Murf",
  advance: "Advancing to the next slide",
};

export default function PresenterPage() {
  const params = useParams<{ deckId?: string }>();
  const deckId = Array.isArray(params?.deckId)
    ? params.deckId[0]
    : params?.deckId;
  const [meta, setMeta] = useState<DeckMeta | null>(null);
  const [slide, setSlide] = useState<Slide | null>(null);
  const [currentSlide, setCurrentSlide] = useState(1);
  const [state, setState] = useState<PresenterState>("narrating");
  const [livekitStatus, setLivekitStatus] =
    useState<LivekitStatus>("disconnected");
  const [roomName, setRoomName] = useState<string>("deck-pending");
  const [agentStatus, setAgentStatus] = useState("queued");
  const [listeningDeadline, setListeningDeadline] = useState<number | null>(
    null
  );
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [captions, setCaptions] = useState<string[]>([]);
  const [captionLanguage, setCaptionLanguage] = useState<string>("en-US");
  const [autoNarrate, setAutoNarrate] = useState(false);
  const [narrationScript, setNarrationScript] = useState<string | null>(null);
  const roomRef = useRef<Room | null>(null);
  const attachedAudioRef = useRef<HTMLMediaElement[]>([]);
  const narrationRef = useRef<HTMLAudioElement | null>(null);
  const narratingRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const streamQueueRef = useRef<Int16Array[]>([]);
  const streamDoneRef = useRef(false);
  const streamEndedRef = useRef(false);
  const streamAbortRef = useRef<AbortController | null>(null);

  const slideTotal = meta?.slideCount ?? 0;
  const stateDescription = stateCopy[state];
  const config = meta?.config;
  const totalMinutes = config?.totalMinutes ?? 0;
  const creditsEstimated = config?.creditsEstimated ?? 0;

  const bumpSlide = useCallback((delta: number) => {
    setCurrentSlide((prev) => {
      if (!slideTotal) {
        return Math.max(1, prev + delta);
      }
      return Math.min(Math.max(1, prev + delta), slideTotal);
    });
  }, [slideTotal]);

  const stopNarration = useCallback(() => {
    if (narrationRef.current) {
      narrationRef.current.pause();
      narrationRef.current = null;
    }
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    streamQueueRef.current = [];
    streamDoneRef.current = false;
    streamEndedRef.current = false;
    if (processorRef.current && audioContextRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    narratingRef.current = false;
  }, []);

  const playPcmStream = useCallback(
    async (stream: ReadableStream<Uint8Array>, onEnd: () => void) => {
      const audioContext = new AudioContext({ sampleRate: 24000 });
      audioContextRef.current = audioContext;
      streamQueueRef.current = [];
      streamDoneRef.current = false;
      streamEndedRef.current = false;

      const processor = audioContext.createScriptProcessor(4096, 0, 1);
      processorRef.current = processor;
      processor.onaudioprocess = (event) => {
        const output = event.outputBuffer.getChannelData(0);
        output.fill(0);
        let offset = 0;

        while (offset < output.length && streamQueueRef.current.length > 0) {
          const chunk = streamQueueRef.current[0];
          const needed = output.length - offset;
          const slice = chunk.subarray(0, needed);
          for (let i = 0; i < slice.length; i += 1) {
            output[offset + i] = slice[i] / 32768;
          }
          if (needed >= chunk.length) {
            streamQueueRef.current.shift();
          } else {
            streamQueueRef.current[0] = chunk.subarray(needed);
          }
          offset += slice.length;
        }

        if (
          streamDoneRef.current &&
          streamQueueRef.current.length === 0 &&
          !streamEndedRef.current
        ) {
          streamEndedRef.current = true;
          onEnd();
        }
      };

      processor.connect(audioContext.destination);
      await audioContext.resume();

      const reader = stream.getReader();
      let carry: Uint8Array | null = null;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || value.length === 0) continue;

          let buffer = value;
          if (carry) {
            const merged = new Uint8Array(carry.length + value.length);
            merged.set(carry);
            merged.set(value, carry.length);
            buffer = merged;
            carry = null;
          }

          if (buffer.length % 2 !== 0) {
            carry = buffer.slice(buffer.length - 1);
            buffer = buffer.slice(0, buffer.length - 1);
          }

          const pcm = new Int16Array(
            buffer.buffer,
            buffer.byteOffset,
            buffer.byteLength / 2
          );
          streamQueueRef.current.push(new Int16Array(pcm));
        }
      } catch (err) {
        streamDoneRef.current = true;
        streamQueueRef.current = [];
      } finally {
        streamDoneRef.current = true;
      }
    },
    []
  );

  useEffect(() => {
    if (!deckId) return;
    const fetchMeta = async () => {
      const res = await fetch(`/api/decks/${deckId}`);
      if (!res.ok) return;
      const json = (await res.json()) as DeckMeta;
      setMeta(json);
      setRoomName(`deck-${json.deckId}`);
      if (json.config?.language) {
        setCaptionLanguage(json.config.language);
      }
    };
    fetchMeta();
  }, [deckId]);

  useEffect(() => {
    if (!deckId) return;
    const fetchSlide = async () => {
      const res = await fetch(`/api/decks/${deckId}/slide/${currentSlide}`);
      if (!res.ok) return;
      const json = (await res.json()) as { slide: Slide };
      setSlide(json.slide);
    };
    fetchSlide();
  }, [deckId, currentSlide]);

  useEffect(() => {
    setNarrationScript(null);
  }, [currentSlide, deckId]);

  useEffect(() => {
    if (!deckId) return;
    const startPresentation = async () => {
      try {
        const res = await fetch("/api/present/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deckId }),
        });
        if (!res.ok) return;
        const json = await res.json();
        setRoomName(json.roomName);
        if (json.agent?.status) {
          setAgentStatus(json.agent.status);
        }
      } catch (err) {
        console.warn("[present/start] failed to initialize", err);
      }
    };
    startPresentation();
  }, [deckId]);

  useEffect(() => {
    if (!autoNarrate) {
      stopNarration();
      return;
    }
    if (!deckId || !slide?.number) return;
    if (narratingRef.current) return;

    const onNarrationEnd = () => {
      narratingRef.current = false;
      if (autoNarrate && slide.number < slideTotal) {
        bumpSlide(1);
      } else {
        setAutoNarrate(false);
        setState("listening");
      }
    };

    const runNarration = async () => {
      narratingRef.current = true;
      setState("narrating");
      setStatusNote("Streaming narration...");

      try {
        const controller = new AbortController();
        streamAbortRef.current = controller;
        const res = await fetch(
          `/api/decks/${deckId}/slide/${slide.number}/stream`,
          { method: "POST", signal: controller.signal }
        );

        if (res.ok && res.body) {
          await playPcmStream(res.body, onNarrationEnd);
          return;
        }
        throw new Error("Stream unavailable, falling back.");
      } catch (err) {
        try {
          const res = await fetch(
            `/api/decks/${deckId}/slide/${slide.number}/narrate`,
            { method: "POST" }
          );
          if (!res.ok) {
            throw new Error("Narration failed");
          }
          const json = await res.json();
          const scriptText =
            (json.script as string | undefined) ??
            slide.text ??
            "Slide narration unavailable.";
          setNarrationScript(scriptText);
          if (json.audioUrl) {
            const audio = new Audio(json.audioUrl);
            narrationRef.current = audio;
            audio.onended = onNarrationEnd;
            await audio.play();
            setStatusNote("Narrating with Murf...");
          } else if (typeof window !== "undefined" && "speechSynthesis" in window) {
            const utterance = new SpeechSynthesisUtterance(scriptText);
            utterance.lang = json.language ?? captionLanguage;
            utterance.onend = onNarrationEnd;
            window.speechSynthesis.speak(utterance);
            setStatusNote("Narrating with browser TTS fallback...");
          } else {
            narratingRef.current = false;
            setStatusNote("No TTS available for narration.");
          }
        } catch (fallbackErr) {
          narratingRef.current = false;
          setStatusNote(
            fallbackErr instanceof Error
              ? fallbackErr.message
              : "Narration request failed"
          );
        }
      }
    };

    runNarration();
  }, [
    autoNarrate,
    bumpSlide,
    captionLanguage,
    deckId,
    playPcmStream,
    slide,
    slideTotal,
    stopNarration,
  ]);

  useEffect(() => {
    if (state !== "listening") {
      setListeningDeadline(null);
      return undefined;
    }

    const newDeadline = Date.now() + 15000;
    setListeningDeadline(newDeadline);

    const interval = setInterval(() => {
      if (Date.now() > newDeadline) {
        setState("advance");
        setStatusNote("No speech detected for 15s. Auto-advancing.");
        bumpSlide(1);
      }
    }, 500);

    return () => clearInterval(interval);
  }, [state, currentSlide, bumpSlide]);

  useEffect(() => {
    if (state === "advance") {
      setState("narrating");
    }
  }, [state]);

  useEffect(() => {
    return () => {
      roomRef.current?.disconnect();
      roomRef.current?.removeAllListeners();
      attachedAudioRef.current.forEach((el) => el.remove());
      attachedAudioRef.current = [];
      stopNarration();
    };
  }, [stopNarration]);

  const connectLivekit = async () => {
    if (!deckId) return;
    setLivekitStatus("connecting");
    try {
      const res = await fetch("/api/livekit/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomName,
          identity: `presenter-${deckId}`,
          metadata: JSON.stringify({ deckId, role: "presenter" }),
        }),
      });

      if (!res.ok) {
        throw new Error("Token request failed");
      }

      const json = await res.json();
      const room = new Room({
        adaptiveStream: true,
        dynacast: true,
      });

      room
        .on(RoomEvent.TrackSubscribed, (track) => {
          if (track.kind === Track.Kind.Audio) {
            const el = track.attach();
            el.style.display = "none";
            document.body.appendChild(el);
            attachedAudioRef.current.push(el);
          }
        })
        .on(RoomEvent.TrackUnsubscribed, (track) => {
          track.detach().forEach((el) => el.remove());
        })
        .on(RoomEvent.DataReceived, (payload) => {
          const text = new TextDecoder().decode(payload);
          try {
            const event = JSON.parse(text) as {
              type?: string;
              text?: string;
              language?: string;
            };
            if (event.language) {
              setCaptionLanguage(event.language);
            }
            if (event.type === "caption" && event.text) {
              setCaptions((prev) => [event.text, ...prev].slice(0, 4));
            }
          } catch {
            if (text.trim()) {
              setCaptions((prev) => [text, ...prev].slice(0, 4));
            }
          }
        })
        .on(RoomEvent.Disconnected, () => {
          attachedAudioRef.current.forEach((el) => el.remove());
          attachedAudioRef.current = [];
          setLivekitStatus("disconnected");
        });

      await room.connect(json.url, json.token);
      const mic = await createLocalAudioTrack();
      await room.localParticipant.publishTrack(mic);

      roomRef.current = room;
      setLivekitStatus("connected");
      setStatusNote("Mic published. Agent will hear you when joined.");
    } catch (err) {
      setLivekitStatus("disconnected");
      setStatusNote(
        err instanceof Error ? err.message : "LiveKit connection failed"
      );
    }
  };

  const disconnectLivekit = () => {
    roomRef.current?.disconnect();
    setLivekitStatus("disconnected");
  };

  const simulateUserSpeech = () => {
    if (state !== "listening") {
      setState("listening");
    }
    setListeningDeadline(Date.now() + 15000);
    setTimeout(() => {
      setCaptions((prev) =>
        [
          "Simulated caption: What is the key takeaway for this slide?",
          ...prev,
        ].slice(0, 4)
      );
      setState("answering");
      setStatusNote("Simulated question received. Generating answer…");
      setTimeout(() => {
        setState("advance");
        setStatusNote("Answer delivered. Moving forward.");
        bumpSlide(1);
      }, 1200);
    }, 600);
  };

  const progressPercent = useMemo(() => {
    if (!slideTotal) return 0;
    return Math.min(100, Math.round((currentSlide / slideTotal) * 100));
  }, [currentSlide, slideTotal]);

  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <div>
          <p className={styles.crumbs}>
            <Link href="/">Home</Link> / <span>Presenter</span>
          </p>
          <h1>{meta?.name ?? "Presenter"}</h1>
          <p className={styles.sub}>
            Deck ID: <code>{deckId}</code> · Slides: {meta?.slideCount ?? "…"}
          </p>
        </div>
        <div className={styles.badges}>
          <span className={styles.badge}>State: {state}</span>
          <span className={styles.badge}>LiveKit: {livekitStatus}</span>
          <span className={styles.badge}>Agent: {agentStatus}</span>
        </div>
      </header>

      <section className={styles.grid}>
        <div className={styles.slidePane}>
          <div className={styles.slideMeta}>
            <span>
              Slide {slide?.number ?? currentSlide} / {slideTotal || "…"}
            </span>
            <div className={styles.progress}>
              <div style={{ width: `${progressPercent}%` }} />
            </div>
          </div>
          <div className={styles.slideBox}>
            {slide?.image ? (
              <img src={slide.image} alt={`Slide ${slide.number}`} />
            ) : (
              <div className={styles.slidePlaceholder}>Loading slide…</div>
            )}
          </div>
          <div className={styles.slideNotes}>
            <strong>Extracted text</strong>
            <p>{slide?.text ?? "Awaiting extraction"}</p>
            {narrationScript && (
              <>
                <strong>Latest narration script</strong>
                <p>{narrationScript}</p>
              </>
            )}
          </div>
        </div>

        <aside className={styles.panel}>
          <div className={styles.panelSection}>
            <div className={styles.panelHeader}>
              <h3>LiveKit connection</h3>
              <span className={styles.lightTag}>Room: {roomName}</span>
            </div>
            <p className={styles.help}>
              Press connect to publish mic audio and receive the agent&apos;s
              Murf TTS track. Turn detection happens server-side.
            </p>
            <div className={styles.actions}>
              <button
                className={styles.primary}
                onClick={connectLivekit}
                disabled={livekitStatus === "connected"}
              >
                {livekitStatus === "connecting"
                  ? "Connecting…"
                  : "Connect & publish mic"}
              </button>
              <button
                className={styles.secondary}
                onClick={disconnectLivekit}
                disabled={livekitStatus !== "connected"}
              >
                Disconnect
              </button>
            </div>
            {statusNote && <p className={styles.note}>{statusNote}</p>}
          </div>

          <div className={styles.panelSection}>
            <div className={styles.panelHeader}>
              <h3>Session config</h3>
              <span className={styles.lightTag}>
                {config?.llmProvider ?? "groq"}
              </span>
            </div>
            <div className={styles.configGrid}>
              <div>
                <span>Language</span>
                <strong>{config?.language ?? "en-US"}</strong>
              </div>
              <div>
                <span>Depth</span>
                <strong>{config?.depth ?? "standard"}</strong>
              </div>
              <div>
                <span>Total minutes</span>
                <strong>{totalMinutes || "—"}</strong>
              </div>
              <div>
                <span>Credits</span>
                <strong>{creditsEstimated || "—"}</strong>
              </div>
            </div>
            {config?.perSlideMinutes && (
              <p className={styles.note}>
                Target per slide: {config.perSlideMinutes} minutes
              </p>
            )}
          </div>

          <div className={styles.panelSection}>
            <div className={styles.panelHeader}>
              <h3>Presenter state</h3>
              <span className={styles.lightTag}>{state}</span>
            </div>
            <p className={styles.help}>{stateDescription}</p>
            <div className={styles.actions}>
              <button
                className={styles.primary}
                onClick={() => setAutoNarrate((prev) => !prev)}
              >
                {autoNarrate ? "Stop auto-narration" : "Auto-narrate slides"}
              </button>
              <button
                className={styles.secondary}
                onClick={() => setState("listening")}
              >
                Open listening window (15s)
              </button>
              <button className={styles.secondary} onClick={simulateUserSpeech}>
                Simulate question → answer
              </button>
              <button
                className={styles.secondary}
                onClick={() => bumpSlide(-1)}
              >
                Previous slide
              </button>
              <button
                className={styles.secondary}
                onClick={() => bumpSlide(1)}
              >
                Next slide
              </button>
            </div>
            {listeningDeadline && (
              <p className={styles.deadline}>
                Listening window closes in{" "}
                {Math.max(
                  0,
                  Math.ceil((listeningDeadline - Date.now()) / 1000)
                )}{" "}
                s unless you speak.
              </p>
            )}
          </div>

          <div className={styles.panelSection}>
            <div className={styles.panelHeader}>
              <h3>Live captions</h3>
              <span className={styles.lightTag}>{captionLanguage}</span>
            </div>
            <div className={styles.captionsBox}>
              {captions.length ? (
                captions.map((caption, idx) => (
                  <p key={`${caption}-${idx}`}>{caption}</p>
                ))
              ) : (
                <p className={styles.captionPlaceholder}>
                  Waiting for live captions from the agent…
                </p>
              )}
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}
