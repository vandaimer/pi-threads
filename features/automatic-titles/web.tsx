import { Button } from "@earendil-works/elanor-react";
import { AutoAwesomeIcon, SwitchRow, useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { ThreadExtras, OptionEditor, UseAfterFirstSend } from "../../features-web.tsx";
import { read, write, subscribe, useLanguage } from "../../preferences.ts";
import { en, ptBR } from "./strings.ts";
import styles from "./titles.module.css";

const enabledKey = (person: string) => "pithreads.core.autoTitles:" + person;
const seenKey = (person: string) => "pithreads.core.titleNotice:" + person;
function enabled(person: string) {
  return read(enabledKey(person)) !== "off";
}
function useAutoTitles(person: string) {
  return useSyncExternalStore(subscribe, () => enabled(person));
}
function setAutoTitles(person: string, on: boolean) {
  write(enabledKey(person), on ? "on" : "off");
  write(seenKey(person), "seen");
}
function claimNotice(person: string) {
  if (!enabled(person) || read(seenKey(person)) === "seen") return false;
  write(seenKey(person), "seen");
  return true;
}

function useLabels(person: string) {
  const [language] = useLanguage(person);
  return { t: language.localeCode === "pt-BR" ? ptBR : en, cancel: language.cancel };
}

export function TitleSettings({ person }: { person: string }) {
  const { t } = useLabels(person);
  const automatic = useAutoTitles(person);
  return (
    <SwitchRow
      data={{ "data-pithreads-auto": "" }}
      label={t.autoTitles}
      description={t.titleCost}
      checked={automatic}
      onChange={(on) => setAutoTitles(person, on)}
    />
  );
}

export const useAutomaticTitle: UseAfterFirstSend = (person, configure, refresh) => {
  const title = useAction(configure);
  return (conversation) => {
    // Keep the paid follow-up separate: a title failure must never reject a sent message.
    if (configure && enabled(person)) {
      void title
        .run((taskCtx) => configure.suggest({ conversation, automatic: true }, taskCtx))
        .then(refresh, () => {});
    }
  };
};

export function useTitleExtras({ person, configure, selected, item, catalog }: ThreadExtras) {
  const { t, cancel } = useLabels(person);
  const automatic = useAutoTitles(person);
  const [notice, setNotice] = useState(false);
  const suggest = useAction(configure);
  useEffect(() => {
    if (selected && configure && automatic && !item && !catalog.loading && !catalog.error && claimNotice(person))
      setNotice(true);
  }, [selected, configure, automatic, item, catalog.loading, catalog.error, person]);
  async function generate() {
    if (!selected || !configure) return false;
    const result = await suggest.run((ctx) =>
      configure.suggest({ conversation: selected.conversation, automatic: false }, ctx),
    );
    catalog.refresh();
    return result.kind === "done" && result.value;
  }
  return {
    notice: configure && automatic && notice && selected && (
      <div className={styles.notice} role="status">
        <strong>
          <AutoAwesomeIcon />
          {t.autoNotice}
        </strong>
        <span>{t.autoDetail}</span>
        <div className={styles.bar}>
          <Button
            density="compact"
            hierarchy="tertiary"
            onClick={() => {
              setAutoTitles(person, false);
              setNotice(false);
            }}
          >
            {t.disable}
          </Button>
          <Button density="compact" hierarchy="secondary" onClick={() => setNotice(false)}>
            {t.gotIt}
          </Button>
        </div>
      </div>
    ),
    option:
      configure && item?.unnamed && (!automatic || item.titleFailed)
        ? {
            label: t.generate,
            icon: <AutoAwesomeIcon />,
            editor: (props: OptionEditor) => (
              <Confirmation {...props} t={t} generate={generate} at={!!selected?.at} cancel={cancel} />
            ),
          }
        : undefined,
  };
}

function Confirmation({
  close,
  saving,
  setSaving,
  t,
  generate,
  at,
  cancel,
}: OptionEditor & {
  t: typeof en;
  generate: () => Promise<boolean>;
  at: boolean;
  cancel: string;
}) {
  const [error, setError] = useState(false);
  return (
    <div
      className={styles.notice + " " + styles.confirm}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !saving) {
          close();
          e.stopPropagation();
        }
      }}
    >
      <span>{at ? t.confirmTitle : t.confirmIndependent}</span>
      <div className={styles.bar}>
        <Button hierarchy="tertiary" density="compact" autoFocus disabled={saving} onClick={close}>
          {cancel}
        </Button>
        <Button
          hierarchy="primary"
          density="compact"
          pending={saving}
          onClick={async () => {
            setSaving(true);
            setError(false);
            try {
              if (await generate()) close();
              else setError(true);
            } catch {
              setError(true);
            } finally {
              setSaving(false);
            }
          }}
        >
          {saving ? t.generating : t.confirm}
        </Button>
      </div>
      {error && (
        <span className={styles.error} role="alert">
          {t.failedTitle}
        </span>
      )}
    </div>
  );
}
