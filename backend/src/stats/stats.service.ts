import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class StatsService {
  constructor(private prisma: PrismaService) { }

  async getGlobalStats() {
    const [
      totalHospitals,
      activeHospitals,
      pendingInvites,
      totalDoctors,
      totalPatients,
      totalRecords,
      totalAnomalies,
      criticalAnomalies,
      recentAnomalies,
    ] = await Promise.all([
      this.prisma.hospital.count(),
      this.prisma.hospital.count({ where: { adminWallet: { not: null } } }),
      this.prisma.hospitalInvite.count({ where: { isAccepted: false } }),
      this.prisma.user.count({ where: { role: 'DOCTOR' } }),
      this.prisma.user.count({ where: { role: 'PATIENT' } }),
      this.prisma.recordMetadata.count(),
      this.prisma.anomaly.count(),
      this.prisma.anomaly.count({ where: { severity: 'CRITICAL' } }),
      this.prisma.anomaly.findMany({
        take: 100,
        orderBy: { createdAt: 'desc' },
        select: { timestamp: true, createdAt: true },
      }),
    ]);

    // Calculate average latency in seconds
    let averageLatency = 0;
    if (recentAnomalies.length > 0) {
      const latencies = recentAnomalies.map((a) => {
        const diff =
          (a.createdAt.getTime() - a.timestamp.getTime()) /
          1000;
        return Math.max(0, diff);
      });
      averageLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
    }

    // Simplified for now: Top devices with anomalies
    const anomaliesByDevice = await this.prisma.anomaly.groupBy({
      by: ['deviceId'],
      _count: { _all: true },
      orderBy: { _count: { deviceId: 'desc' } },
      take: 5,
    });

    const hospitalChartData = anomaliesByDevice.map((item) => ({
      name: item.deviceId,
      count: item._count._all,
    }));

    return {
      totalHospitals,
      activeHospitals,
      pendingInvites,
      totalDoctors,
      totalPatients,
      totalRecords,
      totalAnomalies,
      criticalAnomalies,
      averageLatency: parseFloat(averageLatency.toFixed(2)),
      hospitalChartData,
    };
  }
}
