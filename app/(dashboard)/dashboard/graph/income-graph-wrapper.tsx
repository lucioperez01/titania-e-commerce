'use client'

import dynamic from 'next/dynamic'

const IncomeGraph = dynamic(() => import('./incomegraph'), {
    ssr: false,
    loading: () => (
        <div className="flex items-center justify-center h-full">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-purple-400 border-t-transparent" />
        </div>
    ),
})

interface IncomeGraphWrapperProps {
    data: { name: string; income: number }[]
}

export default function IncomeGraphWrapper({ data }: IncomeGraphWrapperProps) {
    return <IncomeGraph data={data} />
}
