import { BarChart3 } from "lucide-react"
import { EmptyState } from "@/components/dashboard/empty-state"

export default function EstadisticasPage() {
    return (
        <div className="mx-auto max-w-7xl animate-in fade-in duration-500">
            <div className="flex flex-col gap-1">
                <div className="flex items-center gap-3">
                    <h1 className="text-3xl font-bold tracking-tight text-white">
                        Estadísticas
                    </h1>
                    <span className="rounded-full bg-purple-500/20 px-3 py-1 text-xs font-semibold text-purple-300 ring-1 ring-purple-400/30">
                        Próximamente
                    </span>
                </div>
                <p className="text-sm text-slate-300">
                    Métricas avanzadas y reportes detallados
                </p>
            </div>

            <div className="mt-8 rounded-xl border border-purple-400/20 bg-neutral-900/20 backdrop-blur-sm shadow-xl">
                <EmptyState
                    icon={BarChart3}
                    title="Módulo en construcción"
                    description="Próximamente tendrás métricas avanzadas y reportes detallados para tomar mejores decisiones en tu tienda."
                    action={{ label: "Volver al Dashboard", href: "/dashboard" }}
                />
            </div>
        </div>
    )
}
