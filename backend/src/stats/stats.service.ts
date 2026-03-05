import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class StatsService {
  constructor(private prisma: PrismaService) {}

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
      this.prisma.anomalyLog.count(),
      this.prisma.anomalyLog.count({ where: { severity: 'CRITICAL' } }),
      this.prisma.anomalyLog.findMany({
        take: 100,
        orderBy: { createdAt: 'desc' },
        select: { deviceTimestamp: true, blockchainTimestamp: true },
      }),
    ]);

    // Calculate average latency in seconds
    let averageLatency = 0;
    if (recentAnomalies.length > 0) {
      const latencies = recentAnomalies.map((a) => {
        const diff =
          (a.blockchainTimestamp.getTime() - a.deviceTimestamp.getTime()) /
          1000;
        return Math.max(0, diff);
      });
      averageLatency = latencies.reduce((a, b) => a + b, 0) / latencies.length;
    }

    // Get Top 5 Hospitals with anomalies for the chart
    const anomaliesByHospital = await this.prisma.anomalyLog.groupBy({
      by: ['hospitalId'],
      _count: { _all: true },
      where: { hospitalId: { not: null } },
      orderBy: { _count: { hospitalId: 'desc' } },
      take: 5,
    });

    // Resolve hospital names for the chart
    const hospitalChartData = await Promise.all(
      anomaliesByHospital.map(async (item) => {
        const hospital = await this.prisma.hospital.findUnique({
          where: { id: item.hospitalId as string },
          select: { name: true },
        });
        return {
          name: hospital?.name || 'Unknown',
          count: item._count._all,
        };
      }),
    );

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
