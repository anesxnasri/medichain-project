import React from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Activity } from 'lucide-react';

const AnomaliesChart = ({ data }) => {
    if (!data || data.length === 0) {
        return (
            <div className="bg-white rounded-[2.5rem] border border-slate-100 p-10 h-[400px] flex flex-col items-center justify-center text-slate-400 gap-4">
                <Activity size={48} opacity={0.2} />
                <p className="font-bold tracking-widest uppercase text-xs">No Regional Anomalies Logged</p>
            </div>
        );
    }

    const COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#3b82f6', '#8b5cf6'];

    return (
        <div className="bg-white rounded-[2.5rem] border border-slate-100 p-8 shadow-sm mb-10">
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h3 className="text-xl font-black text-slate-900">Hospital Anomaly Distribution</h3>
                    <p className="text-sm font-semibold text-slate-500">Top 5 facilities by critical patient events</p>
                </div>
                <div className="p-3 bg-rose-50 text-rose-600 rounded-2xl">
                    <Activity size={20} />
                </div>
            </div>

            <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                            dataKey="name"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#64748b', fontSize: 12, fontWeight: 700 }}
                            dy={10}
                        />
                        <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#64748b', fontSize: 12, fontWeight: 700 }}
                        />
                        <Tooltip
                            cursor={{ fill: '#f8fafc' }}
                            contentStyle={{
                                borderRadius: '16px',
                                border: 'none',
                                boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                                padding: '12px'
                            }}
                            itemStyle={{ fontWeight: 800, fontSize: '12px' }}
                            labelStyle={{ fontWeight: 800, marginBottom: '4px', color: '#1e293b' }}
                        />
                        <Bar
                            dataKey="count"
                            radius={[8, 8, 0, 0]}
                            barSize={60}
                        >
                            {data.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
};

export default AnomaliesChart;
