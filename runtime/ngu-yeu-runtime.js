(function () {
  "use strict";

  const API_NAME = "NguYeuRuntime";
  const VERSION = "0.1.0";
  const state = globalThis.__NGU_YEU_RUNTIME_STATE__ || {
    files: new Map(),
    shards: new Map(),
    manifest: null,
    index: null,
    anchors: null,
    ready: false,
  };
  globalThis.__NGU_YEU_RUNTIME_STATE__ = state;

  function config() {
    return globalThis.__NGU_YEU_REMOTE_CONFIG__ || {};
  }

  function baseUrls() {
    return (config().baseUrls || [])
      .filter(Boolean)
      .map((x) => String(x).replace(/\/+$/, ""));
  }

  function normalize(value) {
    return String(value || "")
      .toLocaleLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  async function sha256Hex(text) {
    if (!(globalThis.crypto && crypto.subtle && globalThis.TextEncoder)) return null;
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(text),
    );
    return Array.from(new Uint8Array(digest), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
  }

  async function fetchText(relativePath) {
    const errors = [];
    for (const base of baseUrls()) {
      const url = `${base}/${String(relativePath).replace(/^\/+/, "")}`;
      try {
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return { url, text: await response.text() };
      } catch (error) {
        errors.push(`${url} :: ${error?.message || String(error)}`);
      }
    }
    throw new Error(
      `No remote source succeeded for ${relativePath}: ${errors.join(" | ")}`,
    );
  }

  async function loadManifest() {
    if (state.manifest) return state.manifest;
    const result = await fetchText("manifest.json");
    state.manifest = JSON.parse(result.text);
    return state.manifest;
  }

  async function loadJson(relativePath) {
    if (state.files.has(relativePath)) return state.files.get(relativePath);

    const manifest = await loadManifest();
    const result = await fetchText(relativePath);
    const expected = manifest.files?.[relativePath]?.sha256;
    if (expected) {
      const actual = await sha256Hex(result.text);
      if (actual && actual !== expected) {
        throw new Error(`SHA-256 mismatch for ${relativePath}`);
      }
    }

    const parsed = JSON.parse(result.text);
    state.files.set(relativePath, parsed);
    return parsed;
  }

  async function init() {
    if (state.ready) return api;
    state.index = await loadJson("data/bestiary/species-index.json");
    state.anchors = await loadJson("data/world/ecological-anchors.json");
    state.ready = true;
    return api;
  }

  async function getSpeciesById(id) {
    await init();
    const normalizedId = String(id || "").toUpperCase();
    const meta = state.index.by_id[normalizedId];
    if (!meta) return null;

    let shard = state.shards.get(meta.shard);
    if (!shard) {
      shard = await loadJson(meta.shard);
      state.shards.set(meta.shard, shard);
    }
    return shard.find((x) => x.id === normalizedId) || null;
  }

  function candidateNgrams(text, maxWords) {
    const words = normalize(text)
      .replace(/[()[\]{}<>"'“”‘’.,!?;:|/\\]+/g, " ")
      .split(/\s+/)
      .filter(Boolean);
    const output = new Set();
    const cap = Math.min(maxWords || 6, 8);

    for (let i = 0; i < words.length; i += 1) {
      let phrase = "";
      for (let n = 1; n <= cap && i + n <= words.length; n += 1) {
        phrase = n === 1 ? words[i] : `${phrase} ${words[i + n - 1]}`;
        if (phrase.length >= 2) output.add(phrase);
      }
    }

    for (const id of String(text || "").match(/WL-\d{4}/gi) || []) {
      output.add(normalize(id));
    }
    return output;
  }

  async function findIdsInText(text, limit = 6) {
    await init();
    const output = [];
    const seen = new Set();

    for (const gram of candidateNgrams(text, state.index.max_alias_words)) {
      const ids = state.index.alias_to_ids[gram];
      if (!ids) continue;
      for (const id of ids) {
        if (seen.has(id)) continue;
        seen.add(id);
        output.push(id);
        if (output.length >= limit) return output;
      }
    }
    return output;
  }

  async function detectAnchors(text) {
    await init();
    const normalizedText = normalize(text);
    return (state.anchors.anchors || []).filter((anchor) =>
      normalizedText.includes(normalize(anchor.name)),
    );
  }

  async function recallFromText(text, options = {}) {
    const maxSpecies = Math.max(
      1,
      Math.min(Number(options.maxSpecies || 6), 12),
    );
    const ids = await findIdsInText(text, maxSpecies);
    const output = [];
    for (const id of ids) {
      const species = await getSpeciesById(id);
      if (species) output.push(species);
    }
    return output;
  }

  async function speciesForAnchor(anchorName, limit = 8) {
    await init();
    const ids = [
      ...(state.index.anchor_to_primary_ids[anchorName] || []),
      ...(state.index.anchor_to_secondary_ids[anchorName] || []),
    ];
    const uniqueIds = [...new Set(ids)].slice(
      0,
      Math.max(1, Math.min(Number(limit || 8), 20)),
    );
    const output = [];
    for (const id of uniqueIds) {
      const species = await getSpeciesById(id);
      if (species) output.push(species);
    }
    return output;
  }

  function formatSpeciesForPrompt(species) {
    if (!species) return "";
    const profile = species.profile || {};
    const lines = [
      `[NGỰ YÊU SPECIES · ${species.id}]`,
      `Tên: ${species.name}${
        species.aliases?.length ? ` | Tên khác: ${species.aliases.join(", ")}` : ""
      }`,
      `Bản Thể: ${species.taxonomy.body_class} / ${species.taxonomy.branch}`,
      "Chủng Giai: CHƯA GÁN CANON",
      `Phân bố: ${species.geography.macro_region} · chính: ${species.geography.primary_anchor}${
        species.geography.secondary_anchors?.length
          ? ` · phụ: ${species.geography.secondary_anchors.join("; ")}`
          : ""
      }`,
    ];

    const fields = [
      ["size", "Kích thước"],
      ["appearance", "Ngoại hình"],
      ["anatomy", "Giải phẫu"],
      ["ecology", "Sinh thái"],
      ["ecological_role", "Vai trò sinh thái"],
      ["life_cycle", "Nhịp sống"],
      ["mind", "Tâm trí/hành vi"],
      ["traces", "Dấu vết"],
      ["abilities", "Dị năng"],
      ["combat", "Chiến đấu/tự vệ"],
      ["simulation_rules", "Quy tắc mô phỏng"],
    ];
    for (const [key, label] of fields) {
      if (profile[key]) lines.push(`${label}: ${profile[key]}`);
    }
    return lines.join("\n");
  }

  function status() {
    return {
      version: VERSION,
      ready: Boolean(state.ready),
      speciesCount: state.index?.species_count || 0,
      loadedShards: state.shards.size,
      baseUrls: baseUrls(),
    };
  }

  const api = {
    version: VERSION,
    init,
    getSpeciesById,
    findIdsInText,
    detectAnchors,
    recallFromText,
    speciesForAnchor,
    formatSpeciesForPrompt,
    status,
  };
  globalThis[API_NAME] = api;
})();
