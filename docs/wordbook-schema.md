# Wordbook Data Specification (词库数据标准规范)

Any external directory containing `deck.json` and `words.json` can be validated, imported into SQLite / Cloudflare D1, or uploaded via the `/admin` console.

## 1. `deck.json`

Metadata describing the wordbook package:

```json
{
  "id": "cet4-core",
  "title": "CET-4 核心高频词库",
  "exam": "CET-4",
  "description": "剔除极基础词汇，聚焦大学英语四级真题高频词、熟词僻义与情景例句。",
  "version": "1.0.0"
}
```

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | `string` | Yes | Lowercase slug (`[a-z0-9-]+`), e.g. `cet4-core`, `ielts-core` |
| `title` | `string` | Yes | Human-readable deck title |
| `exam` | `string` | Yes | Exam category label, e.g. `CET-4`, `CET-6`, `IELTS` |
| `description` | `string` | Yes | Brief description shown on the dashboard |
| `version` | `string` | Yes | Semver or date version string |

## 2. `words.json`

An array of `WordEntry` objects sorted in preferred Round 1 screening order (e.g., descending exam frequency, then alphabetical).

**Important design rule:** Wordbooks MUST NOT include static `unit` or `group` fields. Round 1 screening presents a flat continuous stream to prevent uneven unit difficulty; Round 2 dynamically slices each user's own flagged words into uniform personal units.

```ts
export interface WordMeaning {
  pos: string; // e.g. "v.", "n.", "adj.", "adv.", "prep.", "conj."
  cn: string;  // Full structured Chinese meaning for Round 2 Unit Study
}

export interface WordExample {
  en: string;    // Contextual English sentence containing the target word (or inflection)
  cn: string;    // Natural Chinese translation
  scene: string; // Situational tag, e.g. "校园与学术", "职场与商业", "社会热点", "日常生活", "科技与环境"
}

export interface WordEntry {
  id: string;            // Unique lowercase slug
  word: string;          // Headword
  phonetic: string;      // IPA phonetic transcription, e.g. "/əˈbændən/"
  brief: string;         // Concise 1-line meaning shown ONLY in Round 1 & Sweep
  meanings: WordMeaning[];
  frequency: 1 | 2 | 3 | 4 | 5; // 5 = highest exam frequency
  tags: string[];        // e.g. ["高频", "熟词僻义", "核心动词"]
  example: WordExample;  // Hidden in Round 1 & Sweep; shown in Round 2 Study & Exports
  tip: string;           // Collocations / 熟词僻义 / confusable comparison (hidden in Round 1 & Sweep)
}
```

## 3. Validation & Import Commands

```bash
# Validate external deck directory
bun run deck:validate /path/to/deck-dir

# Import into local SQLite database
bun run deck:import /path/to/deck-dir

# Also generate Cloudflare D1 import SQL file
bun run deck:import /path/to/deck-dir --d1-sql ./d1-deck-import.sql
```
