"use client";

import { useEffect, useRef } from "react";
import { ContactRequestError } from "./contact-http";

type Operation = "reserve_inquiry" | "submit_inquiry";

type Turnstile = {
  render: (node: HTMLElement, options: {
    sitekey: string; language: string; action: Operation;
    execution: "execute"; appearance: "interaction-only"; "response-field": false;
    retry: "never"; "refresh-expired": "manual";
    callback: (token: string) => void;
    "error-callback": () => void;
    "expired-callback": () => void;
    "timeout-callback": () => void;
  }) => string | undefined;
  execute: (id: string) => void;
  remove: (id: string) => void;
};

function clientTurnstile() {
  return (window as Window & { turnstile?: Turnstile }).turnstile;
}

export function useContactChallenge(siteKey: string | null, language: string) {
  const widget = useRef<HTMLDivElement>(null);
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);

  function getToken(operation: Operation) {
    return new Promise<string>((resolve, reject) => {
      const turnstile = clientTurnstile();
      if (!widget.current || !turnstile || !siteKey) {
        reject(new ContactRequestError({ code: "challenge" }));
        return;
      }

      let id: string | undefined;
      let settled = false;
      function finish(token?: string) {
        if (settled) return;
        settled = true;
        clearTimeout(deadline);
        cancel.current = null;
        if (id) turnstile?.remove(id);
        if (token) resolve(token);
        else reject(new ContactRequestError({ code: "challenge" }));
      }
      const fail = () => finish();
      const deadline = window.setTimeout(fail, 120_000);
      cancel.current = fail;
      try {
        id = turnstile.render(widget.current, {
          sitekey: siteKey, language, action: operation,
          execution: "execute", appearance: "interaction-only", "response-field": false,
          retry: "never", "refresh-expired": "manual",
          callback: (token) => finish(token), "error-callback": fail,
          "expired-callback": fail, "timeout-callback": fail,
        });
        if (id) turnstile.execute(id);
        else fail();
      } catch {
        fail();
      }
    });
  }

  return { widget, getToken };
}
