import { useEffect, useState, type ReactNode } from 'react';

/** Portrait phones and tablets only: desktop windows keep their own layout. */
const PORTRAIT_QUERY = '(pointer: coarse) and (orientation: portrait)';

export function LandscapeGate({ children }: { children: ReactNode }) {
  const [blocked, setBlocked] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(PORTRAIT_QUERY).matches
  );

  useEffect(() => {
    const query = window.matchMedia(PORTRAIT_QUERY);
    const update = () => setBlocked(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  /* The running match listens for this so a rotation pauses rather than drops it. */
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('wc26:orientation', { detail: { portrait: blocked } })
    );
  }, [blocked]);

  return (
    <>
      {children}
      {blocked && (
        <div className="landscape-gate" role="alert">
          <span className="gate-phone" aria-hidden="true" />
          <p className="kicker">World Cup 26</p>
          <h1>Turn your phone</h1>
          <p className="gate-copy">
            This game is played in landscape. Rotate your device to kick off.
          </p>
        </div>
      )}
    </>
  );
}
