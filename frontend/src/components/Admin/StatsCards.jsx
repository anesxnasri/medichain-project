import React from 'react';
import { Building2, Users, ShieldAlert, Zap, Clock, TrendingUp } from 'lucide-react';

const StatsCards = ({ stats }) => {
    if (!stats) return null;

    const cards = [
        {
            title: "Network Status",
            value: stats.totalHospitals,
            subtitle: `${stats.activeHospitals} Active / ${stats.pendingInvites} Pending`,
            icon: Building2,
            color: "text-indigo-600",
            bg: "bg-indigo-50",
            progress: (stats.activeHospitals / (stats.totalHospitals || 1)) * 100,
            type: 'progress'
        },
        {
            title: "User Base",
            value: stats.totalDoctors + stats.totalPatients,
            subtitle: `${stats.totalDoctors} Doctors / ${stats.totalPatients} Patients`,
            icon: Users,
            color: "text-emerald-600",
            bg: "bg-emerald-50",
            type: 'simple'
        },
        {
            title: "Security Health",
            value: stats.totalAnomalies,
            subtitle: `${stats.criticalAnomalies} Critical Threats`,
            icon: ShieldAlert,
            color: stats.criticalAnomalies > 5 ? "text-rose-600" : "text-amber-600",
            bg: stats.criticalAnomalies > 5 ? "bg-rose-50" : "bg-amber-50",
            type: 'simple'
        },
        {
            title: "System Latency",
            value: `${stats.averageLatency}s`,
            subtitle: "Avg. Edge-to-Chain sync",
            icon: Zap,
            color: "text-blue-600",
            bg: "bg-blue-50",
            type: 'simple'
        }
    ];

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
            {cards.map((card, index) => (
                <div key={index} className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm hover:shadow-xl hover:shadow-slate-200/50 transition-all duration-300 group">
                    <div className="flex justify-between items-start mb-4">
                        <div className={`p-4 ${card.bg} ${card.color} rounded-2xl group-hover:scale-110 transition-transform duration-300`}>
                            <card.icon size={24} />
                        </div>
                        <div className="flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-slate-400 bg-slate-50 px-3 py-1 rounded-full">
                            <TrendingUp size={12} />
                            Live
                        </div>
                    </div>

                    <div>
                        <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-1">{card.title}</p>
                        <h3 className="text-3xl font-black text-slate-900 mb-2">{card.value}</h3>
                        <p className="text-sm font-semibold text-slate-500">{card.subtitle}</p>
                    </div>

                    {card.type === 'progress' && (
                        <div className="mt-4 w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div
                                className="bg-indigo-600 h-full rounded-full transition-all duration-1000"
                                style={{ width: `${card.progress}%` }}
                            ></div>
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
};

export default StatsCards;
