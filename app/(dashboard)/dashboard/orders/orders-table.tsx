'use client'

import { useState } from "react"
import Link from "next/link"
import { ChevronDown, ChevronRight, Package, MapPin, CreditCard } from "lucide-react"
import type { OrderStatus } from "@prisma/client"

interface Order {
    id: number
    email: string
    fullName: string
    total: number
    status: OrderStatus
    createdAt: Date
    itemCount: number
}

interface OrdersTableProps {
    orders: Order[]
    statusLabels: Record<string, string>
    statusColors: Record<string, string>
}

export function OrdersTable({ orders, statusLabels, statusColors }: OrdersTableProps) {
    const [expandedId, setExpandedId] = useState<number | null>(null)

    function toggleRow(id: number) {
        setExpandedId(expandedId === id ? null : id)
    }

    if (orders.length === 0) {
        return (
            <div className="flex flex-col items-center justify-center py-16 text-center">
                <Package className="h-12 w-12 text-slate-600 mb-4" />
                <h3 className="text-lg font-semibold text-white">No hay pedidos</h3>
                <p className="text-sm text-slate-300 mt-1">
                    Los pedidos aparecerán aquí cuando se realicen
                </p>
            </div>
        )
    }

    return (
        <>
            <div className="hidden lg:block overflow-x-auto">
                <table className="w-full min-w-[300px]">
                    <thead>
                        <tr className="border-b border-purple-400/20 text-left">
                            <th className="pb-3 w-8"></th>
                            <th className="pb-3 text-xs font-medium text-slate-300 uppercase tracking-wider">ID</th>
                            <th className="pb-3 text-xs font-medium text-slate-300 uppercase tracking-wider">Cliente</th>
                            <th className="pb-3 text-xs font-medium text-slate-300 uppercase tracking-wider">Total</th>
                            <th className="pb-3 text-xs font-medium text-slate-300 uppercase tracking-wider">Items</th>
                            <th className="pb-3 text-xs font-medium text-slate-300 uppercase tracking-wider">Estado</th>
                            <th className="pb-3 text-xs font-medium text-slate-300 uppercase tracking-wider">Fecha</th>
                            <th className="pb-3 text-xs font-medium text-slate-300 uppercase tracking-wider"></th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-purple-400/10">
                        {orders.map((order) => {
                            const isExpanded = expandedId === order.id
                            return (
                                <OrderRow
                                    key={order.id}
                                    order={order}
                                    isExpanded={isExpanded}
                                    onToggle={() => toggleRow(order.id)}
                                    statusLabels={statusLabels}
                                    statusColors={statusColors}
                                />
                            )
                        })}
                    </tbody>
                </table>
            </div>

            <div className="lg:hidden space-y-4">
                {orders.map((order) => (
                    <Link
                        key={order.id}
                        href={`/dashboard/orders/${order.id}`}
                        className="block rounded-xl border border-purple-400/50 bg-neutral-900 shadow-lg shadow-black/20 overflow-hidden transition-all active:scale-[0.98]"
                    >
                        {/* Header row: ID + Status badge */}
                        <div className="flex items-center justify-between px-4 py-3 bg-neutral-900/40 border-b border-purple-400/10">
                            <div className="flex items-center gap-2">
                                <div className="flex h-7 w-7 items-center justify-center rounded-md bg-purple-600/20">
                                    <Package className="h-3.5 w-3.5 text-purple-400" />
                                </div>
                                <span className="text-sm font-mono font-bold text-white">#{order.id}</span>
                            </div>
                            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusColors[order.status]}`}>
                                {statusLabels[order.status]}
                            </span>
                        </div>

                        {/* Body: Client info */}
                        <div className="px-4 py-3">
                            <p className="text-sm font-medium text-white truncate">{order.fullName}</p>
                            <p className="text-xs text-slate-400 truncate">{order.email}</p>
                        </div>

                        {/* Footer: Total, items, date in a row */}
                        <div className="flex items-center justify-between px-4 py-3 bg-neutral-900/30 border-t border-purple-400/10">
                            <div>
                                <p className="text-[10px] uppercase tracking-wide text-slate-500">Total</p>
                                <p className="text-base font-bold text-white">${order.total.toLocaleString("es-AR")}</p>
                            </div>
                            <div className="text-right space-y-0.5">
                                <p className="text-xs text-slate-400">{order.itemCount} {order.itemCount === 1 ? 'item' : 'items'}</p>
                                <p className="text-xs text-slate-400">{order.createdAt.toLocaleDateString("es-AR")}</p>
                            </div>
                        </div>
                    </Link>
                ))}
            </div>
        </>
    )
}

function OrderRow({
    order,
    isExpanded,
    onToggle,
    statusLabels,
    statusColors,
}: {
    order: Order
    isExpanded: boolean
    onToggle: () => void
    statusLabels: Record<string, string>
    statusColors: Record<string, string>
}) {
    return (
        <>
            <tr
                className={`cursor-pointer transition-colors ${
                    isExpanded ? "bg-neutral-800/40" : "hover:bg-neutral-800/40"
                }`}
                onClick={onToggle}
            >
                <td className="py-3 pr-2">
                    <button
                        className="text-slate-300 hover:text-white transition-colors"
                        aria-label={isExpanded ? "Contraer fila" : "Expandir fila"}
                    >
                        {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                        ) : (
                            <ChevronRight className="h-4 w-4" />
                        )}
                    </button>
                </td>
                <td className="py-3 text-sm font-mono text-white">#{order.id}</td>
                <td className="py-3">
                    <div>
                        <p className="text-sm font-medium text-white">{order.fullName}</p>
                        <p className="text-xs text-slate-300">{order.email}</p>
                    </div>
                </td>
                <td className="py-3 text-sm font-semibold text-white">
                    ${order.total.toLocaleString("es-AR")}
                </td>
                <td className="py-3 text-sm text-slate-300">{order.itemCount}</td>
                <td className="py-3">
                    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${statusColors[order.status]}`}>
                        {statusLabels[order.status]}
                    </span>
                </td>
                <td className="py-3 text-sm text-slate-300">
                    {order.createdAt.toLocaleDateString("es-AR")}
                </td>
                <td className="py-3">
                    <Link
                        href={`/dashboard/orders/${order.id}`}
                        className="text-sm font-medium text-purple-400 hover:text-purple-300 transition-colors"
                        onClick={(e) => e.stopPropagation()}
                    >
                        Ver
                    </Link>
                </td>
            </tr>
            {isExpanded && (
                <tr className="bg-neutral-800/30">
                    <td colSpan={8} className="px-6 py-4">
                        <div className="grid gap-4 sm:grid-cols-3 text-sm">
                            <div className="flex items-start gap-2">
                                <Package className="h-4 w-4 text-slate-300 mt-0.5 shrink-0" />
                                <div>
                                    <p className="text-xs text-slate-300 uppercase tracking-wider">Items</p>
                                    <p className="text-white">{order.itemCount} productos</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-2">
                                <MapPin className="h-4 w-4 text-slate-300 mt-0.5 shrink-0" />
                                <div>
                                    <p className="text-xs text-slate-300 uppercase tracking-wider">Email</p>
                                    <p className="text-white">{order.email}</p>
                                </div>
                            </div>
                            <div className="flex items-start gap-2">
                                <CreditCard className="h-4 w-4 text-slate-300 mt-0.5 shrink-0" />
                                <div>
                                    <p className="text-xs text-slate-300 uppercase tracking-wider">Total</p>
                                    <p className="text-white font-semibold">
                                        ${order.total.toLocaleString("es-AR")}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </td>
                </tr>
            )}
        </>
    )
}
