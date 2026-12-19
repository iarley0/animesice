"use client";

import { useEffect, useState } from "react";
import Link from "@/runtime/link";
import { useAuth } from "@/lib/auth-context";
import { displayName } from "@/lib/displayName";
import { Avatar } from "@/components/common/Avatar";

export function AuthButtons() {
  const { user, logout, logoutError } = useAuth();
  const [showErr, setShowErr] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (logoutError) setShowErr(true);
  }, [logoutError]);

  if (user) {
    return (
      <div className="flex items-center gap-3">
        <Link
          href="/configuracoes"
          className="flex items-center gap-2 text-body-sm text-mist transition-colors hover:text-ice"
        >
          <Avatar name={displayName(user)} src={user.avatar} size={28} />
          {displayName(user)}
        </Link>
        <button
          onClick={async () => {
            if (loggingOut) return;
            setLoggingOut(true);
            try {
              await logout();
            } finally {
              setLoggingOut(false);
            }
          }}
          disabled={loggingOut}
          className="btn-ghost"
        >
          {loggingOut ? "Saindo…" : "Sair"}
        </button>
        {showErr && logoutError && (
          <button
            type="button"
            role="alert"
            className="cursor-pointer text-caption text-signal"
            onClick={() => setShowErr(false)}
          >
            {logoutError}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Link href="/entrar" className="btn-ghost">
        Entrar
      </Link>
      <Link href="/cadastro" className="btn-ice">
        Cadastrar
      </Link>
    </div>
  );
}
