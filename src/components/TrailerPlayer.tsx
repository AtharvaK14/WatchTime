import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { youTubeWatchUrl, type Trailer } from "../lib/trailers";
import { useAnimatedDismiss } from "../lib/useAnimatedDismiss";
import { useBackHandler } from "../lib/backHandler";
import { useDialogFocus } from "../lib/useDialogFocus";
import { useLockBodyScroll } from "../lib/useLockBodyScroll";
import { useOnline } from "../lib/useOnline";

/**
 * Plays a trailer over the details page, in YouTube's embedded player.
 *
 * The privacy-enhanced host (youtube-nocookie.com) is used, and the player is
 * a plain iframe: YouTube's own iframe_api script is not loaded, since that
 * would run remote code in the page that holds the user's library and keys.
 * What it would have told us (ready, or failed and why) is read from the
 * messages the embed posts, which is all that script does too. If they ever
 * stop coming, the video still plays; only the tailored messages are lost.
 *
 * Nothing is drawn on top of the player, which YouTube's terms forbid: an
 * error takes its place instead.
 */

/** Matches .trailer-player.is-leaving in index.css. */
const EXIT_MS = 180;
/** No word from the player by now: offer the way out to YouTube. */
const SLOW_MS = 10_000;
const PLAYER_ORIGIN = "https://www.youtube-nocookie.com";

type PlayerState = "loading" | "slow" | "ready" | { error: number };

function embedUrl(key: string): string {
  const url = new URL(`${PLAYER_ORIGIN}/embed/${key}`);
  url.search = new URLSearchParams({
    autoplay: "1",
    playsinline: "1",
    rel: "0",
    enablejsapi: "1",
    origin: window.location.origin,
    // Capacitor's WebView refuses to go fullscreen, so in the Android app the
    // button would do nothing. The player fills the screen in landscape.
    fs: Capacitor.isNativePlatform() ? "0" : "1",
  }).toString();
  return url.toString();
}

// YouTube's documented player error codes.
function errorText(code: number): string {
  if (code === 100) return "This video is no longer available on YouTube.";
  // Documented as "the owner does not allow embedding", but YouTube also sends
  // 150 for some removed videos, so this claims no more than is certain.
  if (code === 101 || code === 150) return "This video can't be played inside the app. It may still be available on YouTube.";
  return "This video couldn't be played here.";
}

export default function TrailerPlayer({ trailer, onClose }: { trailer: Trailer; onClose: () => void }) {
  useLockBodyScroll();
  const { closing, requestClose } = useAnimatedDismiss(onClose, EXIT_MS);
  useBackHandler(true, requestClose);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const online = useOnline();
  const [state, setState] = useState<PlayerState>("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") requestClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [requestClose]);

  useEffect(() => {
    setState("loading");
    const slow = window.setTimeout(() => setState((s) => (s === "loading" ? "slow" : s)), SLOW_MS);
    function onMessage(e: MessageEvent) {
      if (e.origin !== PLAYER_ORIGIN || e.source !== frameRef.current?.contentWindow || typeof e.data !== "string") return;
      let message: { event?: string; info?: unknown };
      try {
        message = JSON.parse(e.data);
      } catch {
        return;
      }
      if (message.event === "onReady") setState((s) => (typeof s === "object" ? s : "ready"));
      if (message.event === "onError") setState({ error: Number(message.info) });
    }
    window.addEventListener("message", onMessage);
    return () => {
      window.clearTimeout(slow);
      window.removeEventListener("message", onMessage);
    };
  }, [trailer.key, attempt]);

  /** Asks the embed to report its events, the same handshake iframe_api makes. */
  function listen() {
    const player = frameRef.current?.contentWindow;
    const send = (message: object) => player?.postMessage(JSON.stringify({ id: 1, channel: "widget", ...message }), PLAYER_ORIGIN);
    send({ event: "listening" });
    send({ event: "command", func: "addEventListener", args: ["onError"] });
  }

  const error = typeof state === "object" ? state.error : null;
  // Only before it has started: a video already playing has its own buffering.
  const offline = !online && state !== "ready";
  const removed = error === 100;
  const embedRefused = error === 101 || error === 150;

  return (
    <div
      className={`trailer-player${closing ? " is-leaving" : ""}`}
      onClick={(e) => {
        // Not also a click on the details page's own backdrop, around this.
        e.stopPropagation();
        requestClose();
      }}
    >
      <div
        ref={dialogRef}
        className="trailer-player-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={trailer.name}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="trailer-player-head">
          <div className="trailer-player-text">
            <h2 className="trailer-player-title">{trailer.name}</h2>
            <p className="trailer-meta">{[trailer.label, trailer.year].filter(Boolean).join(" · ")}</p>
          </div>
          <button type="button" className="details-page-icon" onClick={requestClose} aria-label="Close trailer">
            &times;
          </button>
        </div>

        <div className="trailer-player-frame">
          {offline || error !== null ? (
            <div className="trailer-player-error" role="alert">
              <p>{offline ? "You're offline. Connect to the internet to play this trailer." : errorText(error!)}</p>
              {!offline && !removed && (
                <div className="trailer-player-actions">
                  {!embedRefused && (
                    <button type="button" onClick={() => setAttempt((n) => n + 1)}>
                      Try again
                    </button>
                  )}
                  <a href={youTubeWatchUrl(trailer.key)} target="_blank" rel="noreferrer">
                    Open in YouTube
                  </a>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Behind the player, which covers it as soon as it draws. */}
              {state !== "ready" && <span className="trailer-player-spinner" role="status" aria-label="Loading trailer" />}
              <iframe
                key={`${trailer.key}:${attempt}`}
                ref={frameRef}
                src={embedUrl(trailer.key)}
                title={trailer.name}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                // YouTube refuses to play (error 153) without a referrer.
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={listen}
              />
            </>
          )}
        </div>
        {state === "slow" && !offline && (
          <p className="muted small trailer-player-slow">
            Not loading?{" "}
            <a href={youTubeWatchUrl(trailer.key)} target="_blank" rel="noreferrer">
              Open in YouTube
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
