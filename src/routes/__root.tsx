import { QueryClientProvider } from "@tanstack/react-query";
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { makeQueryClient, registerQueryClient } from "@/lib/query-client";
import { registerServiceWorker } from "@/lib/register-sw";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import appCss from "../styles.css?url";

const APP_NAME = "Paperrust";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      { property: "og:title", content: APP_NAME },
      {
        name: "description",
        content: "Archive documentaire moderne — OCR local, classement automatique.",
      },
      { name: "theme-color", content: "#161815" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: APP_NAME },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "icon", type: "image/png", sizes: "32x32", href: "/favicon-32.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icons/icon-180.png" },
      { rel: "stylesheet", href: appCss },
    ],
    scripts: [{ children: THEME_BOOT_SCRIPT }],
  }),
  component: Root,
});

function Root() {
  const [queryClient] = useState(() => {
    const qc = makeQueryClient();
    registerQueryClient(qc);
    return qc;
  });
  useEffect(() => {
    registerServiceWorker();
  }, []);
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="min-h-full bg-bg text-fg antialiased">
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <TooltipProvider>
              <Outlet />
              <Toaster position="bottom-right" richColors closeButton theme="system" />
            </TooltipProvider>
          </QueryClientProvider>
        </ThemeProvider>
        <Scripts />
      </body>
    </html>
  );
}
