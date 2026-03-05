import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import * as mqtt from 'mqtt';
import { IotGateway } from './iot.gateway';

@Injectable()
export class IotService implements OnModuleInit {
  private mqttClient: mqtt.MqttClient;
  private logger: Logger = new Logger('IotService');

  constructor(private readonly iotGateway: IotGateway) {}

  onModuleInit() {
    this.connectToBroker();
  }

  private connectToBroker() {
    this.mqttClient = mqtt.connect('mqtt://localhost:1883');

    this.mqttClient.on('connect', () => {
      this.logger.log('Connected to MQTT broker at localhost:1883');
      this.mqttClient.subscribe('iot/#', (err) => {
        if (!err) {
          this.logger.log('Subscribed to iot/#');
        }
      });
    });

    this.mqttClient.on('message', (topic, message) => {
      try {
        const payload = JSON.parse(message.toString());
        this.logger.log(`📡 Backend received IoT data on ${topic}`);

        // Forward to WebSocket Gateway
        this.iotGateway.broadcastMetric({
          topic,
          ...payload,
        });
      } catch (e) {
        this.logger.error(`Failed to parse MQTT message: ${e.message}`);
      }
    });

    this.mqttClient.on('error', (err) => {
      this.logger.error(`MQTT Error: ${err.message}`);
    });
  }
}
