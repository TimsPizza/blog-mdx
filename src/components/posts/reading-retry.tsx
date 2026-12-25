"use client";

import { useEffect } from "react";
import { retryReadings } from "./reading-outbox";

export function ReadingRetry() {
  useEffect(() => {
    const retry = () => void retryReadings();
    retry();
    window.addEventListener("online", retry);
    const timer = window.setInterval(() => {
      if (!document.hidden && navigator.onLine) void retryReadings(30_000);
    }, 30_000);
    return () => {
      window.removeEventListener("online", retry);
      window.clearInterval(timer);
    };
  }, []);
  return null;
}
