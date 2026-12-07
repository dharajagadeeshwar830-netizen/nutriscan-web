import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";

export async function POST(req: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is missing in .env.local or Vercel settings." },
        { status: 500 }
      );
    }

    const { base64Image, mimeType } = await req.json();
    if (!base64Image) {
      return NextResponse.json({ error: "No image provided." }, { status: 400 });
    }

    const ai = new GoogleGenAI({ apiKey });

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          inlineData: {
            mimeType: mimeType || "image/jpeg",
            data: base64Image,
          },
        },
        {
          text:
            "Read this nutrition facts label (use the primary per-serving column). " +
            "Extract servingSize (e.g., '40 g' or '100 g'), calories (kcal), totalFatGrams (g), " +
            "sugarGrams (total sugars in g), sodiumMilligrams (convert g to mg if needed, e.g., 0.06 g = 60), " +
            "and proteinGrams (g). Return exact numbers.",
        },
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            servingSize: { type: Type.STRING },
            calories: { type: Type.NUMBER },
            totalFatGrams: { type: Type.NUMBER },
            sugarGrams: { type: Type.NUMBER },
            sodiumMilligrams: { type: Type.NUMBER },
            proteinGrams: { type: Type.NUMBER },
          },
          required: [
            "servingSize",
            "calories",
            "totalFatGrams",
            "sugarGrams",
            "sodiumMilligrams",
            "proteinGrams",
          ],
        },
      },
    });

    const data = JSON.parse(response.text || "{}");
    return NextResponse.json(data);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to analyze image.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
