import Link from "next/link";
import styles from "./page.module.css";

export default function Home() {
  return (
    <main className={styles.hero}>
      <div className={styles.panel}>
        <div className={styles.eyebrow}>Cactus Slides • realtime voice deck</div>
        <h1>LiveKit-driven presenter scaffold</h1>
        <p>
          Upload a deck, start a LiveKit room, and let the agent narrate,
          listen, and answer questions. The UI is split into an upload flow and
          a presenter surface with a simple state machine.
        </p>
        <div className={styles.actions}>
          <Link className={styles.primary} href="/upload">
            Upload a deck
          </Link>
          <Link className={styles.secondary} href="/present/demo-deck">
            Jump to presenter
          </Link>
        </div>
        <div className={styles.meta}>
          <span>Next.js (app router)</span>
          <span>LiveKit tokens + room API</span>
          <span>Agent handoff hooks</span>
        </div>
      </div>
    </main>
  );
}
