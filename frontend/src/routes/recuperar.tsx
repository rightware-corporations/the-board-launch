import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { recoverReservation } from "@/lib/orders.functions";

export const Route = createFileRoute("/recuperar")({
  head: () => ({
    meta: [
      { title: "Consultar Reserva — THE BOARD 2026" },
      {
        name: "description",
        content: "Consulte o estado da sua reserva no THE BOARD.",
      },
    ],
  }),
  component: RecoverReservationPage,
});

const recoveryFailureMessage =
  "Não foi possível localizar uma reserva com os dados informados.";

function RecoverReservationPage() {
  const navigate = useNavigate();
  const recover = useServerFn(recoverReservation);
  const [reference, setReference] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const result = await recover({
        data: {
          reference: reference.trim(),
          phone: phone.trim(),
        },
      });

      await navigate({
        to: "/confirmacao/$reference",
        params: { reference: result.reference },
      });
    } catch {
      setError(recoveryFailureMessage);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      <header className="fixed top-0 inset-x-0 z-50 backdrop-blur-md bg-background/70 border-b border-border/40">
        <nav className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link
            to="/"
            className="font-display text-lg tracking-[0.25em] text-foreground"
          >
            THE <span className="text-gold">BOARD</span>
          </Link>
          <Link
            to="/"
            className="text-[10px] tracking-[0.3em] uppercase text-muted-foreground hover:text-gold transition"
          >
            ← Início
          </Link>
        </nav>
      </header>

      <main className="relative min-h-screen flex items-center pt-24 pb-20 px-6">
        <div className="absolute inset-0 bg-gradient-dark opacity-80 pointer-events-none" />

        <section className="relative max-w-xl mx-auto w-full">
          <div className="text-center mb-10">
            <p className="text-[10px] tracking-[0.4em] uppercase text-gold mb-4">
              Continuidade do participante
            </p>
            <h1 className="font-display text-4xl md:text-6xl leading-tight">
              Consultar minha <span className="text-gradient-gold">reserva</span>
            </h1>
            <p className="mt-5 text-sm text-muted-foreground leading-relaxed">
              Retome o seu percurso sem iniciar sessão. Use a referência e o
              mesmo telefone utilizado na reserva.
            </p>
          </div>

          <form
            onSubmit={onSubmit}
            className="border border-gold/40 bg-gradient-to-b from-card/70 to-background/80 p-6 md:p-10 space-y-6"
          >
            <div>
              <label
                htmlFor="reservation-reference"
                className="block text-[10px] tracking-[0.3em] uppercase text-muted-foreground mb-2"
              >
                Referência da reserva
              </label>
              <input
                id="reservation-reference"
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                className="w-full bg-background/60 border border-border/60 focus:border-gold focus:outline-none px-4 py-3 text-base sm:text-sm text-foreground uppercase tracking-widest"
                placeholder="THB-XXXXXXXX"
                autoComplete="off"
                required
              />
            </div>

            <div>
              <label
                htmlFor="reservation-phone"
                className="block text-[10px] tracking-[0.3em] uppercase text-muted-foreground mb-2"
              >
                Telefone utilizado na reserva
              </label>
              <input
                id="reservation-phone"
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                className="w-full bg-background/60 border border-border/60 focus:border-gold focus:outline-none px-4 py-3 text-base sm:text-sm text-foreground"
                placeholder="+258 84 123 4567"
                autoComplete="tel"
                required
              />
              <p className="mt-3 text-xs text-muted-foreground leading-relaxed">
                Introduza o mesmo número de telefone utilizado na reserva.
                Espaços e símbolos não importam.
              </p>
            </div>

            {error ? (
              <p className="border border-destructive/60 bg-destructive/10 px-4 py-3 text-sm text-destructive">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="w-full px-8 py-4 bg-gradient-gold text-primary-foreground font-medium tracking-widest text-xs uppercase shadow-gold hover:opacity-90 transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? "A localizar reserva…" : "Consultar minha reserva"}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            Não é necessário manter sessão aberta para acompanhar o estado da
            reserva.
          </p>
        </section>
      </main>
    </div>
  );
}
