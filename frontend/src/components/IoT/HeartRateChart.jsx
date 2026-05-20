import React, { useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';
import { Activity, Heart } from 'lucide-react';

const SOCKET_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const HeartRateChart = ({ onDataUpdate }) => {
    const [data, setData] = useState([]);
    const socketRef = useRef(null);

    useEffect(() => {
        // Connect to NestJS backend — must use backend port, NOT Vite dev server
        console.log('[SOCKET INIT]', { socketBaseUrl: SOCKET_BASE_URL, namespace: '/' });
        socketRef.current = io(SOCKET_BASE_URL, {
            transports: ['websocket', 'polling'],
        });

        socketRef.current.on('connect', () => {
            console.log('Connected to IoT WebSocket');
        });

        socketRef.current.on('live-metric', (payload) => {
            console.log('Live Data Received:', payload);

            const newPoint = {
                time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                value: payload.value,
                is_anomaly: payload.is_anomaly
            };

            setData(prevData => {
                const updatedData = [...prevData, newPoint];
                // Keep last 20 readings
                return updatedData.slice(-20);
            });

            if (onDataUpdate) {
                onDataUpdate(payload);
            }
        });

        return () => {
            if (socketRef.current) {
                socketRef.current.disconnect();
            }
        };
    }, [onDataUpdate]);

    return (
        <div className="w-full bg-white p-6 rounded-2xl shadow-lg border border-slate-100">
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                    <div className="p-2 bg-blue-50 rounded-lg">
                        <Activity className="w-5 h-5 text-blue-600" />
                    </div>
                    <div>
                        <h3 className="font-bold text-slate-800">Live Heart Rate</h3>
                        <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">Real-time vitals monitoring</p>
                    </div>
                </div>
                <div className="flex items-center gap-2 px-3 py-1 bg-green-50 rounded-full border border-green-100">
                    <Heart className="w-3 h-3 text-red-500 animate-pulse fill-red-500" />
                    <span className="text-xs font-semibold text-green-700">Live Connection</span>
                </div>
            </div>

            <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data}>
                        <defs>
                            <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.1} />
                                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis
                            dataKey="time"
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#94a3b8', fontSize: 10 }}
                            minTickGap={30}
                        />
                        <YAxis
                            domain={[30, 200]}
                            axisLine={false}
                            tickLine={false}
                            tick={{ fill: '#94a3b8', fontSize: 10 }}
                        />
                        <Tooltip
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                        />
                        <Area
                            type="monotone"
                            dataKey="value"
                            stroke="#3b82f6"
                            strokeWidth={3}
                            fillOpacity={1}
                            fill="url(#colorValue)"
                            isAnimationActive={false}
                            dot={(props) => {
                                const { cx, cy, payload } = props;
                                if (payload.is_anomaly) {
                                    return <circle cx={cx} cy={cy} r={4} fill="#ef4444" stroke="none" />;
                                }
                                return null;
                            }}
                        />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
};

export default HeartRateChart;
