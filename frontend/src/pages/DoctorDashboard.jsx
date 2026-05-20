import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useWeb3 } from '../contexts/Web3Context';
import { useWeb3Auth } from '../contexts/Web3AuthContext';
import { Activity, Heart, Thermometer, Wind, AlertTriangle, Users, Bell, CheckCircle, DoorOpen } from 'lucide-react';
import { io } from 'socket.io-client';
import api from '../utils/api';
import { toast } from 'react-toastify';

const DoctorDashboard = () => {
    const { userInfo, isReady } = useWeb3();
    const { user } = useWeb3Auth();
    const [patients, setPatients] = useState([]);
    const [activePatientProfileId, setActivePatientProfileId] = useState(null);
    const [activePatientId, setActivePatientId] = useState(null);
    const [activeSessionId, setActiveSessionId] = useState(null);
    const [currentRoomId, setCurrentRoomId] = useState(null);
    const [monitoringActive, setMonitoringActive] = useState(false);
    const [alerts, setAlerts] = useState([]);
    const [liveData, setLiveData] = useState({});
    const [socketEvents, setSocketEvents] = useState([]);
    const [roomDevices, setRoomDevices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [sessionLoading, setSessionLoading] = useState(false);
    const [simulatingDevices, setSimulatingDevices] = useState(new Set());
    const [packetCount, setPacketCount] = useState(0);
    const [lastPacket, setLastPacket] = useState(null);

    const alertSocketRef = useRef(null);
    const iotSocketRef = useRef(null);
    const retryTimerRef = useRef(null);
    const retryCountRef = useRef(0);
    // MUST point to NestJS backend — never window.location.origin (that is the Vite dev server)
    const socketBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';

    // ─── Phase 3: Canonical Device Type Normalization ─────────────────────────
    // Normalizes ANY variant (legacy DB or new canonical) to the canonical form.
    // This ensures getDeviceRecord never returns null due to a casing/naming mismatch.
    const normalizeDeviceType = (type) => {
        if (!type) return type;
        const map = {
            // Heart rate variants
            'HEART_RATE_MONITOR': 'heart_rate',
            'HEART_RATE':         'heart_rate',
            'HR':                 'heart_rate',
            // SpO2 variants
            'PULSE_OXIMETER':     'spo2',
            'SPO2':               'spo2',
            'O2_LEVEL':           'spo2',
            // Temperature variants
            'THERMOMETER':        'temperature',
            'TEMPERATURE':        'temperature',
            'TEMP':               'temperature',
            // Blood pressure variants
            'BLOOD_PRESSURE_MONITOR': 'blood_pressure',
            'BLOOD_PRESSURE':     'blood_pressure',
            'BP':                 'blood_pressure',
            // Respiratory rate variants
            'RESPIRATORY_RATE_MONITOR': 'respiratory_rate',
            'RESPIRATORY_RATE':   'respiratory_rate',
        };
        const upper = String(type).toUpperCase().trim();
        const normalized = map[upper] ?? type.toLowerCase().trim();
        if (normalized !== type) {
            console.log('[DEVICE NORMALIZATION]', { rawType: type, normalized });
        }
        return normalized;
    };
    // ──────────────────────────────────────────────────────────────────────────

    const reconcileRoomDevices = (devices, reason, roomId) => {
        const nextDevices = Array.isArray(devices) ? devices : [];
        // Normalize deviceType on every incoming device so the registry is always canonical
        const normalizedDevices = nextDevices.map(d => ({
            ...d,
            deviceType: normalizeDeviceType(d.deviceType),
        }));
        console.log('[UI RECONCILIATION]', {
            cardsUpdated: normalizedDevices.length,
            reason,
            roomId,
            types: normalizedDevices.map(d => d.deviceType),
        });
        setRoomDevices(normalizedDevices);
    };

    const getDeviceRecord = (deviceType) => {
        const canonical = normalizeDeviceType(deviceType);
        const match = roomDevices.find((device) => normalizeDeviceType(device.deviceType) === canonical);
        console.log('[CARD RESOLUTION]', { card: deviceType, canonical, deviceFound: !!match, matchedDeviceId: match?.deviceId ?? null });
        return match;
    };

    const getDeviceStatus = (deviceType) => {
        const device = getDeviceRecord(deviceType);
        if (!device) return 'NO DEVICE';
        if (!device.isActive) return 'OFFLINE';
        if (!iotSocketRef.current?.connected) return 'DISCONNECTED';
        return 'ACTIVE';
    };

    // ── Patient List Hydration with smart retry ────────────────────────────
    // Replaces raw setInterval — backs off on failure, stops once data arrives
    // to avoid a polling storm against a temporarily unreachable backend.
    const fetchPatients = useCallback(async () => {
        try {
            const ptsRes = await api.get('/doctors/my-patients');
            let pts = (ptsRes.data || []).map(p => ({
                ...p,
                isActive: p.sessionStatus === 'ACTIVE',
            }));

            try {
                if (userInfo?.id) {
                    const alertRes = await api.get(`/alerts/my-alerts?doctorId=${userInfo.id}`);
                    if (Array.isArray(alertRes.data)) setAlerts(alertRes.data);
                }
            } catch (_e) { /* alerts are non-critical */ }

            setPatients(pts);
            setLoading(false);
            // Success — reset retry counter so next background poll starts fresh
            retryCountRef.current = 0;
        } catch (err) {
            const isCancel = err.__CANCEL__ || err.name === 'Cancel' || err.name === 'CanceledError';
            if (!isCancel) {
                // Only log once per backoff cycle, not every tick
                if (retryCountRef.current <= 1) {
                    console.warn('[DoctorDashboard] Patient fetch failed — will retry with backoff:', err.message);
                }
                setLoading(false);
            }
        }
    }, [userInfo?.id]);

    useEffect(() => {
        // Don't touch sockets or APIs until Web3 + auth are fully ready
        if (!isReady || !userInfo?.id) return;

        // Run immediately on mount / when user changes
        fetchPatients();

        // Background refresh: poll every 30s on success, back off on failure
        const scheduleNext = () => {
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
            const backoffMs = retryCountRef.current === 0
                ? 30_000                                         // normal interval
                : Math.min(1000 * 2 ** retryCountRef.current, 30_000); // backoff cap 30s
            retryTimerRef.current = setTimeout(async () => {
                retryCountRef.current += 1;
                await fetchPatients();
                scheduleNext(); // reschedule after each attempt
            }, backoffMs);
        };
        scheduleNext();

        return () => {
            if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
        };
    }, [isReady, userInfo?.id, fetchPatients]);

    // ── WebSocket: Global Alerts Stream ────────────────────────────────────
    // Guard on isReady so we never open a socket before auth + backend are up.
    useEffect(() => {
        if (!isReady || !userInfo?.id) return;

        // Phase 1 — SOCKET INIT
        console.log('[SOCKET INIT]', { socketBaseUrl, namespace: '/doctors' });
        const socket = io(`${socketBaseUrl}/doctors`, {
            query: { doctorId: userInfo.id },
            transports: ['websocket', 'polling'],
        });
        alertSocketRef.current = socket;

        socket.on('connect', () => {
            console.log('[DoctorDashboard] Alert socket connected:', socket.id);
        });

        socket.on('connect_error', (err) => {
            console.warn('[DoctorDashboard] Alert socket connect_error:', err?.message || err);
        });

        socket.on('disconnect', (reason) => {
            console.log('[DoctorDashboard] Alert socket disconnected:', reason);
        });

        socket.on("alert:incoming", (alert) => {
            setAlerts((prev) => [alert, ...prev].slice(0, 50));

            // Normalize identity lookup: Match against patientProfileId (referenced as userId)
            setPatients(prev => prev.map(p => {
                const pProfileId = p.userId || p.id;
                if (pProfileId === alert.patientProfileId || pProfileId === alert.patientId) {
                    return { ...p, isActive: true, sessionId: alert.sessionId, roomId: alert.roomId, roomCode: alert.roomCode || alert.roomId };
                }
                return p;
            }));

            if (alert.severity === 'CRITICAL' || alert.severity === 'CODE') {
                toast.error(`CRITICAL: Room ${alert.roomId || alert.roomCode} - ${alert.message || alert.deviceType}`, { autoClose: false });
                try {
                    const ctx = new (window.AudioContext || window.webkitAudioContext)();
                    const osc = ctx.createOscillator();
                    const gainNode = ctx.createGain();
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(880, ctx.currentTime);
                    gainNode.gain.setValueAtTime(0.1, ctx.currentTime);
                    osc.connect(gainNode);
                    gainNode.connect(ctx.destination);
                    osc.start();
                    osc.stop(ctx.currentTime + 0.5);
                } catch (e) {
                    console.log('Audio play blocked or unavailable');
                }
            } else {
                toast.warning(`Warning: Room ${alert.roomId || alert.roomCode} - ${alert.message || alert.deviceType}`, { autoClose: 5000 });
            }
        });

        return () => {
            console.log('[DoctorDashboard] Alert socket cleanup');
            socket.disconnect();
        };
    }, [isReady, userInfo?.id, socketBaseUrl]);

    // ── WebSocket: Live ICU Telemetry Stream ──────────────────────────────
    //
    // CRITICAL: `patients` is intentionally NOT in the dependency array.
    // Adding it causes a reconnect storm: every incoming alert updates `patients`
    // state, which would teardown + rebuild the telemetry socket on every heartbeat.
    // Instead we capture `currentRoomId` (stable after START SESSION) in the closure.
    //
    // ROOM ID FLOW:
    //   1. handleStartSession sets currentRoomId = response.session.roomId (DB UUID)
    //   2. This effect reads currentRoomId from state (stable, set once)
    //   3. Emits joinRoom({ roomId }) — server joins socket to room:<roomId>
    //   4. Backend broadcastReading emits to room:<roomId>
    //   5. Frontend listens on room:<roomId> ── NAMES MUST MATCH
    useEffect(() => {
        if (!activeSessionId || !isReady) return;

        setLiveData({});
        setMonitoringActive(false);

        // Capture roomId at effect-run time — prevents stale closure from patients array
        const roomIdForSession = currentRoomId;

        if (!roomIdForSession) {
            console.warn('[TELEMETRY] Cannot join: currentRoomId not set for session', activeSessionId,
                '→ Waiting for START SESSION to provide roomId from backend response.');
            return;
        }

        // Phase 1 — SOCKET INIT
        console.log('[SOCKET INIT]', { socketBaseUrl, namespace: '/' });
        const telemetryEvent = `room:${roomIdForSession}`;
        console.log('[TELEMETRY] ── Opening ICU telemetry socket ──', {
            sessionId: activeSessionId,
            joiningRoomId: roomIdForSession,
            listenEvent: telemetryEvent,
            socketRoom: telemetryEvent,
            socketUrl: socketBaseUrl,
        });

        const socket = io(socketBaseUrl, {
            transports: ['websocket', 'polling'],
            query: { doctorId: userInfo?.id, roomId: roomIdForSession },
        });
        iotSocketRef.current = socket;

        const handleSocketAny = (event, ...args) => {
            console.log('[SOCKET ANY]', event, args);
            setSocketEvents(prev => [{ event, args, ts: Date.now() }, ...prev].slice(0, 200));
        };

        const handleDevicesUpdated = (packet) => {
            const rawDevices = packet?.devices || [];
            console.log('[DEVICE UPDATE RECEIVED]', {
                roomId: packet?.roomId,
                reason: packet?.reason,
                count: rawDevices.length,
                rawTypes: rawDevices.map(d => d.deviceType),
            });
            reconcileRoomDevices(rawDevices, packet?.reason || 'unknown', packet?.roomId || roomIdForSession);
        };

        const handleTelemetry = (data) => {
            console.log('[SOCKET RECEIVE]', `roomId=${data?.roomId}`, `sessionId=${data?.sessionId}`, `deviceId=${data?.deviceId}`, `deviceType=${data?.deviceType}`);
            setMonitoringActive(true);
            setLiveData(prev => {
                const prevValue = prev[data.deviceType]?.value;
                const next = {
                    ...prev,
                    [data.deviceType]: { value: data.value, unit: data.unit, timestamp: Date.now(), deviceId: data.deviceId, roomId: data.roomId, sessionId: data.sessionId },
                };
                console.log('[LIVE DATA UPDATE]', { deviceType: data.deviceType, deviceId: data.deviceId, prev: prevValue ?? 'none', next: data.value });
                return next;
            });
            setPacketCount(c => c + 1);
            setLastPacket(data);
        };

        socket.onAny(handleSocketAny);
        socket.on('devices:updated', handleDevicesUpdated);
        socket.on(telemetryEvent, handleTelemetry);

        socket.on('connect', () => {
            console.log('[TELEMETRY] Socket connected:', socket.id, '→ emitting joinRoom for roomId:', roomIdForSession);
            // Phase 2 — ROOM JOIN REQUEST trace
            console.log('[ROOM JOIN REQUEST]', { joiningRoomId: roomIdForSession, socketId: socket.id });
            socket.emit('joinRoom', { roomId: roomIdForSession }, (response) => {
                console.log('[TELEMETRY] joinRoom ack received:', JSON.stringify(response));
                if (response && response.event === 'error') {
                    console.error('[TELEMETRY] ❌ joinRoom REJECTED by backend:', response.message,
                        '→ Session may not be in registry yet. roomId:', roomIdForSession);
                    toast.error('Session room not ready — try again in a moment.');
                    setMonitoringActive(false);
                    setActiveSessionId(null);
                    setCurrentRoomId(null);
                    setActivePatientProfileId(null);
                    setActivePatientId(null);
                    socket.disconnect();
                } else {
                    console.log('[TELEMETRY] ✅ Joined room successfully. Listening on event:', telemetryEvent);
                    if (Array.isArray(response?.devices)) {
                        reconcileRoomDevices(response.devices, 'joinRoom-ack', roomIdForSession);
                    }
                    setMonitoringActive(true);
                }
            });
        });

        socket.on('connect_error', (err) => {
            setMonitoringActive(false);
            console.error('[TELEMETRY] Socket connect_error:', err?.message || err);
        });

        socket.on('disconnect', (reason) => {
            console.warn('[TELEMETRY] Socket disconnected:', reason);
            if (reason !== 'io client disconnect') {
                setMonitoringActive(false);
            }
        });

        return () => {
            console.log('[TELEMETRY] Cleanup — disconnecting socket for roomId:', roomIdForSession);
            socket.offAny(handleSocketAny);
            socket.off('devices:updated', handleDevicesUpdated);
            socket.off(telemetryEvent, handleTelemetry);
            socket.emit('leaveRoom', { roomId: roomIdForSession });
            socket.disconnect();
            setMonitoringActive(false);
        };
        // NOTE: `patients` deliberately omitted — see comment at top of this effect.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeSessionId, currentRoomId, isReady, socketBaseUrl, userInfo?.id]);

    const activePatient = patients.find(p => (p.userId || p.id) === (activePatientProfileId || activePatientId)) || null;

    const handleStartSession = async () => {
        if (!activePatient) {
            toast.error('No patient selected.');
            return;
        }

        // Resolve the patient's canonical profile id
        const patientProfileId = activePatient.id || activePatientProfileId || activePatientId;

        // Build request payload:
        //   - Send sessionId when we already know it (activates existing session).
        //   - Send patientProfileId always — backend uses it to auto-create if needed.
        //   Both fields are optional individually; backend requires at least one.
        const requestPayload = {
            ...(activePatient.sessionId ? { sessionId: activePatient.sessionId } : {}),
            patientProfileId,
        };

        console.log('[START_SESSION] Sending:', requestPayload);

        try {
            setSessionLoading(true);
            const response = await api.post('/doctors/sessions/start', requestPayload);
            console.log('[START_SESSION] Response:', response.data?.status, response.data?.session?.sessionId);

            if (response.data?.status === 'STARTED' || response.data?.status === 'OK') {
                const { roomId, sessionId, room } = response.data.session || {};
                const nextSessionId = sessionId || activePatient.sessionId;
                // roomId resolution: prefer direct field, then room.id (included relation), then existing
                const nextRoomId = roomId || room?.id || activePatient.roomId;

                // DIAGNOSTIC: Trace the full roomId chain from backend to socket join
                console.log('[START_SESSION] \u2705 Session activated:', {
                    status: response.data.status,
                    nextSessionId,
                    nextRoomId,                          // This UUID will be used in joinRoom + event name
                    listenEvent: nextRoomId ? `room:${nextRoomId}` : 'MISSING \u2014 telemetry will not flow!',
                    rawRoomIdFromSession: roomId,        // direct field
                    rawRoomIdFromRelation: room?.id,     // included relation
                    fallbackFromPatient: activePatient.roomId,
                    warning: !nextRoomId ? '\u274c roomId is null \u2014 check that the room has active devices' : null,
                });

                toast.success('Session started successfully');

                setPatients(prev => prev.map(p =>
                    (p.id === activePatient.id || p.sessionId === activePatient.sessionId)
                        ? { ...p, isActive: true, sessionId: nextSessionId, roomId: nextRoomId || p.roomId }
                        : p
                ));

                // ORDERING IS CRITICAL:
                // Set currentRoomId BEFORE activeSessionId so that when the telemetry
                // useEffect fires (triggered by activeSessionId change), currentRoomId
                // is already in state and the socket can join the correct room immediately.
                setCurrentRoomId(nextRoomId || null);
                setActiveSessionId(nextSessionId);
                setMonitoringActive(!!nextRoomId);

                console.log('[START_SESSION] State updated \u2014 telemetry socket will now open for roomId:', nextRoomId);

            } else {
                console.warn('[START_SESSION] Unexpected response status:', response.data?.status);
            }
        } catch (err) {
            const isCancel = err.__CANCEL__ || err.name === 'Cancel' || err.name === 'CanceledError';
            if (!isCancel) {
                const structuredError = err.response?.data?.message && typeof err.response.data.message === 'object'
                    ? err.response.data.message
                    : err.response?.data;
                console.error('[START_SESSION] Error:', structuredError || err.response?.data || err.message);
                if (structuredError?.code === 'ROOM_HAS_NO_DEVICES') {
                    console.error('[START_SESSION] ROOM_HAS_NO_DEVICES', structuredError);
                }
                toast.error(structuredError?.message || err.response?.data?.message || err.message || 'Failed to start session');
            }
        } finally {
            setSessionLoading(false);
        }
    };

    const handleStopSession = async () => {
        if (!activePatient?.sessionId) {
            toast.error("No session ID found for this patient");
            return;
        }

        try {
            setSessionLoading(true);
            await resetAllSimulations();
            const response = await api.post('/doctors/sessions/stop', {
                sessionId: activePatient.sessionId
            });

            if (response.data?.status === 'STOPPED' || response.data?.status === 'OK') {
                toast.success('Session stopped successfully');
                setActiveSessionId(null);
                setCurrentRoomId(null);
                setMonitoringActive(false);
                // Refresh patient data to ensure UI is in sync
                const ptsRes = await api.get('/doctors/my-patients');
                let pts = ptsRes.data || [];
                try {
                    const sessRes = await api.get('/doctors/active-sessions');
                    const activeSessions = sessRes.data || [];
                    pts = pts.map(p => {
                        const pProfileId = p.userId || p.id;
                        const session = activeSessions.find(s => 
                            (s.patientProfileId === pProfileId) || 
                            (s.patientId === pProfileId)
                        );
                        return {
                            ...p,
                            isActive: !!session,
                            sessionId: session?.sessionId,
                            roomId: session?.room?.id,
                            roomCode: session?.room?.roomCode
                        };
                    });
                } catch (e) {
                    console.error("Active sessions fetch unavailable.", e.message);
                }
                setPatients(pts);
            }
        } catch (err) {
            console.error("Error stopping session:", err);
            toast.error(err.response?.data?.message || 'Failed to stop session');
        } finally {
            setSessionLoading(false);
        }
    };

    const resetAllSimulations = async () => {
        if (simulatingDevices.size === 0) return;
        for (const deviceType of simulatingDevices) {
            try {
                await api.post('/doctors/sessions/simulate-anomaly', { sessionId: activeSessionId, deviceType, mode: 'normal' });
            } catch (e) {
                console.error(`Failed to reset simulation for ${deviceType}`, e);
            }
        }
        setSimulatingDevices(new Set());
    };

    const handleSimulateAnomaly = async (deviceType) => {
        if (!activeSessionId || !monitoringActive) {
            toast.error('Cannot simulate without an active session stream');
            return;
        }

        const isActive = simulatingDevices.has(deviceType);
        const mode = isActive ? 'normal' : 'critical';

        try {
            await api.post('/doctors/sessions/simulate-anomaly', { sessionId: activeSessionId, deviceType, mode });
            setSimulatingDevices(prev => {
                const next = new Set(prev);
                isActive ? next.delete(deviceType) : next.add(deviceType);
                return next;
            });
            toast.info(`Simulation override: ${deviceType} \u2192 ${mode}`);
        } catch (err) {
            console.error(`Error overriding simulation for ${deviceType}:`, err);
            toast.error(err.response?.data?.message || err.message || `Failed to trigger anomaly for ${deviceType}`);
        }
    };

    // Cleanup simulations if we unmount or lose session
    useEffect(() => {
        return () => {
            if (activeSessionId) {
                resetAllSimulations();
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeSessionId, simulatingDevices]);

    // Phase 7 — Warn when metric cards cannot resolve a value despite liveData being populated
    useEffect(() => {
        const keys = Object.keys(liveData);
        if (keys.length === 0) return;
        const checks = [
            { label: 'Heart Rate',    tried: ['HEART_RATE', 'HR', 'heart_rate'] },
            { label: 'Oxygen Level',  tried: ['O2_LEVEL', 'SPO2', 'spo2'] },
            { label: 'Temperature',   tried: ['TEMPERATURE', 'TEMP', 'temperature'] },
            { label: 'Blood Pressure',tried: ['BLOOD_PRESSURE', 'bp', 'blood_pressure'] },
        ];
        for (const { label, tried } of checks) {
            if (!tried.some(k => liveData[k] !== undefined)) {
                console.warn(
                    `[METRIC CARD] "${label}" resolved undefined. ` +
                    `Keys tried: [${tried.join(', ')}]. ` +
                    `liveData keys: [${keys.join(', ')}]`
                );
            }
        }
    }, [liveData]);

    const getMetricCard = (type, Icon, colorClass, data, deviceType) => {
        const isSimulating = simulatingDevices.has(deviceType);
        const deviceRecord = getDeviceRecord(deviceType);
        const deviceStatus = getDeviceStatus(deviceType);
        const statusClass = deviceStatus === 'ACTIVE'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : deviceStatus === 'OFFLINE'
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : deviceStatus === 'DISCONNECTED'
                    ? 'bg-slate-100 text-slate-500 border-slate-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200';
        return (
            <button
                onClick={() => handleSimulateAnomaly(deviceType)}
                className={`card-premium p-6 border-l-4 ${colorClass} bg-white shadow-sm flex items-center justify-between text-left transition-all duration-300 hover:scale-105 active:scale-95 cursor-pointer ${isSimulating ? 'ring-4 ring-red-500/50 shadow-red-500/20' : ''}`}
            >
                <div>
                    <p className="text-sm font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 flex-wrap">
                        {type}
                        <span className={`px-2 py-1 rounded-full border text-[10px] ${statusClass}`}>
                            {deviceStatus}
                        </span>
                        {isSimulating && (
                            <span className="flex h-2 w-2 relative">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                            </span>
                        )}
                    </p>
                    <div className="flex items-baseline gap-2 mt-2">
                        <span className="text-4xl font-black text-slate-800">
                            {data?.value !== undefined ? data.value : '--'}
                        </span>
                        <span className="text-sm font-bold text-slate-400">{data?.unit || ''}</span>
                    </div>
                    <p className="mt-2 text-[10px] font-bold uppercase tracking-widest text-slate-400 truncate">
                        {deviceRecord?.deviceId || 'NO DEVICE REGISTERED'}
                    </p>
                </div>
                <div className={`w-16 h-16 rounded-2xl flex items-center justify-center opacity-80 ${isSimulating ? 'bg-red-50' : colorClass.replace('border-', 'bg-').replace('500', '50')}`}>
                    <Icon size={32} className={isSimulating ? 'text-red-500 animate-pulse' : colorClass.replace('border-', 'text-')} />
                </div>
            </button>
        );
    };

    // Guard: DoctorDashboard never mounts sockets or renders against an
    // uninitialized Web3 context. MainLayout already shows the loading screen,
    // but this is a second belt-and-suspenders check inside the component.
    if (!isReady) {
        return (
            <div className="flex items-center justify-center h-full">
                <Activity size={32} className="animate-spin text-indigo-500" />
            </div>
        );
    }

    return (
        <div className="flex h-[calc(100vh-4rem)] bg-slate-50 overflow-hidden animate-fade-in">
            {/* Left Panel: Patient List */}
            <div className="w-80 bg-white border-r border-slate-200 flex flex-col shadow-sm z-10 shrink-0">
                <div className="p-6 border-b border-slate-100 bg-slate-50/50">
                    <h2 className="text-lg font-black text-slate-800 flex items-center gap-2">
                        <Users className="text-indigo-600" size={20} />
                        My Patients
                    </h2>
                    <p className="text-xs font-bold text-slate-400 mt-1 uppercase tracking-widest">
                        {patients.filter(p => p.isActive).length} Active Sessions
                    </p>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
                    {loading ? (
                        <div className="flex justify-center p-8"><Activity className="animate-spin text-indigo-400" /></div>
                    ) : patients.length === 0 ? (
                        <p className="text-center text-slate-400 text-sm mt-8">No assigned patients found.</p>
                    ) : (
                        patients.map(p => {
                            const isSelected = (activePatientProfileId || activePatientId) === (p.userId || p.id);
                            return (
                                <button
                                    key={p.id}
                                    onClick={() => {
                                        setActivePatientProfileId(p.userId || p.id);
                                        setActivePatientId(p.id);
                                        setActiveSessionId(p.sessionId || null);
                                        setCurrentRoomId(p.roomId || null);
                                        setMonitoringActive(Boolean(p.sessionId && p.roomId));
                                    }}
                                    className={`w-full text-left p-4 rounded-2xl border transition-all duration-200 ${isSelected
                                        ? 'bg-indigo-50 border-indigo-200 shadow-sm'
                                        : 'bg-white border-slate-100 hover:border-indigo-100 hover:bg-slate-50/50'
                                        }`}
                                >
                                    <div className="flex justify-between items-start mb-2">
                                        <span className="font-bold text-slate-800 truncate pr-2">{p.name}</span>
                                        {p.isActive && (
                                            <span className="flex h-2 w-2 relative mt-1 overflow-visible">
                                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500">
                                        <span>Rm: {p.roomCode || p.roomId || '??'}</span>
                                        <span className={p.isActive ? 'text-emerald-600' : 'text-slate-400'}>
                                            {p.isActive ? 'LIVE' : 'IDLE'}
                                        </span>
                                    </div>
                                </button>
                            );
                        })
                    )}
                </div>
            </div>

            {/* Right Panel: Monitor & Alerts */}
            <div className="flex-1 flex flex-col relative w-full h-full min-w-0">

                {/* Section 2: Live Monitor */}
                <div className="flex-1 p-8 overflow-y-auto custom-scrollbar">
                    {activePatientProfileId || activePatientId ? (
                        <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in duration-300">
                            {/* Selected Patient Header */}
                            <div className="flex justify-between items-center bg-white p-6 rounded-3xl border border-slate-100 shadow-sm">
                                <div className="flex items-center gap-4">
                                    <div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-[1.25rem] flex items-center justify-center font-black text-2xl">
                                        {activePatient?.name?.charAt(0)}
                                    </div>
                                    <div>
                                        <h2 className="text-2xl font-black text-slate-800">{activePatient?.name}</h2>
                                        <div className="flex gap-3 text-sm font-bold text-slate-400 mt-1">
                                            <span>Session: {activeSessionId ? activeSessionId.substring(0, 8) : 'Offline'}</span>
                                            <span>•</span>
                                            <span>Room: {activePatient?.roomCode || currentRoomId || activePatient?.roomId || 'Unassigned'}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-4">
                                    <div className={`px-4 py-2 rounded-xl text-[10px] font-black flex items-center gap-2 tracking-widest ${user?.relayer?.isDedicated ? 'bg-indigo-50 text-indigo-600 border border-indigo-100' : 'bg-slate-50 text-slate-400 border border-slate-200'}`}>
                                        <Wind size={14} className={user?.relayer?.isDedicated ? 'animate-pulse' : ''} />
                                        {user?.relayer?.isDedicated ? `HOSPITAL RELAYER ACTIVE: ${user.relayer.relayerAddress.substring(0, 6)}...` : 'PUBLIC RELAYER ACTIVE'}
                                    </div>
                                    <div className={`px-4 py-2 rounded-xl text-sm font-black flex items-center gap-2 tracking-widest ${(activeSessionId && monitoringActive)
                                        ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                                        }`}>
                                        <Activity size={18} className={(activeSessionId && monitoringActive) ? 'animate-pulse' : ''} />
                                        {(activeSessionId && monitoringActive) ? 'STREAMING ACTIVE' : 'NO ACTIVE SESSION'}
                                    </div>
                                        {/* Start/Stop Session Buttons */}
                                        {activeSessionId ? (
                                            <button
                                                onClick={handleStopSession}
                                                disabled={sessionLoading}
                                                className="px-6 py-2 rounded-xl text-sm font-black flex items-center gap-2 tracking-widest bg-red-50 text-red-600 border border-red-100 hover:bg-red-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                            >
                                                {sessionLoading ? (
                                                    <Activity size={18} className="animate-spin" />
                                                ) : (
                                                    <DoorOpen size={18} />
                                                )}
                                                {sessionLoading ? 'STOPPING...' : 'STOP SESSION'}
                                            </button>
                                        ) : (
                                            <button
                                                onClick={handleStartSession}
                                                disabled={sessionLoading}
                                                className="px-6 py-2 rounded-xl text-sm font-black flex items-center gap-2 tracking-widest bg-emerald-50 text-emerald-600 border border-emerald-100 hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                            >
                                                {sessionLoading ? (
                                                    <Activity size={18} className="animate-spin" />
                                                ) : (
                                                    <Activity size={18} />
                                                )}
                                                {sessionLoading ? 'STARTING...' : 'START SESSION'}
                                            </button>
                                        )}
                                </div>
                            </div>

                            {/* Telemetry Metrics */}
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                {getMetricCard('Heart Rate',    Heart,       'border-rose-500',  liveData['heart_rate']    || liveData['HEART_RATE'] || liveData['HR'],   'heart_rate')}
                                {getMetricCard('Oxygen Level',  Wind,        'border-blue-500',  liveData['spo2']          || liveData['O2_LEVEL']  || liveData['SPO2'], 'spo2')}
                                {getMetricCard('Temperature',   Thermometer, 'border-amber-500', liveData['temperature']   || liveData['TEMPERATURE'] || liveData['TEMP'], 'temperature')}
                            </div>

                            {/* Phase 6 — Persistent Debug Panel */}
                            <div className="bg-slate-900 text-green-400 p-4 rounded-xl mt-4 font-mono text-xs overflow-auto border border-slate-700">
                                <h4 className="text-white mb-3 font-bold uppercase tracking-widest border-b border-slate-700 pb-2">🛰 TELEMETRY DEBUG PANEL</h4>
                                <div className="grid grid-cols-2 gap-x-6 gap-y-1 mb-3 text-slate-200 text-[11px]">
                                    <div><span className="text-slate-500">Room ID:</span> {currentRoomId || 'null'}</div>
                                    <div><span className="text-slate-500">Session ID:</span> {activeSessionId ? activeSessionId.slice(0,8)+'…' : 'null'}</div>
                                    <div><span className="text-slate-500">Socket:</span> {iotSocketRef.current?.connected ? '🟢 connected' : '🔴 disconnected'}</div>
                                    <div><span className="text-slate-500">Socket ID:</span> {iotSocketRef.current?.id || 'none'}</div>
                                    <div><span className="text-slate-500">Packets rcvd:</span> {packetCount}</div>
                                    <div><span className="text-slate-500">Monitoring:</span> {monitoringActive ? '✅ active' : '⏸ inactive'}</div>
                                </div>
                                <div className="mb-2">
                                    <span className="text-slate-500">Last packet: </span>
                                    <span className="text-yellow-300">{lastPacket ? JSON.stringify(lastPacket) : 'none yet'}</span>
                                </div>
                                <div className="mb-2">
                                    <span className="text-slate-500">Room devices: </span>
                                    <span className="text-cyan-300">{JSON.stringify(roomDevices, null, 2)}</span>
                                </div>
                                <div className="mb-2">
                                    <span className="text-slate-500">Recent socket events (wire): </span>
                                    <pre style={{maxHeight: '120px', overflow: 'auto'}} className="text-slate-300 mt-1">{JSON.stringify(socketEvents.slice(0,20), null, 2)}</pre>
                                </div>
                                <div>
                                    <span className="text-slate-500">liveData state: </span>
                                    <pre className="text-green-300 mt-1">{JSON.stringify(liveData, null, 2)}</pre>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="h-full flex flex-col items-center justify-center text-slate-400">
                            <Activity size={64} className="mb-4 opacity-20" />
                            <p className="text-xl font-bold text-slate-600">Select a Patient to Monitor</p>
                            <p className="text-sm mt-2 font-medium">Session-driven viewport active. Monitoring one patient at a time.</p>
                        </div>
                    )}
                </div>

                {/* Section 3: Global Alerts Panel */}
                <div className="h-72 bg-white border-t border-slate-200 shadow-[0_-4px_20px_-10px_rgba(0,0,0,0.05)] flex flex-col shrink-0">
                    <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                        <h3 className="font-black text-slate-800 flex items-center gap-2 uppercase tracking-widest text-sm">
                            <Bell className="text-amber-500" size={18} />
                            Global Real-Time Alerts
                            {alerts.length > 0 && (
                                <span className="bg-red-500 text-white px-2 py-0.5 rounded-full text-[10px] ml-2 animate-pulse">
                                    {alerts.length}
                                </span>
                            )}
                        </h3>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 custom-scrollbar bg-slate-50/30">
                        {alerts.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-slate-400 text-sm font-medium">
                                <CheckCircle size={32} className="mb-3 opacity-30 text-emerald-500" />
                                All clear. Continuously monitoring global streams.
                            </div>
                        ) : (
                            <div className="space-y-6 max-w-5xl mx-auto">
                                {Object.entries(
                                    alerts.reduce((acc, alert) => {
                                        const key = alert.roomCode || alert.roomId || 'UNKNOWN';
                                        if (!acc[key]) acc[key] = [];
                                        acc[key].push(alert);
                                        return acc;
                                    }, {})
                                ).map(([room, roomAlerts]) => (
                                    <div key={room} className="space-y-3">
                                        <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest pl-2">Room {room}</h4>
                                        {roomAlerts.map((a, i) => (
                                            <div key={i} className={`flex items-center justify-between p-4 rounded-2xl border ${a.severity === 'CRITICAL' || a.severity === 'CODE'
                                                ? 'bg-red-50 border-red-100'
                                                : 'bg-amber-50 border-amber-100'
                                                }`}>
                                                <div className="flex items-center gap-4">
                                                    <div className={`p-2 rounded-xl ${a.severity === 'CRITICAL' || a.severity === 'CODE'
                                                        ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'
                                                        }`}>
                                                        <AlertTriangle size={20} />
                                                    </div>
                                                    <div>
                                                        <p className="font-bold text-slate-800 text-sm">
                                                            {a.deviceType}
                                                        </p>
                                                        <p className={`text-xs font-black uppercase tracking-widest ${a.severity === 'CRITICAL' || a.severity === 'CODE' ? 'text-red-500' : 'text-amber-500'
                                                            }`}>
                                                            Value: {a.value} {a.unit}
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border border-slate-200 px-2 py-1 rounded-md bg-white">
                                                        {new Date(a.timestamp || a.createdAt || Date.now()).toLocaleTimeString()}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default DoctorDashboard;
