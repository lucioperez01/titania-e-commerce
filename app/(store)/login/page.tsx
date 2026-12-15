"use client";

import { useActionState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { loginAction } from "./actions";
import Link from "next/link";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-transparent">
          <div className="text-slate-300">Cargando...</div>
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "";

  const [state, formAction, isPending] = useActionState(loginAction, null);

  // Client-side redirect after successful login.
  // The server action returns the resolved URL (callbackUrl or role-based fallback).
  useEffect(() => {
    if (state?.success && state?.callbackUrl) {
      window.location.href = state.callbackUrl;
    }
  }, [state]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-transparent">
      <div className="w-sm max-w-lg bg-white p-8 rounded-lg shadow-md">
        <h1 className="text-2xl font-bold text-center mb-6">Iniciar sesión</h1>

        {state?.error && (
          <div className="mb-4 p-3 bg-red-100 text-red-700 rounded text-sm">
            {state.error}
          </div>
        )}

        <form
          action={formAction}
          className="space-y-4"
        >
          {callbackUrl && (
            <input type="hidden" name="callbackUrl" value={callbackUrl} />
          )}

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              type="email"
              id="email"
              name="email"
              required
              disabled={isPending}
              className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-md disabled:opacity-50"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">
              Contraseña
            </label>
            <input
              type="password"
              id="password"
              name="password"
              required
              disabled={isPending}
              className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-md disabled:opacity-50"
            />
          </div>

          <button
            type="submit"
            disabled={isPending}
            className="w-full bg-purple-600 text-white py-2 rounded-md hover:bg-purple-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isPending ? "Iniciando sesión..." : "Iniciar sesión"}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-gray-600">
          ¿No tenés cuenta?{" "}
          <Link href="/register" className="text-purple-600 hover:underline">
            Registrate
          </Link>
        </p>
      </div>
    </div>
  );
}
