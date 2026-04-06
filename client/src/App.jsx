import React, { useMemo, useState } from "react";

const API_BASE_URL = import.meta.env.DEV
  ? ""
  : import.meta.env.VITE_API_BASE_URL || "";

const CONTENT_OPTIONS = [
  {
    label: "Podcast",
    value: "Podcast",
    description: "Audio-first storytelling with spoken pacing.",
  },
  {
    label: "Twitter Thread",
    value: "Twitter tweet",
    description: "Fast social posts broken into a clean thread.",
  },
  {
    label: "LinkedIn Post",
    value: "linkedin post",
    description: "Professional copy for reach and authority.",
  },
  {
    label: "Summary",
    value: "summary",
    description: "A concise version for quick reading.",
  },
];

const TONES = [
  "Professional",
  "Friendly",
  "Bold",
  "Educational",
  "Conversational",
];

const RESULT_FIELDS = [
  { key: "audioFile", title: "Podcast Audio", type: "audio" },
  { key: "twitter_thread", title: "Twitter Thread", type: "text" },
  { key: "linkedin_post", title: "LinkedIn Post", type: "text" },
  { key: "summary", title: "Summary", type: "text" },
];

function normalizeResponse(payload) {
  if (!payload) {
    return null;
  }

  if (Array.isArray(payload)) {
    return payload[0] ?? null;
  }

  if (typeof payload === "object") {
    if (Array.isArray(payload.data)) {
      return payload.data[0] ?? payload;
    }

    if (payload.data && typeof payload.data === "object") {
      return payload.data;
    }

    return payload;
  }

  if (typeof payload === "string") {
    return { summary: payload };
  }

  return null;
}

export default function App() {
  const [topic, setTopic] = useState("");
  const [tone, setTone] = useState(TONES[0]);
  const [selectedOptions, setSelectedOptions] = useState(["Podcast"]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [copiedKey, setCopiedKey] = useState("");

  const canSubmit = useMemo(
    () => topic.trim().length > 0 && selectedOptions.length > 0 && !loading,
    [loading, selectedOptions.length, topic]
  );

  const visibleResultEntries = useMemo(() => {
    if (!result) {
      return [];
    }

    return RESULT_FIELDS.map((field) => ({
      ...field,
      value: result[field.key],
    })).filter((item) => item.value);
  }, [result]);

  const toggleOption = (value) => {
    setSelectedOptions((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value]
    );
  };

  const handleCopy = async (key, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? "" : current));
      }, 1800);
    } catch (copyError) {
      console.error("Copy failed:", copyError);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!topic.trim() || selectedOptions.length === 0) {
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);

    try {
      const response = await fetch(`${API_BASE_URL}/api/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          topic: topic.trim(),
          tone,
          selectedOptions,
        }),
      });

      const rawResponse = await response.text();

      if (!response.ok) {
        let message = rawResponse || "Request failed";

        try {
          const parsedError = JSON.parse(rawResponse);
          if (parsedError?.error) {
            message = parsedError.error;
          }
        } catch {
          // Keep raw text fallback.
        }

        throw new Error(message);
      }

      let parsedResponse = null;

      try {
        parsedResponse = rawResponse ? JSON.parse(rawResponse) : null;
      } catch {
        parsedResponse = rawResponse;
      }

      const normalizedResult = normalizeResponse(parsedResponse);

      if (!normalizedResult) {
        throw new Error("Invalid response format");
      }

      setResult(normalizedResult);
    } catch (requestError) {
      console.error("Content generation failed:", requestError);
      setError(
        requestError instanceof Error && requestError.message
          ? requestError.message
          : "Oops! Something went wrong. Please try again"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-app px-3 py-3 text-slate-950 sm:px-5 sm:py-5 lg:px-8 lg:py-8">
      <div className="mx-auto max-w-[1440px]">
        <div className="relative overflow-hidden rounded-[24px] border border-white/70 bg-white/80 shadow-[0_30px_80px_-40px_rgba(15,23,42,0.35)] backdrop-blur-xl lg:rounded-[30px]">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute left-[-8%] top-0 h-48 w-48 rounded-full bg-cyan-300/25 blur-3xl sm:h-56 sm:w-56" />
            <div className="absolute right-[-10%] top-10 h-56 w-56 rounded-full bg-blue-300/20 blur-3xl sm:h-64 sm:w-64" />
            <div className="absolute bottom-0 left-1/3 h-40 w-40 rounded-full bg-indigo-300/20 blur-3xl sm:h-48 sm:w-48" />
          </div>

          <main className="relative grid min-h-[calc(100vh-1.5rem)] gap-0 xl:grid-cols-[minmax(0,0.98fr)_minmax(420px,0.9fr)]">
            <section className="border-b border-slate-200/70 p-5 sm:p-7 lg:p-9 xl:border-b-0 xl:border-r xl:p-10 2xl:p-12">
              <div className="mx-auto max-w-2xl">
                <div className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50/90 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.28em] text-sky-700 sm:text-xs">
                  AI Content Generator
                </div>

                <div className="mt-5">
                  <div>
                    <h1 className="max-w-4xl text-3xl font-extrabold leading-[0.97] tracking-tight text-slate-950 sm:text-[3.15rem] lg:text-[3.45rem] xl:text-[3.75rem]">
                      Create polished content from one single idea.
                    </h1>
                    <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-600 sm:text-base">
                      Generate podcast audio, threads, LinkedIn copy, and
                      summaries in a layout tuned to feel sharper on laptop
                      screens and cleaner on tablets and phones.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="mt-8 space-y-6">
                  <div className="space-y-2">
                    <label
                      htmlFor="topic"
                      className="text-sm font-semibold text-slate-800"
                    >
                      Topic Input
                    </label>
                    <textarea
                      id="topic"
                      rows={2}
                      value={topic}
                      onChange={(event) => setTopic(event.target.value)}
                      placeholder="Try: AI in education"
                      className="min-h-[140px] w-full resize-y rounded-[22px] border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-400 focus:ring-4 focus:ring-sky-100 sm:min-h-[160px] sm:text-base"
                    />
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="tone"
                      className="text-sm font-semibold text-slate-800"
                    >
                      Tone
                    </label>
                    <select
                      id="tone"
                      value={tone}
                      onChange={(event) => setTone(event.target.value)}
                      className="w-full rounded-[18px] border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
                    >
                      {TONES.map((toneOption) => (
                        <option key={toneOption} value={toneOption}>
                          {toneOption}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-800">
                        Select Outputs
                      </p>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500">
                        {selectedOptions.length} selected
                      </span>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      {CONTENT_OPTIONS.map((option) => {
                        const isActive = selectedOptions.includes(option.value);

                        return (
                          <button
                            key={option.value}
                            type="button"
                            onClick={() => toggleOption(option.value)}
                            className={`rounded-[22px] border px-4 py-4 text-left transition duration-300 ${
                              isActive
                                ? "border-sky-500 bg-sky-50 text-sky-950 shadow-[0_18px_40px_-28px_rgba(14,165,233,0.9)]"
                                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="text-sm font-semibold sm:text-base">
                                  {option.label}
                                </p>
                                <p className="mt-1 text-xs leading-6 text-slate-500 sm:text-sm">
                                  {option.description}
                                </p>
                              </div>
                              <span
                                className={`mt-1 h-5 w-5 shrink-0 rounded-full border transition ${
                                  isActive
                                    ? "border-sky-500 bg-sky-500 shadow-[0_0_0_4px_rgba(14,165,233,0.15)]"
                                    : "border-slate-300 bg-transparent"
                                }`}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <button
                      type="submit"
                      disabled={!canSubmit}
                      className="inline-flex w-full items-center justify-center rounded-[20px] bg-[linear-gradient(135deg,_#0891b2,_#2563eb,_#7c3aed)] px-6 py-3.5 text-sm font-semibold text-white shadow-[0_24px_50px_-20px_rgba(37,99,235,0.75)] transition hover:-translate-y-0.5 hover:shadow-[0_30px_60px_-20px_rgba(37,99,235,0.82)] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto sm:min-w-[220px]"
                    >
                      {loading ? "Creating content... please wait..." : "Generate"}
                    </button>
                  </div>

                  {error ? (
                    <div className="rounded-[18px] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                      {error}
                    </div>
                  ) : null}
                </form>
              </div>
            </section>

            <section className="bg-[linear-gradient(180deg,_#050816_0%,_#09111f_100%)] p-5 text-white sm:p-7 lg:p-9 xl:p-10 2xl:p-12">
              <div className="mx-auto flex h-full max-w-2xl flex-col">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-cyan-300 sm:text-xs">
                      Live Output
                    </p>
                    <h2 className="mt-2 max-w-[12ch] text-2xl font-bold text-white sm:text-3xl">
                      Generated Content
                    </h2>
                  </div>

                  <div className="self-start rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300">
                    Ready for webhook response
                  </div>
                </div>

                {!result && !loading && !error ? (
                  <div className="mt-6 flex min-h-[220px] flex-1 items-center justify-center rounded-[24px] border border-white/10 bg-white/5 p-6 text-center text-sm leading-7 text-slate-300 sm:min-h-[280px] xl:min-h-[320px]">
                    Your generated content appears here. Only fields returned by
                    the webhook are rendered, so the layout stays clean on every
                    screen size.
                  </div>
                ) : null}

                {loading ? (
                  <div className="mt-6 flex min-h-[220px] flex-1 items-center justify-center rounded-[24px] border border-cyan-400/20 bg-cyan-400/10 p-6 text-center text-sm font-medium text-cyan-100 animate-pulse sm:min-h-[280px] xl:min-h-[320px]">
                    Creating content... please wait...
                  </div>
                ) : null}

                {!loading && visibleResultEntries.length > 0 ? (
                  <div className="mt-6 space-y-4 overflow-hidden">
                    {visibleResultEntries.map((item) => (
                      <article
                        key={item.key}
                        className="rounded-[24px] border border-white/10 bg-white/5 p-4 sm:p-5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-200 sm:text-sm">
                            {item.title}
                          </h3>

                          {item.type === "text" ? (
                            <button
                              type="button"
                              onClick={() => handleCopy(item.key, item.value)}
                              className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-all duration-300 ease-out active:scale-95 ${
                                copiedKey === item.key
                                  ? "scale-105 border-cyan-300/40 bg-cyan-300/15 text-cyan-100 shadow-[0_0_0_6px_rgba(103,232,249,0.08)]"
                                  : "border-white/10 bg-white/5 text-slate-200 shadow-[0_10px_24px_-18px_rgba(15,23,42,0.9)] hover:-translate-y-0.5 hover:scale-[1.03] hover:border-cyan-200/30 hover:bg-white/10 hover:text-white hover:shadow-[0_14px_30px_-16px_rgba(34,211,238,0.28)]"
                              }`}
                            >
                              {copiedKey === item.key ? "Copied" : "Copy"}
                            </button>
                          ) : null}
                        </div>

                        {item.type === "audio" ? (
                          <div className="mt-4 overflow-hidden rounded-[18px] bg-white/95 p-3">
                            <audio
                              controls
                              src={item.value}
                              className="w-full"
                            >
                              Your browser does not support the audio element.
                            </audio>
                          </div>
                        ) : (
                          <div className="mt-4 max-h-[280px] overflow-y-auto pr-1 sm:max-h-[320px]">
                            <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-100 sm:text-[15px]">
                              {item.value}
                            </p>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                ) : null}
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
