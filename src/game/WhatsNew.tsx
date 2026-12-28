import { Modal } from "./Modal";
import { NEWS_TAG_NAME, Release } from "./whatsNew";

/** What's new: the releases given, each with its lines. */
export function WhatsNew({ news, onClose }: { news: Release[]; onClose: () => void }) {
  return (
    <Modal title="What's new" onClose={onClose} wide>
      {news.map((r) => (
        <section key={r.id} className="whats-new" data-release={r.id}>
          <h3>{r.title}</h3>
          <p className="note">{r.date}</p>
          <ul>
            {r.items.map((item, i) => (
              <li key={i}>
                <b>{NEWS_TAG_NAME[item.tag]}</b>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Modal>
  );
}
