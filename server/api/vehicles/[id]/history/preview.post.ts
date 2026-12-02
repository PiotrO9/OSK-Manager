import { handleVehicleHistory } from '~~/server/utils/vehicles/vehicleHistoryBff';

export default defineEventHandler((event) =>
    handleVehicleHistory(event, 'preview'),
);
