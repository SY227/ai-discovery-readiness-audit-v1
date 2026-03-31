import { INPUT_HELPER, INPUT_LABEL } from "@/lib/constants";

interface InputPanelProps {
  value: string;
  isRunning: boolean;
  onChange: (value: string) => void;
  onUseSample: () => void;
  onRun: () => void;
}

export function InputPanel({
  value,
  isRunning,
  onChange,
  onUseSample,
  onRun,
}: InputPanelProps) {
  return (
    <section className="rounded-3xl border border-amber-200/70 bg-white/90 p-6 shadow-[0_14px_36px_rgba(193,115,22,0.09)] sm:p-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-zinc-900">{INPUT_LABEL}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">{INPUT_HELPER}</p>
          <p className="mt-1.5 max-w-2xl text-xs leading-5 text-zinc-500">
            Don’t worry if you only have a URL or a few notes — that’s enough to start.
          </p>
        </div>
        <button
          type="button"
          onClick={onUseSample}
          className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-900 transition hover:bg-amber-100"
        >
          Try sample input
        </button>
      </div>

      <label htmlFor="audit-input" className="sr-only">
        {INPUT_LABEL}
      </label>
      <textarea
        id="audit-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-32 w-full resize-y overflow-y-scroll rounded-2xl border border-amber-200/80 bg-white px-4 py-4 text-sm leading-6 text-zinc-800 shadow-inner shadow-amber-100/20 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
        placeholder="Paste a URL, rough notes, or product context…"
      />

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-zinc-500">Low friction on purpose — paste what you have and run.</p>
        <button
          type="button"
          onClick={onRun}
          disabled={isRunning || value.trim().length < 20}
          className="inline-flex items-center rounded-full bg-amber-500 px-6 py-2.5 text-sm font-semibold text-white shadow-[0_10px_22px_rgba(217,119,6,0.35)] transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isRunning ? "Running audit…" : "Run audit"}
        </button>
      </div>
    </section>
  );
}
