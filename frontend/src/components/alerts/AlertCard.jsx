import React, { useState } from 'react';

const AlertCard = ({ alert, onAcknowledge }) => {
  const [loading, setLoading] = useState(false);

  const handleAcknowledge = async () => {
    setLoading(true);
    try {
      await onAcknowledge(alert.id || alert.alertId);
    } finally {
      setLoading(false);
    }
  };

  const timeElapsed = (timestamp) => {
    if (!timestamp) return 'Unknown';
    const seconds = Math.floor((new Date() - new Date(timestamp)) / 1000);
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)} minutes ago`;
    return `${Math.floor(seconds / 3600)} hours ago`;
  };

  const getBorderColor = () => {
    if (alert.severity === 'WARNING') return 'border-yellow-500';
    return 'border-red-500';
  };

  const getSeverityBadge = () => {
    switch (alert.severity) {
      case 'WARNING': return <span className="px-2 py-1 text-xs font-bold text-yellow-800 bg-yellow-200 rounded-full">WARNING</span>;
      case 'CRITICAL': return <span className="px-2 py-1 text-xs font-bold text-red-800 bg-red-200 rounded-full">CRITICAL</span>;
      case 'CODE': return <span className="px-2 py-1 text-xs font-bold text-white bg-red-600 rounded-full animate-pulse">CODE</span>;
      default: return <span className="px-2 py-1 text-xs font-bold text-gray-800 bg-gray-200 rounded-full">{alert.severity}</span>;
    }
  };
  
  // handle prisma object alert.id or payload object alert.alertId
  const displayTime = timeElapsed(alert.timestamp || alert.sentAt);

  if (alert.status === 'SENT' || alert.status === 'UNASSIGNED') {
    return (
      <div className={`p-4 mb-3 bg-white border-l-4 rounded shadow-sm ${getBorderColor()} flex justify-between items-center`}>
        <div>
          <div className="flex items-center gap-2 mb-2">
            {getSeverityBadge()}
            <span className="text-sm text-gray-500">{displayTime}</span>
          </div>
          <div className="font-semibold text-gray-800">
            Room {alert.roomId} {(alert.patientProfileId || alert.patientId) ? `- Patient ${alert.patientProfileId || alert.patientId}` : ''}
          </div>
          <div className="text-gray-600">{alert.deviceType || 'Device'}: <span className="font-bold">{alert.value} {alert.unit}</span></div>
          {alert.message && <div className="text-sm text-gray-500 mt-1">{alert.message}</div>}
        </div>
        <button 
          onClick={handleAcknowledge} 
          disabled={loading}
          className="px-4 py-2 text-sm font-medium text-white bg-green-600 rounded hover:bg-green-700 disabled:opacity-50"
        >
          {loading ? '...' : 'Acknowledge'}
        </button>
      </div>
    );
  }

  if (alert.status === 'ACKNOWLEDGED') {
    return (
      <div className="p-4 mb-3 bg-gray-50 border border-gray-200 rounded shadow-sm flex justify-between items-center opacity-80">
        <div>
          <div className="flex items-center gap-2 mb-2">
            {getSeverityBadge()}
            <span className="text-xs text-gray-500">Room {alert.roomId}</span>
          </div>
          <div className="text-gray-800 font-semibold text-sm mb-1">
            {(alert.patientProfileId || alert.patientId) ? `Patient: ${alert.patientProfileId || alert.patientId}` : ''}
          </div>
          <div className="text-gray-600 line-through decoration-gray-400 text-sm">{alert.deviceType || 'Device'} alert</div>
        </div>
        <div className="text-sm font-medium text-green-700 text-right">
          <div>✅ Acknowledged at</div>
          <div>{new Date(alert.acknowledgedAt || new Date()).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</div>
        </div>
      </div>
    );
  }

  if (alert.status === 'ESCALATED') {
    return (
      <div className="p-4 mb-3 bg-orange-50 border border-orange-200 rounded shadow-sm flex justify-between items-center">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="px-2 py-1 text-xs font-bold text-orange-800 bg-orange-200 rounded-full">⚠️ Escalated</span>
            <span className="text-sm text-gray-500">{displayTime}</span>
          </div>
          <div className="font-semibold text-gray-800">
            Room {alert.roomId} {(alert.patientProfileId || alert.patientId) ? `- Patient ${alert.patientProfileId || alert.patientId}` : ''}
          </div>
          <div className="text-gray-600">{alert.deviceType || 'Device'} value {alert.value}</div>
        </div>
        <div className="text-sm text-orange-700 italic">
          Escalated {alert.escalatedTo ? `to doctor` : ''}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 mb-3 bg-gray-100 border border-gray-200 rounded shadow-sm">
      <div className="font-semibold">Unknown Alert Status: {alert.status}</div>
    </div>
  );
};

export default AlertCard;
