// src/pillars/introspection_pillar.js
import { db } from '../../database.js';
import config from '../database/config/config.js';

/**
 * Mengumpulkan data status konfigurasi dan database inti.
 * @returns {Promise<object>} Objek berisi data status.
 */
async function getIntrospectionData() {
    // Kumpulkan Status Konfigurasi
    const ownerCount = config.owner.length;
    const warRoomStatus = config.DEVELOPER_WAR_ROOM_JID ? 'Aktif' : 'Tidak Aktif';
    const githubSyncStatus = config.github.enabled ? 'Aktif' : 'Tidak Aktif';

    // Kumpulkan Metrik Database
    const userDbMetrics = db.users.getMetrics ? db.users.getMetrics() : { writes: 0, cacheSize: 0 };

    return {
        config: {
            ownerCount,
            warRoomStatus,
            githubSyncStatus
        },
        database: {
            userWrites: userDbMetrics.writes,
            userCacheSize: userDbMetrics.cacheSize
        }
    };
}

export default { getIntrospectionData };