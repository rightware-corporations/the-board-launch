import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import visualOverridesCss from "../visual-overrides.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página não encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A página que procura não existe ou foi movida.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Esta página não carregou
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Ocorreu uma falha temporária. Pode tentar novamente ou voltar ao início.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Tentar novamente
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Voltar ao início
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "THE BOARD — Big Players Forum | Maputo 2026" },
      {
        name: "description",
        content:
          "Fórum executivo premium para finanças, investimentos, mercado e parcerias institucionais entre Moçambique e Angola.",
      },
      { name: "author", content: "Rightware" },
      { property: "og:title", content: "THE BOARD — Big Players Forum 2026" },
      {
        property: "og:description",
        content:
          "Edição Especial Moçambique & Angola. Uma sala executiva para investidores, empresários e instituições financeiras.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "THE BOARD — Big Players Forum 2026" },
      {
        name: "twitter:description",
        content:
          "Evento premium de capital, mercado financeiro e decisões institucionais em Maputo.",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "stylesheet", href: visualOverridesCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300;400;500;600;700&family=Inter:wght@300;400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-MZ">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <div className="min-h-screen flex flex-col">
        <div className="flex-1">
          <Outlet />
        </div>
        <GlobalFooter />
      </div>
    </QueryClientProvider>
  );
}

function GlobalFooter() {
  return (
    <footer className="border-t border-border/40 bg-background px-6 py-8 print:hidden">
      <div className="max-w-7xl mx-auto flex flex-col gap-6 text-center md:text-left">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5">
          <div>
            <p className="font-display text-lg tracking-[0.25em] text-foreground">
              THE <span className="text-gold">BOARD</span>
            </p>
            <p className="mt-2 text-[10px] tracking-[0.28em] uppercase text-muted-foreground">
              Big Players Forum 2026
            </p>
            <p className="mt-1 text-[10px] tracking-[0.18em] text-muted-foreground">
              5 de setembro de 2026
            </p>
          </div>

          <nav className="flex flex-wrap justify-center md:justify-end gap-x-5 gap-y-2 text-[10px] tracking-[0.2em] uppercase text-muted-foreground">
            <span>Privacidade</span>
            <span>Termos</span>
            <span>Cookies</span>
            <a
              href="mailto:reservas@theboard-forum.com"
              className="hover:text-gold transition"
            >
              Contactos
            </a>
          </nav>
        </div>

        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-t border-border/30 pt-5 text-[10px] tracking-[0.12em] text-muted-foreground">
          <p>Technology by RIGHTWARE</p>
          <p>© 2026 THE BOARD. Todos os direitos reservados.</p>
        </div>
      </div>
    </footer>
  );
}
