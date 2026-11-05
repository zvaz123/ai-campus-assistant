import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AI Campus Assistant — СКУ им. М. Козыбаева",
    short_name: "AI Campus",
    description: "Персональный цифровой кампус-ассистент СКУ им. М. Козыбаева",
    start_url: "/chat",
    display: "standalone",
    background_color: "#020617",
    theme_color: "#4f46e5",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
