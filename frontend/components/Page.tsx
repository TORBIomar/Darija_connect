import Link from "next/link";

/** Titre en miroir, comme sur les imprimés administratifs : français à gauche, arabe à droite. */
export function BilingualTitle({ fr, ar }: { fr: string; ar: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1 border-b-2 border-encre pb-3">
      <h1 className="text-2xl font-semibold leading-tight md:text-[1.75rem]">{fr}</h1>
      <p
        lang="ar"
        dir="rtl"
        className="titre-arabe ml-auto text-2xl font-semibold leading-tight md:text-[1.75rem]"
      >
        {ar}
      </p>
    </div>
  );
}

export function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full max-w-5xl flex-col px-4 pt-6 md:px-8 md:pt-10">
      <div className="flex-1 pb-12">{children}</div>
      <footer className="flex flex-wrap items-center justify-between gap-x-6 border-t border-trait py-3 text-sm text-gris">
        <p>Projet académique, sans lien avec une administration.</p>
        <Link href="/admin" className="lien inline-flex min-h-11 items-center">
          Administration
        </Link>
      </footer>
    </div>
  );
}

export function ErrorNote({
  children,
  onRetry,
}: {
  children: React.ReactNode;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 border-s-4 border-alerte bg-alerte-fond px-4 py-3 text-alerte"
    >
      <p>{children}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="bouton-discret">
          Réessayer
        </button>
      )}
    </div>
  );
}

export function FieldError({ id, children }: { id: string; children?: string | null }) {
  return children ? (
    <p id={id} role="alert" className="mt-1.5 text-sm text-alerte">
      {children}
    </p>
  ) : null;
}
