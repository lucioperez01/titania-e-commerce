import IncomeGraphWrapper from "../graph/income-graph-wrapper";
import { getWeeklyIncomeAction } from "../orders/actions";

export const dynamic = "force-dynamic";

export default async function StatisticsPage() {
    const weeklyIncome = await getWeeklyIncomeAction();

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
                    Ingresos de los últimos 7 días — más métricas próximamente
                </p>
            </div>

            <div className="mt-8 rounded-xl border border-purple-400/20 bg-neutral-900/20 backdrop-blur-sm p-6 shadow-xl">
                <div className="mb-4 flex items-center justify-between">
                    <div>
                        <h3 className="text-lg font-semibold text-white">Ingresos Semanales</h3>
                        <p className="text-sm text-slate-300">Últimos 7 días</p>
                    </div>
                </div>
                <div className="h-64">
                    <IncomeGraphWrapper data={weeklyIncome} />
                </div>
            </div>

            <div className="mt-6 rounded-xl border border-dashed border-purple-400/20 bg-neutral-900/10 backdrop-blur-sm p-8 shadow-xl">
                <div className="flex flex-col items-center justify-center gap-3 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-purple-500/10">
                        <svg className="h-6 w-6 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                        </svg>
                    </div>
                    <div>
                        <h3 className="text-sm font-semibold text-white">Más métricas próximamente</h3>
                        <p className="mt-1 text-sm text-slate-400">
                            Reportes de productos, conversiones y análisis de clientes en construcción.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
