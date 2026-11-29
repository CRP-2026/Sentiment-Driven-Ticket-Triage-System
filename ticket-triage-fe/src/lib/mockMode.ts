export const isMockMode =
  import.meta.env.VITE_USE_MOCK === "true" ||
  (typeof window !== "undefined" &&
    [".vercel.run", ".v0.build"].some((suffix) => window.location.hostname.endsWith(suffix)));
