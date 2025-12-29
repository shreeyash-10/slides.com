import { NextResponse } from "next/server";
import { createDeck } from "@/lib/deckStore";
import { type DepthLevel, type LlmProvider } from "@/lib/credits";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const backend = process.env.BACKEND_BASE_URL;

    if (backend) {
      const res = await fetch(`${backend}/upload`, {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      return NextResponse.json(json, { status: res.status });
    }

    const slideCount = Number(formData.get("slideCount")) || 5;
    const totalMinutes = Number(formData.get("totalMinutes")) || 10;
    const perSlideMinutesValue = Number(formData.get("perSlideMinutes"));
    const depth = (formData.get("depth") as DepthLevel) || "standard";
    const language = (formData.get("language") as string) || "en-US";
    const llmProvider = (formData.get("llmProvider") as LlmProvider) || "groq";
    const file = formData.get("file");

    const name =
      typeof file === "object" && file && "name" in file
        ? (file as File).name
        : "deck.pdf";

    const deck = createDeck(
      name,
      Math.max(slideCount, 1),
      {
        totalMinutes: Math.max(1, Math.round(totalMinutes)),
        perSlideMinutes:
          perSlideMinutesValue && perSlideMinutesValue > 0
            ? perSlideMinutesValue
            : undefined,
        depth,
        language,
        llmProvider,
      },
      "Placeholder extracted text"
    );

    return NextResponse.json({
      deckId: deck.id,
      slideCount: deck.slides.length,
      name: deck.name,
      config: deck.config,
    });
  } catch (error) {
    console.error("[api/upload] failed", error);
    return NextResponse.json(
      { error: "Unable to upload deck placeholder" },
      { status: 500 }
    );
  }
}
