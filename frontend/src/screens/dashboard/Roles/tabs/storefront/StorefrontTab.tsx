import { useState } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import {
  useGetStorefrontDraftQuery,
  useListStorefrontVersionsQuery,
  usePublishStorefrontMutation,
  useRollbackStorefrontMutation,
  useSaveStorefrontDraftMutation,
  type StorefrontEditorState,
} from "@/redux/services/storefrontApi";
import {
  FONT_OPTIONS,
  PRESETS,
  RADIUS_OPTIONS,
  validateTheme,
  type StorefrontConfig,
  type StorefrontTokens,
} from "@/lib/storefrontTheme";
import { showToast } from "@/components/common/Toast";
import ColorField from "./ColorField";
import StorefrontPreview from "./StorefrontPreview";

const HEADLINE_MAX = 80;
const SUBLINE_MAX = 200;

const sameConfig = (a: StorefrontConfig, b: StorefrontConfig) =>
  JSON.stringify(a) === JSON.stringify(b);

interface EditorProps {
  state: StorefrontEditorState;
  onReload: () => Promise<StorefrontEditorState | undefined>;
}

function Editor({ state, onReload }: EditorProps) {
  const [config, setConfig] = useState<StorefrontConfig>(state.config);
  // What this editor last loaded or saved. Kept locally so a refetch triggered by a
  // failed save (RTK invalidates on rejection too) can never overwrite unsaved edits,
  // and a stale baseRev keeps conflicting saves blocked until the seller reloads.
  const [savedConfig, setSavedConfig] = useState<StorefrontConfig>(state.config);
  const [baseRev, setBaseRev] = useState(state.rev);
  const [save, { isLoading: saving }] = useSaveStorefrontDraftMutation();
  const [publish, { isLoading: publishing }] = usePublishStorefrontMutation();
  const { data: versions } = useListStorefrontVersionsQuery();
  const [rollback, { isLoading: rollingBack }] = useRollbackStorefrontMutation();

  const dirty = !sameConfig(config, savedConfig);
  const themeError = validateTheme(config.tokens);
  const busy = saving || publishing || rollingBack;
  const canPublish = !themeError && !busy && (dirty || state.hasUnpublishedChanges || baseRev === 0);

  const setTokens = (patch: Partial<StorefrontTokens>) =>
    setConfig((c) => ({ ...c, tokens: { ...c.tokens, ...patch } }));
  const setColor = (key: keyof StorefrontTokens["colors"], hex: string) =>
    setConfig((c) => ({ ...c, tokens: { ...c.tokens, colors: { ...c.tokens.colors, [key]: hex } } }));
  const setCopy = (key: "headline" | "subline", value: string) =>
    setConfig((c) => ({ ...c, [key]: value.trim() === "" ? null : value }));

  const persist = async () => {
    const saved = await save({ config, expectedRev: baseRev }).unwrap();
    setConfig(saved.config);
    setSavedConfig(saved.config);
    setBaseRev(saved.rev);
    return saved.rev;
  };

  const handleReload = async () => {
    const latest = await onReload();
    if (!latest) return;
    setConfig(latest.config);
    setSavedConfig(latest.config);
    setBaseRev(latest.rev);
  };

  const handleSave = async () => {
    try {
      await persist();
      showToast("Draft saved.", "success");
    } catch {
      /* errorMiddleware */
    }
  };

  const handlePublish = async () => {
    try {
      const rev = dirty || baseRev === 0 ? await persist() : baseRev;
      await publish({ expectedRev: rev }).unwrap();
      showToast("Storefront published.", "success");
    } catch {
      /* errorMiddleware */
    }
  };

  const handleRollback = async (version: number) => {
    try {
      await rollback({ version }).unwrap();
      showToast(`Restored version ${version}.`, "success");
    } catch {
      /* errorMiddleware */
    }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
      <div className="flex flex-col gap-7">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="rounded-xl bg-[#f2f0ed] px-3 py-1 text-[#17191c]">
            {state.liveVersion ? `Live: version ${state.liveVersion}` : "Not published yet"}
          </span>
          {(dirty || state.hasUnpublishedChanges) && (
            <span className="rounded-xl bg-amber-100 px-3 py-1 text-amber-900">Unpublished changes</span>
          )}
          <button type="button" onClick={() => void handleReload()} className="ml-auto text-[#777b86] underline-offset-2 hover:underline">
            Reload latest
          </button>
        </div>

        <section aria-labelledby="sf-presets" className="flex flex-col gap-3">
          <h3 id="sf-presets" className="text-base font-medium text-[#17191c]">Start from a preset</h3>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => setConfig((c) => ({ ...c, tokens: p.tokens }))}
                className="flex items-center gap-2 rounded-lg border border-[#e8e6e3] px-3 py-2 text-sm text-[#17191c] transition-colors duration-200 hover:border-[#c4c6ce]"
              >
                <span className="flex">
                  <span className="size-4 rounded-l-sm" style={{ background: p.tokens.colors.surface, border: "1px solid #0001" }} />
                  <span className="size-4" style={{ background: p.tokens.colors.primary }} />
                  <span className="size-4 rounded-r-sm" style={{ background: p.tokens.colors.text }} />
                </span>
                {p.name}
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="sf-colours" className="flex flex-col gap-3">
          <h3 id="sf-colours" className="text-base font-medium text-[#17191c]">Colours</h3>
          <ColorField label="Primary (buttons, accents)" value={config.tokens.colors.primary} onChange={(h) => setColor("primary", h)} />
          <ColorField label="Background" value={config.tokens.colors.surface} onChange={(h) => setColor("surface", h)} />
          <ColorField label="Text" value={config.tokens.colors.text} onChange={(h) => setColor("text", h)} />
          {themeError && (
            <p role="alert" className="text-sm text-red-600">{themeError}</p>
          )}
        </section>

        <section aria-labelledby="sf-type" className="flex flex-col gap-3">
          <h3 id="sf-type" className="text-base font-medium text-[#17191c]">Type and shape</h3>
          <select
            aria-label="Font"
            value={config.tokens.font}
            onChange={(e) => setTokens({ font: e.target.value as StorefrontTokens["font"] })}
            className="h-10 rounded-lg border border-[#e8e6e3] bg-white px-3 text-base outline-none focus:border-[#c4c6ce]"
          >
            {FONT_OPTIONS.map((f) => (
              <option key={f.key} value={f.key}>{f.label}</option>
            ))}
          </select>
          <div role="radiogroup" aria-label="Corner style" className="grid grid-cols-4 gap-2">
            {RADIUS_OPTIONS.map((r) => (
              <button
                key={r.key}
                type="button"
                role="radio"
                aria-checked={config.tokens.radius === r.key}
                onClick={() => setTokens({ radius: r.key })}
                className="h-10 rounded-lg border border-[#e8e6e3] text-sm text-[#17191c] transition-colors duration-200 aria-checked:border-[#17191c] aria-checked:bg-[#f7f7f5] aria-checked:font-medium"
              >
                {r.label}
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="sf-copy" className="flex flex-col gap-3">
          <h3 id="sf-copy" className="text-base font-medium text-[#17191c]">Page copy</h3>
          <input
            value={config.headline ?? ""}
            onChange={(e) => setCopy("headline", e.target.value)}
            maxLength={HEADLINE_MAX}
            placeholder="Defaults to your business name"
            aria-label="Headline"
            className="h-10 rounded-lg border border-[#e8e6e3] px-3 text-base outline-none focus:border-[#c4c6ce]"
          />
          <textarea
            value={config.subline ?? ""}
            onChange={(e) => setCopy("subline", e.target.value)}
            maxLength={SUBLINE_MAX}
            rows={3}
            placeholder="One or two sentences guests should read first"
            aria-label="Subline"
            className="resize-none rounded-lg border border-[#e8e6e3] px-3 py-2 text-base outline-none focus:border-[#c4c6ce]"
          />
          <p className="text-sm tabular-nums text-[#a3a6af]">
            {(config.headline ?? "").length}/{HEADLINE_MAX} and {(config.subline ?? "").length}/{SUBLINE_MAX}
          </p>
        </section>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={handleSave}
            disabled={!dirty || !!themeError || busy}
            className="flex h-10 items-center gap-2 rounded-lg border border-[#e8e6e3] px-5 text-base text-[#17191c] transition-opacity duration-200 hover:bg-[#f7f7f5] disabled:opacity-40"
          >
            {saving && <Loader2 size={14} className="animate-spin" aria-hidden />}
            Save draft
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={!canPublish}
            className="flex h-10 items-center gap-2 rounded-lg bg-[#17191c] px-5 text-base font-medium text-white transition-opacity duration-200 hover:opacity-85 disabled:opacity-40"
          >
            {publishing && <Loader2 size={14} className="animate-spin" aria-hidden />}
            Publish
          </button>
        </div>

        {versions && versions.length > 0 && (
          <section aria-labelledby="sf-history" className="flex flex-col gap-2">
            <h3 id="sf-history" className="text-base font-medium text-[#17191c]">History</h3>
            <ul className="flex flex-col divide-y divide-[#f2f0ed] rounded-lg border border-[#e8e6e3]">
              {versions.map((v) => (
                <li key={v.version} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="font-medium tabular-nums">Version {v.version}</span>
                  <span className="text-[#777b86]">{new Date(v.publishedAt).toLocaleString()}</span>
                  {v.isLive ? (
                    <span className="ml-auto rounded-xl bg-emerald-100 px-2 py-0.5 text-emerald-900">Live</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRollback(v.version)}
                      disabled={busy}
                      className="ml-auto flex items-center gap-1 text-[#17191c] underline-offset-2 hover:underline disabled:opacity-40"
                    >
                      <RotateCcw size={12} aria-hidden /> Restore
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="lg:sticky lg:top-6 lg:self-start">
        <p className="mb-2 text-sm text-[#777b86]">Live preview</p>
        <StorefrontPreview config={config} />
      </div>
    </div>
  );
}

export default function StorefrontTab() {
  const { data, isLoading, refetch } = useGetStorefrontDraftQuery();

  if (isLoading || !data) {
    return <div className="p-6 text-sm text-[#a3a6af]">Loading storefront settings...</div>;
  }
  return <Editor state={data} onReload={async () => (await refetch()).data} />;
}
