import { NextResponse } from "next/server";
import { GoogleGenAI, Schema, Type } from "@google/genai";
import {
  analyzeNutrition,
  ExtractedNutrition,
  HealthProfile,
} from "@/lib/analyzers";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const nutritionSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    productName: {
      type: Type.STRING,
      description: "Product name from the label or fallback hint",
    },
    servingLabel: {
      type: Type.STRING,
      description: "Human-readable serving size, e.g. '45g (1/2 cup)' or '100g'",
    },
    servingGrams: {
      type: Type.NUMBER,
      description: "Numeric serving weight or volume in grams/ml (e.g. 45 or 100)",
    },
    calories: {
      type: Type.NUMBER,
      description: "Energy in kcal for one servingGrams serving",
    },
    totalFat: {
      type: Type.NUMBER,
      description: "Total fat in grams for one servingGrams serving",
    },
    sugars: {
      type: Type.NUMBER,
      description: "Total sugars in grams for one servingGrams serving",
    },
    sodium: {
      type: Type.NUMBER,
      description:
        "Sodium in milligrams (mg) for one servingGrams serving. If listed as Salt in grams, convert via sodium_mg = salt_g * 400",
    },
    protein: {
      type: Type.NUMBER,
      description: "Protein in grams for one servingGrams serving",
    },
    fiber: {
      type: Type.NUMBER,
      description: "Dietary fiber in grams for one servingGrams serving (0 if unlisted)",
    },
  },
  required: [
    "productName",
    "servingLabel",
    "servingGrams",
    "calories",
    "totalFat",
    "sugars",
    "sodium",
    "protein",
    "fiber",
  ],
};

export async function POST(request: Request) {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return NextResponse.json(
        { error: "Missing GEMINI_API_KEY on server" },
        { status: 500 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("image") as File | null;
    const productNameHint = (formData.get("productName") as string | null)?.trim();
    const profile =
      (formData.get("profile") as HealthProfile | null) ||
      "General Wellness (Standard)";

    if (!file) {
      return NextResponse.json(
        { error: "No label image uploaded" },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const base64Image = Buffer.from(bytes).toString("base64");

    const prompt = [
      "Extract the Nutrition Facts from this food label image.",
      productNameHint
        ? `User provided product name hint: "${productNameHint}". Use it if the package title is not visible.`
        : "Infer the product name if visible on the packaging, otherwise return 'Scanned Food Item'.",
      "IMPORTANT: If the label lists columns for both 'Per 100g' and 'Per Serving', extract the 'Per Serving' column and set servingGrams to that exact serving weight in grams.",
      "If the label only lists 'Per 100g', set servingGrams to 100 and servingLabel to '100g'.",
      "Ensure all macro values (calories, totalFat, sugars, sodium, protein, fiber) correspond to that exact servingGrams amount.",
    ].join(" ");

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          inlineData: {
            mimeType: file.type || "image/jpeg",
            data: base64Image,
          },
        },
        prompt,
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: nutritionSchema,
        temperature: 0.1,
      },
    });

    if (!response.text) {
      return NextResponse.json(
        { error: "Gemini returned an empty response" },
        { status: 502 }
      );
    }

    const extracted = JSON.parse(response.text) as ExtractedNutrition;
    const result = analyzeNutrition(extracted, profile);

    return NextResponse.json(result);
  } catch (err) {
    console.error("Error in POST /api/scan:", err);
    return NextResponse.json(
      { error: "Failed to analyze nutrition label" },
      { status: 500 }
    );
  }
}
