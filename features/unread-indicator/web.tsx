import { CheckIcon, Menu } from "@earendil-works/pi-roam/v1/web";
import type { ThreadStatusStore } from "../../features-web.tsx";
import { readMarks } from "./marks.ts";
import { en, ptBR } from "./strings.ts";
import styles from "./indicator.module.css";

const labels = (locale: string) => (locale === "pt-BR" ? ptBR : en);
export function unreadIndicator(key: string, notify: () => void): ThreadStatusStore {
  const store = readMarks(key, notify);
  return {
    poll: store.poll,
    snapshot() {
      const { unread, mark, shown } = store.snapshot();
      return {
        shown,
        label: (row, locale, list) =>
          unread(row) ? (
            <strong className={list ? styles.listLabel : undefined}> · {labels(locale).unread}</strong>
          ) : null,
        badge(rows, locale) {
          const text = labels(locale).unread;
          return rows.some(unread) ? <strong role="img" className={styles.dot} title={text} aria-label={text} /> : null;
        },
        menu: (row, locale) =>
          unread(row) ? (
            <Menu.Item icon={<CheckIcon />} onClick={() => mark(row)}>
              {labels(locale).read}
            </Menu.Item>
          ) : null,
      };
    },
  };
}
