const TOPIC_URL_MAP: Array<{ keywords: string[]; url: string }> = [
  {
    keywords: ["time and work", "work", "pipes", "cistern"],
    url: "https://www.indiabix.com/aptitude/time-and-work/",
  },
  {
    keywords: ["percentage", "percent"],
    url: "https://www.indiabix.com/aptitude/percentage/",
  },
  {
    keywords: ["profit", "loss"],
    url: "https://www.indiabix.com/aptitude/profit-and-loss/",
  },
  {
    keywords: ["speed", "distance", "train", "boat"],
    url: "https://www.indiabix.com/aptitude/time-and-distance/",
  },
  {
    keywords: ["probability"],
    url: "https://www.indiabix.com/aptitude/probability/",
  },
  {
    keywords: ["number system", "numbers", "hcf", "lcm"],
    url: "https://www.indiabix.com/aptitude/numbers/",
  },
  {
    keywords: ["ratio", "proportion"],
    url: "https://www.indiabix.com/aptitude/ratio-and-proportion/",
  },
  {
    keywords: ["permutation", "combination"],
    url: "https://www.indiabix.com/aptitude/permutation-and-combination/",
  },
  {
    keywords: ["simple interest", "compound interest", "interest"],
    url: "https://www.indiabix.com/aptitude/simple-interest/",
  },
  {
    keywords: ["average"],
    url: "https://www.indiabix.com/aptitude/average/",
  },
  {
    keywords: ["seating"],
    url: "https://www.indiabix.com/logical-reasoning/seating-arrangement/",
  },
  {
    keywords: ["syllogism"],
    url: "https://www.indiabix.com/logical-reasoning/syllogism/",
  },
  {
    keywords: ["blood relation"],
    url: "https://www.indiabix.com/verbal-reasoning/blood-relation-test/",
  },
  {
    keywords: ["series"],
    url: "https://www.indiabix.com/logical-reasoning/number-series/",
  },
  {
    keywords: ["error spotting", "spotting error"],
    url: "https://www.indiabix.com/verbal-ability/spotting-errors/",
  },
  {
    keywords: ["synonym"],
    url: "https://www.indiabix.com/verbal-ability/synonyms/",
  },
  {
    keywords: ["antonym"],
    url: "https://www.indiabix.com/verbal-ability/antonyms/",
  },
  {
    keywords: ["comprehension"],
    url: "https://www.indiabix.com/verbal-ability/comprehension/",
  },
  {
    keywords: ["dbms", "sql", "database"],
    url: "https://www.indiabix.com/database/questions-and-answers/",
  },
  {
    keywords: ["operating system", "os"],
    url: "https://www.indiabix.com/computer-science/operating-systems-concepts/",
  },
  {
    keywords: ["network"],
    url: "https://www.indiabix.com/networking/networking-basics/",
  },
  {
    keywords: ["java"],
    url: "https://www.indiabix.com/java-programming/questions-and-answers/",
  },
  {
    keywords: ["c++", "cpp", "oops"],
    url: "https://www.indiabix.com/cpp-programming/questions-and-answers/",
  },
  {
    keywords: ["c programming"],
    url: "https://www.indiabix.com/c-programming/questions-and-answers/",
  },
];

function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/(p|div|li|tr|h[1-6]|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Fetches topic-relevant reference questions, answers, and explanations from IndiaBIX
 * as supplemental grounding for AI practice test generation.
 */
export async function fetchIndiaBixReference(
  category: string,
  topic: string
): Promise<string> {
  const combined = `${category} ${topic}`.toLowerCase();

  let targetUrl = "";
  for (const entry of TOPIC_URL_MAP) {
    if (entry.keywords.some((kw) => combined.includes(kw))) {
      targetUrl = entry.url;
      break;
    }
  }

  if (!targetUrl) {
    const slug = topic
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    if (!slug) return "";
    if (combined.includes("verbal") || combined.includes("english")) {
      targetUrl = `https://www.indiabix.com/verbal-ability/${slug}/`;
    } else if (combined.includes("reason")) {
      targetUrl = `https://www.indiabix.com/logical-reasoning/${slug}/`;
    } else {
      targetUrl = `https://www.indiabix.com/aptitude/${slug}/`;
    }
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; PrepPulseEducationalBot/1.0)",
      },
      cache: "no-store",
    });
    clearTimeout(timeoutId);

    if (!res.ok) return "";
    const html = await res.text();
    const text = stripHtmlToText(html);
    if (!text || text.length < 200) return "";

    return `Source: ${targetUrl}\n${text.slice(0, 12000)}`;
  } catch {
    return "";
  }
}
