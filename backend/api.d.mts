import type { Server } from 'node:http'

export const handleApi: (request: unknown, response: unknown, next: () => void) => void
export function stopReservationReaper(): void
export function startServer(): Server
