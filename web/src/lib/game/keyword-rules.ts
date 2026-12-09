/**
 * Ability type for a printed keyword. The library uses this to label
 * the keyword on a card. Color on the printed card is the ability type.
 * White is a trait. Yellow is an Enhance, green is a Response, blue is
 * a Continuous, and pink is a Blitz.
 */

export type KeywordKind = "enhance" | "response" | "blitz" | "form" | "continuous" | "restriction";

export type KeywordRule = {
  name: string;
  kind: KeywordKind;
};

const KEYWORD_RULES: KeywordRule[] = [
  { name: "Breaker", kind: "response" },
  { name: "Combo", kind: "restriction" },
  { name: "Deadlock", kind: "restriction" },
  { name: "Deflect", kind: "response" },
  { name: "Desperation", kind: "continuous" },
  { name: "Echo", kind: "response" },
  { name: "Elusive", kind: "continuous" },
  { name: "EX", kind: "enhance" },
  { name: "Flash", kind: "continuous" },
  { name: "Form", kind: "form" },
  { name: "Frenzy", kind: "blitz" },
  { name: "Gauge", kind: "enhance" },
  { name: "Multiple", kind: "enhance" },
  { name: "Powerful", kind: "enhance" },
  { name: "Quest", kind: "response" },
  { name: "Reversal", kind: "response" },
  { name: "Safe", kind: "continuous" },
  { name: "Shift", kind: "continuous" },
  { name: "Stun", kind: "enhance" },
  { name: "Tenacious", kind: "restriction" },
  { name: "Tension", kind: "blitz" },
  { name: "Terrain", kind: "continuous" },
  { name: "Throw", kind: "continuous" },
  { name: "Unique", kind: "continuous" },
];

const rulesByName = new Map(KEYWORD_RULES.map((rule) => [rule.name.toLowerCase(), rule]));

export function keywordRule(name: string): KeywordRule | undefined {
  return rulesByName.get(name.toLowerCase());
}
