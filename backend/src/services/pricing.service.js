// Base INR/kg rates & CO2 savings (kg CO2 per kg recycled) by e-waste category
const CATEGORY_RATES = {
  smartphone: { inrPerKg: 950, co2PerKg: 14.5 },
  laptop: { inrPerKg: 650, co2PerKg: 12.0 },
  battery: { inrPerKg: 180, co2PerKg: 6.2 },
  charger_cable: { inrPerKg: 140, co2PerKg: 4.0 },
  television: { inrPerKg: 120, co2PerKg: 7.5 },
  monitor: { inrPerKg: 150, co2PerKg: 8.0 },
  small_appliance: { inrPerKg: 90, co2PerKg: 5.0 },
  large_appliance: { inrPerKg: 75, co2PerKg: 6.5 },
  desktop_component: { inrPerKg: 320, co2PerKg: 9.5 },
  printer_peripheral: { inrPerKg: 110, co2PerKg: 5.5 },
  other: { inrPerKg: 80, co2PerKg: 4.5 },
};

const CONDITION_MULTIPLIER = {
  working: 1.5,
  repairable: 1.15,
  broken: 0.85,
  scrap: 0.65,
};

export function estimatePrice(category, approxWeightKg, condition = "broken") {
  const rate = CATEGORY_RATES[category] || CATEGORY_RATES.other;
  const mult = CONDITION_MULTIPLIER[condition] || 1.0;
  const weight = Math.max(0.1, Number(approxWeightKg) || 0.5);

  const estimatedPriceInr = Math.round(rate.inrPerKg * weight * mult);
  const co2SavedKg = Number((rate.co2PerKg * weight).toFixed(2));
  const ecoPoints = Math.max(10, Math.round(weight * 25));

  return {
    estimatedPriceInr,
    co2SavedKg,
    ecoPoints,
    ratePerKgInr: Math.round(rate.inrPerKg * mult),
  };
}

export async function analyzeItemPhoto({ imageBase64, filename = "" }) {
  // If an Anthropic API key is configured, use Claude Vision for real photo detection
  if (process.env.ANTHROPIC_API_KEY && imageBase64?.startsWith("data:image/")) {
    try {
      const [meta, base64Data] = imageBase64.split(",");
      const mediaType = meta.match(/data:(image\/[a-zA-Z0-9.+-]+);base64/)?.[1] || "image/jpeg";

      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": process.env.ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: process.env.VISION_MODEL || "claude-sonnet-4-20250514",
          max_tokens: 300,
          messages: [
            {
              role: "user",
              content: [
                { type: "image", source: { type: "base64", media_type: mediaType, data: base64Data } },
                {
                  type: "text",
                  text: 'Identify this e-waste item. Return ONLY valid JSON with keys: title, category (one of smartphone, laptop, battery, charger_cable, television, monitor, small_appliance, large_appliance, desktop_component, printer_peripheral, other), brand, condition (working, repairable, broken, scrap), approxWeightKg (number).',
                },
              ],
            },
          ],
        }),
      });

      if (res.ok) {
        const json = await res.json();
        const text = json.content?.[0]?.text || "";
        const match = text.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          return { ...parsed, source: "claude-vision", ...estimatePrice(parsed.category, parsed.approxWeightKg, parsed.condition) };
        }
      }
    } catch (err) {
      console.warn("Vision API fallback triggered:", err.message);
    }
  }

  // Smart offline fallback (works immediately without paid API keys)
  const lower = filename.toLowerCase();
  let detected = { title: "Used Electronic Device", category: "smartphone", brand: "Generic", condition: "broken", approxWeightKg: 0.25 };
  if (lower.includes("laptop") || lower.includes("mac") || lower.includes("dell") || lower.includes("hp")) {
    detected = { title: "Old Laptop", category: "laptop", brand: "Dell", condition: "repairable", approxWeightKg: 2.1 };
  } else if (lower.includes("batt")) {
    detected = { title: "Lithium-Ion Battery Pack", category: "battery", brand: "Generic", condition: "scrap", approxWeightKg: 0.4 };
  } else if (lower.includes("tv") || lower.includes("monitor") || lower.includes("screen")) {
    detected = { title: "LED Monitor / TV", category: "monitor", brand: "Samsung", condition: "broken", approxWeightKg: 4.5 };
  } else if (lower.includes("charger") || lower.includes("cable")) {
    detected = { title: "Chargers & Power Cables Bundle", category: "charger_cable", brand: "Mixed", condition: "scrap", approxWeightKg: 0.6 };
  }

  return {
    ...detected,
    source: "smart-estimator",
    ...estimatePrice(detected.category, detected.approxWeightKg, detected.condition),
  };
}