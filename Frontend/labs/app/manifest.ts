import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Legend Labs — Team Console",
    short_name: "Legend Labs",
    description: "Projects, deployments, analytics, and team access for Legend Labs.",
    start_url: "/overview",
    display: "standalone",
    background_color: "#11100e",
    theme_color: "#0f766e",
    icons: [
      {
        src: "/brand/pwa-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/brand/pwa-icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
