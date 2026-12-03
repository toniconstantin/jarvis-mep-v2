import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { previewPathPrefix } from "@/lib/preview-path-prefix";

export const Route = createFileRoute("/")({ component: Home });

function jarvisHref() {
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname);
  return `${prefix ?? ""}/jarvis.html`;
}

function Home() {
  const [src, setSrc] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setSrc(jarvisHref());
  }, []);

  return (
    <main className="stage">
      <div className={ready ? "boot boot-gone" : "boot"} aria-hidden={ready}>
        <span className="mark">J</span>
        <div>
          <strong>Jarvis MEP</strong>
          <span>Ventilation</span>
        </div>
      </div>
      {src ? (
        <iframe
          title="Jarvis MEP"
          src={src}
          className="frame"
          onLoad={(event) => {
            setReady(true);
            event.currentTarget.focus();
          }}
        />
      ) : null}
    </main>
  );
}
