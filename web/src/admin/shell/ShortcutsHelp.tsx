"use client";

/** UI31-4: "?" lists every keyboard shortcut. */
import { Modal } from "../ui/modal";
import { PAGES } from "./routes";

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="flex gap-1">
      {keys.map((k, i) => (
        <kbd key={i} className="ad-num min-w-6 rounded border border-ad-line bg-ad-raised px-1.5 text-center text-xs font-semibold">
          {k}
        </kbd>
      ))}
    </span>
  );
}

const GENERAL: [string[], string][] = [
  [["Ctrl", "K"], "Quick search"],
  [["/"], "Quick search"],
  [["f"], "Open the filters"],
  [["j"], "Next row"],
  [["k"], "Previous row"],
  [["Enter"], "Open the row"],
  [["Esc"], "Close"],
  [["?"], "This list"],
];

export function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  const pages = PAGES.filter((p) => p.key);
  return (
    <Modal title="Keyboard shortcuts" subtitle="They don't work while typing in a box." onClose={onClose}>
      <div className="grid gap-6 sm:grid-cols-2">
        <section aria-labelledby="keys-general">
          <h3 id="keys-general" className="mb-2 font-bold">
            Anywhere
          </h3>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
            {GENERAL.map(([keys, what]) => (
              <div key={what + keys.join()} className="contents">
                <dt>
                  <Keys keys={keys} />
                </dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section aria-labelledby="keys-pages">
          <h3 id="keys-pages" className="mb-2 font-bold">
            Go to a page
          </h3>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
            {pages.map((p) => (
              <div key={p.href} className="contents">
                <dt>
                  <Keys keys={["g", p.key!]} />
                </dt>
                <dd>{p.label}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </Modal>
  );
}
