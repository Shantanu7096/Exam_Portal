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

const GFG_TOPIC_MAP: Array<{ keywords: string[]; url: string }> = [
  {
    keywords: ["time and work", "work", "pipes", "cistern"],
    url: "https://www.geeksforgeeks.org/time-and-work-aptitude-questions/",
  },
  {
    keywords: ["percentage", "percent"],
    url: "https://www.geeksforgeeks.org/percentage-aptitude-questions/",
  },
  {
    keywords: ["profit", "loss"],
    url: "https://www.geeksforgeeks.org/profit-and-loss-aptitude-questions/",
  },
  {
    keywords: ["ratio", "proportion"],
    url: "https://www.geeksforgeeks.org/ratio-and-proportion-aptitude-questions/",
  },
  {
    keywords: ["array", "string"],
    url: "https://www.geeksforgeeks.org/top-50-array-coding-problems-for-interviews/",
  },
  {
    keywords: ["dynamic programming", "dp"],
    url: "https://www.geeksforgeeks.org/top-20-dynamic-programming-interview-questions/",
  },
  {
    keywords: ["tree", "graph"],
    url: "https://www.geeksforgeeks.org/top-50-tree-coding-problems-for-interviews/",
  },
  {
    keywords: ["sort", "search"],
    url: "https://www.geeksforgeeks.org/searching-algorithms/",
  },
  {
    keywords: ["recursion", "backtracking"],
    url: "https://www.geeksforgeeks.org/recursion-practice-problems-solutions/",
  },
  {
    keywords: ["dbms", "sql"],
    url: "https://www.geeksforgeeks.org/commonly-asked-dbms-interview-questions/",
  },
  {
    keywords: ["operating system", "os"],
    url: "https://www.geeksforgeeks.org/operating-systems-interview-questions/",
  },
  {
    keywords: ["network"],
    url: "https://www.geeksforgeeks.org/computer-network-interview-questions/",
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

async function fetchCleanPageText(url: string): Promise<string> {
  if (!url) return "";
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, {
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

    return `Source: ${url}\n${text.slice(0, 9000)}`;
  } catch {
    return "";
  }
}

/**
 * Fetches topic-relevant reference questions, answers, and explanations from
 * IndiaBIX first, falling back to GeeksforGeeks / Sanfoundry if needed.
 */
export async function fetchIndiaBixReference(
  category: string,
  topic: string
): Promise<string> {
  const combined = `${category} ${topic}`.toLowerCase();
  const slug = topic
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  // 1. Try IndiaBIX first (for non-coding subjects)
  let indiaBixUrl = "";
  if (category !== "Coding") {
    for (const entry of TOPIC_URL_MAP) {
      if (entry.keywords.some((kw) => combined.includes(kw))) {
        indiaBixUrl = entry.url;
        break;
      }
    }
    if (!indiaBixUrl && slug) {
      if (combined.includes("verbal") || combined.includes("english")) {
        indiaBixUrl = `https://www.indiabix.com/verbal-ability/${slug}/`;
      } else if (combined.includes("reason")) {
        indiaBixUrl = `https://www.indiabix.com/logical-reasoning/${slug}/`;
      } else {
        indiaBixUrl = `https://www.indiabix.com/aptitude/${slug}/`;
      }
    }
  }

  const indiaBixText = await fetchCleanPageText(indiaBixUrl);
  if (indiaBixText.length >= 1500) {
    return indiaBixText;
  }

  // 2. Fallback / supplement from GeeksforGeeks (especially for Coding or when IndiaBIX lacks the topic)
  let gfgUrl = "";
  for (const entry of GFG_TOPIC_MAP) {
    if (entry.keywords.some((kw) => combined.includes(kw))) {
      gfgUrl = entry.url;
      break;
    }
  }
  if (!gfgUrl && slug) {
    gfgUrl = `https://www.geeksforgeeks.org/${slug}/`;
  }

  const gfgText = await fetchCleanPageText(gfgUrl);

  // 3. Also try Sanfoundry if still short
  let sanfoundryText = "";
  if (!indiaBixText && !gfgText && slug) {
    sanfoundryText = await fetchCleanPageText(
      `https://www.sanfoundry.com/${slug}-questions-answers/`
    );
  }

  return [indiaBixText, gfgText, sanfoundryText].filter(Boolean).join("\n\n");
}
