import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const { base64Image } = await request.json();

  if (!base64Image) {
    return NextResponse.json({ error: "No image provided" }, { status: 400 });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "API key not configured" }, { status: 500 });
  }

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1000,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: {
                  type: "base64",
                  media_type: "image/jpeg",
                  data: base64Image,
                },
              },
              {
                type: "text",
                text: `You are a receipt parser. Analyze this receipt image and extract the following information. Respond ONLY with a JSON object, no markdown, no backticks, no explanation:
{
  "vendor": "store/business name",
  "amount": 0.00,
  "date": "YYYY-MM-DD",
  "category": "one of: Dump Fees, Supplies, Gas/Fuel, Equipment, Food/Meals, Other",
  "description": "brief 3-5 word description of purchase",
  "confidence": "high, medium, or low"
}
If you cannot read part of the receipt, make your best guess and set confidence to "low". For the amount, use the total if visible, otherwise the largest amount shown.`,
              },
            ],
          },
        ],
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return NextResponse.json({ error: data.error?.message || "Anthropic API error" }, { status: response.status });
    }

    const text = data.content
      .filter((b: any) => b.type === "text")
      .map((b: any) => b.text)
      .join("");
    const clean = text.replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(clean);

    return NextResponse.json(parsed);
  } catch (err) {
    console.error("Receipt parsing failed:", err);
    return NextResponse.json({ error: "Failed to parse receipt" }, { status: 500 });
  }
}
