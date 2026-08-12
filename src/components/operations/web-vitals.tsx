"use client";

import { useReportWebVitals } from "next/web-vitals";

export function WebVitals() {
  useReportWebVitals((metric) => {
    const payload = JSON.stringify({
      id: metric.id,
      name: metric.name,
      value: metric.value,
      rating: metric.rating,
      navigationType: metric.navigationType,
      path: window.location.pathname,
    });
    if (navigator.sendBeacon) navigator.sendBeacon("/api/analytics/vitals", new Blob([payload], { type: "application/json" }));
    else void fetch("/api/analytics/vitals", { method: "POST", headers: { "Content-Type": "application/json" }, body: payload, keepalive: true });
  });
  return null;
}
