import { COUNSEL_TOPICS } from "@/data/counsel-topics";
import { versePractices } from "@/lib/counsel/practices";

// "Forgive us our debts... lead us not into temptation" speaks of both.
const OUR_FATHER = {
  ref: "Matthew 6:12-14",
  text: "And forgive us our debts, as we also forgive our debtors. And lead us not into temptation. For if you will forgive men their sins, your heavenly Father will forgive you also.",
};
it("suggests what the verse is mostly about, not only the first word found", () => {
  expect(versePractices([OUR_FATHER], [])[0]?.id).toBe("chaplet");
});
it("still suggests St Michael where the situation is temptation", () => {
  const topic = COUNSEL_TOPICS.find((t) => t.actions.includes("prayer:st-michael"));
  expect(topic).toBeDefined();
  expect(versePractices([OUR_FATHER], [topic!])[0]?.id).toMatch(/st-michael/);
});
