// QuietOS plans + brain plans (DeanWay Labs).
// stripe_price is the LIVE Stripe price id (from the live Payment Links,
// stripe-live-links.json / fractional-stripe-links.json, verified Dec 24 2026).
// stripe_price_test keeps the old TEST-mode price id so a Stripe test-mode
// end-to-end run (test secret key + test Payment Links on a preview deploy)
// still maps to the same plan. Both ids resolve to the plan; a live key can
// never see a test price and vice versa, so there is no cross-mode risk.
// Plans with stripe_price: null have no live Payment Link yet (test/manual only).
// Plan ids are internal labels; customers see display_name and the price.
// download_url is null where no download link exists yet. Do not invent links.
export const PLANS = {
  bundle_249: {
    display_name: "Governor + Sentinel Bundle",
    feat: ["governor.agents", "governor.tiers", "governor.approvals", "governor.audit_log", "governor.roam_mode", "governor.call_message_pipeline", "governor.vip_interrupts", "governor.higher_limits", "support.priority", "sentinel.webhook_monitoring", "sentinel.alerts", "sentinel.threat_detection", "sentinel.revocation_audits", "sentinel.canary"],
    products: ["governor", "sentinel"],
    stripe_price: null,
    stripe_price_test: "price_1Ue0ef08EtZmmEA9pw5YRh3i",
    usd_month: 249,
  },
  bundle_39: {
    display_name: "Governor + Sentinel Bundle",
    feat: ["governor.agents", "governor.tiers", "governor.approvals", "governor.audit_log", "sentinel.webhook_monitoring", "sentinel.alerts"],
    products: ["governor", "sentinel"],
    stripe_price: "price_1Un6EY08EtZmmEA9jKFn0QAS",
    stripe_price_test: "price_1Ue0eb08EtZmmEA92MXAB0Pu",
    usd_month: 39,
  },
  enterprise: {
    display_name: "Enterprise",
    feat: [],
    feat_note: "set per deal when Jon issues the key by hand",
    issued: "manually by Jon (custom deal)",
    products: ["governor", "sentinel"],
    stripe_price: null,
    usd_month: null,
  },
  governor_professional: {
    display_name: "QuietOS Governor Professional",
    feat: ["governor.agents", "governor.tiers", "governor.approvals", "governor.audit_log", "governor.roam_mode", "governor.call_message_pipeline", "governor.vip_interrupts", "governor.higher_limits", "support.priority"],
    products: ["governor"],
    stripe_price: null,
    stripe_price_test: "price_1Ue0eO08EtZmmEA9RG02UTMF",
    usd_month: 199,
  },
  governor_small_business: {
    display_name: "QuietOS Governor Small Business",
    feat: ["governor.agents", "governor.tiers", "governor.approvals", "governor.audit_log"],
    products: ["governor"],
    stripe_price: "price_1Un6EP08EtZmmEA9MXUHkwZG",
    stripe_price_test: "price_1Ue0eJ08EtZmmEA9z357evpU",
    usd_month: 29,
  },
  sentinel_19: {
    display_name: "Sentinel",
    feat: ["sentinel.webhook_monitoring", "sentinel.alerts"],
    products: ["sentinel"],
    stripe_price: "price_1Un6EU08EtZmmEA97JbE5IeD",
    stripe_price_test: "price_1Ue0eS08EtZmmEA9vtzF0YZV",
    usd_month: 19,
  },
  sentinel_99: {
    display_name: "Sentinel",
    feat: ["sentinel.webhook_monitoring", "sentinel.alerts", "sentinel.threat_detection", "sentinel.revocation_audits", "sentinel.canary"],
    products: ["sentinel"],
    stripe_price: null,
    stripe_price_test: "price_1Ue0eW08EtZmmEA9ZFBydz9O",
    usd_month: 99,
  },
  // --- One-time purchases (brains + Guardian). ---
  // download_url is the file download link where one exists; null means
  // Jon still delivers that download by email. Do not invent links.
  brain_qwen_instruct: {
    display_name: "Qwen 2.5 Instruct brain",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:qwen-instruct"],
    stripe_price: "price_1Un6Ed08EtZmmEA9yqjyCBkg",
    stripe_price_test: "price_1Uj4hS08EtZmmEA9GmCufNiW",
    usd_one_time: 19,
    download_url: "https://github.com/jondean213-pixel/deanway-labs/releases/download/brains-v1/qwen2.5-1.5b-instruct-q4_k_m.gguf",
  },
  brain_opencoder: {
    display_name: "OpenCoder brain",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:opencoder"],
    stripe_price: "price_1Un6Ei08EtZmmEA9z6hOviPE",
    stripe_price_test: "price_1Uj4hv08EtZmmEA9srv6pRZb",
    usd_one_time: 19,
    download_url: "https://github.com/jondean213-pixel/deanway-labs/releases/download/brains-v1/opencoder-1.5b-instruct-iq4_xs.gguf",
  },
  brain_qwen_coder: {
    display_name: "Qwen Coder brain",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:qwen-coder"],
    stripe_price: "price_1Un6En08EtZmmEA9aIIsk9xx",
    stripe_price_test: "price_1Uj4iK08EtZmmEA9xccNuuGE",
    usd_one_time: 19,
    download_url: "https://github.com/jondean213-pixel/deanway-labs/releases/download/brains-v1/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf",
  },
  brain_functiongemma: {
    display_name: "FunctionGemma brain",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:functiongemma"],
    stripe_price: "price_1Un6Er08EtZmmEA9clezJY7W",
    stripe_price_test: "price_1Uj4in08EtZmmEA9kp8tywK7",
    usd_one_time: 9,
    download_url: "https://github.com/jondean213-pixel/deanway-labs/releases/download/brains-v1/functiongemma-270m.litertlm",
  },
  brain_gemma3: {
    display_name: "Gemma 3 brain",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:gemma3"],
    stripe_price: "price_1Un6Ew08EtZmmEA9HSEtD8gN",
    stripe_price_test: "price_1Uj4jE08EtZmmEA9HBhk6nHS",
    usd_one_time: 9,
    download_url: "https://github.com/jondean213-pixel/deanway-labs/releases/download/brains-v1/gemma3-270m-it-q8.litertlm",
  },
  brain_bundle: {
    display_name: "All five brains",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:qwen-instruct", "brain:opencoder", "brain:qwen-coder", "brain:functiongemma", "brain:gemma3"],
    stripe_price: "price_1Un6F108EtZmmEA9FSVjUjIg",
    stripe_price_test: "price_1Uj4jj08EtZmmEA9Ar8e4ySV",
    usd_one_time: 49,
    download_url: "https://github.com/jondean213-pixel/deanway-labs/releases/tag/brains-v1",
  },
  // Governance / clinic brains: delivery is LoRA folders today, no public
  // download link exists yet, so download_url stays null (key is instant,
  // download instructions follow from Jon). Fill in only a real link.
  governance_brain: {
    display_name: "AI Governance Brain",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:governance"],
    stripe_price: "price_1Un6EA08EtZmmEA93zjBQBN1",
    stripe_price_test: null,
    usd_one_time: 100,
    download_url: null,
  },
  clinic_brain: {
    display_name: "Clinic Front-Desk Brain",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:clinic"],
    stripe_price: "price_1Un6EF08EtZmmEA9fKu6RoGm",
    stripe_price_test: null,
    usd_one_time: 100,
    download_url: null,
  },
  // Guardian: $9.99 first-five price is the live store link; the $14.99
  // regular price is a second live price for the same plan (extra_prices).
  // feat/product labels follow the existing naming pattern; no Guardian-side
  // key checker was found in the staged tree, so Jon confirms these labels
  // before Deploy B ships (they are baked into issued key payloads).
  guardian: {
    display_name: "DeanWay Guardian",
    feat: ["guardian.license_key"],
    products: ["guardian"],
    stripe_price: "price_1Un6EK08EtZmmEA9GKqZ90g5",
    stripe_price_test: null,
    extra_prices: ["price_1Un6F408EtZmmEA9ggOIJilu"],
    usd_one_time: 9.99,
    download_url: null,
  },
};

// Fractional AI tiers are services, NOT license products. They live outside
// PLANS on purpose: PLAN_BY_PRICE / BRAIN_BY_PRICE are built from PLANS only,
// so a Fractional subscription can never issue a license key. Claim/webhook
// use this map only to show/send onboarding wording instead of an error.
export const FRACTIONAL = {
  fractional_foundation: {
    display_name: "Fractional AI — Foundation",
    stripe_price: "price_1UqGPW08EtZmmEA9hPhiiowY",
    usd_month: 3000,
  },
  fractional_buildout: {
    display_name: "Fractional AI — Buildout",
    stripe_price: "price_1UqGPc08EtZmmEA9HVM4qViH",
    usd_month: 5000,
  },
  fractional_buildout_plus: {
    display_name: "Fractional AI — Buildout Plus",
    stripe_price: "price_1UqGPi08EtZmmEA9XKQWG8jT",
    usd_month: 7500,
  },
};

export const FRACTIONAL_BY_PRICE = Object.fromEntries(
  Object.entries(FRACTIONAL).map(([name, p]) => [p.stripe_price, name]),
);

// Every Stripe price id (live, test, extra) that maps to a plan.
export function priceIdsForPlan(p) {
  return [p.stripe_price, p.stripe_price_test, ...(p.extra_prices ?? [])].filter(Boolean);
}
