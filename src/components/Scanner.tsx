import { useEffect, useRef, useState } from 'react';
import { fullCode, goodCode } from '../lib/barcode.ts';
import { readCodes } from '../lib/scan.ts';
import { Sheet } from './bits.tsx';

/** Reads a barcode with the camera, or lets you type the digits under it. Pictures never leave the phone. */
export function Scanner({ onClose, onCode }: { onClose: () => void; onCode: (upc: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const done = useRef({ onClose, onCode });
  const [problem, setProblem] = useState(navigator.mediaDevices ? '' : "This browser can't use the camera here. Type the digits under the bars.");
  const [typed, setTyped] = useState('');

  useEffect(() => {
    done.current = { onClose, onCode };
  });

  useEffect(() => {
    let stream: MediaStream | undefined;
    let over = false;
    let timer: ReturnType<typeof setTimeout>;
    let last = '';

    async function look() {
      const v = video.current;
      if (over || !v) return;
      try {
        if (v.readyState >= 2) {
          const code = (await readCodes(v)).find(goodCode);
          // The same digits twice in a row: a blurred frame can pass for another product.
          if (code && code === last && !over) {
            over = true;
            navigator.vibrate?.(60);
            done.current.onCode(fullCode(code));
            done.current.onClose();
            return;
          }
          if (code) last = code;
        }
      } catch {
        over = true;
        setProblem("The scanner didn't load. Type the digits under the bars instead.");
        return;
      }
      timer = setTimeout(look, 120);
    }

    if (!navigator.mediaDevices) return;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } })
      .then((s) => {
        if (over) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play().catch(() => {});
        }
        void look();
      })
      .catch(() => setProblem('The camera is switched off for this site. Type the digits under the bars.'));
    return () => {
      over = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const digits = typed.replace(/\D/g, '');
  const wrong = digits.length >= 12 && !goodCode(digits);
  return (
    <Sheet title="Scan a barcode" onClose={onClose}>
      {problem ? (
        <p className="notice">{problem}</p>
      ) : (
        <div className="viewfinder">
          <video ref={video} muted playsInline aria-label="Camera" />
          <span aria-hidden="true" />
        </div>
      )}
      <form
        className="place__zip"
        onSubmit={(e) => {
          e.preventDefault();
          if (!goodCode(digits)) return;
          onCode(fullCode(digits));
          onClose();
        }}
      >
        <label className="field">
          <span className="quiet-text">Barcode digits</span>
          <input inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Or type the digits" />
        </label>
        <button className="button" disabled={!goodCode(digits)}>
          Find
        </button>
      </form>
      {wrong && <p className="problem" role="alert">Those digits don't add up. Check them against the package.</p>}
    </Sheet>
  );
}
