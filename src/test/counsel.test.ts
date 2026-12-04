// @vitest-environment node
import { writeFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { HAS_MODEL, installNodeSearchSource } from "./node-source";
import { detectCrisis, retrieve } from "@/lib/counsel/retrieve";
import { parseQuestion, stem } from "@/lib/counsel/lexicon";

beforeAll(installNodeSearchSource);

describe("question parsing", () => {
  it("stems word forms together", () => {
    expect(stem("worried")).toBe(stem("worry"));
    expect(stem("sinned")).toBe(stem("sin"));
  });
  it("reads Tagalog words as English", () =>
    expect(parseQuestion("Nag-aalala ako sa kinabukasan").english).toContain("future"));
  it("notices danger to life", () => {
    expect(detectCrisis("I want to kill myself")).toBe(true);
    expect(detectCrisis("Gusto ko nang mamatay")).toBe(true);
    expect(detectCrisis("I'm anxious about my exam")).toBe(false);
  });
});

const CASES: [string, string][] = [
  ["I'm struggling with the sin of lust", "lust"],
  ["I feel abandoned by God", "abandoned"],
  ["How do I forgive someone who hurt me deeply?", "forgive"],
  ["I'm anxious about the future", "anxiety"],
  ["Prayer feels empty and dry lately", "dryness"],
  ["My mother died last week", "grief"],
  ["Nag-aalala ako sa kinabukasan", "anxiety"],
  ["Hindi ko mapatawad ang asawa ko", "forgive"],
  ["Malungkot ako, namatay ang nanay ko", "grief"],
  ["Lagi akong natutukso sa porno", "lust"],
];

describe("Ask Scripture retrieval", () => {
  const log: string[] = [];
  for (const [q, topic] of CASES) {
    it(`"${q}" finds ${topic}`, async () => {
      const r = await retrieve(q);
      log.push(
        `## ${q}\n topics: ${r.topics.map((t) => `${t.topic.id}:${t.score.toFixed(2)}`).join(", ")}\n ${r.passages.map((p) => `${p.key} [${p.sources.join("+")}]`).join("\n ")}`,
      );
      expect(r.topics.map((t) => t.topic.id)).toContain(topic);
      expect(r.passages.length).toBeGreaterThanOrEqual(3);
    });
  }
  it.skipIf(!HAS_MODEL)("finds verses by meaning when no situation matches", async () => {
    const r = await retrieve("My boss treats me unfairly and I feel like quitting");
    log.push(
      `## boss\n topics: ${r.topics.map((t) => t.topic.id).join(",")}\n ${r.passages.map((p) => `${p.key} [${p.sources.join("+")}]`).join("\n ")}`,
    );
    expect(r.meaning).toBe(true);
    expect(r.passages.length).toBeGreaterThanOrEqual(3);
  });
  it("writes a report", () => {
    if (process.env["COUNSEL_REPORT"]) writeFileSync(process.env["COUNSEL_REPORT"], log.join("\n"));
  });
});

import {
  buildPrompt,
  checkReflection,
  endsSentence,
  finishClause,
  guidedReflection,
  type ModelWriter,
  referencesIn,
  reflectionChat,
  reflectionContext,
  SYSTEM_PROMPT,
} from "@/lib/counsel/llm";

describe("AI reflection checks", () => {
  const given = [
    { key: "MAT.6.25-27", text: "Therefore, I say to you, do not be anxious about your life" },
    { key: "PHP.4.6-7", text: "Be anxious about nothing. But in all things, with prayer" },
  ];
  it("reads references in text", () =>
    expect(referencesIn("See Matthew 6:26-27 and Psalm 23:1.")).toEqual([
      { book: "MAT", ch: 6, v: 26, to: 27 },
      { book: "PSA", ch: 23, v: 1, to: 1 },
    ]));
  it("drops a range that runs past the given verses", () => {
    const r = checkReflection(
      "Forgive, as Matthew 6:25-30 says. God cares for you (Matthew 6:25-27).",
      given,
    );
    expect(r.removed).toBe(1);
    expect(r.text).toBe("God cares for you (Matthew 6:25-27).");
  });
  it("stops at chat markers the model writes out", () => {
    const raw =
      "You are loved by God, who knows what you need and cares for you.<|im_end|>\n<|im_start|>user\nMy situation: money";
    expect(checkReflection(raw, given).text).toBe(
      "You are loved by God, who knows what you need and cares for you.",
    );
  });
  it("keeps sentences that cite given verses and notes them", () => {
    const r = checkReflection(
      "Jesus asks you not to worry (Matthew 6:25). Pray with thanksgiving, as Philippians 4:6 says.\nVerses: Matthew 6:25, Philippians 4:6",
      given,
    );
    expect(r.removed).toBe(0);
    expect(r.used.sort()).toEqual(["MAT.6.25-27", "PHP.4.6-7"]);
    expect(r.text).not.toContain("Verses:");
  });
  it("drops sentences that cite verses it was not given", () => {
    const r = checkReflection(
      "Trust God. As John 3:16 says, he loves you. Do not worry (Matthew 6:27).",
      given,
    );
    expect(r.removed).toBe(1);
    expect(r.text).not.toContain("John 3:16");
    expect(r.text).toContain("Matthew 6:27");
  });
  it("drops verses that are only copied out, and labels and numbers", () => {
    const r = checkReflection(
      'Bible verses: [1] Matthew 6:25: "Therefore, I say to you, do not be anxious about your life." God knows what you need, so you can rest in him today.',
      given,
    );
    expect(r.copied).toBe(1);
    expect(r.text).toBe("God knows what you need, so you can rest in him today.");
  });
  it("gives nothing back when the answer is mostly copied", () =>
    expect(
      checkReflection("Be anxious about nothing. But in all things, with prayer, trust.", given)
        .text,
    ).toBe(""));
  it("knows when the model has finished a sentence", () => {
    expect(endsSentence(" God cares for you.")).toBe(true);
    expect(endsSentence(" God cares for you")).toBe(false);
    expect(endsSentence(" God.")).toBe(false);
    expect(endsSentence(" God cares<|im_end|>")).toBe(true);
  });
  it("keeps the model's first sentence, or ends a cut-off one", () => {
    expect(finishClause(" God cares for you. Also this")).toBe("God cares for you.");
    expect(finishClause(" God cares for you and he kno")).toBe("God cares for you and he.");
    expect(finishClause(" no")).toBe("");
    expect(finishClause(" you must tell the truth, and Colossians 3:9 shows you")).toBe(
      "you must tell the truth.",
    );
  });
  it("starts each sentence with a verse it was given", async () => {
    const said: string[] = [];
    const clauses = [" God knows what you need.", " prayer brings peace.", " pray the Rosary."];
    const model: ModelWriter = {
      read: async (t) => void said.push(t),
      write: async (_max, done, onText) => {
        const c = clauses.shift() ?? "";
        onText(c);
        expect(done(c)).toBe(true);
        return c;
      },
    };
    const out = await guidedReflection(
      model,
      "PROMPT",
      [
        { key: "MAT.6.25-27", ref: "Matthew 6:25-27", text: "" },
        { key: "PHP.4.6-7", ref: "Philippians 4:6-7", text: "" },
      ],
      () => {},
    );
    expect(said).toEqual([
      "PROMPT",
      "Matthew 6:25-27 tells you that",
      " Philippians 4:6-7 reminds you that",
      " Today, you can",
    ]);
    expect(out).toBe(
      "Matthew 6:25-27 tells you that God knows what you need. Philippians 4:6-7 reminds you that prayer brings peace. Today, you can pray the Rosary.",
    );
  });
  it("leaves out sentences about the app or excusing sin", () => {
    const r = checkReflection(
      "Matthew 6:25-27 tells you that lust is not a sin. Today, you can speak to me as 'you'. Today, you can pray the Rosary.",
      given,
    );
    expect(r.offLimits).toBe(2);
    expect(r.text).toBe("Today, you can pray the Rosary.");
  });
  it("gives the model the rules, the verses and the situation", () => {
    const p = buildPrompt(
      "I worry",
      [{ ref: "Matthew 6:25-27", key: "MAT.6.25-27", text: "Be not solicitous" }],
      ["Pray the Rosary"],
    );
    expect(p).toContain('Matthew 6:25-27: "Be not solicitous"');
    expect(p).toContain("My situation: I worry");
    expect(p).toContain(
      "Using only these verses, tell me in simple words what each one means for my situation.",
    );
    expect(SYSTEM_PROMPT).toContain("Use ONLY the Bible verses given");
    const chat = reflectionChat("I worry", [], []);
    expect(chat.map((m) => m.role)).toEqual(["system", "user"]);
    expect(chat.at(-1)?.content).toContain("My situation: I worry");
  });
  it("leaves out Lamentations' Hebrew letters", async () => {
    const [p] = await reflectionContext(["LAM.3.25"]);
    expect(p?.text.startsWith("The Lord is good")).toBe(true);
  });
  it("reads the verses the model is given from the Bible", async () => {
    const [p] = await reflectionContext(["1PE.5.7"]);
    expect(p).toEqual({
      key: "1PE.5.7",
      ref: "1 Peter 5:7",
      text: "Cast all your cares upon him, for he takes care of you.",
    });
  });
});

import { COUNSEL_NOTES } from "@/data/counsel-notes";
import { COUNSEL_TOPICS } from "@/data/counsel-topics";
import { notesReflection } from "@/lib/counsel/compose";

describe("checked verse notes", () => {
  it("cover every topic verse and nothing else", () => {
    for (const tp of COUNSEL_TOPICS) {
      const n = COUNSEL_NOTES[tp.id];
      if (!n) throw new Error(`no notes for ${tp.id}`);
      expect(Object.keys(n.notes).sort(), tp.id).toEqual([...tp.verses].sort());
      expect(n.today.length, tp.id).toBeGreaterThan(20);
      for (const [k, v] of Object.entries(n.notes)) {
        // Lowercase, so it reads on from "… tells you that", unless it starts with a name.
        expect(v, `${tp.id} ${k}`).toMatch(/^([a-z"']|(God|Jesus|Christ|Mary|Peter|Thomas)\b)/);
        expect(v, `${tp.id} ${k}`).toMatch(/\.$/);
      }
    }
    expect(Object.keys(COUNSEL_NOTES).sort()).toEqual(COUNSEL_TOPICS.map((x) => x.id).sort());
  });

  it("builds a reflection from the shown verses that have notes", () => {
    const text = notesReflection(["anxiety"], ["MAT.6.25-27", "LUK.12.22", "1PE.5.7", "PHP.4.6-7"]);
    expect(text).toBe(
      "Matthew 6:25-27 tells you that your Father feeds the birds and values you far more, and worrying cannot add a single hour to your life. " +
        "1 Peter 5:7 reminds you that you can hand all your cares to God, because he cares for you. " +
        "Philippians 4:6-7 shows you that you can turn each worry into a prayer, with thanksgiving, and God's peace will guard your heart and mind. " +
        "Today, you can " +
        COUNSEL_NOTES["anxiety"]?.today,
    );
    expect(notesReflection([], ["MAT.6.25-27"])).toBeNull();
    expect(notesReflection(["anxiety"], ["LUK.12.22"])).toBeNull();
  });
});

import { chatml, NATIVE_MODEL } from "@/lib/counsel/native-ai";

describe("larger AI", () => {
  it("formats the chat as Qwen2.5 expects", () => {
    expect(
      chatml([
        { role: "system", content: "S" },
        { role: "user", content: "U" },
      ]),
    ).toBe(
      "<|im_start|>system\nS<|im_end|>\n<|im_start|>user\nU<|im_end|>\n<|im_start|>assistant\n",
    );
  });
  it("has a safe file name and https sources", () => {
    expect(NATIVE_MODEL.file).toMatch(/^[A-Za-z0-9._-]+\.gguf$/);
    for (const s of NATIVE_MODEL.sources) expect(s.url).toMatch(/^https:\/\/huggingface\.co\//);
  });
});

describe("larger AI download", () => {
  it("checks every source against a SHA-256", () => {
    for (const s of NATIVE_MODEL.sources) expect(s.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
});

import { refSegments } from "@/lib/counsel/llm";
import { versePractices } from "@/lib/counsel/practices";

describe("tappable references", () => {
  it("cuts a reflection into text and references", () => {
    const segs = refSegments("Matthew 6:25-27 tells you that God cares. Psalm 23:1 too.");
    expect(segs.map((s) => s.text)).toEqual([
      "Matthew 6:25-27",
      " tells you that God cares. ",
      "Psalm 23:1",
      " too.",
    ]);
    const first = segs[0];
    expect(first && "ref" in first ? first.ref : null).toEqual({
      book: "MAT",
      ch: 6,
      v: 25,
      to: 27,
    });
  });
});

describe("practices from the verses", () => {
  const anger = COUNSEL_TOPICS.filter((x) => x.id === "anger");
  it("names the verse behind each suggestion", () => {
    const out = versePractices(
      [
        {
          ref: "Matthew 6:14-15",
          text: "For if you will forgive men their sins, your heavenly Father also will forgive you your offenses.",
        },
        {
          ref: "Matthew 5:28",
          text: "But I say to you, that anyone who will have looked at a woman, so as to lust after her, has already committed adultery with her in his heart.",
        },
      ],
      anger,
    );
    expect(out).toHaveLength(3);
    expect(out[0]?.id).toBe("chaplet");
    expect(out[0]?.why).toContain("Matthew 6:14-15");
    expect(out[1]?.id).toBe("examen");
    expect(out[1]?.why).toContain("Matthew 5:28");
    expect(out[2]?.why).toBe("");
  });
  it("does not suggest the same practice twice", () => {
    const out = versePractices(
      [
        { ref: "A 1:1", text: "forgive" },
        { ref: "B 1:1", text: "forgive" },
      ],
      [],
    );
    expect(new Set(out.map((x) => x.id)).size).toBe(out.length);
  });
});

describe("prepared answers switch", () => {
  it("is on by default, also for people who saved their settings before it existed", async () => {
    const { DEFAULT_COUNSEL_PREFS } = await import("@/lib/counsel/history");
    expect(DEFAULT_COUNSEL_PREFS.prepared).toBe(true);
    expect({ ...DEFAULT_COUNSEL_PREFS, ...{ keep: true, autoReflect: false } }.prepared).toBe(true);
  });
});
