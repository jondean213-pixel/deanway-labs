// QuietOS plans + brain plans (DeanWay Labs).
// QuietOS entries copied exactly from the proven test-site plans.json
// (Stripe TEST-mode price IDs, monthly USD). Plan ids are internal labels;
// customers see display_name and the price.
// Brain plans are one-time purchases (Stripe prices set Dec 4, TEST mode).
// download_url is null until the GGUF files are uploaded to Google Drive
// and their shareable download links are filled in. Do not invent links.
export const PLANS = {
  bundle_249: {
    display_name: "Governor + Sentinel Bundle",
    feat: ["governor.agents", "governor.tiers", "governor.approvals", "governor.audit_log", "governor.roam_mode", "governor.call_message_pipeline", "governor.vip_interrupts", "governor.higher_limits", "support.priority", "sentinel.webhook_monitoring", "sentinel.alerts", "sentinel.threat_detection", "sentinel.revocation_audits", "sentinel.canary"],
    products: ["governor", "sentinel"],
    stripe_price: "price_1Ue0ef08EtZmmEA9pw5YRh3i",
    usd_month: 249,
  },
  bundle_39: {
    display_name: "Governor + Sentinel Bundle",
    feat: ["governor.agents", "governor.tiers", "governor.approvals", "governor.audit_log", "sentinel.webhook_monitoring", "sentinel.alerts"],
    products: ["governor", "sentinel"],
    stripe_price: "price_1Ue0eb08EtZmmEA92MXAB0Pu",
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
    stripe_price: "price_1Ue0eO08EtZmmEA9RG02UTMF",
    usd_month: 199,
  },
  governor_small_business: {
    display_name: "QuietOS Governor Small Business",
    feat: ["governor.agents", "governor.tiers", "governor.approvals", "governor.audit_log"],
    products: ["governor"],
    stripe_price: "price_1Ue0eJ08EtZmmEA9z357evpU",
    usd_month: 29,
  },
  sentinel_19: {
    display_name: "Sentinel",
    feat: ["sentinel.webhook_monitoring", "sentinel.alerts"],
    products: ["sentinel"],
    stripe_price: "price_1Ue0eS08EtZmmEA9vtzF0YZV",
    usd_month: 19,
  },
  sentinel_99: {
    display_name: "Sentinel",
    feat: ["sentinel.webhook_monitoring", "sentinel.alerts", "sentinel.threat_detection", "sentinel.revocation_audits", "sentinel.canary"],
    products: ["sentinel"],
    stripe_price: "price_1Ue0eW08EtZmmEA9ZFBydz9O",
    usd_month: 99,
  },
  // --- One-time brain purchases (Stripe prices set Dec 4, TEST mode). ---
  // download_url holds the Google Drive shareable download link for that
  // brain's GGUF file — fill in once the files are uploaded to Drive.
  // No links exist yet; do not invent any.
  brain_qwen_instruct: {
    display_name: "Qwen 2.5 Instruct brain",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:qwen-instruct"],
    stripe_price: "price_1Uj4hS08EtZmmEA9GmCufNiW",
    usd_one_time: 19,
    download_url: "https://github.com/jondean213-pixel/deanway-labs/releases/download/brains-v1/qwen2.5-1.5b-instruct-q4_k_m.gguf",
  },
  brain_opencoder: {
    display_name: "OpenCoder brain",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:opencoder"],
    stripe_price: "price_1Uj4hv08EtZmmEA9srv6pRZb",
    usd_one_time: 19,
    download_url: "https://github.com/jondean213-pixel/deanway-labs/releases/download/brains-v1/opencoder-1.5b-instruct-iq4_xs.gguf",
  },
  brain_qwen_coder: {
    display_name: "Qwen Coder brain",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:qwen-coder"],
    stripe_price: "price_1Uj4iK08EtZmmEA9xccNuuGE",
    usd_one_time: 19,
    download_url: "https://github.com/jondean213-pixel/deanway-labs/releases/download/brains-v1/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf",
  },
  brain_functiongemma: {
    display_name: "FunctionGemma brain",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:functiongemma"],
    stripe_price: "price_1Uj4in08EtZmmEA9kp8tywK7",
    usd_one_time: 9,
    download_url: "https://github.com/jondean213-pixel/deanway-labs/releases/download/brains-v1/functiongemma-270m.litertlm",
  },
  brain_gemma3: {
    display_name: "Gemma 3 brain",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:gemma3"],
    stripe_price: "price_1Uj4jE08EtZmmEA9HBhk6nHS",
    usd_one_time: 9,
    download_url: "https://github.com/jondean213-pixel/deanway-labs/releases/download/brains-v1/gemma3-270m-it-q8.litertlm",
  },
  brain_bundle: {
    display_name: "All five brains",
    feat: ["brain.download", "brain.license_key"],
    products: ["brain:qwen-instruct", "brain:opencoder", "brain:qwen-coder", "brain:functiongemma", "brain:gemma3"],
    stripe_price: "price_1Uj4jj08EtZmmEA9Ar8e4ySV",
    usd_one_time: 49,
    download_url: "https://github.com/jondean213-pixel/deanway-labs/releases/tag/brains-v1",
  },
};
