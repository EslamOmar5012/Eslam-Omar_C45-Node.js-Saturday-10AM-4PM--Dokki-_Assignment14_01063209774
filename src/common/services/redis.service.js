import { createClient } from 'redis';
import { envVars } from '../../../config/config.service.js';

class RedisService {
    constructor() {
        this.client = createClient({
            password: envVars.redis.password,
            socket: {
                host: envVars.redis.host,
                port: envVars.redis.port
            }
        });

        this.client.on('error', (err) => console.log('Redis Client Error', err));
        this.client.on('connect', () => console.log('Redis Client Connected'));
    }

    async connect() {
        if (!this.client.isOpen) {
            await this.client.connect();
        }
    }

    async set(key, value, expiryInSeconds = null) {
        await this.connect();
        if (expiryInSeconds) {
            return await this.client.set(key, value, {
                EX: expiryInSeconds
            });
        }
        return await this.client.set(key, value);
    }

    async get(key) {
        await this.connect();
        return await this.client.get(key);
    }

    async del(key) {
        await this.connect();
        return await this.client.del(key);
    }

    async incr(key) {
        await this.connect();
        return await this.client.incr(key);
    }

    async expire(key, seconds) {
        await this.connect();
        return await this.client.expire(key, seconds);
    }

    async disconnect() {
        if (this.client.isOpen) {
            await this.client.disconnect();
        }
    }
}

export const redisService = new RedisService();
